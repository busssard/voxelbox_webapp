// The leaderboard, who is playing and who is sending to the box, over public Nostr relays (https://github.com/nostr-protocol/nips).
// Only this file knows about relays, so another service has to offer the same connect() and nothing else changes.
// Everything a relay sends is untrusted: it counts only if its shape, id, signature, time and values are right.

// Several at once, run by different people. Any of them may fail or forget, the results are merged.
export const RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://offchain.pub', 'wss://relay.nostr.net', 'wss://nostr.bitcoiner.social'];
export const MAX_SCORE = 2665; // the box has 8000 LEDs, the snake starts with 4 and grows by 3
const APP = 'voxelbox-snake', BOARDS = ['walls', 'open'];
const SCORE = 38512; // not in the official registry of kinds; a relay keeps one per player and board, the newest
const HERE = 27078; // ephemeral, relays pass it on and forget it: whether someone plays, and since when they send to the box
const SINCE = 1796083200; // December 2026, there was no leaderboard before
const HEARD = 45, STALE = 60, AHEAD = 900, LONGEST = 86400; // seconds: shown without a sign of life, oldest such sign, clocks that run fast, longest time in the queue
const PATIENCE = 10000, BURST = 800, PER_SECOND = 5; // per relay: ms to answer, messages read at first (it is asked for up to 600) and later
const PLAYERS = 500; // people kept per list

const lib = () => import('./secp256k1.js'); // loaded with the first connection, not with the page
const seconds = () => Math.floor(Date.now() / 1000);
const isHex = (s, length) => typeof s === 'string' && s.length === length && /^[0-9a-f]*$/.test(s);

// What the page sends is clean already, so a name that is not has another origin.
export function cleanName(name) {
  const text = String(name).replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/[<>\p{Cf}\p{Cs}\p{Co}]/gu, '').normalize('NFC')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, 16).join('').trim();
}
export const newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');

export async function eventId(e) {
  const { etc } = await lib(), text = JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]);
  return etc.bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}
export async function sign(secret, draft) {
  const { etc, schnorr } = await lib(), key = etc.hexToBytes(secret);
  const e = { pubkey: etc.bytesToHex(schnorr.getPublicKey(key)), ...draft };
  e.id = await eventId(e);
  e.sig = etc.bytesToHex(await schnorr.signAsync(etc.hexToBytes(e.id), key));
  return e;
}
export const drafts = { // the only two things this page ever sends
  score: (board, name, score, at) => ({ created_at: at, kind: SCORE, tags: [['d', `${APP}-${board}`]], content: JSON.stringify({ name: cleanName(name), score }) }),
  here: (playing, sending, at) => ({ created_at: at, kind: HERE, tags: [['d', APP]], // sending: when it started, in seconds, or 0
    content: JSON.stringify({ playing, sending: sending && Math.min(at, Math.max(sending, at - LONGEST)) }) }),
};

// The meaning of an event, or null if anything about it is wrong.
export async function readEvent(e, now = seconds()) {
  if (!e || !isHex(e.id, 64) || !isHex(e.pubkey, 64) || !isHex(e.sig, 128) || !Number.isInteger(e.created_at) || typeof e.content !== 'string' || e.content.length > 200) return null;
  if (!Array.isArray(e.tags) || e.tags.length > 9 || !e.tags.every(t => Array.isArray(t) && t.every(v => typeof v === 'string'))) return null;
  const about = e.tags.find(t => t[0] === 'd')?.[1], board = BOARDS.find(b => about === `${APP}-${b}`);
  let c, got;
  try { c = JSON.parse(e.content); } catch { return null; }
  if (e.kind === SCORE && board) {
    if (e.created_at < SINCE || e.created_at > now + AHEAD) return null;
    if (!Number.isInteger(c?.score) || c.score < 1 || c.score > MAX_SCORE) return null;
    if (typeof c.name !== 'string' || !c.name || cleanName(c.name) !== c.name) return null;
    got = { board, player: e.pubkey, name: c.name, score: c.score, at: e.created_at };
  } else if (e.kind === HERE && about === APP) {
    if (Math.abs(now - e.created_at) > STALE || typeof c?.playing !== 'boolean') return null;
    if (c.sending !== 0 && !(Number.isInteger(c.sending) && c.sending <= e.created_at && c.sending >= e.created_at - LONGEST)) return null;
    got = { player: e.pubkey, playing: c.playing, sending: c.sending, at: e.created_at };
  } else return null;
  const { etc, schnorr } = await lib();
  if (await eventId(e) !== e.id || !await schnorr.verifyAsync(etc.hexToBytes(e.sig), etc.hexToBytes(e.id), etc.hexToBytes(e.pubkey))) return null;
  return got;
}

export function connect({ relays = RELAYS, secret, changed = () => {} }) {
  const best = { walls: new Map(), open: new Map() }, heard = new Map(), seen = new Set(), waiting = new Map();
  const links = relays.map(url => ({ url, ws: null, ready: false, tried: false, since: 0, retry: 1000, timer: 0, left: 0, at: 0, work: Promise.resolve() }));
  let closed = false, stamp = 0, mine = '';
  lib().then(({ etc, schnorr }) => { mine = etc.bytesToHex(schnorr.getPublicKey(etc.hexToBytes(secret))); changed(); });

  function open(link) {
    let ws;
    try { ws = link.ws = new WebSocket(link.url); } catch { return drop(link); }
    link.timer = setTimeout(() => drop(link), PATIENCE);
    link.left = BURST; link.at = Date.now();
    ws.onopen = () => ws.send(JSON.stringify(['REQ', 'snake', ...BOARDS.map(b => ({ kinds: [SCORE], '#d': [`${APP}-${b}`], limit: 250 })),
      { kinds: [HERE], '#d': [APP], since: seconds() - HEARD, limit: 100 }]));
    ws.onclose = () => drop(link);
    ws.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > 4000 || !afford(link)) return;
      link.work = link.work.then(() => link.ws === ws && receive(link, data)).catch(() => {}); // one after the other
    };
  }
  function drop(link) { // failed or refused: forget this socket and try again later, less and less often
    if (link.ws) { link.ws.onopen = link.ws.onclose = link.ws.onmessage = null; link.ws.close(); link.ws = null; }
    clearTimeout(link.timer);
    link.ready = false; link.tried = true;
    for (const answer of waiting.values()) answer(link, false);
    if (closed) return;
    link.retry = link.since && Date.now() - link.since > 60000 ? 2000 : Math.min(60000, link.retry * 2);
    link.since = 0;
    link.timer = setTimeout(() => open(link), link.retry);
    changed();
  }
  function afford(link) { // a relay may send a lot at first and little after that
    const now = Date.now();
    link.left = Math.min(BURST, link.left + (now - link.at) / 1000 * PER_SECOND); link.at = now;
    return link.left >= 1 && link.left--;
  }

  async function receive(link, data) {
    const [type, about, body] = JSON.parse(data);
    if (type === 'EVENT') {
      if (seen.has(body?.id)) return;
      const live = link.ready, got = await readEvent(body);
      if (!got) return;
      if (seen.size > 5000) seen.clear();
      seen.add(body.id);
      if (keep(got, live)) changed();
    } else if (type === 'EOSE') { // everything stored has arrived
      clearTimeout(link.timer);
      link.ready = link.tried = true; link.since = Date.now();
      changed();
    } else if (type === 'OK') waiting.get(about)?.(link, body === true);
    else if (type === 'CLOSED') drop(link);
  }
  function keep(got, live) {
    if (got.board) {
      const list = best[got.board], old = list.get(got.player);
      if (old && (old.score > got.score || (old.score === got.score && old.at >= got.at))) return false;
      list.set(got.player, got);
      if (list.size > PLAYERS) list.delete(ranked(got.board).at(-1).player);
      return true;
    }
    for (const [player, p] of heard) if (p.at < seconds() - 2 * STALE) heard.delete(player);
    if (heard.get(got.player)?.at >= got.at || (heard.size >= PLAYERS && !heard.has(got.player))) return false;
    heard.set(got.player, { ...got, until: (live ? seconds() : got.at) + HEARD }); // a player's clock may be a little off
    return true;
  }
  const present = () => [...heard.values()].filter(p => p.until > seconds() && p.player !== mine);
  const ranked = board => [...best[board].values()].sort((a, b) => b.score - a.score || a.at - b.at);

  async function send(make) {
    const e = await sign(secret, make(stamp = Math.max(seconds(), stamp + 1))); // never two in the same second, the newest one counts
    const to = links.filter(l => l.ready);
    return { e, to, go: () => to.forEach(l => l.ws?.send(JSON.stringify(['EVENT', e]))) };
  }

  links.forEach(open);
  return {
    get state() { return links.some(l => l.ready) ? 'ready' : links.every(l => l.tried) ? 'unreachable' : 'connecting'; },
    top: (board, n = 10) => ranked(board).slice(0, n).map(({ player, name, score }) => ({ name, score, me: player === mine })),
    others() {
      const list = present().filter(p => p.playing);
      return { playing: list.length, onBox: list.filter(p => p.sending).length };
    },
    queue(since) { // everyone who sends to the box, oneself too if since is set; place is the own number by starting time
      const list = present().filter(p => p.sending), before = list.filter(p => p.sending < since || (p.sending === since && p.player < mine));
      return { sending: list.length + (since ? 1 : 0), place: since ? before.length + 1 : 0 };
    },
    async here(playing, sending) { (await send(at => drafts.here(playing, sending, at))).go(); },
    async publish(board, name, score) { // resolves with how many relays took it
      const { e, to, go } = await send(at => drafts.score(board, name, score, at)), open = new Set(to);
      let took = 0;
      await new Promise(done => {
        const answer = (link, yes) => { if (open.delete(link)) took += yes; if (!open.size) done(); };
        waiting.set(e.id, answer);
        setTimeout(done, PATIENCE);
        if (!open.size) done();
        go();
      });
      waiting.delete(e.id);
      if (took) { keep(await readEvent(e)); changed(); }
      return { took, asked: to.length };
    },
    close() { closed = true; links.forEach(drop); },
  };
}

// The leaderboard, who is playing, who is sending to the box and who looks for an opponent in Pong, over public Nostr relays (https://github.com/nostr-protocol/nips).
// Only this file knows about relays, so another service has to offer the same connect() and nothing else changes.
// Everything a relay sends is untrusted: it counts only if its shape, id, signature, time and values are right.

// Several at once, run by different people. Any of them may fail or forget, the results are merged.
export const RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://offchain.pub', 'wss://relay.nostr.net', 'wss://nostr.bitcoiner.social'];
export const MAX_SCORE = 2665; // the box has 8000 LEDs, the snake starts with 4 and grows by 3
const APP = 'voxelbox-snake'; // whoever plays any of the games
// The leaderboards: what each one is called on the relays, and the highest score that is possible there. A new one needs a line here and one in board.js.
export const BOARDS = {
  walls: { about: 'voxelbox-snake-walls', most: MAX_SCORE },
  open: { about: 'voxelbox-snake-open', most: MAX_SCORE },
  rocks: { about: 'voxelbox-rocks', most: 9999 }, // more does not fit into the box as a number
  dodge: { about: 'voxelbox-dodge', most: 9999 },
  bricks: { about: 'voxelbox-bricks', most: 9999 },
  stack: { about: 'voxelbox-stack', most: 9999 },
};
const LOOK = 'voxelbox-pong', FOUR = 'voxelbox-pong-four', CALL = 'voxelbox-pong-call'; // someone looks for an opponent, or for a game of four, and a sealed message from one player to another
// What the box says about its queue, passed on all the time by scripts/messenger.mjs. Only entries signed with this key count.
export const MESSENGER = '0000000000000000000000000000000000000000000000000000000000000000';
const NEWS = 'voxelbox-box', FRESH = 20; // seconds: how long such news is believed
const SCORE = 38512; // not in the official registry of kinds; a relay keeps one per player and board, the newest
const HERE = 27078; // ephemeral, relays pass it on and forget it: whether someone plays, and since when they send to the box
const SINCE = 1796083200; // December 2026, there was no leaderboard before
const HEARD = 45, STALE = 60, AHEAD = 900, LONGEST = 86400; // seconds: shown without a sign of life, oldest such sign, clocks that run fast, longest time in the queue
const PATIENCE = 10000, BURST = 1400, PER_SECOND = 5, IN_GAME = 20; // per relay: ms to answer, messages read at first (it is asked for up to 1100), later, and while a game goes over the relays
const TOLD = 75, isCount = n => Number.isInteger(n) && n >= 0 && n <= 200; // the real queue of the box as others tell it: seconds it is believed, and what it can be
const PLAYERS = 500; // people kept per list
export const LOOKING = 20; // seconds: how long someone counts as looking for an opponent without saying so again
const SEALED = 4000; // characters of a sealed message, a connection offer with ten addresses has about 2000

const lib = () => import('./secp256k1.js'); // loaded with the first connection, not with the page
let wrong = 0; // how many seconds the clock of this computer is ahead of the right time
export const seconds = () => Math.floor(Date.now() / 1000 - wrong);
// Relays and other pages refuse what is more than a minute old, so somebody with a wrong clock would be alone without knowing why. The server of this page tells the right time.
export async function setClock(ask = () => fetch(new URL('words.js', import.meta.url), { cache: 'no-store', signal: AbortSignal.timeout(3000) })) {
  const from = Date.now(), right = Date.parse((await ask()).headers.get('date')) + 500, off = ((from + Date.now()) / 2 - right) / 1000; // it tells whole seconds
  if (Number.isFinite(off)) wrong = Math.abs(off) > 3 ? off : 0;
  return wrong;
}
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
export async function publicKey(secret) { const { etc, schnorr } = await lib(); return etc.bytesToHex(schnorr.getPublicKey(etc.hexToBytes(secret))); }
export const drafts = { // the only things this page ever sends, and the messenger's news at the end
  score: (board, name, score, at) => ({ created_at: at, kind: SCORE, tags: [['d', BOARDS[board].about]], content: JSON.stringify({ name: cleanName(name), score }) }),
  here: (playing, sending, at, box) => ({ created_at: at, kind: HERE, tags: [['d', APP]], // sending: when it started, in seconds, or 0. box: length of the real queue, if known
    content: JSON.stringify({ playing, sending: sending && Math.min(at, Math.max(sending, at - LONGEST)), ...(isCount(box) ? { box } : {}) }) }),
  look: (looking, at) => ({ created_at: at, kind: HERE, tags: [['d', LOOK]], content: JSON.stringify({ looking }) }),
  lookFour: (since, at) => ({ created_at: at, kind: HERE, tags: [['d', FOUR]], content: JSON.stringify({ looking: since > 0, found: 0, since }) }), // since: when the waiting began, or 0. found: only for pages from before December 2026
  box: (rows, missing, at, now = Date.now() / 1000) => ({ created_at: at, kind: HERE, tags: [['d', NEWS]], content: JSON.stringify({ now, rows, missing }) }), // rows: [since, active, seconds] for each place
  call: (to, sealed, at) => ({ created_at: at, kind: HERE, tags: [['d', CALL], ...[to].flat().map(p => ['p', p])], content: sealed }), // to: one player, or a list
};

// A message only two people can read: a common key from the own secret and the other one's public key, then AES-GCM.
const keys = new Map(); // the last ones, a game over the relays needs the same one many times
function commonKey(secret, player) {
  const name = secret + player;
  if (!keys.has(name)) { if (keys.size > 20) keys.clear(); keys.set(name, makeKey(secret, player)); }
  return keys.get(name);
}
async function makeKey(secret, player) {
  const { etc, getSharedSecret } = await lib();
  const point = getSharedSecret(etc.hexToBytes(secret), etc.hexToBytes('02' + player)), use = new TextEncoder().encode(CALL); // the same for both, except for the first byte
  const raw = await crypto.subtle.digest('SHA-256', new Uint8Array([...use, ...point.slice(1)]));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function lock(key, message) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), text = new TextEncoder().encode(JSON.stringify(message));
  const hidden = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key, text));
  return btoa(String.fromCharCode(...iv, ...hidden));
}
async function unlock(key, sealed) { // null if it was not meant for this key or was changed on the way
  try {
    const all = Uint8Array.from(atob(sealed), c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await key, all.slice(12))));
  } catch { return null; }
}
export const seal = (secret, to, message) => lock(commonKey(secret, to), message), unseal = (secret, from, sealed) => unlock(commonKey(secret, from), sealed);
// The same for a whole table: a key that the host has given to each one, sealed. The star tells the two kinds apart.
const tableKey = hex => crypto.subtle.importKey('raw', Uint8Array.from(hex.match(/../g), b => parseInt(b, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']);

// The meaning of an event, or null if anything about it is wrong.
export async function readEvent(e, now = seconds(), messenger = MESSENGER) {
  if (!e || !isHex(e.id, 64) || !isHex(e.pubkey, 64) || !isHex(e.sig, 128) || !Number.isInteger(e.created_at) || typeof e.content !== 'string') return null;
  if (!Array.isArray(e.tags) || e.tags.length > 9 || !e.tags.every(t => Array.isArray(t) && t.every(v => typeof v === 'string'))) return null;
  const about = e.tags.find(t => t[0] === 'd')?.[1], board = Object.keys(BOARDS).find(b => BOARDS[b].about === about);
  let c, got;
  if (e.content.length > (about === CALL ? SEALED : about === NEWS ? 1500 : 200)) return null;
  if (about !== CALL) try { c = JSON.parse(e.content); } catch { return null; }
  if (e.kind === SCORE && board) {
    if (e.created_at < SINCE || e.created_at > now + AHEAD) return null;
    if (!Number.isInteger(c?.score) || c.score < 1 || c.score > BOARDS[board].most) return null;
    if (typeof c.name !== 'string' || !c.name || cleanName(c.name) !== c.name) return null;
    got = { board, player: e.pubkey, name: c.name, score: c.score, at: e.created_at };
  } else if (e.kind === HERE && about === APP) {
    if (Math.abs(now - e.created_at) > STALE || typeof c?.playing !== 'boolean') return null;
    if (c.sending !== 0 && !(Number.isInteger(c.sending) && c.sending <= e.created_at && c.sending >= e.created_at - LONGEST)) return null;
    if (c.box !== undefined && !isCount(c.box)) return null;
    got = { player: e.pubkey, playing: c.playing, sending: c.sending, box: c.box, at: e.created_at };
  } else if (e.kind === HERE && about === NEWS) {
    const count = n => Number.isInteger(n) && n >= 0 && n < 1e5, row = r => Array.isArray(r) && r.length === 3 && Number.isFinite(r[0]) && [0, 1].includes(r[1]) && (r[2] === null || count(r[2]));
    if (e.pubkey !== messenger || !Number.isFinite(c?.now) || Math.abs(c.now - e.created_at) > 5) return null;
    if (!Array.isArray(c.rows) || c.rows.length > 40 || !c.rows.every(row) || !Array.isArray(c.missing) || !c.missing.every(n => count(n) && n < 20)) return null;
    got = { news: true, now: c.now, rows: c.rows, missing: c.missing, at: e.created_at };
  } else if (e.kind === HERE && about === LOOK) {
    if (Math.abs(now - e.created_at) > STALE || typeof c?.looking !== 'boolean') return null;
    got = { player: e.pubkey, looking: c.looking, at: e.created_at };
  } else if (e.kind === HERE && about === FOUR) {
    if (Math.abs(now - e.created_at) > STALE || typeof c?.looking !== 'boolean' || ![0, 1, 2, 3].includes(c.found)) return null;
    if (c.since !== undefined && !(Number.isInteger(c.since) && c.since <= e.created_at + 5 && c.since >= (c.looking ? e.created_at - 7200 : 0))) return null;
    got = { player: e.pubkey, looking: c.looking, found: c.found, since: c.since, at: e.created_at };
  } else if (e.kind === HERE && about === CALL) {
    const to = e.tags.find(t => t[0] === 'p')?.[1];
    if (Math.abs(now - e.created_at) > STALE || !isHex(to, 64)) return null;
    got = { player: e.pubkey, to, sealed: e.content, at: e.created_at };
  } else return null;
  const { etc, schnorr } = await lib();
  if (await eventId(e) !== e.id || !await schnorr.verifyAsync(etc.hexToBytes(e.sig), etc.hexToBytes(e.id), etc.hexToBytes(e.pubkey))) return null;
  return got;
}

// News of the box in the form of understand() in server.py. began: when we started to send, in seconds of our own clock (more than one after a
// new connection). known: when our place appeared, once we have found it. Returns it too.
export function ownPlace({ rows, missing, age, ahead }, began, known) {
  let i = known === undefined ? -1 : rows.findIndex(r => Math.abs(r[0] - known) < 0.5);
  if (i < 0) { // the place that appeared when we began, if there is only one. Once ours is gone, only a new connection can bring a new one
    began = began.filter(b => known === undefined || b - ahead > known + 2);
    const near = rows.map((r, k) => [k, Math.min(...began.map(b => { const late = r[0] - (b - ahead); return late > -2 && late < 6 ? Math.abs(late - 0.7) : Infinity; }))]).filter(n => n[1] < Infinity).sort((a, b) => a[1] - b[1]);
    if (near.length === 1 || (near.length && near[1][1] - near[0][1] > 1.5)) i = near[0][0];
  }
  const says = { queue: rows.length, missing };
  if (i >= 0) Object.assign(says, { position: i + 1, state: rows[i][1] ? 'active' : 'waiting', ...(rows[i][2] !== null && { seconds: Math.max(0, Math.round(rows[i][2] - age)) }) });
  return { says, known: i >= 0 ? rows[i][0] : known };
}

export function connect({ relays = RELAYS, secret, changed = () => {}, messenger = MESSENGER }) {
  let boxNews = null, ahead = null; // ahead: how far our clock is ahead of the messenger's, in seconds
  const best = Object.fromEntries(Object.keys(BOARDS).map(b => [b, new Map()])), heard = new Map(), lookers = new Map(), seen = new Set(), waiting = new Map();
  const searches = new Set(); // own keys for looking for an opponent, one per search: nobody waits for oneself
  const links = relays.map(url => ({ url, ws: null, ready: false, tried: false, since: 0, retry: 1000, timer: 0, left: 0, at: 0, work: Promise.resolve() }));
  const own = { secret, stamp: 0 }; // who signs, and the time of the last message in seconds
  let closed = false, mine = '', meeting = null;
  lib().then(({ etc, schnorr }) => { mine = etc.bytesToHex(schnorr.getPublicKey(etc.hexToBytes(secret))); changed(); });

  function open(link) {
    let ws;
    try { ws = link.ws = new WebSocket(link.url); } catch { return drop(link); }
    link.timer = setTimeout(() => drop(link), PATIENCE);
    link.left = BURST; link.at = Date.now();
    ws.onopen = () => {
      ws.send(JSON.stringify(['REQ', 'snake', ...Object.values(BOARDS).map(b => ({ kinds: [SCORE], '#d': [b.about], limit: 250 })),
        { kinds: [HERE], '#d': [APP, LOOK, FOUR], since: seconds() - HEARD, limit: 100 }, { kinds: [HERE], authors: [messenger], '#d': [NEWS], since: seconds() - 60, limit: 1 }]));
      listen(link);
    };
    ws.onclose = () => drop(link);
    ws.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > SEALED + 1000 || !afford(link)) return;
      link.work = link.work.then(() => link.ws === ws && receive(link, data)).catch(() => {}); // one after the other
    };
  }
  function listen(link) { // for messages to oneself, only while looking for an opponent
    if (meeting && link.ws?.readyState === 1) link.ws.send(JSON.stringify(['REQ', 'pong', { kinds: [HERE], '#d': [CALL], '#p': [meeting.me], since: seconds() - STALE }]));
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
    link.left = Math.min(BURST, link.left + (now - link.at) / 1000 * (meeting?.partners.size ? IN_GAME : PER_SECOND)); link.at = now;
    return link.left >= 1 && link.left--;
  }

  async function receive(link, data) {
    const [type, about, body] = JSON.parse(data);
    if (type === 'EVENT') {
      if (seen.has(body?.id)) return;
      if (meeting?.partners.has(body?.pubkey) && typeof body.content === 'string' && body.content[0] !== '*') { // from an opponent: only this one can have sealed it, so the signature needs no check, that would be slow
        if (seen.size > 5000) seen.clear();
        seen.add(body.id);
        const to = meeting, message = await unseal(to.secret, body.pubkey, body.content);
        if (message && to === meeting) to.heard(body.pubkey, message);
        return;
      }
      const live = link.ready, got = await readEvent(body, seconds(), messenger);
      if (!got) return;
      if (seen.size > 5000) seen.clear();
      seen.add(body.id);
      if (keep(got, live)) changed();
    } else if (about === 'pong') return; // the end of what is stored for the second list, or a relay that does not offer one
    else if (type === 'EOSE') { // everything stored has arrived
      clearTimeout(link.timer);
      link.ready = link.tried = true; link.since = Date.now();
      changed();
    } else if (type === 'OK') waiting.get(about)?.(link, body === true);
    else if (type === 'CLOSED') drop(link);
  }
  function keep(got, live) {
    if (got.sealed) {
      const to = meeting, all = got.sealed[0] === '*'; // for the whole table, by somebody who sits there. Everybody there has the key, so here the signature counts
      if (all ? to?.key && to.partners.has(got.player) : got.to === to?.me) (all ? unlock(to.key, got.sealed.slice(1)) : unseal(to.secret, got.player, got.sealed)).then(message => { if (message && to === meeting) to.heard(got.player, message, all); });
      return false;
    }
    if ('looking' in got) {
      for (const [player, p] of lookers) if (p.at < seconds() - 2 * STALE) lookers.delete(player);
      if (lookers.get(got.player)?.at >= got.at || (lookers.size >= PLAYERS && !lookers.has(got.player))) return false;
      const until = got.looking ? (live ? seconds() : got.at) + LOOKING : 0;
      lookers.set(got.player, { at: got.at, until, found: got.found });
      const same = Boolean(meeting?.four) === (got.found !== undefined); // the other one looks for the same kind of game
      if (same && !searches.has(got.player) && (!got.looking || until > seconds())) meeting?.looks(got.player, got.looking, got.since);
      return true;
    }
    if (got.news) {
      if (boxNews && boxNews.now >= got.now) return false;
      const late = Date.now() / 1000 - got.now;
      if (live) ahead = ahead === null || late < ahead ? late : ahead + (late - ahead) * 0.02; // the quickest one is the best measure
      boxNews = got;
      return true;
    }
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
  const onLookout = kind => [...lookers].filter(([player, p]) => p.until > seconds() && !searches.has(player) && kind(p)).map(([, p]) => p);
  const present = () => [...heard.values()].filter(p => p.until > seconds() && p.player !== mine);
  const ranked = board => [...best[board].values()].sort((a, b) => b.score - a.score || a.at - b.at);

  async function send(make, by = own, newest = true) { // newest: only the newest one of this kind counts, so never two in the same second
    const e = await sign(by.secret, make(newest ? by.stamp = Math.max(seconds(), by.stamp + 1) : seconds()));
    const to = links.filter(l => l.ready);
    return { e, to, go: () => to.forEach(l => l.ws?.send(JSON.stringify(['EVENT', e]))) };
  }

  const start = () => { if (!closed) links.forEach(open); };
  if (globalThis.location && !wrong) setClock().catch(() => {}).then(start); else start(); // a test has no page
  let turn = 0; // whose turn it is among the relays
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
    looking: () => onLookout(p => p.found === undefined).length,
    lookingFour: () => onLookout(p => p.found !== undefined).reduce((sum, p) => sum + 1 + p.found, 0), // with those who are in a group already
    // Looking for an opponent, with a new key every time: it does not lead to the name on the leaderboard, and an old invitation reaches nobody.
    // looks(player, looking, since) is called when someone else starts, goes on or stops looking, heard(player, message, all) for a message to oneself, or to all at the table.
    // With four: true for a game of four, look(since) tells since when I have been waiting, look(0) that I do not wait any more.
    // secret: the key of the search before, for somebody who has started the page again and wants the old place.
    async meet({ looks, heard, four = false, secret: fresh = newSecret() }) {
      const { etc, schnorr } = await lib(), me = etc.bytesToHex(schnorr.getPublicKey(etc.hexToBytes(fresh)));
      const mine = meeting = { me, secret: fresh, stamp: 0, looks, heard, four, partners: new Set(), key: null };
      searches.add(me);
      links.forEach(listen);
      return {
        me, secret: fresh,
        look: async on => (await send(at => (four ? drafts.lookFour : drafts.look)(on, at), mine)).go(),
        call: async (to, message) => { const sealed = await seal(fresh, to, message); (await send(at => drafts.call(to, sealed, at), mine, false)).go(); }, // several in a second, so the time stays right
        play(partners, key) { mine.partners = new Set([partners].flat()); mine.key = key ? tableKey(key) : null; }, // from now on messages from these are read quickly. key: for messages to the whole table
        async pass(message, sure, player = [...mine.partners][0]) { // for a game over the relays: to two of them in turn, or to all if it must arrive. player: one, or a list, then sealed for the table
          const sealed = Array.isArray(player) ? '*' + await lock(mine.key, message) : await seal(fresh, player, message), { e, to } = await send(at => drafts.call(player, sealed, at), mine, false);
          for (const l of sure || to.length < 3 ? to : [to[turn % to.length], to[(turn + 1) % to.length]]) l.ws?.send(JSON.stringify(['EVENT', e]));
          turn += 2;
        },
        leave() {
          if (meeting !== mine) return;
          meeting = null;
          for (const link of links) if (link.ws?.readyState === 1) link.ws.send(JSON.stringify(['CLOSE', 'pong']));
        },
      };
    },
    news() { // the queue of the box from the messenger, or nothing if it is too old
      const age = boxNews && Date.now() / 1000 - (ahead ?? 0) - boxNews.now;
      return boxNews && age < FRESH ? { ...boxNews, age, ahead: ahead ?? 0 } : null;
    },
    async tellBox(rows, missing) { (await send(at => drafts.box(rows, missing, at))).go(); }, // only for the messenger
    boxQueue() { // the real queue, from the newest sign of life of somebody whose server.py asks the box, or undefined
      const heardAt = p => p.until - HEARD;
      return [...heard.values()].filter(p => p.player !== mine && p.box !== undefined && heardAt(p) > seconds() - TOLD).sort((a, b) => heardAt(b) - heardAt(a))[0]?.box;
    },
    async here(playing, sending, box) { (await send(at => drafts.here(playing, sending, at, box))).go(); },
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

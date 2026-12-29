// Finds one opponent among everybody who is looking. No network, clock or page in here, so the tests can play every race.
// The one with the smaller key invites, the other one answers. So two people never invite each other, and there is always
// someone who invites nobody and is free to say yes. Whoever invited is the host and calculates the game.
//   both    look     to everyone, now and then
//   host    invite   waits for the answer and refuses all others meanwhile
//   guest   yes, no  yes only while looking, from then on it refuses all others
//   host    offer    confirms the game and tells how to reach this computer
//   guest   answer   the same the other way round, then the direct connection opens and both say hello there
// Every message has the number of the game. The last one is repeated until the next step, and "no" ends it at any time.
const LOOK = 8, AGAIN = 2, SHORT = 0.5; // seconds between two looks, before the last message is repeated, before answering a new look with an own one
const FRESH = 20; // seconds someone counts as looking after the last look
const LIMIT = { invite: 6, yes: 10, offer: 10 }; // seconds to wait for the next step, collecting the own addresses takes up to 3 of them
const KNOWN = 200, TRIES = 3; // people kept in mind, and how often someone who does not answer is asked
export const ADDRESSES = 10; // in one description, so that nobody can make this page knock on many doors
const MAX_SDP = 2800;

const isGame = v => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
// A description of a connection: plain lines, exactly one data channel, no sound or picture.
export const isSdp = v => typeof v === 'string' && v.length <= MAX_SDP && /^v=0\r\n([a-z]=[\x20-\x7e]*\r\n)+$/.test(v) && v.match(/^m=.*/gm)?.length === 1 && /^m=application /m.test(v)
  && (v.match(/^a=candidate:/gm)?.length ?? 0) <= ADDRESSES;
export function readCall(m) { // null if anything about it is wrong
  if (!m || !isGame(m.game)) return null;
  if (m.type === 'invite') return { type: m.type, game: m.game, found: [1, 2, 3].includes(m.found) ? m.found : 0 }; // found: how many are in the group already, see group.js
  if (['yes', 'no'].includes(m.type)) return { type: m.type, game: m.game };
  return ['offer', 'answer'].includes(m.type) && isSdp(m.sdp) ? { type: m.type, game: m.game, sdp: m.sdp } : null;
}

// me: the own key. look(on) and call(to, message) send. describe(offer) gives a promise of the own offer, or of the answer to an offer.
// found({ host, partner, game, sdp }) is called once both have confirmed, sdp is the answer for the host. gone() if the other one takes it back after that.
export function createPairing({ me, look, call, describe, found, gone, newGame, now = 0, random = Math.random }) {
  const others = new Map(), silent = new Map(); // who is looking, when that was heard and whether they are free as far as known; who did not answer how often
  let time = now, step = 'look', partner = '', game = '', last = null, since = 0, said = 0, next = 0, over = false; // next: when to say again that I am looking

  function announce() { next = time + LOOK; look(true); }
  function go(to, message) { // the next step with this partner
    step = to; since = time;
    if (message) { last = { ...message, game }; said = time; call(partner, last); } else last = null;
  }
  function back() { // looking again
    step = 'look'; partner = game = ''; last = null;
    announce(); invite();
  }
  function giveUp() { // the partner counts again after its next look, but not forever
    others.delete(partner); silent.set(partner, (silent.get(partner) ?? 0) + 1);
    call(partner, { type: 'no', game });
    back();
  }
  function invite() {
    if (step !== 'look' || over) return;
    const free = [...others].filter(([key, o]) => key > me && o.free && time - o.at < FRESH && !(silent.get(key) >= TRIES)).map(([key]) => key);
    if (!free.length) return;
    partner = free[Math.floor(random() * free.length)]; game = newGame();
    go('invite', { type: 'invite' });
  }
  async function prepare(to, type, offer) { // step "busy": nothing else happens until the own addresses are known, but the time limit counts
    const mine = game;
    go('busy');
    const sdp = await describe(offer).catch(() => null);
    if (over || game !== mine || step !== 'busy') return;
    if (!isSdp(sdp)) return giveUp();
    go(to, { type, sdp });
    if (type === 'answer') finish({ host: false });
  }
  function finish(result) { over = true; look(false); found({ ...result, partner, game }); }

  announce();
  return {
    get step() { return over ? 'over' : step; },
    looks(key, on) {
      if (over || key === me) return;
      if (!on) {
        others.delete(key);
        if (key === partner && step === 'invite') back();
        return;
      }
      const known = others.has(key);
      others.delete(key); others.set(key, { at: time, free: true }); // the newest last
      if (others.size > KNOWN) others.delete(others.keys().next().value);
      if (step !== 'look') return;
      if (key > me) invite();
      else if (!known) next = Math.min(next, time + SHORT); // it has not heard of me yet, and it is the one who invites
    },
    heard(from, message) {
      const m = readCall(message);
      if (!m || from === me) return;
      const current = from === partner && m.game === game;
      if (m.type === 'invite') {
        if (current) return; // repeated, the answer is on its way
        if (over || step !== 'look' || from > me) return call(from, { type: 'no', game: m.game });
        partner = from; game = m.game;
        return go('yes', { type: 'yes' });
      }
      if (over) { // the offer again: my answer got lost
        if (current && m.type === 'offer' && last?.type === 'answer') call(partner, last);
        if (current && m.type === 'no') gone();
        return;
      }
      if (!current) { if (m.type !== 'no') call(from, { type: 'no', game: m.game }); return; } // too late, so nobody waits for me
      if (m.type === 'no') { others.set(from, { at: time, free: false }); back(); }
      else if (m.type === 'yes' && step === 'invite') prepare('offer', 'offer');
      else if (m.type === 'offer' && step === 'yes') prepare('answer', 'answer', m.sdp);
      else if (m.type === 'answer' && step === 'offer') finish({ host: true, sdp: m.sdp });
    },
    tick(seconds) {
      time = seconds;
      if (over) return;
      if (step === 'look') {
        if (time >= next) announce();
        invite();
      } else if (time - since >= (LIMIT[step] ?? 10)) giveUp();
      else if (last && time - said >= AGAIN) { said = time; call(partner, last); }
    },
    stop() { // the visitor does not want to look any more
      if (partner) call(partner, { type: 'no', game });
      if (!over) look(false);
      over = true;
    },
  };
}

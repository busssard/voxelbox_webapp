// Gathers people for a game of four. Like pair.js without network, clock or page, so the tests can play every race.
// Everybody starts as the host of a group of one and invites others. If two hosts meet, the group with more people goes on,
// with equal numbers the one with the smaller key: the other host says yes and sends the own people back to look, they are invited next.
// So groups only ever melt into a stronger one, and nobody is in two. The steps with each guest are those of pair.js:
//   host invite, guest yes or no, host offer, guest answer, then the direct connection between these two opens.
// Whoever cannot be reached directly is left alone for a while, longer every time: it may have been only a lost message. The page starts the game, with four people or earlier.
import { readCall } from './pair.js';

const LOOK = 8, AGAIN = 2, SHORT = 0.5, FRESH = 20; // seconds, as in pair.js
const LIMIT = { invite: 6, yes: 10, busy: 10, offer: 10, answer: 15, opening: 15 }; // seconds for each step, the last two are for the direct connection
const KNOWN = 200, TRIES = 3, QUICK = 5; // people kept in mind, how often somebody is asked in vain, seconds: a connection that ends sooner was taken back, not impossible

// me: the own key. look(found) tells everybody that I look and how many are with me, look(-1) that I do not. call(to, message) tells one.
// describe(key, offer) gives a promise of an offer or answer, agree(key, game, answer) opens the connection, drop(key) closes it.
// changed(why) when the group changed, why is 'unreachable' if no direct connection came about.
export function createGroup({ me, size = 4, look, call, describe, agree, drop, changed, newGame, now = 0, random = Math.random }) {
  const others = new Map(), silent = new Map(), failed = new Map(); // who looks: since when, with how many, free or not. Who did not answer how often. Who could not be reached: how often, and until when that counts
  const guests = new Map(); // of my group: key, step, number of the game
  let host = null; // of the group I am in, if it is not mine
  let time = now, next = 0, over = false;

  const found = () => [...guests.values()].filter(g => g.step === 'in').length;
  const blocked = key => failed.get(key)?.until > time;
  const stronger = (n, key) => n > found() || (n === found() && key < me); // the group of this host goes on, not mine
  function announce() { if (!host && !over) { next = time + LOOK; look(found()); } }
  function go(one, step, message) {
    Object.assign(one, { step, since: time, last: message ? { ...message, game: one.game } : null });
    if (message) { one.said = time; call(one.key, one.last); }
  }
  function invite() {
    if (over || host) return;
    const free = [...others].filter(([key, o]) => o.free && time - o.at < FRESH && !guests.has(key) && !blocked(key) && !(silent.get(key) >= TRIES) && !stronger(o.found, key)).map(([key]) => key);
    while (free.length && guests.size < size) { // one more than fits, so a guest who cannot be reached does not hold up the others
      const [key] = free.splice(Math.floor(random() * free.length), 1), guest = { key, game: newGame() };
      guests.set(key, guest);
      go(guest, 'invite', { type: 'invite', found: found() });
    }
  }
  function lose(key, why) { // a guest is gone, or the host
    const was = guests.get(key) ?? host;
    if (why === 'unreachable') { const n = (failed.get(key)?.n ?? 0) + 1; failed.set(key, { n, until: time + 20 * 3 ** (n - 1) }); }
    if (host?.key === key) host = null; else guests.delete(key);
    drop(key);
    if (over) return;
    if (['in', 'opening', 'answer'].includes(was.step)) changed(why);
    announce(); invite();
  }
  function giveUp(one) { // it did not answer in time. That counts, but it may be asked again after its next look
    const direct = ['opening', 'answer'].includes(one.step);
    others.delete(one.key); silent.set(one.key, (silent.get(one.key) ?? 0) + 1);
    call(one.key, { type: 'no', game: one.game });
    lose(one.key, direct ? 'unreachable' : '');
  }
  function dissolve() { for (const { key, game } of guests.values()) { call(key, { type: 'no', game }); drop(key); } guests.clear(); }
  const mine = one => !over && (host === one || guests.get(one.key) === one); // still the same after waiting
  async function prepare(one, type, offer) {
    go(one, 'busy');
    const sdp = await describe(one.key, offer).catch(() => null);
    if (!mine(one) || one.step !== 'busy') return;
    if (!readCall({ type, game: one.game, sdp })) return giveUp(one);
    go(one, type, { type, sdp });
    if (type === 'answer') agree(one.key, one.game);
  }

  announce();
  return {
    get found() { return found(); }, // how many are connected with me, if I am the host
    get host() { return host?.key ?? ''; }, // whose group I am in, if not my own
    get guests() { return [...guests.values()].filter(g => g.step === 'in').map(g => g.key); },
    looks(key, on, n = 0) {
      if (over || key === me) return;
      if (!on) return void others.delete(key); // not a no to my invitation: whoever says yes stops looking too
      const known = others.has(key);
      others.delete(key); others.set(key, { at: time, found: n, free: true });
      if (others.size > KNOWN) others.delete(others.keys().next().value);
      if (host) return;
      if (stronger(n, key)) { if (!known) next = Math.min(next, time + SHORT); } // it is the one who invites, but may not have heard of me yet
      else invite();
    },
    heard(from, message) {
      const m = readCall(message), guest = guests.get(from);
      if (!m || from === me) return;
      const no = () => call(from, { type: 'no', game: m.game });
      if (m.type === 'invite') {
        if (host?.key === from && host.game === m.game) return; // repeated, the answer is on its way
        if (over || host || blocked(from) || !stronger(m.found, from)) {
          no();
          if (!over && !host && !guest) { others.set(from, { at: time, found: m.found, free: true }); invite(); } // I am the one who invites
          return;
        }
        dissolve();
        look(-1);
        host = { key: from, game: m.game };
        go(host, 'yes', { type: 'yes' });
        return changed();
      }
      const one = host?.key === from ? host : guest;
      if (!one || one.game !== m.game || (over && m.type !== 'no')) { if (m.type !== 'no') no(); return; } // too late, so nobody waits for me
      if (m.type === 'no') { others.set(from, { at: time, found: 0, free: false }); lose(from); }
      else if (m.type === 'yes' && one.step === 'invite') prepare(one, 'offer');
      else if (m.type === 'offer' && one === host && one.step === 'yes') prepare(one, 'answer', m.sdp);
      else if (m.type === 'answer' && one.step === 'offer') { go(one, 'opening'); agree(from, m.game, m.sdp); }
    },
    opened(key) { // the direct connection stands
      const one = host?.key === key ? host : guests.get(key);
      if (!one || over) return drop(key);
      if (one !== host && found() === size - 1) { call(key, { type: 'no', game: one.game }); return lose(key); } // the last place is taken
      go(one, 'in');
      changed();
      announce(); invite();
    },
    closed(key) { // or is gone
      const one = host?.key === key ? host : guests.get(key);
      if (one) lose(key, one.step !== 'in' && time - one.since > QUICK ? 'unreachable' : '');
    },
    tick(seconds) {
      time = seconds;
      if (over) return;
      if (!host && time >= next) announce();
      for (const one of host ? [host] : [...guests.values()]) {
        if (time - one.since >= LIMIT[one.step]) giveUp(one); // no limit for somebody who is in
        else if (one.last && time - one.said >= AGAIN) { one.said = time; call(one.key, one.last); }
      }
      invite();
    },
    start() { // the game begins with those who are in, all others are free again
      over = true;
      for (const { key, game, step } of guests.values()) if (step !== 'in') { call(key, { type: 'no', game }); drop(key); guests.delete(key); }
      look(-1);
    },
    stop() { // the visitor does not want to look any more
      const { key, game } = host ?? {};
      if (host) { call(key, { type: 'no', game }); drop(key); host = null; }
      dissolve();
      if (!over) look(-1);
      over = true;
    },
  };
}

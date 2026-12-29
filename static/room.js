// The waiting room for a game of four. No network, clock or page in here, so the tests can play every race.
// Everybody in it says now and then since when they have been waiting. So all pages have the same list, sorted by that time, and a place in it depends on
// nobody else and on no connection. Whoever is silent for a while (a phone in the pocket) has the old place again after the next sign of life.
// The first one in the list deals the seats as soon as four are there, or when somebody wants to begin with fewer:
//   first    seat        to the next three, with the number of the game and a key for messages to all of them. Repeated until there is an answer
//   others   here, no    here: I am ready, with the side I want. No: I got a seat from somebody else already
//   first    off         not enough answers, everybody is back in the list, at the same place
//   anybody  start       to the first one: begin with those who are here, the computer plays the empty sides
const LOOK = 6, SHORT = 0.5, FRESH = 25; // seconds between two signs of life, before answering a new one with an own one, and how long one counts
const AGAIN = 1, DEAL = 5, SEATED = 9, SILENT = 30; // seconds: before a message is repeated, to answer it, to wait for the start with a seat, and how long somebody who did not answer is left out
const SETTLE = 1, TURN = 6, KNOWN = 200; // seconds until the first one deals, and until the next one does it instead. People kept in mind
export const SEATS = 4;

const isHex = (v, n) => typeof v === 'string' && v.length === n && /^[0-9a-f]*$/.test(v);
export function readSeat(m) { // null if anything about it is wrong
  if (!m || !isHex(m.game, 16)) return null;
  if (m.type === 'seat') return isHex(m.key, 64) ? { type: m.type, game: m.game, key: m.key } : null;
  if (m.type === 'here') return { type: m.type, game: m.game, wish: [0, 1, 2, 3].includes(m.wish) ? m.wish : -1, sends: m.sends === true };
  return ['no', 'off', 'start'].includes(m.type) ? { type: m.type, game: m.game } : null;
}

// me: the own key, since: the beginning of the own waiting in seconds. look(since) tells everybody that I wait, look(0) that I do not. call(to, message) tells one.
// ready() gives { wish, sends } for the answer. seated({ host, game, key }) is called with a seat, back() when nothing came of it.
// begin({ game, key, guests: [{ key, wish, sends }] }) is called for the first one, who is the host then.
export function createRoom({ me, since, look, call, ready, seated, back, begin, newGame, newKey, now = 0, random = Math.random }) {
  const others = new Map(), silent = new Map(); // since when they wait and when that was heard, and until when somebody is left out
  let time = now, step = 'wait', next = 0, full = 0, pressed = false; // step: wait, deal, seated or over. next: when to say again that I wait. full: since when four are here
  let game = '', key = '', host = '', from = 0, said = 0, asked = new Map(); // of the seats that are dealt right now. asked: what each one answered

  const before = (a, b) => a.since - b.since || (a.key < b.key ? -1 : 1);
  const people = () => [{ key: me, since }, ...[...others].filter(([k, o]) => time - o.at < FRESH && !(silent.get(k) > time)).map(([k, o]) => ({ key: k, since: o.since }))].sort(before);
  function announce() { next = time + LOOK; look(since); }
  function wait() { step = 'wait'; full = time; pressed = false; asked = new Map(); announce(); }
  function ask() { // as many as are missing, in the order of the list
    const missing = SEATS - 1 - [...asked.values()].filter(a => a !== 'no').length;
    for (const { key: to } of people().filter(p => p.key !== me && !asked.has(p.key)).slice(0, missing)) { asked.set(to, ''); call(to, { type: 'seat', game, key }); }
  }
  function deal() {
    step = 'deal'; game = newGame(); key = newKey(); from = said = time; asked = new Map();
    ask(); settle();
  }
  function settle() { // does the game begin?
    const here = [...asked].filter(([, a]) => a && a !== 'no'), open = [...asked.values()].includes('');
    if (here.length < SEATS - 1 && open && time - from < DEAL) return;
    for (const [to, a] of asked) if (!a) { asked.set(to, 'no'); silent.set(to, time + SILENT); call(to, { type: 'off', game }); } // it did not answer
    if (here.length === SEATS - 1 || pressed) {
      step = 'over'; look(0);
      return begin({ game, key, guests: here.map(([k, a]) => ({ key: k, ...a })) });
    }
    if (people().some(p => p.key !== me && !asked.has(p.key))) { from = said = time; return ask(); } // the next ones in the list
    for (const [to] of here) call(to, { type: 'off', game });
    wait();
  }
  function sit(m, to) { step = 'seated'; host = to; game = m.game; from = time; call(to, { type: 'here', game, ...ready() }); seated({ host, game, key: m.key }); }

  announce();
  return {
    get step() { return step; },
    get people() { return people().length; }, // with me
    get place() { return people().findIndex(p => p.key === me) + 1; },
    looks(who, on, start) { // start: since when, a page from before this room does not say it
      if (who === me) return;
      if (!on) return void others.delete(who);
      const known = others.has(who), begun = Number.isInteger(start) ? start : others.get(who)?.since ?? Infinity;
      others.delete(who); silent.delete(who);
      if (begun === Infinity) return;
      others.set(who, { since: begun, at: time });
      if (others.size > KNOWN) others.delete(others.keys().next().value);
      if (!known) next = Math.min(next, time + SHORT * (1 + random())); // it may not have heard of me yet
    },
    heard(who, message) {
      const m = readSeat(message);
      if (!m || who === me) return;
      const no = () => call(who, { type: 'no', game: m.game }), theirs = { key: who, since: others.get(who)?.since ?? Infinity };
      if (m.type === 'seat') {
        if (step === 'over') return who === host && m.game === game ? undefined : no();
        if (step === 'seated') return who === host && m.game === game ? call(who, { type: 'here', game, ...ready() }) : no(); // repeated, so my answer got lost
        if (step === 'deal') { // two deal at the same time: the one who has waited longer goes on
          if (before({ key: me, since }, theirs) < 0) return no();
          for (const [to] of asked) if (to !== who) call(to, { type: 'off', game });
        }
        return sit(m, who);
      }
      if (m.type === 'start') { if (step === 'wait') { pressed = true; deal(); } return; }
      if (m.type === 'off') { if (step === 'seated' && who === host && m.game === game) { back(); wait(); } return; }
      if (step !== 'deal' || m.game !== game || !asked.has(who)) { if (m.type === 'here' && !(step === 'over' && m.game === game && asked.get(who))) call(who, { type: 'off', game: m.game }); return; } // too late
      if (m.type === 'here') { asked.set(who, { wish: m.wish, sends: m.sends }); return settle(); }
      asked.set(who, 'no'); ask(); settle();
    },
    tick(seconds) {
      time = seconds;
      if (step === 'over') return;
      if (time >= next) announce();
      const place = this.place, enough = people().length >= SEATS;
      if (!enough) full = time;
      if (step === 'wait') {
        if (enough && place <= SEATS && time - full > SETTLE + (place - 1) * TURN) deal(); // the second one if the first one does not do it, and so on
        else if (pressed && time - said >= AGAIN) { // somebody wants to begin, here
          if (place === 1) return deal();
          const [first] = people();
          if (time - from > DEAL) { silent.set(first.key, time + SILENT); from = time; } // no answer: then the next one is asked
          said = time; call(first.key, { type: 'start', game: '0'.repeat(16) });
        }
      } else if (step === 'deal') {
        if (time - said >= AGAIN) { said = time; for (const [to, a] of asked) if (!a) call(to, { type: 'seat', game, key }); }
        settle();
      } else if (time - from > SEATED) { back(); wait(); }
    },
    start() { if (step === 'wait') { pressed = true; from = time; said = -AGAIN; } }, // this visitor does not want to wait any longer
    playing() { step = 'over'; look(0); }, // the host has begun
    stop() { // this visitor leaves
      if (step === 'deal') for (const [to] of asked) call(to, { type: 'off', game });
      if (step === 'seated') call(host, { type: 'no', game });
      if (step !== 'over') look(0);
      step = 'over';
    },
  };
}

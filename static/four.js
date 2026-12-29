// A game of Pong for four: room.js keeps the waiting list and deals the seats, the first one is the host. The host calculates the game, tells every guest a side
// and passes the game on, the guests only send their paddles. It begins at once over the public servers (relayed.js). Meanwhile each guest and the host try a direct
// connection (peer.js), and where it works the game uses it, because it is quicker. If it breaks, the servers take over again.
// The computer plays every side without a person, also while somebody has hidden the page, is silent or has left.
import { createRoom, SEATS } from './room.js';
import { createPeer, readFast } from './peer.js';
import { createRelayed } from './relayed.js';
import { readCall } from './pair.js';
import { seconds } from './online.js';

const SERVERS = 20, SEARCH = 900, OFFER = 3, LOST = 8, AWAY = 60, STUCK = 2, AGAIN = 10, EVERY = 0.12, KEEP = 60;
// seconds: to reach a public server, to wait alone, until the button for a start with the computer appears (so the list is there), silence until the computer takes over, the same with a hidden page,
// silence of a direct connection until the servers take over, to wait for all to play again, between two messages over the servers, and how long the place is kept for somebody who left
export const SIDES = ['front', 'right side', 'back', 'left side'], COLOURS = ['orange', 'pink', 'blue', 'green'];
const clock = () => performance.now() / 1000;
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
const waited = { // since when and with which key, also after a new start of the page
  get() { try { const w = JSON.parse(sessionStorage.getItem('waiting')); return w && seconds() - w.at < KEEP ? w : {}; } catch { return {}; } },
  keep(place) { sessionStorage.setItem('waiting', JSON.stringify({ ...place, at: seconds() })); },
  forget() { sessionStorage.removeItem('waiting'); },
};

// Who sits where: everybody gets the wish, the first one if two want the same. The others get what is left, the side opposite the first one first.
export function seatsFor(wishes) { // a list of sides from 0 to 3, or -1
  const seats = wishes.map((side, i) => (side >= 0 && wishes.indexOf(side) === i ? side : -1)), first = Math.max(0, seats.find(s => s >= 0) ?? 0), order = [0, 2, 1, 3].map(n => (first + n) % 4);
  return seats.map((side, i) => { if (side >= 0) return side; const free = order.find(s => !seats.includes(s)); seats[i] = free; return free; });
}

// begin(message) starts the preset with this message, finish(text) ends everything, update() is called when a text may have changed. wish() is the side the visitor wants, or -1
export function createFour({ board, engine, sending, wish, begin, finish, update }) {
  const link = board.join(), lines = new Map(); // key of the other one: { key, side, relay, peer, direct, quick, heard, away, gone }
  let meeting = null, room = null, since = clock(), playing = false, stopped = false, game = '';
  let host = true, side = 0, hostSide = 0, over = 0, again = null, ready = new Set(), pressed = false, last = 0, kept = 0, place = null; // last: when the game went out over the servers. place: in the waiting room, see waited
  let holder = -1, asking = null; // holder: the side that sends the game to the box, or -1

  const here = () => [...lines.values()].filter(l => !l.gone), tellAll = message => { for (const { relay } of lines.values()) relay.say(message); };
  function meet() {
    room = { tick() {}, stop() {}, people: 1, place: 1, step: 'wait' }; // until the key is ready
    const { since: start = seconds(), secret } = waited.get();
    link.meet({ four: true, secret, looks: (key, on, start) => room.looks?.(key, on, start), heard }).then(m => {
      if (stopped) return m.leave();
      meeting = m; place = { since: start, secret: m.secret };
      room = createRoom({
        ...m, since: start, now: clock(), newGame: () => hex(8), newKey: () => hex(32),
        look: when => { m.look(when); if (when) waited.keep(place); },
        ready: () => ({ wish: wish(), sends: sending() }),
        seated: seat => { ({ game } = seat); meeting.play(seat.host, seat.key); connect(seat.host); update(); },
        back: () => { drop(); pressed = false; update(); },
        begin: start_,
      });
    });
  }
  function connect(key) {
    const line = { key, side: -1, peer: null, direct: false, quick: 0, heard: clock(), away: false, gone: false };
    lines.set(key, line);
    line.relay = createRelayed({ game, sending, pass: (m, sure) => meeting.pass(m, sure, key), opened() {}, fast: text => receive(line, text), said: m => lines.get(key) === line && listen(line, m), closed() {} });
    return line;
  }
  function drop(line) { // one of them, or all
    for (const l of line ? [line] : [...lines.values()]) { l.relay.close(); l.peer?.close(); lines.delete(l.key); }
  }
  function heard(key, message, all) {
    const line = lines.get(key);
    if (message.via) return line?.relay.receive(message);
    if (message.all) return void (all && !host && playing && line && message.all === game && receive(line, forMe(message.f)));
    if (['offer', 'answer'].includes(message.type)) return void (line && playing && direct(line, readCall(message)));
    room?.heard?.(key, message);
  }
  function forMe(text) { // the host tells all guests at once when it heard from each of them
    try { const m = JSON.parse(text); return JSON.stringify({ ...m, echo: m.echoes[side], echoes: undefined }); } catch { return ''; }
  }

  // The direct connection to one of them. Nothing depends on it.
  async function direct(line, call) {
    if (call ? call.game !== game || (call.type === 'offer') === host : !host) return;
    if (call?.type === 'answer') return line.peer?.agree(game, call.sdp);
    line.peer?.close();
    const peer = line.peer = createPeer({
      sending, opened: () => { line.direct = true; line.quick = clock(); },
      fast: text => { if (line.peer !== peer) return; line.quick = clock(); line.direct = true; receive(line, text); },
      said() {}, closed: () => { if (line.peer === peer) line.direct = false; },
    });
    const sdp = await peer.describe(call?.sdp).catch(() => null);
    if (!sdp || line.peer !== peer || !lines.has(line.key)) return;
    meeting.call(line.key, { type: call ? 'answer' : 'offer', game, sdp });
    if (call) peer.agree(game);
  }

  function start_({ game: number, key, guests }) { // I am the host. Whoever has answered is a guest
    const seats = seatsFor([wish(), ...guests.map(g => g.wish)]);
    drop();
    game = number; host = true; side = hostSide = seats[0];
    meeting.play(guests.map(g => g.key), key);
    guests.forEach((g, i) => { connect(g.key).side = seats[i + 1]; });
    holder = sending() ? side : seats[guests.findIndex(g => g.sends) + 1 || 9] ?? -1;
    for (const line of lines.values()) { line.relay.say({ go: line.side, host: side, holder }); direct(line); }
    play({ role: 'host', side, four: true, by: SIDES.map((_, at) => (at === side ? 'here' : seats.includes(at) ? 'far' : 'computer')) });
  }
  function play(message) {
    playing = true; over = 0; pressed = false; ready.clear(); again = null;
    waited.forget();
    begin(message);
    if (holder === side) sending() ? engine({ cube: true }) : release(); // stopped just now
    hidden();
    update();
  }
  function receive(line, text) {
    const m = readFast(text, !host, true);
    if (!m || !playing || lines.get(line.key) !== line) return;
    back(line);
    if (!host) follow(m);
    engine({ ...m, from: host ? line.side : hostSide });
  }
  function back(line) { // a sign of life, perhaps after a long time
    line.heard = clock();
    if (!line.gone) return;
    line.gone = false;
    if (host) engine({ seat: line.side, by: 'far' });
    update();
  }
  function listen(line, m) {
    if (m.bye) return left(line, true);
    back(line);
    if (!playing) {
      if (m.go === undefined || room.step !== 'seated') return;
      host = false; ({ go: side, host: hostSide, holder } = m);
      room.playing();
      return play({ role: 'guest', side, four: true });
    }
    if (host) {
      if (m.box === 'want') { if (holder < 0) holder = line.side; tellAll({ holder }); }
      if (m.box === 'done' && holder === line.side) { holder = -1; tellAll({ holder }); }
      if (m.again && over) wants(line.side);
      if (m.away !== undefined) line.away = m.away;
    } else if (m.holder !== undefined) {
      holder = m.holder;
      if (asking) asking(holder === side);
      else if (holder === side && !sending()) line.relay.say({ box: 'done' }); // came too late
    }
    update();
  }
  function left(line, forGood) { // somebody said goodbye, or is silent and may come back
    if (forGood) drop(line); else line.gone = true;
    if (!playing) return;
    if (!host) return finish(document.hidden ? 'The game ended while this page was hidden.' : 'The player who calculated the game has left, so it is over.');
    engine({ seat: line.side, by: 'computer' });
    if (holder === line.side) { holder = -1; tellAll({ holder }); }
    ready.delete(line.side);
    update();
  }
  function follow({ phase }) { // what the page needs to know of the game
    if (phase === 'over' === over > 0) return;
    over = over ? 0 : clock(); pressed = false; ready.clear(); again = null;
    update();
  }
  function wants(at) { ready.add(at); again ??= clock(); }
  function hidden() { // the computer plays for somebody who cannot see the game
    if (!playing) return;
    if (!document.hidden) for (const line of lines.values()) line.heard = clock(); // nothing could arrive while a phone was asleep
    if (host) engine({ seat: side, by: document.hidden ? 'computer' : 'here' }); else tellAll({ away: document.hidden });
  }
  function release() {
    if (!playing || holder !== side) return;
    if (host) { holder = -1; tellAll({ holder }); } else tellAll({ box: 'done' });
    update();
  }

  return {
    hidden, release,
    forget: () => waited.forget(), // the visitor leaves the waiting room, so the place is free
    get playing() { return playing; },
    get over() { return over > 0; },
    get alone() { return !lines.size; },
    get side() { return side; },
    get offer() { return !playing && !pressed && room?.step === 'wait' && clock() - since > OFFER; }, // may start with fewer people
    get empty() { return Math.max(1, SEATS - (room?.people ?? 1)); }, // places that the computer would fill
    get pressed() { return pressed; },
    get blocked() { return playing && holder >= 0 && holder !== side; },
    get silent() { return playing && holder !== side; },
    now() { pressed = true; room?.start?.(); update(); }, // begin with those who are there
    again() { pressed = true; if (host) wants(side); else tellAll({ again: true }); update(); },
    wish() {}, // is told with the answer to a seat
    sends() {},
    text() {
      if (!playing) {
        if (!room) return clock() - since > SERVERS ? ['None of the public servers can be reached right now', 'They are asked again and again. Until then you can play against the computer.'] : ['Connecting to the public servers', ''];
        const { people, place, step } = room, gone = Math.floor(clock() - since);
        if (step !== 'wait' || pressed) return ['The seats are dealt', 'The game begins in a moment.'];
        return [`${Math.min(people, SEATS)} of ${SEATS} are here${place > 1 ? `, you are number ${place}` : people > 1 ? ', you are the first' : ''}, ${gone} s`,
          `${place > SEATS ? 'The first four play now, then it is your turn. ' : ''}Your place is yours: it counts who came first, also if your connection breaks for a moment or you look at another page. You need not wait for four: AI can fill the empty places.`];
      }
      const people = here().length, slow = here().some(l => !l.direct), way = slow ? ' The game goes over the public servers, so the balls may jump a little.' : '';
      const with_ = host ? `${people ? `${people === 1 ? '1 other person plays' : `${people} other people play`}${people < 3 ? ', the computer plays the rest' : ''}.` : 'You play against the computer on three sides.'}` : 'If the player who calculates the game leaves, it is over.';
      return [over ? (pressed ? 'Waiting for the others to play again' : 'The game is over') : `You are ${COLOURS[side]}, at the ${SIDES[side]} of the box`,
        `${over ? '' : `At the real box, stand where the ${COLOURS[side]} paddle is. `}${holder === side ? 'The others see that you are sending.' : holder >= 0 ? 'You can take over sending when the other player stops.' : with_}${way}`];
    },
    claim() { // true once this page may send
      if (!playing || holder === side) return true;
      if (holder >= 0) return false;
      if (host) { holder = side; tellAll({ holder }); update(); return true; }
      return new Promise(done => {
        const late = setTimeout(() => asking(false), 3000);
        asking = yes => { clearTimeout(late); asking = null; done(yes); update(); };
        tellAll({ box: 'want' });
      });
    },
    tell(data) { // every frame of the running game
      if (!playing || host !== Boolean(data.echoes)) return; // the last words of the game before this one
      if (!host) {
        if (!document.hidden) for (const line of lines.values()) if (line.direct) line.peer.fast(data); else line.relay.fast(data);
        return;
      }
      follow(data);
      const far = [];
      for (const line of lines.values()) if (line.direct) line.peer.fast({ ...data, echoes: undefined, echo: data.echoes[line.side] }); else if (!line.gone) far.push(line.key);
      if (far.length && clock() - last >= EVERY) { last = clock(); meeting.pass({ all: game, f: JSON.stringify(data) }, false, far); } // one message for all of them
    },
    tick() {
      const now = clock();
      if (!playing) {
        if (board.link !== link) return finish('Stopped, because the connection to the public servers was switched off.');
        if (!room) { if (link.state === 'ready') { since = now; meet(); } }
        else if (now - since > SEARCH && room.people < 2) return finish('Nobody came in 15 minutes.');
        if (place && now - kept > 2) { kept = now; waited.keep(place); }
        return room?.tick(now);
      }
      if (board.link !== link) return finish('Stopped, because the connection to the public servers was switched off.');
      for (const line of [...lines.values()]) {
        if (line.direct && now - line.quick > STUCK) line.direct = false;
        if (!line.gone && now - line.heard > (line.away ? AWAY : LOST)) { left(line); if (!host) return; }
      }
      if (host && over && again && (ready.size > here().length || now - again > AGAIN)) { again = null; engine({ again: true }); } // everybody wants to, or the first one has waited long enough
    },
    stop() {
      stopped = true; asking?.(false);
      room?.stop?.(); if (playing) tellAll({ bye: true });
      const old = [...lines.values()], m = meeting;
      setTimeout(() => { for (const l of old) { l.relay.close(); l.peer?.close(); } }, 200);
      m?.leave();
    },
  };
}

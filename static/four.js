// A game of Pong for four: group.js gathers the people, one of them is the host and has a direct connection to each guest.
// The host calculates the game, tells every guest a side and passes the game on, the guests only send their paddles.
// The computer plays every side without a person, also while somebody has hidden the page, is silent or has left.
import { createGroup } from './group.js';
import { createPeer, readFast } from './peer.js';

const SERVERS = 20, SEARCH = 900, OFFER = 20, LOST = 5, AWAY = 60, AGAIN = 10;
// seconds: to reach a public server, to look for people, until a start with fewer is offered, silence until somebody counts as gone, the same with a hidden page, to wait for all to play again
export const SIDES = ['front', 'right side', 'back', 'left side'], COLOURS = ['orange', 'pink', 'blue', 'green'];
const clock = () => performance.now() / 1000;
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

// Who sits where: everybody gets the wish, the first one if two want the same. The others get what is left, the side opposite the first one first.
export function seatsFor(wishes) { // a list of sides from 0 to 3, or -1
  const seats = wishes.map((side, i) => (side >= 0 && wishes.indexOf(side) === i ? side : -1)), first = Math.max(0, seats.find(s => s >= 0) ?? 0), order = [0, 2, 1, 3].map(n => (first + n) % 4);
  return seats.map((side, i) => { if (side >= 0) return side; const free = order.find(s => !seats.includes(s)); seats[i] = free; return free; });
}

// begin(message) starts the preset with this message, finish(text) ends everything, update() is called when a text may have changed. wish() is the side the visitor wants, or -1
export function createFour({ board, engine, sending, wish, begin, finish, update }) {
  const link = board.join(), lines = new Map(); // key of the other one: { peer, side, wish, sends, heard }
  let meeting = null, group = null, since = clock(), known = 1, missed = 0, playing = false, stopped = false; // known: people in the group with me, missed: how many could not be reached
  let host = true, side = 0, hostSide = 0, over = 0, again = null, ready = new Set(), pressed = false;
  let holder = -1, asking = null; // holder: the side that sends the game to the box, or -1

  const tellAll = message => { for (const { peer } of lines.values()) peer.say(message); };
  function meet() {
    group = { tick() {}, stop() {}, host: '', found: 0 }; // until the key is ready
    link.meet({ four: true, looks: (key, on, n) => group.looks?.(key, on, n), heard: (key, message) => group.heard?.(key, message) }).then(m => {
      if (stopped) return m.leave();
      meeting = m;
      group = createGroup({ ...m, now: clock(), newGame: () => hex(8), describe, agree: (key, game, answer) => lines.get(key)?.peer.agree(game, answer), drop, changed });
    });
  }
  function describe(key, offer) {
    drop(key);
    const line = { wish: -1, sends: false, heard: clock() }, mine = () => lines.get(key) === line && !stopped;
    line.peer = createPeer({
      sending,
      opened: (_, sends) => { if (!mine()) return; line.sends = sends; group.opened(key); if (mine() && group.host === key) line.peer.say({ wish: wish() }); },
      fast: text => mine() && playing && receive(line, text),
      said: m => mine() && listen(key, line, m),
      closed: () => mine() && gone(key),
    });
    lines.set(key, line);
    return line.peer.describe(offer);
  }
  function drop(key) {
    const line = lines.get(key);
    if (!line) return;
    lines.delete(key);
    line.peer.say({ bye: true });
    setTimeout(() => line.peer.close(), 200);
  }
  function changed(why) {
    if (why === 'unreachable') missed++;
    if (!group.host) { known = 1 + group.found; tellAll({ group: known }); if (known === 4) return start(); }
    else if (known < 2) known = 2;
    update();
  }

  function start() { // by the host, with everybody who is there
    if (playing || group?.host) return;
    const keys = group?.guests ?? [], seats = seatsFor([wish(), ...keys.map(key => lines.get(key).wish)]);
    group?.start?.(); meeting?.leave();
    side = hostSide = seats[0];
    keys.forEach((key, i) => { lines.get(key).side = seats[i + 1]; });
    for (const key of [...lines.keys()]) if (!keys.includes(key)) drop(key);
    holder = sending() ? side : [...lines.values()].find(l => l.sends)?.side ?? -1;
    for (const line of lines.values()) { line.heard = clock(); line.peer.say({ go: line.side, host: side, holder }); }
    play({ role: 'host', side, four: true, by: SIDES.map((_, at) => (at === side ? 'here' : seats.includes(at) ? 'far' : 'computer')) });
  }
  function play(message) {
    playing = true; over = 0; pressed = false; ready.clear(); again = null;
    begin(message);
    if (holder === side) sending() ? engine({ cube: true }) : release(); // stopped just now
    hidden();
    update();
  }
  function receive(line, text) {
    const m = readFast(text, !host, true);
    if (!m) return;
    line.heard = clock();
    if (!host) follow(m);
    engine({ ...m, from: host ? line.side : hostSide });
  }
  function listen(key, line, m) {
    if (m.bye) return gone(key);
    line.heard = clock();
    if (!playing && group.host === key) { // from the host of the group I am in
      if (m.group) known = m.group;
      if (m.go !== undefined) { host = false; ({ go: side, host: hostSide, holder } = m); group.start(); meeting.leave(); return play({ role: 'guest', side, four: true }); }
    } else if (!playing && !group.host) { // from a guest
      if (m.wish !== undefined) line.wish = m.wish;
      if (m.sends !== undefined) line.sends = m.sends;
      if (m.now) return start();
    } else if (playing && host) {
      if (m.box === 'want') { if (holder < 0) holder = line.side; tellAll({ holder }); }
      if (m.box === 'done' && holder === line.side) { holder = -1; tellAll({ holder }); }
      if (m.again && over) wants(line.side);
      if (m.away !== undefined) line.away = m.away;
    } else if (playing && m.holder !== undefined) {
      holder = m.holder;
      if (asking) asking(holder === side);
      else if (holder === side && !sending()) line.peer.say({ box: 'done' }); // came too late
    }
    update();
  }
  function gone(key) { // somebody is gone, for whatever reason
    const line = lines.get(key);
    if (!playing) { lines.delete(key); line.peer.close(); group.closed(key); return update(); }
    lines.delete(key); line.peer.close();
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
    if (host) engine({ seat: side, by: document.hidden ? 'computer' : 'here' }); else tellAll({ away: document.hidden });
  }
  function release() {
    if (!playing || holder !== side) return;
    if (host) { holder = -1; tellAll({ holder }); } else tellAll({ box: 'done' });
    update();
  }

  return {
    hidden, release, start,
    get playing() { return playing; },
    get over() { return over > 0; },
    get alone() { return !lines.size; },
    get side() { return side; },
    get offer() { return !playing && !pressed && clock() - since > OFFER; }, // may start with fewer people
    get pressed() { return pressed; },
    get blocked() { return playing && holder >= 0 && holder !== side; },
    get silent() { return playing && holder !== side; },
    now() { pressed = true; if (group?.host) lines.get(group.host)?.peer.say({ now: true }); else start(); update(); }, // begin with those who are there
    again() { pressed = true; if (host) wants(side); else tellAll({ again: true }); update(); },
    wish() { if (group?.host) lines.get(group.host)?.peer.say({ wish: wish() }); },
    sends(on) { if (!playing && group?.host) lines.get(group.host)?.peer.say({ sends: on }); },
    text() {
      const more = missed ? ' Somebody could not be reached directly, some networks do not allow that.' : '';
      if (!playing) return !group ? (clock() - since > SERVERS ? ['None of the public servers can be reached right now', 'You can start against the computer on three sides.'] : ['Connecting to the public servers', '']) : [`${known} of 4 found${known === 4 ? '' : `, looking for ${Math.floor(clock() - since)} s`}`,
        `${known > 1 ? 'You are connected already.' : 'Keep this page in front.'} The computer can play the sides that stay empty.${more}`];
      const people = lines.size, with_ = host ? `${people ? `${people === 1 ? '1 other person plays' : `${people} other people play`}${people < 3 ? ', the computer plays the rest' : ''}.` : 'You play against the computer on three sides.'}` : 'If the player who calculates the game leaves, it is over.';
      return [over ? (pressed ? 'Waiting for the others to play again' : 'The game is over') : `You are ${COLOURS[side]}, at the ${SIDES[side]} of the box`,
        `${over ? '' : `At the real box, stand where the ${COLOURS[side]} paddle is. `}${holder === side ? 'The others see that you are sending.' : holder >= 0 ? 'You can take over sending when the other player stops.' : with_}`];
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
      if (host) { follow(data); for (const { peer, side } of lines.values()) peer.fast({ ...data, echoes: undefined, echo: data.echoes[side] }); }
      else if (!document.hidden) for (const { peer } of lines.values()) peer.fast(data);
    },
    tick() {
      const now = clock();
      if (!playing) {
        if (board.link !== link) return finish('Stopped, because the connection to the public servers was switched off.');
        if (!group) { if (link.state === 'ready') { since = now; meet(); } }
        else if (now - since > SEARCH && known < 2) return finish('Nobody came in 15 minutes.');
        return group?.tick(now);
      }
      for (const [key, line] of lines) if (now - line.heard > (line.away ? AWAY : LOST)) { gone(key); if (!host) return; }
      if (host && over && again && (ready.size > lines.size || now - again > AGAIN)) { again = null; engine({ again: true }); } // everybody wants to, or the first one has waited long enough
    },
    stop() {
      stopped = true; asking?.(false);
      group?.stop?.(); meeting?.leave();
      for (const key of [...lines.keys()]) drop(key);
    },
  };
}

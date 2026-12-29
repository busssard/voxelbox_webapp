// Pong against someone else, somewhere else or on this device: the bar below the picture. pair.js finds the opponent, peer.js is the direct connection,
// relayed.js the way over the public servers where no direct one is possible, the game itself is the preset in patterns.js. Nobody is looked for and no direct connection is opened before the visitor presses the button.
import { createPairing } from './pair.js';
import { createPeer, goesOn, readFast } from './peer.js';
import { createRelayed } from './relayed.js';
import { createFour } from './four.js';

const SERVERS = 20, DIRECT = 5, OPENING = 15, QUIET = 1, SILENT = 2.5, LOST = 5, AWAY = 20, SEARCH = 900, SHOWN = 5;
// seconds: to reach a public server, to open the direct connection until the public servers take over, to open any connection, silence until the game stands still, until the servers take over and until it ends, how long the game waits
// for a hidden page, how long to look for someone, how long the end stays in the picture after someone left
const HOME = { yaw: 0.1, pitch: 0.22, dist: 42 }; // behind the own paddle, a little from above
const VIEWS = { host: HOME, guest: { ...HOME, yaw: HOME.yaw + Math.PI } };
const HALVES = [VIEWS.host, VIEWS.guest].map(v => ({ ...v, wide: 1 })); // each has only half of the picture, so the towers beside the box may be cut off
const BEFORE = 'The computers connect directly if they can, so the people you play with can learn your IP address. The public servers that bring you together see it too.';

const FINGERS = matchMedia('(pointer: coarse)');
const HOW = ['Orange plays with W A S D, blue with the arrow keys. Dragging with the mouse on a half works too.', 'Each player drags a finger on the own half. In portrait format you sit opposite each other, with the device in between.'];

const clock = () => performance.now() / 1000;
const people = (n, one, many) => (n === 1 ? `1 person ${one}` : `${n} people ${many}`);
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

// engine(data) sends to the running game, restart() starts the preset again, sending() tells whether this page sends to the box, changed() is called when it may or may not
export function createPong($, { board, engine, restart, changed, sending, view, input, store }) {
  let active = false, stage = 'idle'; // idle, looking, opening, playing, local: two players on this device, or four: four players, looking or playing
  let four = null; // the game of four, see four.js
  let link = null, meeting = null, pairing = null, peer = null, partner = '', number = '', relayed = false, met = false, host = false, search = 0; // search: a number, so that late answers of an older search count for nothing. number: of the game. relayed: it goes over the public servers. met: both have seen the game
  let since = 0, heard = 0, hold = null, otherAway = 0, over = 0, again = [false, false], ended = 0, news = ''; // over, ended: when the game was won, and when the opponent was gone, or 0
  let spots = [], wishes = []; // two players here: where the paddles are, and where their fingers want them, from 0 to 1
  let holder = '', asking = null, told = '', hint = '', ticker = null; // holder: who sends this game to the box, host, guest or nobody. hint: why the search goes on

  const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; $(id).hidden = !text; };
  const own = () => (host ? 'host' : 'guest');
  const blocked = () => (stage === 'four' && four.blocked ? 'Another player is sending this game to the box' : active && stage === 'playing' && holder && holder !== own() ? 'Your opponent is sending this game to the box' : ''); // why this page may not start to send, or nothing
  const silent = () => active && (stage === 'playing' ? holder !== own() : stage === 'four' && four.silent); // nothing of this may reach the box, also if it is sending already

  function update() {
    const gone = Math.floor(clock() - since), others = board.link?.looking() ?? 0, fours = board.link?.lookingFour() ?? 0;
    $('duel').hidden = !active;
    $('duelGo').textContent = { looking: 'Stop looking', opening: 'Stop looking', playing: over ? 'Look for someone else' : 'Leave the game', local: 'Stop this game', four: four?.playing ? 'Leave the game' : 'Leave the waiting room' }[stage] ?? (news ? 'Look for an opponent again' : 'Look for an opponent');
    $('duelGo').classList.toggle('quiet', stage !== 'idle');
    $('duelAgain').hidden = !(stage === 'four' ? four.over && !four.pressed : over && (stage === 'local' || (stage === 'playing' && !again[0])));
    $('duelLocal').hidden = stage !== 'idle';
    const join = stage === 'looking' && !others && fours > 0; // nobody for two, but somebody for four: with the computer on the empty sides two are enough
    $('duelFour').hidden = stage !== 'idle' && !join;
    $('duelFour').textContent = join ? `Join the game of four, ${people(fours, 'is', 'are')} waiting` : 'Look for a game of four';
    $('duelNow').hidden = !(stage === 'four' && four.offer);
    if (stage === 'four') $('duelNow').textContent = four.empty === 1 ? 'Fill the last place with AI' : `Fill ${four.empty} places with AI`;
    $('duelSide').hidden = !(stage === 'four' && !four.playing);
    $('halves').hidden = $('front').hidden = false;
    $(stage === 'local' ? 'front' : 'halves').hidden = true;
    const [state, more] = stage === 'four' ? four.text() : [];
    put('duelStatus', state ?? (stage === 'idle' ? news || (others ? `${people(others, 'is', 'are')} waiting for an opponent right now` : fours ? `${people(fours, 'is', 'are')} waiting for a game of four right now` : 'Play against someone on another computer or phone')
      : stage === 'looking' ? (!pairing ? 'Connecting to the public servers' : pairing.step === 'look' ? `Looking for an opponent, ${gone} s` : 'Found someone, asking for a game')
        : stage === 'opening' ? (relayed ? 'Found an opponent, connecting over the public servers' : 'Found an opponent, connecting directly') : stage === 'local' ? 'Two players on this device'
          : otherAway ? `Your opponent has hidden the page. The game waits ${Math.max(0, Math.ceil(AWAY - (clock() - otherAway)))} s`
            : hold ? 'Waiting for your opponent' : over ? (again[0] ? 'Waiting for your opponent to play again' : again[1] ? 'Your opponent wants to play again' : 'The game is over')
              : 'Connected with your opponent'));
    put('duelNote', more ?? (stage === 'idle' ? BEFORE
      : stage === 'looking' ? `${hint}${others ? `${people(others, 'is', 'are')} looking too.` : 'Nobody else is looking right now.'} You can play against the computer until then, also on the box. If you open another page meanwhile, watch the title of this one.`
        : stage === 'opening' ? 'This takes a few seconds at most.' : stage === 'local' ? HOW[FINGERS.matches ? 1 : 0]
          : relayed && !holder ? 'A direct connection is not possible between you two, so the game goes over the public servers, sealed. The ball may jump a little. One of you can send this game to the box.'
            : !holder ? 'One of you can send this game to the box.' : holder === own() ? 'Your opponent sees that you are sending.' : 'You can take over sending when your opponent stops.'));
    if (told !== (told = blocked() + silent())) changed();
  }

  // looking
  function look(why = '') {
    stop();
    stage = 'looking'; since = clock(); news = ''; hint = why && why + ' ';
    link = board.join();
    awake();
    update();
  }
  async function meet() { // as soon as a server is there
    const mine = search;
    pairing = { step: 'look', tick() {}, stop() {} }; // until the key is ready
    const m = await link.meet({ looks: (key, on) => mine === search && pairing?.looks?.(key, on), heard: (key, message) => mine === search && (message?.via ? passed(key, message) : pairing?.heard?.(key, message)) });
    if (mine !== search) return m.leave();
    meeting = m;
    since = clock();
    pairing = createPairing({ ...m, now: clock(), newGame: () => hex(8), describe, found, gone });
  }
  function gone() { // the opponent took it back
    if (stage === 'opening') look('Your opponent has left, looking for the next one.');
  }
  function describe(offer) { // the own way to be reached; an attempt that came to nothing is closed
    const mine = search;
    peer?.close();
    const p = peer = createPeer({
      sending, opened: (...sends) => p === peer && mine === search && begin(...sends),
      fast: text => p === peer && stage === 'playing' && receive(text),
      said: m => p === peer && listen(m),
      closed: () => p === peer && ['playing', 'opening'].includes(stage) && detour(),
    });
    return p.describe(offer);
  }
  function found(result) {
    ({ host, partner, game: number } = result); stage = 'opening'; since = clock();
    peer.agree(number, result.sdp);
    update();
  }
  function detour() { // the direct connection does not come about, or broke: from here on over the public servers
    if (relayed || !meeting) return;
    relayed = true;
    peer?.close();
    meeting.play(partner);
    const p = peer = createRelayed({
      game: number, sending, pass: meeting.pass,
      opened: (...sends) => p === peer && stage === 'opening' && begin(...sends),
      fast: text => p === peer && stage === 'playing' && receive(text),
      said: m => p === peer && listen(m),
      closed: () => p === peer && look('Your opponent has left, looking for the next one.'),
    });
    update();
  }
  function passed(key, message) { // the other one came to this first
    if (key !== partner || message.via !== number || !['playing', 'opening'].includes(stage)) return;
    detour();
    peer.receive(message);
  }

  // playing
  function begin(mine, theirs) { // whether the two were sending a game against the computer to the box
    pairing = null; met = false; since = clock(); // the meeting goes on, for the detour
    stage = 'playing'; heard = clock(); hold = null; otherAway = 0; over = 0; again = [false, false]; ended = 0;
    holder = host ? goesOn(mine, theirs) : goesOn(theirs, mine);
    restart(); // with the original code, so that both play by the same rules
    engine({ role: own() });
    if (host) peer.say({ box: holder });
    if (holder === own()) sending() ? engine({ cube: true }) : release(); // stopped just now
    if (document.hidden) { peer.say({ away: true }); document.title = `Opponent found, ${TITLE}`; }
    view()?.lookFrom(VIEWS[own()]);
    $('view').parentElement.scrollIntoView({ block: 'start' });
    tick();
  }
  function receive(text) {
    const m = readFast(text, !host);
    if (!m) return;
    heard = clock();
    if (!host) follow(m);
    engine({ ...m, from: host ? 2 : 0 }); // the side of the other one
  }
  function follow(state) { // what the page needs to know of the game
    if (state.phase === 'over' === over > 0) return;
    over = over ? 0 : clock(); again = [false, false];
    update();
  }
  function listen(m) {
    if (stage !== 'playing') return m.bye && stage === 'opening' ? look('Your opponent has left, looking for the next one.') : undefined;
    heard = clock();
    if (m.bye) return finish(document.hidden ? 'The game ended while this page was hidden.' : 'Your opponent has left the game.');
    if ('away' in m) otherAway = m.away ? clock() : 0;
    if (m.again && over) { again[1] = true; replay(); }
    if ('box' in m) box(m.box);
    tick();
  }
  function replay() {
    if (!again[0] || !again[1]) return;
    again = [false, false];
    if (host) engine({ again: true }); // the guest sees it in the next message
  }

  // four players
  function gather() {
    stop();
    awake();
    news = ''; ended = 0; stage = 'four';
    four = createFour({ board, engine, sending, finish, update, wish: () => Number($('side').value), begin(message) {
      restart();
      engine(message);
      if (document.hidden) document.title = `The game begins, ${TITLE}`;
      view()?.lookFrom({ ...HOME, yaw: HOME.yaw + message.side * Math.PI / 2, clear: message.side % 2 === 1 });
      $('view').parentElement.scrollIntoView({ block: 'start' });
    } });
    update();
  }
  $('side').value = store.get('side', -1);
  $('side').onchange = () => { store.set('side', Number($('side').value)); four?.wish(); };

  // two players on this device, nothing goes over a network
  function together() {
    stop();
    stage = 'local'; news = ''; over = 0; ended = 0; spots = []; wishes = [];
    restart();
    engine({ role: 'both' });
    view()?.split(HALVES, drag);
    $('view').parentElement.scrollIntoView({ block: 'start' });
    update();
  }
  function drag(who, x, y) { // a finger comes down (without x and y) or moves on the half of this player
    if (x === undefined) { wishes[who] = { x: 0.5, y: 0.5, ...spots[who] }; return; }
    const wish = wishes[who], limit = v => Math.max(0, Math.min(1, v));
    wish.x = limit(wish.x + x); wish.y = limit(wish.y + y);
    input(who + 1, wish);
  }
  function seen({ phase, points, aims }) { // the game tells this with every frame
    spots = aims;
    const begun = phase !== 'count' || points.some(Boolean), end = own => (phase !== 'over' ? '' : own ? ', you won' : ', you lost');
    [0, 1].forEach(i => put(`half${i + 1}`, `${['Orange', 'Blue'][i]}${begun ? ` ${points[i]} to ${points[1 - i]}${end(points[i] > points[1 - i])}` : FINGERS.matches ? ', drag here' : [', W A S D', ', arrow keys'][i]}`));
    follow({ phase });
  }

  // Only one of the two may send. The host decides, so both can press at the same moment.
  function box(word) {
    if (host) {
      if (word === 'want') { holder ||= 'guest'; peer.say({ box: holder }); }
      if (word === 'done' && holder === 'guest') { holder = ''; peer.say({ box: '' }); }
    } else if (['host', 'guest', ''].includes(word)) {
      holder = word;
      if (asking) asking(word === 'guest');
      else if (word === 'guest' && !sending()) peer.say({ box: 'done' }); // came too late
    }
  }
  function claim() { // true once this page may send
    if (stage === 'four') return four.claim();
    if (!active || stage !== 'playing' || holder === own()) return true;
    if (blocked()) return false;
    if (host) { holder = 'host'; peer.say({ box: 'host' }); update(); return true; }
    return new Promise(done => {
      const late = setTimeout(() => asking(false), 3000);
      asking = yes => { clearTimeout(late); asking = null; done(yes); update(); };
      peer.say({ box: 'want' });
    });
  }
  function release() {
    if (stage === 'four') return four.release();
    if (stage !== 'playing' || holder !== own()) return;
    if (host) { holder = ''; peer.say({ box: '' }); } else peer.say({ box: 'done' });
    update();
  }

  // the end, for whatever reason
  function stop() {
    search++;
    pairing?.stop(); meeting?.leave();
    if (peer) { const old = peer; peer = null; old.say({ bye: true }); setTimeout(() => old.close(), 200); }
    asking?.(false);
    pairing = meeting = link = null; partner = number = holder = hint = ''; relayed = false; document.title = TITLE;
    ticker?.terminate(); ticker = null;
    if (stage === 'playing') { ended = clock(); engine({ hold: true }); }
    if (stage === 'local') { over = 0; view()?.split(null); }
    if (four) { if (four.playing) { ended = clock(); engine({ hold: true }); } four.stop(); four = null; }
    stage = 'idle';
  }
  function finish(text) { stop(); news = text; update(); }
  function practise() { // back to the computer, once the end has been seen
    ended = 0;
    if (active) { restart(); view()?.lookFrom(HOME); }
  }

  function awake() { // a browser lets the timers of a hidden page run only once per minute, but not those of a worker
    try { ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 250)'], { type: 'text/javascript' }))); ticker.onmessage = () => document.hidden && active && tick(); } catch { /* then it waits only in front */ }
  }
  function tick() {
    const now = clock(), waited = now - since;
    if (stage === 'four') { four.tick(); return update(); }
    if (stage === 'looking') {
      if (board.link !== link) return finish('Stopped, because the connection to the public servers was switched off.');
      if (!pairing) {
        if (link.state === 'ready') meet();
        else if (waited > SERVERS) return finish('None of the public servers can be reached right now. Try again later.');
      } else if (pairing.step === 'look' && waited > SEARCH) return finish('Nobody came in 15 minutes.');
      pairing?.tick(now);
    } else if (stage === 'opening') {
      if (waited > OPENING) return look('Somebody was there, but did not answer any more.');
      if (waited > DIRECT) detour();
    } else if (stage === 'playing') {
      if (relayed && board.link !== link) return finish('Stopped, because the connection to the public servers was switched off.');
      if (!relayed && now - heard > SILENT) { detour(); heard = now - QUIET; } // so it gets some more time
      if (now - heard > LOST) return finish('The connection to your opponent is gone.');
      if (otherAway && now - otherAway > AWAY) return met ? finish('Your opponent did not come back to the page.') : look('Your opponent did not come to the page, looking for the next one.');
      const wait = Boolean(document.hidden || otherAway || now - heard > QUIET);
      if (hold !== wait) engine({ hold: hold = wait });
      if (!wait && now - since > 3) met = true;
    } else if (ended && now - ended > SHOWN) practise();
    update();
  }
  const TITLE = document.title;
  setInterval(() => { if (active) tick(); }, 250);

  $('duelGo').onclick = () => {
    if (stage === 'idle' || (stage === 'playing' && over)) { look(); if (ended) practise(); }
    else if (stage === 'playing') finish('You have left the game.');
    else if (stage === 'four' && four.playing) finish('You have left the game.');
    else if (stage === 'local') { finish(''); practise(); } else { four?.forget(); finish(''); }
  };
  $('duelLocal').onclick = together;
  $('duelFour').onclick = gather;
  $('duelNow').onclick = () => four.now();
  $('duelAgain').onclick = () => { if (stage === 'four') return four.again(); if (stage === 'local') return engine({ again: true }); again[0] = true; peer.say({ again: true }); replay(); update(); };
  document.addEventListener('visibilitychange', () => {
    if (stage === 'four') { document.title = TITLE; four.hidden(); }
    if (stage !== 'playing') return;
    document.title = TITLE;
    peer.say({ away: document.hidden });
    tick();
  });
  window.addEventListener('pagehide', () => { if (active) finish(''); });

  return {
    get playing() { return stage === 'playing' || (stage === 'four' && four.playing && !four.alone); }, // against someone somewhere else
    get original() { return stage === 'playing' || stage === 'local' || (stage === 'four' && four.playing); }, // two people play, so the rules are the original ones
    get local() { return stage === 'local'; }, // two players on this device
    get blocked() { return blocked(); },
    get silent() { return silent(); },
    claim, release, update,
    sync(now) { // the preset was chosen or left
      if (active === now) return;
      active = now;
      if (!active) { stop(); news = ''; ended = 0; }
      view()?.lookFrom(active ? HOME : null);
      $('front').textContent = active ? 'My side' : 'Front view';
      update();
    },
    tell(data) { // every frame of the running game
      if (stage === 'local' && data.aims) seen(data);
      if (stage === 'four' && !data.aims) four.tell(data);
      if (stage !== 'playing' || data.aims || data.echoes || host !== Boolean(data.phase)) return; // or the last words of the game before this one
      if (host) follow(data);
      peer.fast(data);
    },
    sends(on) { if (active) engine({ cube: on }); if (stage === 'four') four.sends(on); },
  };
}

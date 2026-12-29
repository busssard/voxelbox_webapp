import { PATTERNS, TILES } from './patterns.js';
import { createView } from './view.js';
import { createBoard } from './board.js';
import { ownPlace } from './online.js';
import { watchQueue, used, FAIR } from './box.js';
import { codeWindow } from './editor.js';
import { EXAMPLES } from './examples.js';
import { JS_EXAMPLES, explain, lineOfMistake } from './javascript.js';
import { createPong } from './pong.js';
import { createCamera } from './camera.js';
import { createMic } from './mic.js';
import { createMotion } from './motion.js';
import { plain } from './words.js';
import { createSandbox } from './sandbox-bar.js';
import { createDraw } from './draw-bar.js';
import { createTouch } from './touch.js';

const $ = id => document.getElementById(id);
const FPS = 30;
// On GitHub Pages the page sends straight to the box (box.js). server.py on the visitor's own computer is the second way.
const PUBLIC = location.protocol === 'https:', SERVER = PUBLIC ? 'http://127.0.0.1:8020' : '';
const PACKET_MB = 24000 * 1.03 / 1e6; // a frame plus its network headers
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const settings = { pattern: 'sphere', speed: 1, brightness: 0.8, colour: '#33aaff', size: 1, spin: 6, look: 'solid', paint: 'file', reach: 0.6, faceTurn: 0, faceTilt: 0, options: {}, ...store.get('settings', {}) };
if (!PATTERNS.some(p => p.id === settings.pattern)) settings.pattern = 'sphere';
const current = () => PATTERNS.find(p => p.id === settings.pattern);
// The two tiles to write programs in. mine: where the visitor's own programs are kept, the newest first. chosen: the setting that remembers the example
const BENCHES = { script: { file: 'my_visual.py', examples: EXAMPLES, mine: 'code:mine', chosen: 'example', learn: 'learn.html', title: /^\s*#+ *(.+)/m },
  own: { file: 'my_visual.js', examples: JS_EXAMPLES, mine: 'code:mine:js', chosen: 'exampleJs', learn: 'learn.html#javascript', title: /^\s*\/\/+ *(.+)/m } };
const mine = id => store.get(BENCHES[id].mine, []);
const programs = id => [...BENCHES[id].examples, ...mine(id)];
const originOf = p => (p.bench && programs(p.id).find(e => e.id === settings[BENCHES[p.id].chosen])?.code) || p.code; // what "Undo my changes" goes back to
const codeOf = p => store.get('code:' + p.id, originOf(p));
const optionsOf = p => Object.fromEntries((p.options ?? []).map(o => [o.id, settings.options[p.id]?.[o.id] ?? o.default]));
const board = createBoard($, store); // leaderboard, players and queue
const pong = createPong($, { board, engine: data => engine.postMessage({ type: 'hear', data }), restart: () => choose(true), changed: maySend, sending: () => live, view: () => view, input: (...what) => input(...what), store }); // Pong against someone else
const sandbox = createSandbox($, { store, view: () => view, send: data => engine.postMessage({ type: 'hear', data }), say: text => { said = text; if (!paused) $('say').textContent = text; } }); // palette and pouring
const drawer = createDraw($, { store, view: () => view, send: data => engine.postMessage({ type: 'hear', data }), say: text => { $('say').textContent = said = text; } }); // the drawing area
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

// preview
let view = null;
const labels = [['0', [-1, -1, 0]], ['x 19', [21, 0, 0]], ['y 19', [-1.2, 19, 0]], ['z 19', [0, -2, 20]]].map(([text, p]) => {
  const el = document.createElement('span');
  el.textContent = text;
  $('labels').append(el);
  return { el, p };
});
try { view = createView($('view'), [...labels, { el: $('handle'), p: [9.5, 20, -1], margin: 30 }]); } catch (e) { $('labels').textContent = e.message; }
$('front').onclick = () => view?.frontView();

// The picture on the whole screen. iPhones have no full screen for a page, there the picture fills the window, and one step back in the history leads out of it
function full(on) {
  document.body.classList.toggle('full', on);
  $('full').setAttribute('aria-pressed', on);
}
const isFull = () => document.body.classList.contains('full');
$('full').onclick = async () => {
  if (isFull()) return document.fullscreenElement ? document.exitFullscreen() : history.back();
  full(true);
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { history.pushState('full', ''); }
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) full(false); }); // the button, Escape or the back gesture
window.addEventListener('popstate', () => { if (!document.fullscreenElement) full(false); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && isFull() && !document.fullscreenElement) history.back(); });
skins.start($('skin'), view); // skins.js, loaded in the head

// engine
let engine, awake = false, lastFrame = 0, stuckTimer, answer = null; // answer: who waits for the connection to the box
function startEngine() {
  engine?.terminate();
  engine = new Worker('engine.js', { type: 'module' });
  engine.onmessage = onEngine;
  awake = false;
  board.report(null);
  pushSettings();
  answer?.({ error: true });
  if (live && direct) engine.postMessage({ type: 'box', on: true }); // the old one took its connection along
}
function pushSettings() {
  engine.postMessage({ type: 'set', values: { fps: FPS, speed: current().game ? 1 : settings.speed, paused, brightness: settings.brightness, colour: rgb(settings.colour), options: optionsOf(current()), sending: live && !pong.silent,
    model: { size: settings.size, spin: settings.spin, look: settings.look, paint: settings.paint, turn: settings.faceTurn, tilt: settings.faceTilt }, run, server: SERVER } });
  const p = current();
  board.sync({ game: p.id, edited: codeOf(p) !== p.code, wrap: Boolean(optionsOf(p).wrap), live });
}
function onEngine({ data: m }) {
  awake = true;
  if (m.type === 'score' || m.type === 'codeOk') { board.report(m.type === 'score' ? m : null); motion.fly(m.type === 'score' && !m.over); } // new code ends the old game
  if (m.type === 'frame') { lastFrame = performance.now(); view?.show(m.data); watchPace(m.ms); midi?.frame(); if (current().id === 'camera') camera.note('box', m.ms); }
  else if (m.type === 'tell') pong.tell(m.data);
  else if (m.type === 'sandbox') sandbox.hear(m);
  else if (m.type === 'thumb') drawThumb(m);
  else if (m.type === 'say') { said = plain(motion.words(m.text)); if (!paused) $('say').textContent = said; }
  else if (m.type === 'codeOk') { pythonReady ||= Boolean(current().lang); pace = 0; codeStatus({ fault: null, slow: false }); }
  else if (m.type === 'print') codeStatus({ said: m.text });
  else if (m.type === 'codeError') mistake(m);
  else if (m.type === 'sent') { if (live && !told && !direct && !port) hear(m.status); showSent(m.sent, m.other); board.frameSent(); }
  else if (m.type === 'box') { if (answer) answer(m); else if (m.error) stop('Sending stopped: the box cannot be reached any more.'); }
  else if (m.type === 'queue') { if (live) hear(told = m.status); }
  else if (m.type === 'again') { if (live) status(`The connection to the box broke${m.text ? `, it says "${m.text}"` : ''}. Connecting again.`, true); }
  else if (m.type === 'sendError' && performance.now() - renewed < 1500) return; // a picture that was on its way over the old connection
  else if (m.type === 'sendError') stop(`Sending stopped: ${m.text}.`);
}
clearInterval(stuckTimer);
stuckTimer = setInterval(() => { // an endless loop in someone's code must not freeze the page
  if (document.hidden || !awake) { lastFrame = performance.now(); return; } // a slow connection is not a slow program
  if (performance.now() - lastFrame < 3000 || !running) return;
  running = false;
  startEngine();
  codeStatus({ fault: { text: 'This code never ends or takes far too long, so it was stopped. Look at your "while" loops, then change something to try again.' } });
}, 500);

// patterns
let running = true, seenFrom; // seenFrom: where the camera of the current preset stands, if it has a place of its own
function drawThumb({ id, flat }) {
  document.querySelector(`[data-id="${id}"] canvas`).getContext('2d').putImageData(new ImageData(flat, 20, 20), 0, 0);
}
const softly = () => (CALM.matches ? 'instant' : 'smooth');
function reveal() { // after a choice: back up to the picture and its controls on a phone, and to the sliders in the sidebar of a computer
  (PHONE.matches ? window : document.querySelector('aside')).scrollTo({ top: 0, behavior: softly() });
}
const tiles = new Map(), shelves = new Map(); // the button of each preset, and the group it stands in
for (const [name, list] of TILES) { // folded, because there are so many. Opening one closes the others
  const shelf = document.createElement('details'), head = document.createElement('summary'), title = document.createElement('h2'), group = document.createElement('div');
  shelf.name = 'applets';
  title.textContent = name;
  title.id = 'group' + name;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', title.id);
  head.append(title, document.createElement('span')); // the span: how many there are, or which of them runs
  group.append(...list.map(p => {
    const b = document.createElement('button');
    b.dataset.id = p.id;
    b.setAttribute('role', 'radio');
    const c = document.createElement('canvas');
    c.width = c.height = 20;
    b.append(c, p.name);
    b.onclick = () => { settings.pattern = p.id; choose(true); fold(); reveal(); };
    tiles.set(p.id, b); shelves.set(p.id, shelf);
    return b;
  }));
  shelf.append(head, group);
  shelf.ontoggle = () => { if (shelf.open) shelf.scrollIntoView({ block: 'nearest', behavior: softly() }); }; // the one that closed may have moved it, and on a phone its tiles may be under the bar
  $('patterns').append(shelf);
}
const headOf = id => shelves.get(id).querySelector('summary');
function mark(id) {
  for (const [own, b] of tiles) b.setAttribute('aria-checked', own === id);
  for (const shelf of $('patterns').children) {
    const here = shelf === shelves.get(id);
    shelf.classList.toggle('now', here);
    shelf.querySelector('summary span').textContent = here ? PATTERNS.find(p => p.id === id).name : shelf.querySelectorAll('button').length;
  }
}
function fold() { // after a choice. The keyboard goes on at the heading of the group
  const inside = $('patterns').contains(document.activeElement);
  for (const shelf of $('patterns').children) shelf.open = false;
  if (inside) headOf(settings.pattern).focus({ preventScroll: true });
}

// A computer shows the tiles first and the controls below them, a phone the controls first and the tiles at the end.
// The elements themselves move, so that keyboards and screen readers go through them as the eye does.
const PHONE = matchMedia('(max-width: 600px), (max-height: 520px) and (orientation: landscape)'), CALM = matchMedia('(prefers-reduced-motion: reduce)'); // PHONE as in phone.css
function arrange() {
  const side = document.querySelector('aside'), logo = side.querySelector('h1');
  if (PHONE.matches) side.append($('patterns'), $('midi'), $('skinRow'), $('foot'), logo);
  else { side.prepend(logo, $('skinRow'), $('patterns')); $('board').before($('midi')); side.append($('foot')); }
  placeEditor();
}
function placeEditor() { // somebody who writes a program wants the window near the top
  const next = $(current().bench ? 'cameraBox' : PHONE.matches ? 'midi' : 'foot');
  if ($('editor').nextElementSibling !== next) next.before($('editor'));
}
arrange();
PHONE.addEventListener('change', arrange);
$('toApplets').onclick = () => {
  $('patterns').scrollIntoView({ behavior: softly() });
  headOf(settings.pattern).focus({ preventScroll: true });
};
const forLife = p => p.id === 'life' && optionsOf(p).start === 'mine' && codeOf(p).includes("'mine'"); // the visitor draws the first cells
function stand(p) { // the camera
  const place = forLife(p) ? PATTERNS.find(o => o.id === 'draw').view : p.view;
  if (seenFrom !== (seenFrom = place) && p.id !== 'pong') view?.lookFrom(place); // Pong does this itself
}
function choose(restart) {
  const p = current(), pours = p.id === 'sandbox', touches = Boolean(p.code) && !p.lang && /\bfunction touch\(/.test(codeOf(p));
  if (!pours) sandbox.sync(false);
  if (!touches || pong.local) finger.show(false); // two on one device have half of the picture each
  pong.sync(p.id === 'pong');
  stand(p);
  const code = !p.code ? '' : pong.original ? p.code : codeOf(p); // two players need the same rules
  mark(p.id);
  clearTimeout(typing);
  editor.set(code, p.lang ?? 'js');
  if (restart) codeStatus({ fault: null, slow: false, said: '' }); else if (p.bench) codeStatus({ said: '' });
  $('codeTools').hidden = !p.bench;
  $('pythonMore').hidden = !p.lang;
  $('jsMore').hidden = !p.bench || Boolean(p.lang);
  $('editor').classList.toggle('plain', Boolean(p.bench));
  if (p.bench) { $('editor').open = true; $('codeName').textContent = BENCHES[p.id].file; $('learn').href = BENCHES[p.id].learn; if (shown !== p.id) listExamples(); }
  placeEditor();
  document.body.classList.toggle('coding', Boolean(p.bench));
  $('handle').hidden = p.id !== 'model';
  $('modelBox').hidden = p.id !== 'model' && p.id !== 'camera'; // both use Size and Paint
  document.body.classList.toggle('camera', p.id === 'camera');
  $('speedRow').hidden = !p.code || p.game || p.fixed; // the games set their own speed, and a clock has to be right
  $('editor').hidden = !p.code || pong.original;
  $('pause').hidden = pong.playing;
  for (const b of $('pad').children) if (!b.id) b.setAttribute('aria-label', p.id === 'life' ? 'New world' : `${pours || /\bfunction release\(/.test(code) ? 'Move' : 'Turn'} ${b.dataset.key}`);
  $('reset').hidden = code === originOf(p);
  game = /\bfunction key\(/.test(code);
  document.body.classList.toggle('sandbox', pours);
  showPad();
  document.body.classList.toggle('play', Boolean(p.game));
  document.body.classList.toggle('pong', p.id === 'pong');
  document.body.classList.toggle('both', pong.local);
  document.body.classList.toggle('flight', p.id === 'rocks');
  document.body.classList.toggle('dodge', p.id === 'dodge');
  said = '';
  setPause(false);
  showOptions(p, code);
  showSettings();
  pushSettings();
  store.set('settings', settings);
  running = true;
  lastFrame = performance.now();
  camera.show(['camera', 'dodge'].includes(p.id) ? p.id : '');
  if (p.id === 'model') { if (vol) engine.postMessage({ type: 'model', vol }); else openSample('heart'); }
  else if (p.id === 'camera') engine.postMessage({ type: 'camera' });
  else if (p.id === 'draw' || p.id === 'mic') engine.postMessage({ type: p.id });
  else if (p.lang) engine.postMessage({ type: 'python', code, restart, listen: listen && !scriptError });
  else engine.postMessage({ type: 'code', code, restart });
  drawer.show(p.id === 'draw' || forLife(p), forLife(p));
  mic.show(p.id === 'mic');
  motion.choose(p.id === 'rocks');
  if (live) pong.sends(true); // the new program does not know yet
  if (pours) sandbox.sync(true);
  if (touches && !pong.local) finger.show(true, Boolean(p.drag));
}

// games
function showPad() {
  const pours = current().id === 'sandbox', pad = game && !forLife(current()) && (!pours || sandbox.keys); // the Sandbox shows the keys only if asked
  $('pad').hidden = !pad || pong.local; // two on one device have half of the picture each instead
  $('pour').hidden = !pours;
  $('boost').hidden = $('laser').hidden = current().id !== 'rocks';
  $('again').hidden = current().id !== 'dodge';
  $('act').hidden = !current().act;
  $('act').textContent = current().act ?? '';
  $('turnIt').hidden = $('tipIt').hidden = !current().turns;
  document.body.classList.toggle('acts', Boolean(current().act));
  document.body.classList.toggle('turns', Boolean(current().turns));
  document.body.classList.toggle('game', pad);
}
let game = false, paused = false, said = '', scriptError = '';

// The one way in for all controls: keys, touch, and other devices, for example a MIDI controller.
//   input(1, 'left', true)      player 1 presses left, and input(1, 'left', false) lets go. Also right, up and down, always as this player sees the box
//   input(2, { x: 0.3, y: 1 })  the paddle of player 2 goes to this position: x from 0 left to 1 right, y from 0 top to 1 bottom, one of them is enough
//   input(1, 'pause')           pause, or go on
//   input(1, 'boost', true)     the boost of Spaceship until it is let go, and 'laser' for one shot. Other games do not get these two
//   input(1, 'turn')            turns a piece of Block stacker, 'tip' tips it over. Only for presets with turns: true
// Player 2 counts only while two people play on this device. Games without paddles ignore positions, games without release only see the press.
const HALF = { left: 'turn', right: 'turn', up: 'tip', down: 'space' }; // where one turns things, the half of player 2 on a MIDI device is for the other hand
function input(player, what, down = true) {
  const { turns } = current();
  if (turns) { if (player === 2) what = HALF[what] ?? what; if (what === 'boost') what = 'turn'; player = 1; }
  if (what === 'laser' && current().act) what = 'space'; // the one extra button of other devices
  if (!game || (player !== 1 && !pong.local) || (EXTRA.includes(what) && current().id !== 'rocks') || (TURNS.includes(what) && !turns)) return;
  if (what === 'start' && (current().id !== 'dodge' || (down && camera.go()))) return; // the first press turns the camera on
  board.touch();
  if (typeof what === 'object') engine.postMessage({ type: 'aim', player, x: what.x, y: what.y });
  else if (what !== 'pause') engine.postMessage({ type: down ? 'key' : 'release', player, name: what }); // the engine drops a key during a pause
  else if (down && !pong.playing) { // an opponent somewhere else does not stand still
    setPause(!paused);
    pushSettings();
  }
}
const held = new Map(); // keys that are down, on the keyboard or on the page, and what they stand for
function press(key, player, name) { if (name !== 'pause') held.set(key, [player, name]); input(player, name); }
function letGo(key) {
  const [player, name] = held.get(key) ?? [];
  if (held.delete(key) && ![...held.values()].some(h => h[0] === player && h[1] === name)) input(player, name, false); // unless another key for the same is still down
}
const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', p: 'pause' };
const EXTRA = ['boost', 'laser'], TURNS = ['turn', 'tip'];
const nameOf = e => (e.key === ' ' && sandbox.active ? 'pour' : (current().id === 'rocks' && { Shift: 'boost', ' ': 'laser' }[e.key]) || (current().id === 'dodge' && e.key === ' ' && 'start') || (current().act && e.key === ' ' && 'space') || (current().turns && { e: 'turn', q: 'tip' }[e.key?.toLowerCase()]) || KEYS[e.key?.toLowerCase()]);
const ownsSpace = e => sandbox.ownsSpace(e.target) || e.target.dataset.id === settings.pattern || e.target.matches('#patterns summary'); // on the tile of the running game it would only start again, on its heading only open the group
function setPause(on) {
  paused = on;
  document.body.classList.toggle('paused', on);
  $('pause').textContent = on ? 'Go on' : 'Pause';
  sandbox.paused(on);
  $('say').textContent = on ? plain('Paused. Press P or "Go on" to keep playing.') : said;
}
window.addEventListener('keydown', e => {
  const key = e.key?.toLowerCase(), name = nameOf(e);
  if (!name || !game || (e.key === ' ' && !ownsSpace(e)) || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('textarea, input:not([type=checkbox]), select')) return;
  e.preventDefault(); e.stopPropagation();
  if (name !== 'pause' || !e.repeat) press(e.code, pong.local && key.startsWith('arrow') ? 2 : 1, name);
}, true);
window.addEventListener('keyup', e => {
  if (e.key === ' ' && held.has(e.code)) e.preventDefault(); // or it presses a button
  letGo(e.code);
  if (!e.shiftKey) ['ShiftLeft', 'ShiftRight'].forEach(letGo); // with both held, Windows only tells about one
}, true);
window.addEventListener('blur', () => [...held.keys()].forEach(letGo)); // the end of a key press goes to the other window
for (const b of $('pad').children) {
  const way = '#pad [data-key]:not([id])'; // the four directions
  let down = 0, now = null; // now: the key under this finger
  const go = to => { stay(); now = to; now.classList.add('down'); press(b, 1, now.dataset.key); };
  const stay = () => { now?.classList.remove('down'); now = null; letGo(b); };
  b.onpointerdown = e => { if (!e.button) { down = e.timeStamp; go(b); b.setPointerCapture(e.pointerId); } }; // at once, not when let go
  b.onpointermove = e => { // a thumb that slides from one direction to another one does not have to be lifted
    const to = now && b.matches(way) && document.elementFromPoint(e.clientX, e.clientY)?.closest(way);
    if (to && to !== now) go(to);
  };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = stay;
  b.onclick = e => { if (!e.detail && e.timeStamp - down > 50) { go(b); setTimeout(stay, 150); } }; // Enter, Space and screen readers
  b.oncontextmenu = e => e.preventDefault(); // a long touch
}
$('hold').onclick = () => input(1, 'pause');
$('showKeys').onclick = () => { sandbox.toggleKeys(); showPad(); };
$('pause').onkeydown = e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }; // holding Enter must not flicker
window.addEventListener('keydown', e => { // Space, for code that mentions 'space'. On a button it presses the button, as everywhere
  if (e.key !== ' ' || e.target !== document.body || !$('code').value.includes("'space'")) return;
  e.preventDefault(); // no scrolling
  input(1, 'space');
});

// 3D models and scans
let vol = null, loader = null;
function modelInfo(text, bad = false) { $('modelInfo').textContent = text; $('modelInfo').classList.toggle('bad', bad); }
function loadModel(name, buf) {
  modelInfo(`Reading ${name}`);
  loader?.terminate();
  loader = new Worker('loader.js', { type: 'module' });
  loader.onmessage = ({ data }) => {
    if (data.error) return modelInfo(`${name}: ${data.error}`, true);
    vol = data.vol;
    const amount = vol.triangles ? `${vol.triangles.toLocaleString('en')} triangles` : `${vol.points.toLocaleString('en')} points`;
    modelInfo(`${name}, ${amount}${vol.closedHoles ? '. It has openings, so Solid fills it as well as it can.' : ''}`);
    if (settings.pattern === 'model') choose(true);
  };
  loader.onerror = () => modelInfo(`${name} could not be read.`, true);
  loader.postMessage({ name, buf }, [buf]);
}
async function openFile(file) {
  if (!file) return;
  settings.pattern = 'model';
  loadModel(file.name, await file.arrayBuffer());
  mark('model');
  $('modelBox').hidden = false;
}
async function openSample(name) { loadModel(name + '.stl', await (await fetch(`samples/${name}.stl`)).arrayBuffer()); }
$('open').onclick = () => $('file').click();
$('file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
for (const b of document.querySelectorAll('[data-sample]')) b.onclick = () => openSample(b.dataset.sample);

// camera
const camera = createCamera($, store, {
  settings: () => ({ size: settings.size, reach: settings.reach }),
  say: text => { said = text; $('say').textContent = text; },
  show: (relief, glide) => {
    if (current().id !== 'dodge') return engine.postMessage({ type: 'relief', relief, glide });
    if (relief) board.touch(); // who moves in front of the camera is there
    engine.postMessage({ type: 'hear', data: { figure: relief, glide } });
  },
});

// a finger or the mouse on the box, for presets that define touch()
const finger = createTouch({ canvas: $('view'), view: () => view, send: m => engine.postMessage({ type: 'touch', ...m }) });
$('waits').onclick = () => { // somebody waits for an opponent: straight to the search
  const go = board.link?.looking() ? 'duelGo' : 'duelFour';
  tiles.get('pong').click();
  $(go).click();
};

// microphone
const mic = createMic($, {
  store,
  say: text => { said = text; $('say').textContent = text; },
  send: (data, list) => engine.postMessage({ type: 'hear', data }, list),
});

// steering the Spaceship by moving the phone
const motion = createMotion($, { store, input, steers: () => [...held.values()].some(([, name]) => !EXTRA.includes(name)), say: text => { said = plain(text); $('say').textContent = said; } });

// turning the model, in steps of 5 degrees around the axes of the box
const STEP = 5;
const turnModel = (axis, degrees) => engine.postMessage({ type: 'turn', axis, degrees });
const sideways = degrees => turnModel([0, 1, 0], degrees), forwards = degrees => turnModel(view?.rightAxis() ?? [1, 0, 0], degrees);
let grip = null;
const handle = $('handle');
handle.onpointerdown = e => {
  handle.setPointerCapture(e.pointerId);
  grip = { x: e.clientX, y: e.clientY, across: 0, down: 0 };
  engine.postMessage({ type: 'hold', on: true });
};
handle.onpointermove = e => {
  if (!grip) return;
  const dx = e.clientX - grip.x, dy = e.clientY - grip.y;
  const across = Math.round(dx * 0.46 / STEP) * STEP, down = Math.round(dy * 0.46 / STEP) * STEP; // as fast as turning the view
  if (across !== grip.across) sideways(across - grip.across);
  if (down !== grip.down) forwards(down - grip.down);
  Object.assign(grip, { across, down });
  handle.style.translate = `${dx}px ${dy}px`;
  $('say').textContent = `Turned ${Math.abs(across)}° ${across < 0 ? 'left' : 'right'}, tilted ${Math.abs(down)}° ${down < 0 ? 'up' : 'down'}`;
};
handle.onpointerup = handle.onpointercancel = () => {
  if (!grip) return;
  grip = null;
  handle.style.translate = '';
  $('say').textContent = '';
  engine.postMessage({ type: 'hold', on: false });
};
handle.onkeydown = e => {
  const move = { ArrowLeft: () => sideways(-STEP), ArrowRight: () => sideways(STEP), ArrowUp: () => forwards(-STEP), ArrowDown: () => forwards(STEP) }[e.key];
  if (move) { e.preventDefault(); move(); }
};
for (const [name, turn] of [['Turn', sideways], ['Tilt', d => forwards(d)], ['Roll', d => turnModel([0, 0, 1], -d)]]) {
  $('steps').append(name, ...[-90, -STEP, STEP, 90].map(d => {
    const b = document.createElement('button');
    b.className = 'quiet';
    b.textContent = `${d > 0 ? '+' : '\u2212'}${Math.abs(d)}°`;
    b.setAttribute('aria-label', `${name} ${d} degrees`);
    b.onclick = () => turn(d);
    return b;
  }));
}
$('upright').onclick = () => engine.postMessage({ type: 'reset' });
window.addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
window.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
window.addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); openFile(e.dataTransfer.files[0]); });
let typing, listen = !PUBLIC; // a public page asks before it talks to the visitor's computer
const editor = codeWindow($('code'), $('codeKeys'));
function keep(id, code) { // own work is never lost: before other code comes into the window, it goes on the list
  const list = mine(id);
  if (!code.trim() || [...PATTERNS, ...programs(id)].some(e => e.code === code)) return;
  list.unshift({ id: 'mine' + Date.now(), code });
  while (list.length) try { return store.set(BENCHES[id].mine, list); } catch { list.pop(); } // the browser's storage is full
}
function useExample(id, example) {
  const to = programs(id).find(e => e.id === example);
  if (!to) return;
  keep(id, codeOf(PATTERNS.find(p => p.id === id)));
  if (settings.pattern === id) editor.replace(to.code);
  store.set('code:' + id, to.code);
  Object.assign(settings, { pattern: id, [BENCHES[id].chosen]: example });
  choose(true);
}
let shown = ''; // whose examples are in the list
function listExamples() {
  const { id, bench } = current();
  if (!bench) return;
  const { examples, title } = BENCHES[shown = id], group = (label, list) => { const g = document.createElement('optgroup'); g.label = label; g.append(...list); return g; };
  const own = mine(id).map(({ id, code }) => {
    const when = new Date(+id.slice(4)).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return new Option(`${when}, ${(title.exec(code)?.[1] ?? 'without a comment').slice(0, 30)}`, id);
  });
  const others = examples.map(e => new Option(e.name, e.id));
  $('example').replaceChildren(new Option('Examples', ''), ...(own.length ? [group('My own programs', own), group('Examples', others)] : others));
}
$('example').onchange = e => { const { value } = e.target; if (value) useExample(current().id, value); listExamples(); };
$('save').onclick = async () => {
  const { asFile } = await import('./python.js'), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([asFile($('code').value)], { type: 'text/x-python' }));
  a.download = 'my_visual.py';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); // some browsers read it a little later
};
$('listen').hidden = !PUBLIC;
$('listen').onclick = () => { listen = true; $('listen').textContent = 'Watching for your script'; choose(false); };
$('code').oninput = () => {
  store.set('code:' + settings.pattern, $('code').value); // at once, so that nothing gets lost
  if (about.fault) about.fault = { text: about.fault.text }; // its line may have moved
  clearTimeout(typing);
  typing = setTimeout(() => choose(false), 350);
};
$('reset').onclick = () => {
  const p = current();
  if (p.bench) keep(p.id, codeOf(p));
  editor.replace(originOf(p));
  localStorage.removeItem('code:' + p.id);
  choose(true);
  listExamples();
};
// one line below the code: what is wrong, else that it is slow, else what the program prints
let pythonReady = false, pace = 0;
const about = { fault: null, slow: false, said: '' };
function codeStatus(news) {
  Object.assign(about, news);
  const { fault, slow, said } = about;
  editor.mark(fault?.line ?? 0);
  $('codeStatus').textContent = fault?.text || (current().lang && !pythonReady ? 'Starting Python'
    : slow ? `One picture takes about ${Math.round(pace / 10) * 10} ms. After 100 ms without a picture the real box goes on to the next person. Work out as much as you can once in frame(), not 8000 times in voxel().`
      : said ? `Your program says: ${said}` : 'Changes show up as you type.');
  $('codeStatus').classList.toggle('bad', Boolean(fault));
  $('codeStatus').classList.toggle('slow', slow && !fault);
  if (fault) $('editor').open = true;
}
function mistake(m) { // Python explains itself, in python.js
  if (current().lang) return codeStatus({ fault: m });
  const code = $('code').value, show = line => codeStatus({ fault: { text: explain(m.text, code, line), line } });
  show(m.line);
  if (m.unread) lineOfMistake(code).then(line => { if (line && about.fault && $('code').value === code) show(line); });
}
function watchPace(ms) {
  pace += (ms - pace) * 0.15;
  const slow = pace > (about.slow ? 80 : 100);
  if (slow !== about.slow) codeStatus({ slow });
}

// settings
function showOptions(p, code) { // the pattern's own settings, as far as its code uses them
  const rows = [], fit = () => { for (const [{ needs }, row] of rows) row.hidden = Object.entries(needs ?? {}).some(([id, values]) => !values.includes(optionsOf(p)[id])); }; // needs: only together with some choice of another setting
  $('options').replaceChildren(...(p.options ?? []).filter(o => !p.code || code.includes('options.' + o.id)).map(o => {
    const label = document.createElement('label'), field = document.createElement(o.type === 'choice' ? 'select' : 'input');
    const value = o.type ? 'value' : 'checked'; // without a type it is a checkbox
    if (o.type === 'choice') field.append(...o.choices.map(([id, name]) => new Option(name, id)));
    else if (o.type === 'text') Object.assign(field, { type: 'text', maxLength: o.max, placeholder: o.hint });
    else if (o.type === 'slider') Object.assign(field, { type: 'range', min: o.min, max: o.max, step: o.step ?? 1 });
    else field.type = o.type === 'colour' ? 'color' : 'checkbox';
    field[value] = optionsOf(p)[o.id];
    const out = o.type === 'slider' ? document.createElement('output') : '';
    const tell = () => { if (out) out.value = o.names?.[field.value] ?? `${field.value} ${o.unit ?? ''}`; };
    tell();
    field.oninput = () => {
      tell();
      settings.options[p.id] = { ...settings.options[p.id], [o.id]: out ? +field.value : field[value] };
      store.set('settings', settings);
      fit();
      showSettings();
      pushSettings();
      if (p.id === 'life') { stand(p); showPad(); drawer.show(forLife(p), true); }
    };
    label.append(o.label, out, field);
    rows.push([o, label]);
    return label;
  }));
  fit();
}
function showSettings() {
  $('speedOut').value = settings.speed === 0 ? 'paused' : `${settings.speed.toFixed(2)}x`;
  $('brightnessOut').value = `${Math.round(settings.brightness * 100)} %`;
  $('sizeOut').value = `${Math.round(settings.size * 100)} %`;
  $('spinOut').value = settings.spin || 'still';
  $('reachOut').value = `${Math.round(settings.reach * 100)} %`;
  for (const key of ['faceTurn', 'faceTilt']) $(key + 'Out').value = `${settings[key]}°`;
  const p = current(), film = p.id === 'camera', coloured = film || vol?.colour, filePaint = settings.paint === 'file' && coloured;
  $('paint').options[0].disabled = !coloured;
  $('paint').options[0].textContent = film ? 'Natural colours' : 'Colours from the file';
  $('paint').value = settings.paint === 'file' && !filePaint ? 'rainbow' : settings.paint;
  $('colourRow').hidden = p.lang ? true : p.id === 'mic' ? optionsOf(p).paint !== 'one' : p.id === 'model' || film ? settings.paint !== 'one' : optionsOf(p).rainbow || !/\bcolour\b/.test((p.code ? codeOf(p) : '').replace(/\/\/.*/g, ''));
}
function take(...keys) { // from the fields into the settings
  for (const key of keys) settings[key] = $(key).type === 'range' ? +$(key).value : $(key).value;
  store.set('settings', settings);
  showSettings();
  pushSettings();
}
for (const key of ['speed', 'brightness', 'colour', 'size', 'spin', 'look', 'paint', 'reach', 'faceTurn', 'faceTilt']) {
  $(key).value = settings[key];
  $(key).oninput = () => take(key);
}

// MIDI controllers: loaded for people who open the panel or have connected one before
let midi = null, midiComing;
function loadMidi() {
  const pick = id => { if (!pong.original) tiles.get(id)?.click(); }; // nobody ends a game of two by accident
  midiComing ??= import('./midi.js').then(m => {
    const takeIt = (...keys) => { // no fader changes the speed of a game
      if (current().game) { $('speed').value = settings.speed; keys = keys.filter(k => k !== 'speed'); }
      if (keys.length) take(...keys);
    };
    midi = m.createMidi($, store, { presets: PATTERNS, take: takeIt, show: pick, step: by => pick(PATTERNS.at((PATTERNS.indexOf(current()) + by) % PATTERNS.length).id),
      input: (player, what, down) => input(pong.local || current().turns ? player : 1, what, down), // alone, both halves of a controller are yours. Where one turns things, the second half does that
      turn: (axis, degrees) => ({ turn: sideways, tilt: forwards, roll: d => turnModel([0, 0, 1], -d) })[axis](degrees) });
  });
}
$('midi').addEventListener('toggle', loadMidi, { once: true });
if (store.get('midi')) loadMidi();

// sending
let live = false, starting = false, startedAt = 0, onBox = 0, shared = 0, counted = 0, run = 0, box = 'the box', direct = false; // direct: without server.py
const ANDROID = /Android/.test(navigator.userAgent);
$('android').hidden = !ANDROID;
if (ANDROID) $('command').textContent = `pkg install -y python curl && ${$('command').textContent}`;
const post = path => fetch(SERVER + path, { method: 'POST', headers: { 'X-VoxelBox': '1', 'X-Run': run } });
const LIVE_NOTE = 'The box does not say whether it is your turn, so look at it to check. If others send too, it takes turns.';
const NOT_LISTED = 'The box does not show you in its list. In mobile networks that can happen although your picture arrives, so look at the box to check.';
let told = null; // the same over the direct connection
let says = null; // what the box says about the queue, see understand() in server.py. Nothing if it does not answer
function hear(news) {
  const before = dark();
  says = news ?? null;
  board.box(says);
  onAir();
  if (!live && dark() !== before) restNote();
}
function dark() { // layers of the box that are not connected
  const list = says?.missing ?? [], many = list.length > 1;
  return list.length ? `${many ? `Layers ${list.slice(0, -1).join(', ')} and` : 'Layer'} ${list.at(-1)} of the box ${many ? 'are' : 'is'} dark at the moment. ` : '';
}
function turn() { // in plain words, once the box has us in its list
  if (!says?.position) return '';
  if (says.text) return `The box says: ${says.text}`;
  const time = says.seconds === undefined ? '' : says.state === 'active' ? `, ${says.seconds} s left` : `, ${says.seconds} s to go`;
  return (says.state === 'active' ? 'The box is playing your picture' : `Waiting for your turn, number ${says.position}`) + time;
}
// a halo around the picture: big while the box shows us, thin while we wait, calm if the box does not say
let title = document.title;
// The box does not tell a page that sends to it directly whether it is its turn. If server.py runs on the same device, it knows:
// both have the same address. Never asked without the visitor: a press on the button, or the browser's permission. Once it has answered, the page
// asks it every time and goes on trying, because server.py may be started later or again.
let near = false, port = false, watching = false; // near: server.py answers. port: the page reads port 5006 of the box itself, which beats every other way
async function askNear(pressed) {
  let known = store.get('near', false);
  if (!PUBLIC || watching || !(pressed || known || await nearAllowed()) || watching) return;
  watching = true;
  const needed = () => !told && !port && (!live || direct);
  for (let fails = 0; known || fails < 3;) {
    if (!needed()) near = false;
    else try {
      const news = await (await fetch(SERVER + '/info')).json();
      fails = 0;
      if (!known) store.set('near', known = true);
      near = needed();
      if (near) hear(news.status ?? null);
    } catch {
      fails++;
      if (near) { near = false; hear(null); }
    }
    await new Promise(r => setTimeout(r, fails > 2 ? 5000 : live ? 1000 : 2000));
  }
  watching = false;
  if (pressed) $('note').textContent = 'No server.py answers on this device.';
}
async function nearAllowed() {
  for (const name of ['loopback-network', 'local-network-access']) try { if ((await navigator.permissions.query({ name })).state === 'granted') return true; } catch { /* this browser does not know it */ }
  return false;
}
// Everybody else hears the queue from the messenger, and finds the own place by the time when it appeared.
watchQueue(news => { port = Boolean(news); if (port) fromMessenger = false; if (!told) hear(news); }, { often: () => live }); // the local page too: server.py reads the port only as plain text
let fromMessenger = false, began = [], ownSince;
setInterval(() => {
  if (told || near || port || (live && !direct) || (says && !fromMessenger)) return;
  const news = board.news();
  if (!news) { if (fromMessenger) { fromMessenger = false; hear(null); } return; }
  const found = ownPlace(news, live ? began : [], live ? ownSince : undefined);
  ownSince = found.known;
  fromMessenger = true;
  hear(found.says);
}, 1000);
let renewed = -1e4; // when the connection was made new
let listed = false, missed = 0, tries = 0; // listed: the box had us in its queue. missed: since when it does not any more. tries to come back
function lost() { // the box answers, but we are not in its queue any more. True once that is certain
  if (!live || !says || says.position) { if (live && says?.position) { listed = true; tries = 0; } missed = 0; return false; }
  if (!listed || starting || (performance.now() - renewed < 4000 && fromMessenger)) return false; // never seen there: in mobile networks that can happen although the picture arrives
  const now = performance.now();
  missed ||= now;
  if (now - missed > 2000 + tries * 5000) {
    if (tries++ < 3) again();
    else setTimeout(() => stop('Sending stopped: the box no longer has you in its queue. Press "Send to the box" to join it again.'));
  }
  return now - missed > 1200; // one missing answer is nothing
}
async function again() { // a new connection, so that the box takes us as somebody new
  renewed = performance.now();
  began.push(Date.now() / 1000);
  if (direct) return engine.postMessage({ type: 'box', on: true });
  const r = await post('/start').catch(() => null);
  if (r?.ok && live) { ({ run } = await r.json()); pushSettings(); }
}
let turnTimer = 0;
function turned(before, air) { // a big sign when we come onto the box or have to leave it
  const text = air === 'active' ? 'You are on the box!' : before === 'active' && air === 'waiting' ? 'Your turn is over' : air === 'lost' ? 'Thrown out of the queue' : '';
  if (text) sign(text, air);
}
function sign(text, kind) {
  $('turn').textContent = text;
  $('turn').dataset.kind = kind;
  $('turn').hidden = false;
  navigator.vibrate?.(kind === 'active' ? 120 : [200, 100, 200]);
  clearTimeout(turnTimer);
  turnTimer = setTimeout(() => { $('turn').hidden = true; }, 4000);
}
function onAir() {
  const gone = lost(), air = !live ? '' : gone ? 'lost' : says?.position && !says.text ? says.state : 'sending', time = says?.seconds;
  const before = document.body.dataset.air ?? '';
  if (before !== air) { document.body.dataset.air = air; turned(before, air); }
  const text = air === 'active' ? `On the box now${time === undefined ? '' : `, ${time} s left`}` : air === 'waiting' ? `Number ${says.position} in the queue${time === undefined ? '' : `, your turn in ${time} s`}` : gone ? 'Not on the box any more, trying to come back' : air && direct ? 'Sending. The box does not say if it is your turn' : '';
  if ($('air').textContent !== text) $('air').textContent = text;
  $('air').hidden = !text;
  $('askNear').hidden = !(air === 'sending' && direct && !watching && !says);
  document.title = text ? `${text} | ${title}` : title;
}
function status(text, bad = false) { $('status').textContent = text; $('status').classList.toggle('bad', bad); }
function restNote() {
  $('note').classList.remove('bad');
  $('note').textContent = pong.blocked ? '' : `${dark()}Uses about ${Math.round(PACKET_MB * FPS * 60)} MB per minute.`;
}
function maySend() { // the rule of Pong: only one of two players
  if (live) { if (pong.silent) stop(); return; }
  $('send').disabled = starting || Boolean(pong.blocked);
  if (!starting) idle();
}
function idle() {
  status(pong.blocked || `Ready to send to ${box}`);
  restNote();
}
const askBox = () => new Promise(done => { answer = m => { answer = null; done(m); }; engine.postMessage({ type: 'box', on: true }); });
async function start() {
  $('send').disabled = starting = true;
  if (!await pong.claim()) { starting = false; return maySend(); }
  const asking = setTimeout(() => status('Connecting to the box'), 700);
  let reason = '';
  try {
    const m = PUBLIC ? await askBox() : {};
    clearTimeout(asking);
    direct = Boolean(m.box);
    if (direct) box = m.box;
    else {
      if (PUBLIC) status('This page cannot reach the box directly right now, looking for server.py on this device. If the browser asks, press "Allow".');
      reason = m.text;
      const r = await post('/start');
      if (!r.ok) throw new Error(r.status === 409 ? `Not started: ${await r.text()}.` : `${box} cannot be reached: ${await r.text()}.`);
      ({ run, box } = await r.json());
    }
    if (!await pong.claim()) { // meanwhile an opponent was found who is sending already
      if (direct) engine.postMessage({ type: 'box', on: false }); else post('/stop').catch(() => {});
      throw new Error(pong.blocked || 'Not started, your opponent did not answer. Try again.');
    }
    live = true;
    told = null;
    onAir();
    listed = false; missed = tries = 0;
    began = [Date.now() / 1000]; ownSince = undefined;
    startedAt = counted = performance.now();
    onBox = shared = 0;
    $('send').textContent = 'Stop sending';
    $('send').classList.add('live');
    pushSettings();
    pong.sends(true);
    askNear(false);
  } catch (e) {
    clearTimeout(asking);
    pong.release();
    if (e instanceof TypeError && PUBLIC) { idle(); $('why').textContent = reason ? `The box says: "${reason}".` : ''; $('helper').showModal(); }
    else status(e instanceof TypeError ? 'server.py is not running. Start it and try again.' : e.message, true);
  }
  starting = false;
  $('send').disabled = !live && Boolean(pong.blocked);
  if (pong.silent) stop();
}
async function stop(error, news) { // news: why, if it is no fault
  if (!live) return;
  live = false;
  if (PUBLIC) { told = null; if (!near && !port) hear(null); }
  pushSettings();
  pong.sends(false);
  onAir();
  $('send').textContent = 'Send to the box';
  $('send').classList.remove('live');
  $('send').disabled = Boolean(pong.blocked);
  if (error) status(error, true); else idle();
  if (news) status(news);
  const straight = direct;
  if (straight) engine.postMessage({ type: 'box', on: false }); // everything arrives in order there, so go dark at once
  await new Promise(r => setTimeout(r, 120)); // let frames on the way pass, then go dark
  if (!straight) await post('/stop').catch(() => {});
  if (!live && !starting) pong.release(); // only now the opponent may take over
}
function showSent(count, other) {
  if (!live) return;
  const now = performance.now(), s = (now - startedAt) / 1000, limit = +$('stopAfter').value, waiting = says?.position && says.state !== 'active';
  const dt = Math.min(1, (now - counted) / 1000), crowd = says ? says.queue > 1 : board.sending() > 1;
  if (!waiting) onBox += dt; // waiting in the queue does not count
  shared += used(says, board.sending(), dt);
  counted = now;
  if (limit && onBox >= limit) return stop();
  if (shared >= FAIR) { sign('Your minute is over', 'waiting'); return stop(false, 'Others are waiting, so you made room after a minute on the box. Press "Send to the box" to join the queue again.'); }
  const left = crowd && (!limit || FAIR - shared < limit - onBox) ? `, others are waiting, so ${Math.ceil(FAIR - shared)} s on the box are left for you` : !limit ? '' : waiting ? `, stops after ${Math.ceil(limit - onBox)} s on the box` : `, stops in ${Math.ceil(limit - onBox)} s`;
  const sending = `Sending to ${box}: ${count} frames, ${Math.round(count * PACKET_MB)} MB${left}`;
  const gone = document.body.dataset.air === 'lost';
  status(gone ? 'The box no longer has you in its queue. Trying to come back.' : turn() || sending, gone);
  $('note').textContent = other ? 'Another program on this computer sends to the box too. That makes it flicker, so stop one of them.'
    : dark() + (!says ? LIVE_NOTE : turn() ? sending + '.' : gone ? 'Your pictures are not shown right now.' : s < 3 ? 'Waiting until the box shows you in its list.' : NOT_LISTED);
  $('note').classList.toggle('bad', other);
}
$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('command').textContent);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy the line'; }, 2000);
};
$('send').onclick = () => (live ? stop() : start());
$('askNear').onclick = () => askNear(true).then(onAir);

showSettings();
startEngine();
engine.postMessage({ type: 'thumbs', list: PATTERNS.filter(p => p.code && !p.lang).map(p => ({ id: p.id, code: p.code, ...p.thumb, options: { ...optionsOf(p), ...p.thumb?.options } })) });
window.name = 'voxelbox'; // links on the learning page come back to this tab
const link = new URL(location), wanted = link.searchParams.get('example');
if (wanted !== null) { link.searchParams.delete('example'); history.replaceState(null, '', link); }
drawer.showTile();
const openLink = () => { if (/^#draw=/.test(location.hash)) { settings.pattern = 'draw'; choose(true); drawer.fromLink(); } }; // a drawing somebody shared
window.addEventListener('hashchange', openLink);
const home = Object.keys(BENCHES).find(id => BENCHES[id].examples.some(e => e.id === wanted));
if (home) useExample(home, wanted); else choose(true);
openLink();
idle();
let version;
async function checkServer() { // reload when the app's own files change
  try {
    const i = await (await fetch('/info')).json();
    scriptError = i.script_error || '';
    $('scriptError').hidden = !scriptError;
    $('scriptError').textContent = scriptError;
    if (!port) hear(i.status);
    if (box !== i.box) { box = i.box; if (!live) idle(); }
    if (version && i.version !== version && !live && document.activeElement !== $('code')) location.reload();
    version ??= i.version;
  } catch { if (!port) hear(null); /* the server restarts, try again */ }
  setTimeout(checkServer, 2000);
}
if (PUBLIC) askNear(false); else checkServer(); // a public page must not knock on the visitor's computer unasked

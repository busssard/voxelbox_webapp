import { PATTERNS } from './patterns.js';
import { createView } from './view.js';
import { createBoard } from './board.js';
import { createPong } from './pong.js';
import { createCamera } from './camera.js';

const $ = id => document.getElementById(id);
const FPS = 30;
// On GitHub Pages, sending goes through server.py on the visitor's own computer.
const PUBLIC = location.protocol === 'https:', SERVER = PUBLIC ? 'http://127.0.0.1:8020' : '';
const PACKET_MB = 24000 * 1.03 / 1e6; // a frame plus its network headers
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const settings = { pattern: 'sphere', speed: 1, brightness: 0.8, colour: '#33aaff', size: 1, spin: 6, look: 'solid', paint: 'file', options: {}, ...store.get('settings', {}) };
if (!PATTERNS.some(p => p.id === settings.pattern)) settings.pattern = 'sphere';
const current = () => PATTERNS.find(p => p.id === settings.pattern);
const codeOf = p => store.get('code:' + p.id, p.code);
const optionsOf = p => Object.fromEntries((p.options ?? []).map(o => [o.id, settings.options[p.id]?.[o.id] ?? o.default]));
const board = createBoard($, store); // leaderboard, players and queue
const pong = createPong($, { board, engine: data => engine.postMessage({ type: 'hear', data }), restart: () => choose(true), changed: maySend, sending: () => live, view: () => view }); // Pong against someone else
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

// engine
let engine, lastFrame = 0, stuckTimer;
function startEngine() {
  engine?.terminate();
  engine = new Worker('engine.js', { type: 'module' });
  engine.onmessage = onEngine;
  lastFrame = performance.now();
  board.report(null);
  pushSettings();
}
function pushSettings() {
  engine.postMessage({ type: 'set', values: { fps: FPS, speed: pong.playing ? 1 : settings.speed, paused, brightness: settings.brightness, colour: rgb(settings.colour), options: optionsOf(current()), sending: live && !pong.silent,
    model: { size: settings.size, spin: settings.spin, look: settings.look, paint: settings.paint }, run, server: SERVER } });
  const p = current();
  board.sync({ snake: p.id === 'snake', edited: codeOf(p) !== p.code, wrap: Boolean(optionsOf(p).wrap), slow: settings.speed > 0 && settings.speed < 1, live });
}
function onEngine({ data: m }) {
  if (m.type === 'score' || m.type === 'codeOk') board.report(m.type === 'score' ? m : null); // new code ends the old game
  if (m.type === 'frame') { lastFrame = performance.now(); view?.show(m.data); midi?.frame(); if (current().id === 'camera') camera.note('box', m.ms); }
  else if (m.type === 'tell') pong.tell(m.data);
  else if (m.type === 'thumb') drawThumb(m);
  else if (m.type === 'say') { said = m.text; if (!paused) $('say').textContent = said; }
  else if (m.type === 'codeOk') codeStatus('');
  else if (m.type === 'codeError') codeStatus(m.text, true);
  else if (m.type === 'sent') { if (live) hear(m.status); showSent(m.sent, m.other); board.frameSent(); }
  else if (m.type === 'sendError') stop(`Sending stopped: ${m.text}.`);
}
clearInterval(stuckTimer);
stuckTimer = setInterval(() => { // an endless loop in someone's code must not freeze the page
  if (document.hidden) { lastFrame = performance.now(); return; }
  if (performance.now() - lastFrame < 3000 || !running) return;
  running = false;
  startEngine();
  codeStatus('This code takes too long or never ends, so it was stopped. Change it to try again.', true);
}, 500);

// patterns
let running = true;
function drawThumb({ id, flat }) {
  document.querySelector(`[data-id="${id}"] canvas`).getContext('2d').putImageData(new ImageData(flat, 20, 20), 0, 0);
}
for (const p of PATTERNS) {
  const b = document.createElement('button');
  b.dataset.id = p.id;
  b.setAttribute('role', 'radio');
  const c = document.createElement('canvas');
  c.width = c.height = 20;
  b.append(c, p.name);
  b.onclick = () => { settings.pattern = p.id; choose(true); };
  $('patterns').append(b);
}
function choose(restart) {
  const p = current();
  pong.sync(p.id === 'pong');
  const code = !p.code ? '' : pong.playing ? p.code : codeOf(p); // two players need the same rules
  for (const b of $('patterns').children) b.setAttribute('aria-checked', b.dataset.id === p.id);
  if ($('code').value !== code) $('code').value = code;
  $('handle').hidden = p.id !== 'model';
  $('modelBox').hidden = p.id !== 'model' && p.id !== 'camera'; // both use Size and Paint
  document.body.classList.toggle('camera', p.id === 'camera');
  $('speedRow').hidden = $('editor').hidden = !p.code || pong.playing;
  $('pause').hidden = pong.playing;
  for (const b of $('pad').children) if (b.dataset.key !== 'pause') b.setAttribute('aria-label', `${p.id === 'pong' ? 'Move' : 'Turn'} ${b.dataset.key}`);
  $('brightnessRow').hidden = p.id === 'script';
  $('reset').hidden = code === p.code;
  game = /\bfunction key\(/.test(code);
  $('pad').hidden = !game;
  document.body.classList.toggle('game', game);
  document.body.classList.toggle('pong', p.id === 'pong');
  said = '';
  setPause(false);
  showOptions(p, code);
  showSettings();
  pushSettings();
  store.set('settings', settings);
  running = true;
  lastFrame = performance.now();
  camera.show(p.id === 'camera');
  if (p.id === 'model') { if (vol) engine.postMessage({ type: 'model', vol }); else openSample('heart'); }
  else if (p.id === 'camera') engine.postMessage({ type: 'camera' });
  else if (p.id === 'script') {
    engine.postMessage({ type: 'script' });
    $('say').textContent = scriptError || `Waiting for a script. Let it send to 127.0.0.1, port 5005${PUBLIC ? ', with server.py running' : ''}.`;
  } else engine.postMessage({ type: 'code', code, restart });
  if (live) pong.sends(true); // the new program does not know yet
}

// games
let game = false, paused = false, said = '', scriptError = '';

// The one way in for all controls: keys, touch, and other devices, for example a MIDI controller.
//   input(1, 'left', true)      player 1 presses left, and input(1, 'left', false) lets go. Also right, up and down, always as this player sees the box
//   input(2, { x: 0.3, y: 1 })  the paddle of player 2 goes to this position: x from 0 left to 1 right, y from 0 top to 1 bottom, one of them is enough
//   input(1, 'pause')           pause, or go on
// Player 2 counts only while two people play on this device. Games without paddles ignore positions, games without release only see the press.
function input(player, what, down = true) {
  if (!game || (player !== 1 && !pong.local)) return;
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
function setPause(on) {
  paused = on;
  document.body.classList.toggle('paused', on);
  $('pause').textContent = on ? 'Go on' : 'Pause';
  $('say').textContent = on ? 'Paused. Press P or "Go on" to keep playing.' : said;
}
window.addEventListener('keydown', e => {
  const key = e.key?.toLowerCase(), name = KEYS[key];
  if (!name || !game || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('textarea, input:not([type=checkbox]), select')) return;
  e.preventDefault(); e.stopPropagation();
  if (name !== 'pause' || !e.repeat) press(e.code, pong.local && key.startsWith('arrow') ? 2 : 1, name);
}, true);
window.addEventListener('keyup', e => letGo(e.code), true);
window.addEventListener('blur', () => [...held.keys()].forEach(letGo)); // the end of a key press goes to the other window
for (const b of $('pad').children) {
  const name = b.dataset.key;
  let down = 0;
  b.onpointerdown = e => { if (!e.button) { down = e.timeStamp; press(b, 1, name); b.setPointerCapture(e.pointerId); } }; // at once, not when let go
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => letGo(b);
  b.onclick = e => { if (!e.detail && e.timeStamp - down > 50) { press(b, 1, name); setTimeout(() => letGo(b), 150); } }; // Enter, Space and screen readers
  b.oncontextmenu = e => e.preventDefault(); // a long touch
}
$('pause').onkeydown = e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }; // holding Enter must not flicker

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
  for (const b of $('patterns').children) b.setAttribute('aria-checked', b.dataset.id === 'model');
  $('modelBox').hidden = false;
}
async function openSample(name) { loadModel(name + '.stl', await (await fetch(`samples/${name}.stl`)).arrayBuffer()); }
$('open').onclick = () => $('file').click();
$('file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
for (const b of document.querySelectorAll('[data-sample]')) b.onclick = () => openSample(b.dataset.sample);

// camera
const camera = createCamera($, {
  size: () => settings.size,
  say: text => { said = text; $('say').textContent = text; },
  show: (relief, glide) => engine.postMessage({ type: 'relief', relief, glide }),
});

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
let typing;
$('code').oninput = () => {
  clearTimeout(typing);
  typing = setTimeout(() => { store.set('code:' + settings.pattern, $('code').value); choose(false); }, 350);
};
$('reset').onclick = () => { localStorage.removeItem('code:' + settings.pattern); choose(true); };
function codeStatus(text, bad = false) {
  $('codeStatus').textContent = text || 'Changes show up as you type.';
  $('codeStatus').classList.toggle('bad', bad);
  if (bad) $('editor').open = true;
}

// settings
function showOptions(p, code) { // the pattern's own settings, as far as its code uses them
  $('options').replaceChildren(...(p.options ?? []).filter(o => code.includes('options.' + o.id)).map(o => {
    const label = document.createElement('label'), field = document.createElement(o.type === 'choice' ? 'select' : 'input');
    const value = o.type ? 'value' : 'checked'; // without a type it is a checkbox
    if (o.type === 'choice') field.append(...o.choices.map(([id, name]) => new Option(name, id)));
    else if (o.type === 'text') Object.assign(field, { type: 'text', maxLength: o.max, placeholder: o.hint });
    else field.type = 'checkbox';
    field[value] = optionsOf(p)[o.id];
    field.oninput = () => {
      settings.options[p.id] = { ...settings.options[p.id], [o.id]: field[value] };
      store.set('settings', settings);
      showSettings();
      pushSettings();
    };
    label.append(o.label, field);
    return label;
  }));
}
function showSettings() {
  $('speedOut').value = settings.speed === 0 ? 'paused' : `${settings.speed.toFixed(2)}x`;
  $('brightnessOut').value = `${Math.round(settings.brightness * 100)} %`;
  $('sizeOut').value = `${Math.round(settings.size * 100)} %`;
  $('spinOut').value = settings.spin || 'still';
  const p = current(), film = p.id === 'camera', coloured = film || vol?.colour, filePaint = settings.paint === 'file' && coloured;
  $('paint').options[0].disabled = !coloured;
  $('paint').options[0].textContent = `Colours from the ${film ? 'camera' : 'file'}`;
  $('paint').value = settings.paint === 'file' && !filePaint ? 'rainbow' : settings.paint;
  $('colourRow').hidden = p.id === 'model' || film ? settings.paint !== 'one' : optionsOf(p).rainbow || !/\bcolour\b/.test((p.code ? codeOf(p) : '').replace(/\/\/.*/g, ''));
}
function take(...keys) { // from the fields into the settings
  for (const key of keys) settings[key] = $(key).type === 'range' ? +$(key).value : $(key).value;
  store.set('settings', settings);
  showSettings();
  pushSettings();
}
for (const key of ['speed', 'brightness', 'colour', 'size', 'spin', 'look', 'paint']) {
  $(key).value = settings[key];
  $(key).oninput = () => take(key);
}

// MIDI controllers: loaded for people who open the panel or have connected one before
let midi = null, midiComing;
function loadMidi() {
  const pick = at => { if (!pong.playing) $('patterns').children[at]?.click(); }; // nobody leaves an opponent by accident
  midiComing ??= import('./midi.js').then(m => {
    midi = m.createMidi($, store, { presets: PATTERNS, take, show: id => pick(PATTERNS.findIndex(p => p.id === id)), step: by => pick((PATTERNS.indexOf(current()) + by + PATTERNS.length) % PATTERNS.length),
      input: (player, what, down) => input(pong.local ? player : 1, what, down), // alone, both halves of a controller are yours
      turn: (axis, degrees) => ({ turn: sideways, tilt: forwards, roll: d => turnModel([0, 0, 1], -d) })[axis](degrees) });
  });
}
$('midi').addEventListener('toggle', loadMidi, { once: true });
if (store.get('midi')) loadMidi();

// sending
let live = false, starting = false, startedAt = 0, run = 0, box = 'the box';
const ANDROID = /Android/.test(navigator.userAgent);
$('android').hidden = !ANDROID;
if (ANDROID) $('command').textContent = `pkg install -y python curl && ${$('command').textContent}`;
const post = path => fetch(SERVER + path, { method: 'POST', headers: { 'X-VoxelBox': '1', 'X-Run': run } });
const LIVE_NOTE = 'The box does not say whether it is your turn, so look at it to check. If others send too, it takes turns.';
const NOT_LISTED = 'The box does not show you in its list. In mobile networks that can happen although your picture arrives, so look at the box to check.';
let says = null; // what the box says about the queue, see understand() in server.py. Nothing if it does not answer
function hear(news) {
  const before = dark();
  says = news ?? null;
  board.box(says);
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
  status(pong.blocked || (PUBLIC ? 'Your own device can send this to the real box' : `Ready to send to ${box}`));
  restNote();
}
async function start() {
  $('send').disabled = starting = true;
  if (!await pong.claim()) { starting = false; return maySend(); }
  const asking = setTimeout(() => status(PUBLIC ? 'Looking for server.py on this device. If the browser asks, press "Allow".' : 'Connecting to the box'), 700);
  try {
    const r = await post('/start');
    clearTimeout(asking);
    if (!r.ok) throw new Error(r.status === 409 ? `Not started: ${await r.text()}.` : `${box} cannot be reached: ${await r.text()}.`);
    ({ run, box } = await r.json());
    if (!await pong.claim()) { // meanwhile an opponent was found who is sending already
      post('/stop').catch(() => {});
      throw new Error(pong.blocked || 'Not started, your opponent did not answer. Try again.');
    }
    live = true;
    startedAt = performance.now();
    $('send').textContent = 'Stop sending';
    $('send').classList.add('live');
    pushSettings();
    pong.sends(true);
  } catch (e) {
    clearTimeout(asking);
    pong.release();
    if (e instanceof TypeError && PUBLIC) { idle(); $('helper').showModal(); }
    else status(e instanceof TypeError ? 'server.py is not running. Start it and try again.' : e.message, true);
  }
  starting = false;
  $('send').disabled = !live && Boolean(pong.blocked);
  if (pong.silent) stop();
}
async function stop(error) {
  if (!live) return;
  live = false;
  if (PUBLIC) hear(null); // the public page asks server.py only while it sends
  pushSettings();
  pong.sends(false);
  $('send').textContent = 'Send to the box';
  $('send').classList.remove('live');
  $('send').disabled = Boolean(pong.blocked);
  if (error) status(error, true); else idle();
  await new Promise(r => setTimeout(r, 120)); // let frames on the way pass, then go dark
  await post('/stop').catch(() => {});
  if (!live && !starting) pong.release(); // only now the opponent may take over
}
function showSent(count, other) {
  if (!live) return;
  const s = (performance.now() - startedAt) / 1000, limit = +$('stopAfter').value;
  if (limit && s >= limit) return stop();
  const left = limit ? `, stops in ${Math.ceil(limit - s)} s` : '';
  const sending = `Sending to ${box}: ${count} frames, ${Math.round(count * PACKET_MB)} MB${left}`;
  status(turn() || sending);
  $('note').textContent = other ? 'Another program on this computer sends to the box too. That makes it flicker, so stop one of them.'
    : dark() + (!says ? LIVE_NOTE : turn() ? sending + '.' : s < 3 ? 'Waiting until the box shows you in its list.' : NOT_LISTED);
  $('note').classList.toggle('bad', other);
}
$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('command').textContent);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy the line'; }, 2000);
};
$('send').onclick = () => (live ? stop() : start());

showSettings();
startEngine();
engine.postMessage({ type: 'thumbs', list: PATTERNS.filter(p => p.code).map(p => ({ id: p.id, code: p.code, ...p.thumb, options: { ...optionsOf(p), ...p.thumb?.options } })) });
choose(true);
idle();
let version;
async function checkServer() { // reload when the app's own files change
  try {
    const i = await (await fetch('/info')).json();
    scriptError = i.script_error || '';
    hear(i.status);
    if (box !== i.box) { box = i.box; if (!live) idle(); }
    if (version && i.version !== version && !live && document.activeElement !== $('code')) location.reload();
    version ??= i.version;
  } catch { hear(null); /* the server restarts, try again */ }
  setTimeout(checkServer, 2000);
}
if (!PUBLIC) checkServer(); // a public page must not knock on the visitor's computer unasked

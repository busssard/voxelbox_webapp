import { PATTERNS } from './patterns.js';
import { createView } from './view.js';
import { createBoard } from './board.js';
import { codeWindow } from './editor.js';
import { EXAMPLES } from './examples.js';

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
const SCRIPT = PATTERNS.find(p => p.lang);
const current = () => PATTERNS.find(p => p.id === settings.pattern);
const codeOf = p => store.get('code:' + p.id, p.code);
const optionsOf = p => Object.fromEntries((p.options ?? []).map(o => [o.id, settings.options[p.id]?.[o.id] ?? o.default]));
const board = createBoard($, store); // leaderboard, players and queue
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
  engine.postMessage({ type: 'set', values: { fps: FPS, speed: settings.speed, paused, brightness: settings.brightness, colour: rgb(settings.colour), options: optionsOf(current()), sending: live,
    model: { size: settings.size, spin: settings.spin, look: settings.look, paint: settings.paint }, run, server: SERVER } });
  const p = current();
  board.sync({ snake: p.id === 'snake', edited: codeOf(p) !== p.code, wrap: Boolean(optionsOf(p).wrap), slow: settings.speed > 0 && settings.speed < 1, live });
}
function onEngine({ data: m }) {
  if (m.type === 'score' || m.type === 'codeOk') board.report(m.type === 'score' ? m : null); // new code ends the old game
  if (m.type === 'frame') { lastFrame = performance.now(); view?.show(m.data); }
  else if (m.type === 'thumb') drawThumb(m);
  else if (m.type === 'say') { said = m.text; if (!paused) $('say').textContent = said; }
  else if (m.type === 'codeOk') codeStatus('');
  else if (m.type === 'print') codeStatus(`Your program says: ${m.text}`);
  else if (m.type === 'codeError') codeStatus(m.text, true, m.line);
  else if (m.type === 'sent') { showSent(m.sent, m.other); board.frameSent(); }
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
  const p = current(), code = p.code ? codeOf(p) : '';
  for (const b of $('patterns').children) b.setAttribute('aria-checked', b.dataset.id === p.id);
  editor.set(code, p.lang ?? 'js');
  $('pythonTools').hidden = $('pythonMore').hidden = !p.lang;
  $('editor').classList.toggle('plain', Boolean(p.lang));
  if (p.lang) $('editor').open = true;
  document.body.classList.toggle('coding', Boolean(p.lang));
  $('modelBox').hidden = $('handle').hidden = p.id !== 'model';
  $('speedRow').hidden = $('editor').hidden = !p.code;
  $('reset').hidden = code === p.code;
  game = /\bfunction key\(/.test(code);
  $('pad').hidden = !game;
  document.body.classList.toggle('game', game);
  said = '';
  setPause(false);
  showOptions(p, code);
  showSettings();
  pushSettings();
  store.set('settings', settings);
  running = true;
  lastFrame = performance.now();
  if (p.id === 'model') { if (vol) engine.postMessage({ type: 'model', vol }); else openSample('heart'); }
  else if (p.lang) engine.postMessage({ type: 'python', code, restart, listen: listen && !scriptError });
  else engine.postMessage({ type: 'code', code, restart });
}

// games
let game = false, paused = false, said = '', scriptError = '';
const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', p: 'pause' };
function press(name) {
  if (name !== 'pause') return engine.postMessage({ type: 'key', name }); // the engine drops it during a pause
  setPause(!paused);
  pushSettings();
}
function setPause(on) {
  paused = on;
  document.body.classList.toggle('paused', on);
  $('pause').textContent = on ? 'Go on' : 'Pause';
  $('say').textContent = on ? 'Paused. Press P or "Go on" to keep playing.' : said;
}
window.addEventListener('keydown', e => {
  const name = KEYS[e.key?.toLowerCase()];
  if (!name || !game || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('textarea, input:not([type=checkbox]), select')) return;
  e.preventDefault(); e.stopPropagation();
  if (name !== 'pause' || !e.repeat) press(name);
}, true);
for (const b of $('pad').children) {
  let down = 0;
  b.onpointerdown = e => { if (!e.button) { down = e.timeStamp; press(b.dataset.key); } }; // at once, not when let go
  b.onclick = e => { if (!e.detail && e.timeStamp - down > 50) press(b.dataset.key); }; // Enter, Space and screen readers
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
const editor = codeWindow($('code'));
function useExample(id) {
  const now = codeOf(SCRIPT);
  if (![SCRIPT, ...EXAMPLES].some(e => e.code === now)) store.set('code:mine', now); // own work is never lost
  store.set('code:script', id === 'mine' ? store.get('code:mine', now) : EXAMPLES.find(e => e.id === id).code);
  settings.pattern = 'script';
  choose(true);
}
$('example').append(...EXAMPLES.map(e => new Option(e.name, e.id)));
$('example').onchange = e => { useExample(e.target.value); e.target.value = ''; };
$('example').onfocus = $('example').onpointerdown = () => { $('mine').hidden = !store.get('code:mine', ''); };
$('save').onclick = async () => {
  const { asFile } = await import('./python.js'), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([asFile($('code').value)], { type: 'text/x-python' }));
  a.download = 'my_visual.py';
  a.click();
  URL.revokeObjectURL(a.href);
};
$('listen').hidden = !PUBLIC;
$('listen').onclick = () => { listen = true; $('listen').textContent = 'Watching for your script'; choose(false); };
$('code').oninput = () => {
  clearTimeout(typing);
  typing = setTimeout(() => { store.set('code:' + settings.pattern, $('code').value); choose(false); }, 350);
};
$('reset').onclick = () => { localStorage.removeItem('code:' + settings.pattern); choose(true); };
function codeStatus(text, bad = false, line = 0) {
  editor.mark(bad ? line : 0);
  $('codeStatus').textContent = text || 'Changes show up as you type.';
  $('codeStatus').classList.toggle('bad', bad);
  if (bad) $('editor').open = true;
}

// settings
function showOptions(p, code) { // the pattern's own checkboxes, as far as its code uses them
  $('options').replaceChildren(...(p.options ?? []).filter(o => code.includes('options.' + o.id)).map(o => {
    const label = document.createElement('label'), tick = document.createElement('input');
    tick.type = 'checkbox';
    tick.checked = optionsOf(p)[o.id];
    tick.onchange = () => {
      settings.options[p.id] = { ...settings.options[p.id], [o.id]: tick.checked };
      store.set('settings', settings);
      pushSettings();
    };
    label.append(o.label, tick);
    return label;
  }));
}
function showSettings() {
  $('speedOut').value = settings.speed === 0 ? 'paused' : `${settings.speed.toFixed(2)}x`;
  $('brightnessOut').value = `${Math.round(settings.brightness * 100)} %`;
  $('sizeOut').value = `${Math.round(settings.size * 100)} %`;
  $('spinOut').value = settings.spin || 'still';
  const p = current(), filePaint = settings.paint === 'file' && vol?.colour;
  $('paint').options[0].disabled = !vol?.colour;
  $('paint').value = settings.paint === 'file' && !filePaint ? 'rainbow' : settings.paint;
  $('colourRow').hidden = p.id === 'model' ? settings.paint !== 'one' : !/\bcolour\b/.test((p.code ? codeOf(p) : '').replace(/\/\/.*/g, ''));
}
for (const key of ['speed', 'brightness', 'colour', 'size', 'spin', 'look', 'paint']) {
  $(key).value = settings[key];
  $(key).oninput = e => {
    settings[key] = e.target.type === 'range' ? +e.target.value : e.target.value;
    store.set('settings', settings);
    showSettings();
    pushSettings();
  };
}

// sending
let live = false, startedAt = 0, run = 0, box = 'the box';
const ANDROID = /Android/.test(navigator.userAgent);
$('android').hidden = !ANDROID;
if (ANDROID) $('command').textContent = `pkg install -y python curl && ${$('command').textContent}`;
const post = path => fetch(SERVER + path, { method: 'POST', headers: { 'X-VoxelBox': '1', 'X-Run': run } });
const LIVE_NOTE = 'The box never answers, so look at it to check. If others send too, it switches after 1800 frames (1 minute).';
function status(text, bad = false) { $('status').textContent = text; $('status').classList.toggle('bad', bad); }
function idle() {
  $('note').classList.remove('bad');
  status(PUBLIC ? 'Your own device can send this to the real box' : `Ready to send to ${box}`);
  $('note').textContent = `Uses about ${Math.round(PACKET_MB * FPS * 60)} MB per minute.`;
}
async function start() {
  $('send').disabled = true;
  const asking = setTimeout(() => status(PUBLIC ? 'Looking for server.py on this device. If the browser asks, press "Allow".' : 'Connecting to the box'), 700);
  try {
    const r = await post('/start');
    clearTimeout(asking);
    if (!r.ok) throw new Error(r.status === 409 ? `Not started: ${await r.text()}.` : `${box} cannot be reached: ${await r.text()}.`);
    ({ run, box } = await r.json());
    live = true;
    startedAt = performance.now();
    $('send').textContent = 'Stop sending';
    $('send').classList.add('live');
    pushSettings();
  } catch (e) {
    clearTimeout(asking);
    if (e instanceof TypeError && PUBLIC) { idle(); $('helper').showModal(); }
    else status(e instanceof TypeError ? 'server.py is not running. Start it and try again.' : e.message, true);
  }
  $('send').disabled = false;
}
async function stop(error) {
  if (!live) return;
  live = false;
  pushSettings();
  $('send').textContent = 'Send to the box';
  $('send').classList.remove('live');
  if (error) status(error, true); else idle();
  await new Promise(r => setTimeout(r, 120)); // let frames on the way pass, then go dark
  post('/stop').catch(() => {});
}
function showSent(count, other) {
  if (!live) return;
  $('note').textContent = other ? 'Another program on this computer sends to the box too. That makes it flicker, so stop one of them.' : LIVE_NOTE;
  $('note').classList.toggle('bad', other);
  const s = (performance.now() - startedAt) / 1000, limit = +$('stopAfter').value;
  if (limit && s >= limit) return stop();
  const left = limit ? `, stops in ${Math.ceil(limit - s)} s` : '';
  status(`Sending to ${box}: ${count} frames, ${Math.round(count * PACKET_MB)} MB${left}`);
}
$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('command').textContent);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy the line'; }, 2000);
};
$('send').onclick = () => (live ? stop() : start());

showSettings();
startEngine();
engine.postMessage({ type: 'thumbs', list: PATTERNS.filter(p => p.code && !p.lang).map(({ id, code }) => ({ id, code })) });
choose(true);
idle();
let version;
async function checkServer() { // reload when the app's own files change
  try {
    const i = await (await fetch('/info')).json();
    scriptError = i.script_error || '';
    if (box !== i.box) { box = i.box; if (!live) idle(); }
    if (version && i.version !== version && !live && document.activeElement !== $('code')) location.reload();
    version ??= i.version;
  } catch { /* the server restarts, try again */ }
  setTimeout(checkServer, 2000);
}
if (!PUBLIC) checkServer(); // a public page must not knock on the visitor's computer unasked

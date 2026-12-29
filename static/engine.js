// Runs in a worker: computes frames at a fixed rate, shows them, and sends them if asked.
// A worker keeps its pace when the tab is in the background.
import { makeModel } from './model.js';
import { letters, pages, fontReady } from './letters.js';
import { makeRelief, neon } from './relief.js';
import { makeFigure, build, stand, fill, AT } from './pose.js';
import { openBox } from './box.js';
import { createWorld } from './sandbox.js';
import { makeBody } from './draw-body.js';
import { makeSound } from './sound.js';

const N = 20, LEDS = N * N * N;
const GAMMA = 2.2; // the firmware passes values on unchanged, LEDs are linear, eyes are not

const colour = [1, 0.3, 0.1], options = {}; // both change while a pattern runs
const state = { fps: 30, speed: 1, paused: false, brightness: 0.8, sending: false, server: '', model: { size: 1, spin: 6, look: 'solid', paint: 'rainbow' } };
let program = null, t = 0, next = 0, inFlight = 0, number = 0, box = null; // box: the direct connection, without it frames go to server.py

const table = new Uint8Array(1025);
function buildTable() {
  for (let i = 0; i <= 1024; i++) table[i] = Math.round(255 * Math.pow((i / 1024) * state.brightness, GAMMA));
}
buildTable();

function hsv(h, s, v) {
  h = (((h % 1) + 1) % 1) * 6;
  v = Math.min(1, Math.max(0, v));
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), u = v * (1 - s * (1 - f));
  return [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][i % 6];
}
const dist = (x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c);

// What a game tells the page: its points, whether it is over, and which options were on at any moment of it.
// Nothing is told before the program is live, and a game counts as started with its first report after that or the first key.
function gameReport() {
  let game = null, told = false;
  const tell = () => { told = true; postMessage({ type: 'score', ...game, used: { ...game.used } }); };
  const report = {
    live: false,
    score(points, over = false) {
      if (!game || (!points && !over)) game = { used: {} }; // score(0) starts a new game
      game.points = Number(points); game.over = Boolean(over);
      report.watch();
      if (report.live) tell();
    },
    watch() {
      if (!game || game.over) return;
      for (const id in options) if (options[id]) game.used[id] = true;
    },
    key() { if (game && !told) tell(); },
  };
  return report;
}

// filled digits, centred on the front of the box: a list of [x, y]
const DIGITS = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71111', 8: '75757', 9: '75717', ':': '02020' };
function digits(text) {
  const signs = [...String(text)].filter(c => DIGITS[c]).slice(0, 4), n = signs.length, gap = n < 3 ? 2 : 1, cells = [];
  const wide = Math.min(3, Math.floor((20 - (n - 1) * gap) / (3 * n))), high = 3, left = Math.floor((20 - n * 3 * wide - (n - 1) * gap) / 2);
  signs.forEach((c, i) => {
    for (let y = 0; y < 5 * high; y++) for (let x = 0; x < 3 * wide; x++) if (DIGITS[c][Math.floor(y / high)] >> (2 - Math.floor(x / wide)) & 1) cells.push([left + i * (3 * wide + gap) + x, 2 + y]);
  });
  return cells;
}

let world = null; // of the Sandbox. It stays while something else is shown and while its code is edited
function openWorld(materials, reactions, start) {
  if (world) world.use({ materials, reactions });
  else world = createWorld({ materials, reactions, start, seed: Date.now(), news: m => postMessage({ type: 'sandbox', ...m }) });
  return world;
}

// The line of the visitor's code where an error happened, from the list of calls that comes with it. 0 if the browser does not tell
const lineIn = e => +(/(?:<anonymous>|> Function):(\d+):\d+/.exec(e?.stack)?.[1] ?? 0);
const FIRST = (() => { try { new Function('a', 'return function (b) { throw new Error(); }')()(); } catch (e) { return lineIn(e); } })(); // what the first line of the code counts as
const lineOf = e => (FIRST && lineIn(e) ? Math.max(0, lineIn(e) - FIRST + 1) : 0);
let printed = -1000;
const print = (...what) => { // console.log() of the visitor's code shows up below the code window too
  console.log(...what);
  if (performance.now() - printed > 250) { printed = performance.now(); postMessage({ type: 'print', text: what.map(w => (typeof w === 'object' ? JSON.stringify(w) : String(w))).join(' ').slice(0, 200) }); }
};

function compile(code, quiet, set = options) {
  const game = gameReport();
  const tell = data => { if (game.live) postMessage({ type: 'tell', data }); }; // to the other player
  const sandbox = quiet ? (materials, reactions, start) => createWorld({ materials, reactions, start }) : openWorld;
  // score, digits, letters, pages, tell, sandbox and person are handed in one level further out, so that code with its own variables of these names still runs
  const make = new Function('score', 'digits', 'letters', 'pages', 'tell', 'sandbox', 'person', 'console', `return function (hsv, dist, colour, say, options) { ${code}
;return { voxel: typeof voxel === 'function' ? voxel : null, frame: typeof frame === 'function' ? frame : null, key: typeof key === 'function' ? key : null,
  release: typeof release === 'function' ? release : null, touch: typeof touch === 'function' ? touch : null, aim: typeof aim === 'function' ? aim : null, hear: typeof hear === 'function' ? hear : null }; }`)(game.score, digits, letters, pages, tell, sandbox, { build, stand, fill, AT }, quiet ? console : { ...console, log: print });
  const p = make(hsv, dist, colour, text => { if (!quiet) postMessage({ type: 'say', text: String(text) }); }, set);
  if (!p.voxel) throw new Error('The code needs a function called voxel(x, y, z, t).');
  render(p, 0, 1 / 30, !quiet); // fails here rather than while it is live
  const { key } = p;
  if (key) p.key = (name, player) => { game.key(); key(name, player); };
  return Object.assign(p, { game });
}

function modelProgram(model, coloured) { // a 3D file or the camera
  let time = 0; // the speed slider belongs to the patterns, a model has its own
  return { model, render(_, __, set = state.model) {
    const dt = 1 / state.fps;
    time += dt;
    const out = new Uint8Array(LEDS * 3);
    model.draw(set, dt, (i, level, y, r, g, b, z = Math.floor(i / 400)) => { // z: how far behind the front of the model, also when it is turned
      if (model.shade && set.paint !== 'file') level *= model.shade(r, g, b);
      const c = set.paint === 'file' && coloured ? [r * level, g * level, b * level]
        : set.paint === 'depth' ? ((near = 1 - z / (model.far ?? N - 1)) => neon(near).map(v => v * level * (0.65 + 0.35 * Math.max(0, near))))()
        : set.paint === 'one' ? colour.map(v => v * level) : hsv(y / 22 + time / 12, 1, level);
      for (let k = 0; k < 3; k++) out[i * 3 + k] = table[Math.min(1024, c[k] * 1024) | 0];
    });
    return out;
  } };
}

function drawProgram() { // what somebody draws on the page
  const body = makeBody();
  return { hear: body.hear, render() {
    const out = new Uint8Array(LEDS * 3), full = 255 * state.brightness ** GAMMA;
    body.draw(1 / state.fps, (i, r, g, b) => { out[i * 3] = full * r + 0.5; out[i * 3 + 1] = full * g + 0.5; out[i * 3 + 2] = full * b + 0.5; });
    return out;
  } };
}

function micProgram() { // the sound of the microphone
  const sound = makeSound();
  let on = false, told = false;
  return { hear(from) { on = Boolean(from); if (!on) told = false; else from.port.onmessage = ({ data }) => sound.hear(data, from.rate); }, render() {
    const out = Uint8Array.from(sound.draw(1 / state.fps, options, colour, hsv), v => table[Math.min(1024, v * 1024) | 0]);
    if (told !== (told = on && sound.silent > 2)) postMessage({ type: 'say', text: told ? 'No sound arrives. Is the microphone switched off?' : '' });
    return out;
  } };
}

const DARK = { render: () => new Uint8Array(LEDS * 3) };

// Python from the code window
let editing = 0;
async function pythonProgram(code, id) {
  let told = -1000;
  const print = text => { if (id === editing && performance.now() - told > 250) { told = performance.now(); postMessage({ type: 'print', text: String(text).slice(0, 200) }); } };
  const { compilePython } = await import('./python.js'), picture = await compilePython(code, print);
  return { render: time => picture(time).map(v => table[v * 1024 / 255 | 0]) };
}

// While a script on this computer sends, its frames are shown instead, exactly as they arrive, whatever the code window says.
const script = { ear: 0, on: false, shown: false, frame: null, at: 0 };
async function hear() {
  const id = ++script.ear;
  let seq = 0;
  script.on = true;
  while (id === script.ear) {
    try {
      const r = await fetch(state.server + '/incoming?after=' + seq), data = new Uint8Array(await r.arrayBuffer());
      if (id !== script.ear) return;
      if (data.length && seq) { script.frame = data; script.at = performance.now(); } // the first answer may be an old frame
      seq = +r.headers.get('X-Seq') || seq || 1;
    } catch { await new Promise(done => setTimeout(done, 1000)); }
  }
}
function fromScript() {
  const now = script.on && script.frame && performance.now() - script.at < 1500;
  if (script.shown !== Boolean(now)) { script.shown = Boolean(now); postMessage({ type: 'say', text: now ? 'Showing the script that runs on your computer' : '' }); }
  return now && script.frame.slice();
}
function pythonOff() { editing++; script.ear++; script.on = script.shown = false; script.frame = null; }

function render(p, time, dt, first) {
  if (p.render) return p.render(time, dt);
  const out = new Uint8Array(LEDS * 3);
  p.frame?.(time, dt);
  let o = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 3) {
    const c = p.voxel(x, y, z, time);
    if (!c) continue;
    if (first && typeof c[0] !== 'number') throw new Error('voxel() has to give back three numbers in square brackets, like [1, 0.5, 0], or nothing for a dark lamp.');
    for (let k = 0; k < 3; k++) out[o + k] = table[Math.min(1024, Math.max(0, c[k] * 1024)) | 0];
  }
  return out;
}

function flatten(img) { // small picture: the brightest LED along the depth
  const flat = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < LEDS; i++) for (let k = 0; k < 3; k++) {
    const j = (i % 400) * 4 + k;
    flat[j] = Math.max(flat[j], 255 * Math.pow(img[i * 3 + k] / 255, 1 / GAMMA));
  }
  for (let i = 3; i < flat.length; i += 4) flat[i] = 255;
  return flat;
}

async function send(data) {
  if (inFlight > 3) return; // never build up a queue, a late frame is worthless
  inFlight++;
  try {
    const r = await fetch(state.server + '/frame', { method: 'POST', headers: { 'X-VoxelBox': '1', 'X-Run': state.run, 'X-Number': ++number }, body: data });
    const text = await r.text();
    if (state.sending) postMessage(r.ok ? { type: 'sent', ...JSON.parse(text) } : { type: 'sendError', text });
  } catch {
    if (state.sending) postMessage({ type: 'sendError', text: 'server.py is not running any more' });
  }
  inFlight--;
}

function tick() {
  const now = performance.now(), step = 1000 / state.fps;
  if (program) {
    try {
      const dt = state.paused ? 0 : state.speed / state.fps; // a pause keeps showing and sending the same picture
      t += dt;
      const data = fromScript() || render(program, t, dt);
      if (state.sending) box ? box.send(data) : send(data.slice());
      postMessage({ type: 'frame', data, ms: performance.now() - now }, [data.buffer]);
    } catch (e) {
      program = DARK;
      postMessage({ type: 'codeError', text: e.message, line: e.line ?? lineOf(e) });
    }
  }
  next = now - next > 250 ? now + step : next + step;
  setTimeout(tick, Math.max(0, next - performance.now()));
}

onmessage = ({ data: m }) => {
  if (m.type === 'set') {
    Object.assign(state, m.values);
    if (m.values.colour) m.values.colour.forEach((c, i) => { colour[i] = c; });
    if (m.values.options) Object.assign(options, m.values.options);
    if ('brightness' in m.values) buildTable();
    program?.game?.watch();
  } else if (m.type === 'key') {
    if (!state.paused) program?.key?.(m.name, m.player);
  } else if (m.type === 'release') { // also during a pause, or the key would be stuck after it
    program?.release?.(m.name, m.player);
  } else if (m.type === 'aim') {
    program?.aim?.({ x: m.x, y: m.y }, m.player);
  } else if (m.type === 'touch') {
    if (!state.paused || !m.on) program?.touch?.({ from: m.from, to: m.to, on: m.on, tap: m.tap, swipe: m.swipe });
  } else if (m.type === 'hear') {
    program?.hear?.(m.data);
  } else if (m.type === 'box') {
    box?.close();
    box = m.on ? openBox(news => {
      if (news.error) box = null; // not reachable, so frames go to server.py
      postMessage(news);
    }) : null;
  } else if (m.type === 'turn') {
    program?.model?.turn(m.axis, m.degrees);
  } else if (m.type === 'hold') {
    program?.model?.hold(m.on);
  } else if (m.type === 'reset') {
    program?.model?.reset();
  } else if (m.type === 'model') {
    pythonOff();
    program = modelProgram(makeModel(m.vol), m.vol.colour);
    postMessage({ type: 'thumb', id: 'model', flat: flatten(program.render(0, 0, { ...state.model, size: 1 })) });
  } else if (m.type === 'camera') {
    pythonOff();
    program = modelProgram(makeRelief(), true);
  } else if (m.type === 'draw') {
    pythonOff();
    program = drawProgram();
  } else if (m.type === 'mic') {
    pythonOff();
    program = micProgram();
  } else if (m.type === 'relief') {
    const { model } = program ?? {}, body = Boolean(m.relief?.joints);
    if (model?.take && m.relief && body !== Boolean(model.body)) program = modelProgram(body ? makeFigure() : makeRelief(), true); // the visitor changed what the camera shows
    program?.model?.take?.(m.relief, m.glide);
  } else if (m.type === 'python') {
    script.shown = false; // the page forgets its message with every change
    if (m.listen && !script.on) hear();
    const id = ++editing;
    pythonProgram(m.code, id).then(p => {
      if (id !== editing) return; // there is newer code already
      program = p;
      if (m.restart) t = 0;
      postMessage({ type: 'codeOk' });
    }, e => {
      if (id !== editing) return;
      postMessage({ type: 'codeError', text: 'line' in e ? e.message : 'Python could not be loaded. Check your connection, then change something to try again.', line: e.line }); // the last good version keeps running
    });
  } else if (m.type === 'code') {
    pythonOff();
    try {
      program = compile(m.code);
      program.game.live = true;
      if (m.restart) t = 0;
      postMessage({ type: 'codeOk' });
    } catch (e) {
      postMessage({ type: 'codeError', text: e.message, line: lineOf(e), unread: e instanceof SyntaxError }); // the last good version keeps running
    }
  } else if (m.type === 'thumbs') {
    const draw = ({ id, code, options, still }) => {
      const p = compile(code, true, options);
      let img;
      for (let i = 0; i < (still ? 1 : 40); i++) img = render(p, 1 + i / 30, still ? 0 : 1 / 30);
      postMessage({ type: 'thumb', id, flat: flatten(img) });
    };
    for (const one of m.list) if (/\b(letters|pages)\(/.test(one.code)) fontReady.then(() => draw(one)); else draw(one);
  }
};
program = DARK;
next = performance.now();
tick(); // the page now gets a picture all the time, also while something still loads

// The code of the preset Fireflies in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
export const FIREFLIES = `// Fireflies: every light is a firefly that wanders through the box and blinks once a second when it is alone.
// It sees the others that are closer than the range, and tries to blink when they do. Light needs time for the way,
// so a firefly sees the others as they were a moment ago, the further away the longer ago.
// Each one is an oscillator with a phase p, with inertia: inertia * p'' + p' = own + 2 pi * coupling * mean of sin(p of the other, back then - p).
// tests/fireflies.mjs compares it step by step with the Python program it comes from.
const STEPS = 125, DT = 1 / STEPS; // steps in one second, which is one blink of a firefly alone
const SPREAD = 0.05, SHARP = 3; // how different their own rhythms are, and how short a flash is
const PALE = 0.2, EMBER = 0.15; // how much a flash turns to white, and the glow that stays in the dark, so that black always means empty
const DEEP = Math.ceil(10 * 0.5 / DT) + 2; // steps of the past that are kept: enough for the longest range with the longest delay
const SPEND = 7, MOST = 40; // ms and steps one picture may take, or the box would wait too long for it
const TURN = 2 * Math.PI, cell = v => Math.min(19, Math.max(0, Math.floor(v)));
const inside = v => v - 20 * Math.floor(v / 20), way = d => (d > 10 ? d - 20 : d < -10 ? d + 20 : d); // the box is closed like a donut: out on one side is in on the other, and the shortest way may lead through a wall
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TURN * Math.random());

class Swarm {
  constructor(n) {
    this.n = n;
    this.own = Float64Array.from({ length: n }, () => TURN * (1 + SPREAD * gauss())); // the rhythm of each one alone
    this.phase = Float64Array.from({ length: n }, () => TURN * Math.random() - Math.PI); // a flash is at 0
    this.place = Float64Array.from({ length: 3 * n }, () => 20 * Math.random()); // x, y, z of each one
    this.begin(Float64Array.from(this.own));
  }
  begin(pace) { // pace: how fast each phase turns right now
    this.pace = pace;
    this.past = new Float64Array(DEEP * this.n); // the phases of the last steps, filled with the first ones
    for (let s = 0; s < DEEP; s++) this.past.set(this.phase, s * this.n);
    this.now = 0; // where in the past the newest phases are
    this.one = new Int32Array(1024); this.other = new Int32Array(1024); this.far = new Float64Array(1024); // the pairs that see each other, and how far apart they are
    this.pairs = 0; this.seen = new Int32Array(this.n); this.pull = new Float64Array(this.n);
  }
  load(phase, pace, own, place) { // a swarm from somewhere else, for the tests
    this.phase = Float64Array.from(phase); this.own = Float64Array.from(own); this.place = Float64Array.from(place);
    this.begin(Float64Array.from(pace));
  }
  look(range) { // who sees whom. Every pair is tried: the range can be half the box, there a grid would save nothing
    const { n, place } = this, most = range * range;
    this.pairs = 0; this.seen.fill(0);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const x = way(place[3 * a] - place[3 * b]);
      if (x > range || x < -range) continue; // most pairs are out after one look
      const y = way(place[3 * a + 1] - place[3 * b + 1]), z = way(place[3 * a + 2] - place[3 * b + 2]), far = x * x + y * y + z * z;
      if (far > most) continue;
      if (this.pairs === this.one.length) this.grow();
      this.one[this.pairs] = a; this.other[this.pairs] = b; this.far[this.pairs++] = Math.sqrt(far);
      this.seen[a]++; this.seen[b]++;
    }
  }
  grow() {
    for (const list of ['one', 'other', 'far']) { const more = new this[list].constructor(this.pairs * 2); more.set(this[list]); this[list] = more; }
  }
  back(far, delay) { // where in the past the light started that arrives now from so far away
    return (this.now - Math.min(DEEP - 1, Math.round(far * delay / DT)) + DEEP) % DEEP * this.n;
  }
  step({ coupling, inertia, range, delay, diffusion }) {
    const { n, phase, pace, place, pull } = this;
    this.look(range);
    pull.fill(0);
    for (let i = 0; i < this.pairs; i++) { // each of a pair pulls the other, with what it showed when the light left
      const a = this.one[i], b = this.other[i], then = this.back(this.far[i], delay);
      pull[a] += Math.sin(this.past[then + b] - phase[a]);
      pull[b] += Math.sin(this.past[then + a] - phase[b]);
    }
    for (let k = 0; k < n; k++) { // the pace first, then the phase with the new pace: that keeps a swinging system calm
      pace[k] += DT * ((this.own[k] - pace[k] + TURN * coupling * (pull[k] / Math.max(1, this.seen[k]))) / inertia);
      phase[k] += DT * pace[k];
    }
    const jump = Math.sqrt(2 * diffusion * DT); // a random walk
    for (let i = 0; i < 3 * n; i++) place[i] = inside(place[i] + (jump && jump * gauss()));
    this.now = (this.now + 1) % DEEP;
    this.past.set(phase, this.now * n);
  }
  together() { // 1 if all blink at the same moment, near 0 if everyone blinks for itself
    let c = 0, s = 0;
    for (const p of this.phase) { c += Math.cos(p); s += Math.sin(p); }
    return Math.hypot(c, s) / this.n;
  }
}

const light = new Float32Array(24000), heads = new Uint16Array(8000), sum = [new Float64Array(8000), new Float64Array(8000)];
let swarm = null, owed = 0, pictures = 0, told = '';

function frame(t, dt) {
  const n = Math.round(options.count);
  if (swarm?.n !== n) swarm = new Swarm(n);
  owed += dt * STEPS; // 125 steps in a second are not a whole number of steps in a picture, the rest waits for the next one
  const steps = Math.min(MOST, Math.max(0, Math.floor(owed + 0.5))), start = performance.now();
  let took = 0; // the last step
  owed -= steps;
  for (let i = 0; i < steps; i++) {
    const before = performance.now();
    if (i && before - start + took > SPEND) { owed = 0; break; } // the next step would not fit any more. Too many fireflies for this computer: they get slower, the picture stays on time
    swarm.step({ coupling: options.coupling, inertia: options.inertia, range: options.range, delay: options.delay, diffusion: options.diffusion });
    took = performance.now() - before;
  }
  shine(swarm);
  if (pictures++ % 15) return;
  const text = 'Blinking together: ' + Math.round(100 * swarm.together()) + ' %';
  if (text !== told) say(told = text);
}

function shine({ n, phase, place }) { // an LED is lit if a firefly is in it. Several in one share the middle of their phases, taken around the circle
  heads.fill(0); sum[0].fill(0); sum[1].fill(0);
  for (let k = 0; k < n; k++) {
    const i = cell(place[3 * k]) + cell(place[3 * k + 1]) * 20 + cell(place[3 * k + 2]) * 400;
    heads[i]++; sum[0][i] += Math.cos(phase[k]); sum[1][i] += Math.sin(phase[k]);
  }
  const tint = [1, 3, 5].map(i => parseInt(options.tint.slice(i, i + 2), 16)), top = Math.max(...tint) || 1; // '#adff00' is the yellow green of real fireflies
  const hue = tint.map(v => (Math.max(...tint) ? v / top : 1)); // always as bright as it can be, black gives white
  for (let i = 0; i < 8000; i++) {
    if (!heads[i]) continue;
    const flash = (0.5 + 0.5 * Math.cos(Math.atan2(sum[1][i], sum[0][i]))) ** SHARP;
    const white = 0.05 + PALE * flash, level = EMBER + (1 - EMBER) * flash;
    light.set(hue.map(v => level * (v === 1 ? 1 : white + (1 - white) * v)), i * 3);
  }
}

function voxel(x, y, z) {
  const i = x + y * 20 + z * 400;
  return heads[i] ? [light[i * 3], light[i * 3 + 1], light[i * 3 + 2]] : null;
}`;

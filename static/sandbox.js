// The world of the preset Sandbox: 20 x 20 x 20 cells, each holds one material or nothing.
// Which materials there are and how they react stands in the preset itself, in patterns.js. This file only knows how
// powders, liquids, gases and solids move. It knows no page and no worker: the world changes by step() alone, and all that
// people do comes in through hear(), as plain data with the name of a hand. So two people could pour into one world later.
import { WORLDS } from './worlds.js';

const N = 20, W = N + 2, ALL = W * W * W; // one cell of wall on every side: nothing can leave, and nobody has to check for the end
const RATE = 30, TAPS = 4, TURN = 30; // steps per second, taps at most, pictures it takes to turn the world over
const NOTHING = 0, EDGE = 1, SAME = -1;
const POWDER = 1, LIQUID = 2, GAS = 3, SOLID = 4, TYPES = { powder: POWDER, liquid: LIQUID, gas: GAS, solid: SOLID };
const STRIDE = [1, W, W * W];
const at = (x, y, z) => x + 1 + (y + 1) * W + (z + 1) * W * W;
const place = c => [c % W - 1, Math.floor(c / W) % W - 1, Math.floor(c / W / W) - 1];
const WAYS = Array.from({ length: 27 }, (_, i) => (i % 3 - 1) + (Math.floor(i / 3) % 3 - 1) * W + (Math.floor(i / 9) - 1) * W * W);

// the six ways down: the four sides, and the layers from the lowest to the highest
const DOWNS = [0, 1, 2].flatMap(axis => [1, -1].map(sign => {
  const [u, v] = STRIDE.filter((_, i) => i !== axis), sheet = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) sheet.push(at(0, 0, 0) + i * u + j * v);
  const layers = Array.from({ length: N }, (_, i) => (sign > 0 ? N - 1 - i : i) * STRIDE[axis]);
  return { down: sign * STRIDE[axis], sides: [u, v, -u, -v], corners: [u + v, v - u, -u - v, u - v], sheet, layers }; // a corner lies between its side and the next one
}));
const FLOOR = DOWNS[2]; // y grows downwards

const BRUSH = Object.fromEntries([1, 3, 5].map(size => { // the cells of a round brush
  const cells = [], h = (size - 1) / 2;
  for (let z = -h; z <= h; z++) for (let x = -h; x <= h; x++) if (x * x + z * z <= size * size / 4 + 0.5) cells.push([x, z]);
  return [size, cells];
}));
const HOPS = [1, 3, 7, 9, 11, 13, 17, 19, 21, 23, 27, 29]; // with these, going round and round meets each of 400 cells once
const AMOUNT = { 1: 0.8, 3: 0.35, 5: 0.25 }; // how much of the brush falls in one step

// where a line from the eye goes into the box and out again, or nothing if it passes by
export function through(from, way) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = (-0.5 - from[i]) / way[i], b = (N - 0.5 - from[i]) / way[i];
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1 ? [t0, t1] : null;
}

// turns the two lists of the preset into quick tables, and says in plain words what is wrong with them
function readTables(materials, reactions) {
  const names = ['nothing', 'edge', ...Object.keys(materials)], n = names.length;
  if (n > 200) throw new Error('That are too many materials, 198 is the most.');
  const list = names.map((id, i) => (i < 2 ? { name: id } : materials[id]));
  const find = (id, where) => {
    const i = names.indexOf(id);
    if (i < 0) throw new Error(`${where}: there is no material called "${id}".`);
    return i;
  };
  const type = Uint8Array.from(list, (m, i) => {
    if (i > 1 && !TYPES[m.is]) throw new Error(`The material "${names[i]}" needs is: 'powder', 'liquid', 'gas' or 'solid'.`);
    if (i > 1 && !Array.isArray(m.tint)) throw new Error(`The material "${names[i]}" needs a tint, like [1, 0.5, 0].`);
    return TYPES[m.is] ?? 0;
  });
  const tints = list.map(m => (!m.tint ? [] : Array.isArray(m.tint[0]) ? m.tint : [m.tint]));
  const weight = list.map(m => m.weight ?? 10);
  const t = {
    names, list, type, tints, n,
    slow: Float64Array.from(list, m => m.slow ?? 0),
    ends: Float64Array.from(list, m => (m.lasts ? 1 / (m.lasts * RATE) : 0)), // the chance per step
    dries: Float64Array.from(list, m => (m.dries ? 1 / (m.dries * RATE) : 0)),
    becomes: list.map((m, i) => (m.lasts ? find(m.becomes ?? 'nothing', `The material "${names[i]}"`) : 0)),
    drinks: list.map((m, i) => (m.drinks ? find(m.drinks, `The material "${names[i]}"`) : 0)),
    flower: list.map((m, i) => (m.flower ? find(m.flower, `The material "${names[i]}"`) : 0)),
    pass: new Uint8Array(n * n), // may the first go where the second is? 1 at once, 2 slowly, because they have to change places
    pairs: new Array(n * n).fill(null), reacts: new Uint8Array(n),
  };
  for (let a = 2; a < n; a++) for (let b = 0; b < n; b++) {
    const heavier = weight[a] > weight[b];
    t.pass[a * n + b] = b === NOTHING ? 1 : b === EDGE ? 0 : type[a] === GAS ? (type[b] === LIQUID ? 2 : 0)
      : type[b] === GAS ? 1 : heavier && (type[b] === LIQUID || (type[a] === LIQUID && type[b] === POWDER)) ? 2 : 0;
  }
  reactions.forEach((row, i) => {
    const where = `Reaction ${i + 1}`, [one, two, toOne, toTwo, speed, extra] = row;
    if (!(speed > 0)) throw new Error(`${where}: the fifth entry is the speed, a number up to 100.`);
    const into = id => (id === 'same' ? SAME : find(id, where));
    for (const a of [one].flat().map(id => find(id, where))) for (const b of [two].flat().map(id => find(id, where))) {
      if (a < 2 && b < 2) throw new Error(`${where}: it needs at least one material.`);
      const add = (p, q, toP, toQ) => {
        if (p < 2) return; // nothing and the walls do not act by themselves
        t.reacts[p] = 1;
        (t.pairs[p * n + q] ??= []).push({ a: toP, b: q === EDGE ? SAME : toQ, chance: speed / 100, extra: extra ? find(extra, where) : 0 });
      };
      add(a, b, into(toOne), into(toTwo));
      if (a !== b) add(b, a, into(toTwo), into(toOne));
    }
  });
  return t;
}

// news(m) tells the page what it has to show: the palette, what was found, and how many taps are open
export function createWorld({ materials, reactions, seed = 1, start = '', news = () => {} }) {
  let table = readTables(materials, reactions), { type, pass, pairs, n } = table;
  const kind = new Uint8Array(ALL).fill(EDGE), tone = new Uint8Array(ALL); // what is there, and its own shade, which moves with it
  const note = new Uint8Array(ALL), way = new Uint8Array(ALL); // steps left to fly and where to. Solids: 1 while they fall. Plants: how far they still grow
  const done = new Uint8Array(ALL), flow = new Int32Array(ALL).fill(-99); // who has had its turn in this step, and when something fell through here last
  const inside = [];
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) inside.push(at(x, y, z));
  let counts = new Int32Array(256);
  for (const c of inside) kind[c] = NOTHING;
  counts[NOTHING] = inside.length;

  let state = seed >>> 0 || 1, time = 0, stamp = 0, rest = 0, steps = 0; // state: of the random numbers
  let gravity = null, ground = FLOOR, main = FLOOR, { down, sides, corners } = FLOOR; // ground: where down is in this step, main: where it mostly is
  let taps = [], springs = [], turning = 0;
  const hands = new Map(), found = new Set(), order = Uint16Array.from({ length: N * N }, (_, i) => i);

  // the same seed always gives the same world
  function random() {
    state = state + 0x6d2b79f5 | 0;
    let v = Math.imul(state ^ state >>> 15, 1 | state);
    v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v;
    return ((v ^ v >>> 14) >>> 0) / 4294967296;
  }
  const below = max => Math.floor(random() * max);

  function put(c, k) {
    counts[kind[c]]--; counts[k]++;
    kind[c] = k; tone[c] = below(256); done[c] = stamp;
    note[c] = table.drinks[k] ? 3 + below(table.list[k].tall ?? 8) : type[k] === SOLID ? 1 : 0;
  }
  function swap(a, b) {
    let v = kind[a]; kind[a] = kind[b]; kind[b] = v;
    v = tone[a]; tone[a] = tone[b]; tone[b] = v;
    v = note[a]; note[a] = note[b]; note[b] = v;
    v = way[a]; way[a] = way[b]; way[b] = v;
    done[a] = done[b] = stamp;
  }
  function fall(a, b) { swap(a, b); flow[a] = flow[b] = time; }
  const may = (k, c) => pass[k * n + kind[c]];
  const loose = k => type[k] === POWDER || type[k] === LIQUID;

  function burst(c, size) { // everything loose around flies away from here, rather up than down
    const [x, y, z] = place(c);
    for (let k = -size; k <= size; k++) for (let j = -size; j <= size; j++) for (let i = -size; i <= size; i++) {
      if (i * i + j * j + k * k > size * size || Math.min(x + i, y + j, z + k) < 0 || Math.max(x + i, y + j, z + k) >= N) continue;
      const a = at(x + i, y + j, z + k);
      if (!loose(kind[a])) continue;
      note[a] = 2 + below(2 * size);
      way[a] = Math.sign(i) + 1 + (j > 0 ? 6 : 0) + (Math.sign(k) + 1) * 9;
    }
  }
  function shake() {
    for (const c of inside) if (loose(kind[c])) {
      const w = below(27);
      note[c] = 3 + below(9);
      way[c] = Math.floor(w / 3) % 3 === 2 && random() < 0.6 ? w - 6 : w;
    }
  }

  // one cell has its turn
  function act(c) {
    const k = kind[c];
    if (table.ends[k] && random() < table.ends[k]) {
      const to = table.becomes[k];
      put(c, to); discover(to);
      return table.list[k].pushes && burst(c, table.list[k].pushes);
    }
    const beside = c + (table.reacts[k] || table.drinks[k] ? [down, -down, ...sides][below(6)] : 0);
    if (table.reacts[k] && react(c, beside)) return;
    if (table.drinks[k] && kind[beside] === table.drinks[k] && random() < 0.15) return grow(c, beside, k);
    if (table.dries[k]) return kind[c - down] === NOTHING && random() < table.dries[k] ? put(c, NOTHING) : undefined;
    if (type[k] === SOLID) return note[c] ? land(c, k) : undefined;
    if (note[c]) return fly(c);
    if (type[k] === GAS) return rise(c, k);
    if (type[k] === POWDER && table.slow[k] && random() < table.slow[k]) return;
    const under = may(k, c + down);
    if (under) return under === 1 || random() < 0.5 ? fall(c, c + down) : undefined;
    const first = below(4), step = random() < 0.5 ? 1 : 3;
    if (type[k] === LIQUID && table.slow[k] && random() < table.slow[k]) return;
    for (let i = 0; i < 4; i++) { // slide down the slope
      const s = c + sides[(first + i * step) & 3];
      if (may(k, s) && may(k, s + down)) return fall(c, s + down);
    }
    for (let i = 0; i < 4; i++) { // or over a corner, but not through a gap between two walls
      const j = (first + i * step) & 3, s = c + corners[j];
      if (may(k, s) && may(k, s + down) && (may(k, c + sides[j]) || may(k, c + sides[(j + 1) & 3]))) return fall(c, s + down);
    }
    if (type[k] === LIQUID) level(c, k, first, step);
  }
  function react(c, other) {
    const list = pairs[kind[c] * n + kind[other]];
    if (!list) return false;
    for (const r of list) {
      if (random() >= r.chance) continue;
      const spot = r.extra ? freeBeside(c, other) || freeBeside(other, c) : 0;
      if (r.extra && !spot) continue; // no room for what comes out, so it has to wait
      if (r.a !== SAME) { put(c, r.a); discover(r.a); }
      if (r.b !== SAME) { put(other, r.b); discover(r.b); }
      if (spot) { put(spot, r.extra); discover(r.extra); }
      return true;
    }
    return false;
  }
  function freeBeside(c, not) {
    if (kind[c] === EDGE) return 0;
    const first = below(6), six = [down, sides[0], sides[1], -down, sides[2], sides[3]];
    for (let i = 0; i < 6; i++) { const s = c + six[(first + i) % 6]; if (kind[s] === NOTHING && s !== not) return s; }
    return 0;
  }
  function level(c, k, first, step) { // a liquid goes towards the nearest place where it can go down
    let best = 0, near = N + 1;
    for (let i = 0; i < 4; i++) {
      const d = sides[(first + i * step) & 3];
      for (let j = 1, s = c + d; j < near && may(k, s); j++, s += d) if (may(k, s + down)) { best = d; near = j; }
    }
    if (best) swap(c, c + best);
    else if (random() < 0.2 && may(k, c + sides[first]) === 1) swap(c, c + sides[first]); // and wanders a little where it cannot
  }
  function rise(c, k) {
    if (table.slow[k] && random() < table.slow[k]) return;
    const s = sides[below(4)], up = may(k, c - down);
    if (up && random() < 0.7) return swap(c, c - down);
    if (may(k, c + s) && may(k, c + s - down)) return swap(c, c + s - down);
    if (may(k, c + s) === 1) swap(c, c + s);
  }
  function fly(c) {
    note[c]--;
    const to = c + WAYS[way[c]], t = kind[to];
    if (to !== c && (t === NOTHING || type[t] === GAS || loose(t))) fall(c, to);
  }
  function land(c, k) { // a solid falls straight down and stays where it lands
    if (may(k, c + down)) return fall(c, c + down);
    if (time - flow[c + down] > 2) note[c] = 0;
  }
  function grow(c, water, k) { // a plant drinks a cell of water and is one cell taller at the top
    let tip = c;
    while (kind[tip - down] === k) tip -= down;
    const next = tip - down, left = note[tip];
    if (!left || (kind[next] !== NOTHING && next !== water)) return;
    let spot = next, to = left === 1 ? table.flower[k] || k : k;
    if (left > 1 && random() < 0.35) { // a leaf at the side
      const s = tip + sides[below(4)];
      if (kind[s] === NOTHING) { spot = s; to = k; }
    }
    if (spot !== water) put(water, NOTHING);
    put(spot, to);
    note[spot] = spot === next && to === k ? left - 1 : 0; // 0: it does not grow on from here
    discover(to);
  }
  function discover(k) {
    if (k < 2 || !table.list[k].tip || found.has(table.names[k])) return;
    found.add(table.names[k]);
    news({ found: table.names[k] });
  }

  function step() {
    time++;
    stamp = stamp % 255 + 1;
    if (stamp === 1) done.fill(0);
    if (gravity) lean();
    for (const s of springs) spring(s);
    for (const t of taps) if (counts[NOTHING] > 800) drop(table.names.indexOf(t.material), t.x, t.z, t.size); // a tap stops before the box is full
    for (const h of hands.values()) if (h.on) pour(h);
    // in a new order each time, or everything would drift to one side
    for (let i = order.length - 1; i > 0; i--) { const j = below(i + 1), v = order[i]; order[i] = order[j]; order[j] = v; }
    for (const layer of ground.layers) { // from the lowest one up, so that a falling column keeps together
      const hop = HOPS[below(HOPS.length)];
      for (let i = 0, j = below(order.length); i < order.length; i++, j = (j + hop) % order.length) {
        const c = ground.sheet[order[j]] + layer;
        if (kind[c] !== NOTHING && done[c] !== stamp) act(c);
      }
    }
  }
  function lean() { // on a slope, down is sometimes the one and sometimes the other wall. A little friction keeps things in place
    const size = gravity.map(Math.abs), most = Math.max(...size), share = size.map(v => Math.max(0, v - 0.35 * most));
    let r = random() * (share[0] + share[1] + share[2]), axis = 0;
    while (axis < 2 && (r -= share[axis]) >= 0) axis++;
    const side = a => DOWNS[a * 2 + (gravity[a] < 0 ? 1 : 0)];
    ground = side(axis); main = side(size.indexOf(most));
    ({ down, sides, corners } = ground);
  }

  // what comes in: hands, taps and springs
  function drop(k, x, z, size) { // from the top of the box
    if (k < 2 || (type[k] === SOLID && time % 5)) return;
    const amount = type[k] === SOLID ? 1 : AMOUNT[size] * (table.list[k].pour ?? 1);
    for (const [i, j] of BRUSH[size]) {
      if (Math.min(x + i, z + j) < 0 || Math.max(x + i, z + j) >= N || random() >= amount) continue;
      const c = at(x + i, 0, z + j);
      if (type[kind[c]] === GAS) { const s = freeBeside(c, 0); if (s) swap(c, s); } // steam under the lid makes room
      if (kind[c] !== NOTHING) continue;
      put(c, k); flow[c] = time;
    }
  }
  function pour(h) {
    if (h.material === 'eraser') {
      if (time % 3 === 0) look(h); // digs on along the line
      const r = (h.size - 1) / 2, [x, y, z] = h.hit;
      for (let k = -r; k <= r; k++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.min(x + i, y + j, z + k) < 0 || Math.max(x + i, y + j, z + k) >= N) continue;
        const c = at(x + i, y + j, z + k);
        if (kind[c] !== NOTHING) put(c, NOTHING);
      }
      return;
    }
    const k = table.names.indexOf(h.material);
    if (k < 2) return;
    if (type[k] !== GAS) return drop(k, h.hit[0], h.hit[2], h.size);
    const [x, y, z] = h.free; // a gas would never come down, so it starts right where you point, close to the slope there
    for (const [i, j] of BRUSH[h.size]) {
      if (Math.min(x + i, z + j) < 0 || Math.max(x + i, z + j) >= N || random() >= AMOUNT[h.size]) continue;
      let c = at(x + i, y, z + j);
      for (let d = 0; d < h.size && kind[c] === NOTHING && kind[c + W] === NOTHING; d++) c += W;
      for (let d = 0; d < 3 && kind[c] !== NOTHING && kind[c] !== EDGE; d++) c -= W;
      if (kind[c] === NOTHING) put(c, k);
    }
  }
  function spring(s) {
    if (s.turn) { if (time % s.turn === 0 && !turning) turning = TURN; return; }
    const k = table.names.indexOf(s.material);
    if (k < 2 || time % s.every >= s.lasts || random() >= s.chance || counts[k] >= s.most || counts[NOTHING] < 3000) return;
    let c = s.cloud ? at(below(N), 0, below(N)) : at(s.x + below(2), s.y, s.z + below(2));
    while (kind[c] === k || type[kind[c]] === SOLID) c -= W; // a crater that has grown over opens again further up
    if (kind[c] !== NOTHING) return;
    put(c, k); flow[c] = time;
    if (s.toss) { note[c] = 1 + below(s.toss); way[c] = below(3) + below(3) * 9; } // thrown up
  }

  // where a hand points
  const rests = c => kind[c] > 1 && type[kind[c]] !== GAS && time - flow[c] > 2; // what still falls does not count, or a stream would be in its own way
  function look(h) {
    if (h.ray) {
      const { from, way: to } = h.ray, span = through(from, to);
      if (!span) return false;
      h.hit = h.free = null;
      const floor = to[1] > 0 ? (N - 1 - from[1]) / to[1] : Infinity, end = Math.max(span[0] + 0.02, Math.min(span[1], floor + 0.01));
      for (let i = 0, last = Math.ceil((end - span[0]) / 0.2); i <= last; i++) {
        const t = i < last ? span[0] + 0.01 + i * 0.2 : end;
        const p = from.map((v, i) => Math.max(0, Math.min(N - 1, Math.round(v + to[i] * t))));
        if (rests(at(...p))) { h.hit = p; h.free ??= p; return true; }
        h.free = p;
      }
      h.hit = h.free;
      return Boolean(h.hit);
    }
    const [x, , z] = h.hit; // moved by keys: the top of what lies there
    let y = 0;
    while (y < N && !rests(at(x, y, z))) y++;
    h.hit = [x, Math.min(y, N - 1), z]; h.free = [x, Math.max(0, y - 1), z];
    return true;
  }
  const newHand = () => ({ hit: [9, 19, 9], free: [9, 19, 9], ray: null, on: false, material: '', size: 3, seen: 0, held: new Map() });
  function hand(who, m) {
    if (!hands.has(who)) hands.set(who, newHand());
    const h = hands.get(who), was = h.on;
    if (typeof m.material === 'string') h.material = m.material;
    if (BRUSH[m.size]) h.size = m.size;
    if (Array.isArray(m.away)) h.away = m.away;
    if (m.ray) { h.ray = m.ray; look(h); h.seen = 90; }
    if ('on' in m) h.on = Boolean(m.on);
    if (m.on === false) h.held.clear();
    if (m.tap && h.on && !was) { h.on = false; tap(h); }
    if (m.gone) h.seen = 0;
  }
  function tap(h) { // opens one, or closes the one that is there
    const [x, , z] = h.hit, open = taps.findIndex(t => Math.abs(t.x - x) < 2 && Math.abs(t.z - z) < 2), k = table.names.indexOf(h.material);
    if (open >= 0) taps.splice(open, 1);
    else if (k < 2) return;
    else if (taps.length >= TAPS) return news({ say: `${TAPS} taps are the most. Press on one to close it.` });
    else taps.push({ x, z, material: h.material, size: h.size });
    news({ taps: taps.length });
  }
  function walk(h) { // the keys that are held move the place, seen from the viewer
    const [ax, az] = h.away ?? [0, 1], ways = { up: [ax, az], down: [-ax, -az], right: [az, -ax], left: [-az, ax] };
    for (const [name, age] of h.held) {
      h.held.set(name, age + 1);
      if (!ways[name] || (age && (age < 8 || age % 2))) continue; // one cell at once, then on and on
      const [x, y, z] = h.hit, go = (v, d) => Math.max(0, Math.min(N - 1, v + d));
      h.hit = [go(x, ways[name][0]), y, go(z, ways[name][1])];
    }
    if (h.held.size) { h.ray = null; h.seen = 90; look(h); }
  }

  function empty() {
    for (const c of inside) if (kind[c]) put(c, NOTHING);
    taps = []; springs = []; turning = 0;
    news({ taps: 0 });
  }
  function set(c, k) { put(c, k); if (!table.drinks[k]) note[c] = 0; } // fixed where it is, also in the air
  function load(name) {
    empty();
    WORLDS[name]?.({
      fill(id, where) { const k = table.names.indexOf(id); if (k >= 0) for (const c of inside) if (where(...place(c))) set(c, k); },
      spring: s => springs.push(s), random,
    });
  }
  function turnOver() { // half a turn, like an hourglass: every cell changes places with the one opposite
    for (const a of inside) {
      const [x, y, z] = place(a), b = at(N - 1 - x, N - 1 - y, z);
      if (a < b) swap(a, b);
    }
    taps = taps.map(t => ({ ...t, x: N - 1 - t.x }));
  }
  const ORDERS = { shake, empty, closeTaps() { taps = []; news({ taps: 0 }); }, turn() { turning ||= TURN; }, step() { steps++; } };

  // the light of each LED, and a hint of it for a moment longer, so that nothing flickers hard
  const light = new Float32Array(N * N * N * 3);
  let pictures = 0;
  const open = k => k === NOTHING || type[k] === GAS || table.list[k].clear;
  function depth(c) { // bright at the surface and faint inside, so that a full box can still be looked into
    const up = main.down;
    if (kind[c - up] === EDGE || open(kind[c - up])) return 1;
    let edge = false;
    for (const d of [up, ...main.sides]) { const k = kind[c + d]; if (k === EDGE) edge = true; else if (open(k)) return 0.72; }
    return edge ? 0.4 : 0.17;
  }
  function draw() {
    pictures++;
    const done = 1 - turning / TURN, angle = turning ? Math.PI * done * done * (3 - 2 * done) : 0, cos = Math.cos(angle), sin = Math.sin(angle), m = (N - 1) / 2;
    let o = 0;
    for (const c of inside) {
      let from = c;
      if (turning) {
        const [x, y, z] = place(c), i = Math.round(m + (x - m) * cos + (y - m) * sin), j = Math.round(m - (x - m) * sin + (y - m) * cos);
        from = i < 0 || j < 0 || i >= N || j >= N ? 0 : at(i, j, z);
      }
      const k = kind[from];
      let tint = null, l = 0;
      if (k > 1) {
        const all = table.tints[k], s = tone[from] / 255, look = table.list[k];
        tint = all[tone[from] % all.length];
        l = look.glow ? 0.8 + 0.2 * Math.sin(pictures * 0.13 + s * 40) : look.clear ? 1 : (0.68 + 0.32 * s) * depth(from);
      }
      const soft = type[k] === GAS || k === NOTHING ? 0.35 : 0.75; // things appear at once, flames and what is gone fade
      for (let i = 0; i < 3; i++, o++) light[o] += ((tint ? tint[i] * l : 0) - light[o]) * soft;
    }
    for (const t of taps) mark(t.x, 0, t.z, t.size, colourOf(t.material), 0.55 + 0.25 * Math.sin(pictures * 0.1));
    for (const h of hands.values()) {
      if (h.seen > 0 && !h.on) h.seen--;
      if (!h.seen && !h.on) continue;
      const c = colourOf(h.material), [x, , z] = h.hit;
      if (h.material === 'eraser') { mark(...h.hit, h.size, c, 0.8); continue; }
      mark(x, 0, z, h.size, c, 0.6);
      let y = 0;
      while (y < N && !rests(at(x, y, z))) y++;
      mark(x, Math.max(0, y - 1), z, 1, [1, 1, 1], 0.7); // where it will land
    }
  }
  const colourOf = id => table.tints[table.names.indexOf(id)]?.[0] ?? [1, 1, 1];
  function mark(x, y, z, size, colour, l) {
    for (const [i, j] of BRUSH[size]) {
      if (Math.min(x + i, z + j) < 0 || Math.max(x + i, z + j) >= N) continue;
      const o = (x + i + y * N + (z + j) * N * N) * 3;
      for (let k = 0; k < 3; k++) light[o + k] = Math.max(light[o + k], colour[k] * l);
    }
  }

  const palette = () => news({ palette: table.list.slice(2).map((m, i) => ({ id: table.names[i + 2], name: m.name ?? table.names[i + 2], is: m.is, tint: table.tints[i + 2][0], tip: m.tip })), taps: taps.length });
  const world = {
    frame(t, dt) { // dt 0 is a pause: pouring and looking go on, the world waits
      for (const h of hands.values()) walk(h);
      if (turning) { if (dt && !--turning) turnOver(); } else {
        rest += dt * RATE;
        const now = Math.min(4, Math.floor(rest + 1e-6)) + steps;
        rest = Math.min(1, Math.max(0, rest - Math.floor(rest + 1e-6))); steps = 0;
        if (!now) for (const h of hands.values()) if (h.on) pour(h);
        for (let i = 0; i < now && !turning; i++) step();
      }
      draw();
    },
    voxel(x, y, z) { const o = (x + y * N + z * N * N) * 3; return [light[o], light[o + 1], light[o + 2]]; },
    hear(m) { // from the page: a hand, an order, another world, or how the device is held
      if (m.hand) hand(m.who ?? 'me', m.hand);
      if (Object.hasOwn(ORDERS, m.order)) ORDERS[m.order]();
      if (Object.hasOwn(WORLDS, m.world)) load(m.world);
      if (m.found) for (const id of m.found) found.add(id);
      if ('gravity' in m) { gravity = m.gravity; if (!gravity) { ground = main = FLOOR; ({ down, sides, corners } = FLOOR); } }
      if (m.palette) palette();
    },
    key(name, who = 'me') {
      hand(who, {});
      const h = hands.get(who);
      if (h.held.has(name)) return;
      h.held.set(name, 0);
      if (name === 'pour') h.on = true;
    },
    release(name, who = 'me') {
      const h = hands.get(who);
      if (h?.held.delete(name) && name === 'pour') h.on = false;
    },
    use(next) { // the lists were edited: what is in the box stays, by its name
      const fresh = readTables(next.materials, next.reactions), old = table.names, to = old.map(id => Math.max(0, fresh.names.indexOf(id)));
      table = fresh; ({ type, pass, pairs, n } = table);
      counts = new Int32Array(256);
      for (const c of inside) { kind[c] = to[kind[c]]; counts[kind[c]]++; }
      palette();
    },
    step, load, empty, put: (id, x, y, z) => set(at(x, y, z), table.names.indexOf(id)), get: (x, y, z) => table.names[kind[at(x, y, z)]],
    count: id => (id ? counts[table.names.indexOf(id)] : counts.slice(0, n)), get table() { return table; }, get light() { return light; }, get cells() { return kind; }, get hands() { return hands; }, get taps() { return taps; },
  };
  if (start) load(start);
  return world;
}

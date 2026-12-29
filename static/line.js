// The code of the preset One line in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
export const LINE = `// One line: it starts somewhere and grows without ever lifting the pen, until it has filled the box or its shape.
// Every step goes to one of the 6 LEDs right beside the last one. All curves are worked out here, named after the people who found them:
// David Hilbert 1891, Helge von Koch 1904, Waclaw Sierpinski 1915. How each one is made stands above its function.
const REST = 3, LEAVE = 7, DARK = 0.8; // seconds the finished line stays, runs out again from its start, and the box is dark before the next one
const add = (p, d, n = 1) => p.map((v, i) => v + d[i] * n), mix = (p, q, f) => p.map((v, i) => v + (q[i] - v) * f), back = d => d.map(v => -v);
const turn = 2 * Math.PI, cell = v => Math.min(19, Math.max(0, Math.floor(10 + (v - 10) * 0.999999))); // the box goes from 0 to 20, its middle is 10. The factor keeps left and right alike

function through(points) { // the LEDs under a line through these points, step by step
  const at = points[0].map(cell), way = [[...at]];
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], parts = Math.ceil(4 * Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]), Math.abs(q[2] - p[2]))) || 1;
    for (let n = 1; n <= parts; n++) for (let k = 0; k < 3; k++) {
      const to = cell(p[k] + (q[k] - p[k]) * n / parts);
      while (at[k] !== to) { at[k] += to > at[k] ? 1 : -1; way.push([...at]); }
    }
  }
  return way;
}
const middle = p => p.map(v => v + 0.5); // from the number of an LED to the middle of it

// Hilbert curve. A cube is filled from one corner to the next one along a, by 8 cubes of half the size that do the same, each turned so that it
// ends where the next one begins. That halves 20 to 10 and to 5, and 5 cannot be halved. So the smallest cubes have 5 x 5 x 5 LEDs and this
// way through them, from corner to corner as well: a, b, c are the three directions, capital letters go back. A computer search found it, it goes straight on only once.
const SMALL = 'acacAbABCbbcaCBCAbabAbcBabCacBCBababAcBabcABaBACAcbcbCABAbcacABCacabaCBabcBABaCABacBAbAbCABAbcaBABCacaCbCaBcaCbCbCBABAbcaBaC';
function cube(n, p, a, b, c, way) {
  const [A, B, C] = [a, b, c].map(back), h = n / 2, e = h - 1, at = (x, y, z) => add(add(add(p, a, x), b, y), c, z);
  if (n === 1) way.push(p);
  else if (n === 5) { way.push(p); for (const s of SMALL) way.push(p = add(p, { a, b, c, A, B, C }[s])); }
  else {
    cube(h, p, b, c, a, way);
    cube(h, at(0, h, 0), c, a, b, way);
    cube(h, at(0, h, h), a, b, c, way);
    cube(h, at(e, e, h), B, A, c, way);
    cube(h, at(h, 0, h), b, c, a, way);
    cube(h, at(h, h, h), a, b, c, way);
    cube(h, at(n - 1, h, e), C, b, A, way);
    cube(h, at(n - 1, e, 0), B, c, A, way);
  }
  return way;
}
const hilbert = n => cube(n, [0, n - 1, n - 1], [1, 0, 0], [0, -1, 0], [0, 0, -1], []); // from the lower left corner at the back to the lower right one

// Spiral. A square one from the middle to a corner. The next layer winds back to the middle, and so on.
// Between two turns and between two layers one LED stays dark, or it would be a block of light. On 20 LEDs there is room for 10 turns if the gap in the middle is 2 wide.
const spread = p => p.map(v => 2 * v + (v > 4 ? 1 : 0));
function spiral() {
  const flat = [[4, 4]];
  for (let d = [1, 0], long = 1; flat.length < 100; long++) for (let side = 0; side < 2; side++, d = [-d[1], d[0]]) for (let i = 0; i < long && flat.length < 100; i++) flat.push(add(flat[flat.length - 1], d));
  return layers(z => (z % 2 ? flat : [...flat].reverse()));
}
function layers(flat) { // 10 layers of 10 x 10 places, from the back to the front
  const way = [];
  for (let z = 9; z >= 0; z--) for (const p of flat(z)) way.push(middle(spread([...p, z])));
  return through(way);
}

// Zigzag. Rows from left to right, in the next layer from top to bottom, like the threads of a cloth.
function zigzag() {
  const p = [0, 0];
  return layers(z => {
    const along = z % 2, flat = [], goes = p.map(v => (v ? -1 : 1));
    for (let row = 0; row < 10; row++) {
      for (let i = 0; i < 10; i++) { flat.push([...p]); if (i < 9) p[along] += goes[along]; }
      goes[along] *= -1;
      if (row < 9) p[1 - along] += goes[1 - along];
    }
    return flat;
  });
}

// Koch snowflake. Every straight piece gets a tooth on its middle third. The line goes once around in every layer:
// at the back a triangle, then the star, in front the flake. One more stage would have teeth smaller than an LED.
function koch() {
  let flake = [0, 1, 2, 3].map(i => [10 + 9.99 * Math.sin(i * turn / 3), 10 - 9.99 * Math.cos(i * turn / 3)]);
  const way = [], c = Math.cos(turn / 6), s = Math.sin(turn / 6);
  for (let z = 19; z >= 0; z--) {
    if (z === 14 || z === 8) flake = flake.flatMap((p, i) => {
      if (i === flake.length - 1) return [p];
      const third = add(flake[i + 1], p, -1).map(v => v / 3), one = add(p, third), [x, y] = third;
      return [p, one, add(one, [x * c + y * s, y * c - x * s]), add(one, third)];
    });
    for (const [x, y] of flake) way.push([x, y, z + 0.5]);
  }
  return through(way);
}

// Sierpinski triangle. The way through a triangle from the corner p to q: through the small triangle at p, the one at r and the one at q.
// Every small one is done in the same way. A new stage begins every 5 layers, from the back to the front.
function sierpinski() {
  const way = [], go = (n, p, q, r, flat) => {
    if (!n) return flat.push(q);
    const a = mix(p, r, 0.5), b = mix(r, q, 0.5), c = mix(p, q, 0.5);
    go(n - 1, p, a, c, flat); go(n - 1, a, b, r, flat); go(n - 1, b, q, c, flat);
  };
  for (let z = 19; z >= 0; z--) {
    const flat = [[0.05, 19.95]];
    go(4 - Math.floor(z / 5), flat[0], [19.95, 19.95], [10, 0.05], flat);
    if (z % 2 === 0) flat.reverse();
    for (const p of flat) way.push([...p, z + 0.5]);
  }
  return through(way);
}

// Ball of wool. Four turns side by side, then the next four in another direction, on four balls one around the other.
function wool() {
  const way = [];
  let n = 0;
  for (const [r, bundles] of [[3, 2], [5.2, 3], [7.5, 5], [9.8, 9]]) for (let b = 0; b < bundles; b++, n++) {
    const a = n * 2.4, tip = Math.asin(1 - 2 * ((n * 0.618) % 1)) * 0.8; // the golden angle, so that no two bundles lie alike
    const u = [Math.cos(a), 0, Math.sin(a)], v = [-Math.sin(a) * Math.sin(tip), Math.cos(tip), Math.cos(a) * Math.sin(tip)], w = [-Math.sin(a) * Math.cos(tip), -Math.sin(tip), Math.cos(a) * Math.cos(tip)];
    for (let i = 0; i < 4 * 72; i++) {
      const side = (i / 288 - 0.5) * 4.4, wide = Math.sqrt(r * r - side * side), t = i / 72 * turn;
      way.push(add(add(add([10, 10, 10], u, wide * Math.cos(t)), v, wide * Math.sin(t)), w, side));
    }
  }
  return through(way);
}

// Trefoil knot. The line winds 90 times around a rope that is tied to a knot.
function knot() {
  const way = [], rope = t => [10 + 2.8 * (Math.sin(t) + 2 * Math.sin(2 * t)), 10 - 2.8 * (Math.cos(t) - 2 * Math.cos(2 * t)), 10 - 8.2 * Math.sin(3 * t)];
  for (let i = 0; i <= 2700; i++) { // 30 points for each time around
    const t = i / 2700 * turn, p = rope(t), [x, y, z] = add(rope(t + 0.001), p, -1), flat = Math.hypot(x, y), long = Math.hypot(flat, z);
    const u = [y / flat, -x / flat, 0], v = [x * z / flat / long, y * z / flat / long, -flat / long]; // two directions across the rope
    way.push(add(add(p, u, 1.5 * Math.cos(90 * t)), v, 1.5 * Math.sin(90 * t)));
  }
  return through(way);
}

// Random walk. 1000 rings of 8 LEDs each, turned at random. Where two rings run side by side, both are cut open and joined to one, in random order,
// until there is only one ring left. So the line cannot cross itself or get stuck, and it finds every LED.
function walk() {
  const beside = new Int16Array(16000), ring = new Int16Array(8000), STEP = [1, 20, 400], doors = []; // beside: the two neighbours of each LED on its ring. doors: the places where two rings may touch
  const ringOf = i => { while (ring[i] !== i) i = ring[i] = ring[ring[i]]; return i; };
  const joined = (i, j) => beside[2 * i] === j || beside[2 * i + 1] === j, swap = (i, old, now) => { beside[2 * i + (beside[2 * i] === old ? 0 : 1)] = now; };
  const mixed = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), v = list[i]; list[i] = list[j]; list[j] = v; } return list; };
  for (let z = 0; z < 20; z += 2) for (let y = 0; y < 20; y += 2) for (let x = 0; x < 20; x += 2) {
    const i = x + 20 * y + 400 * z, [a, b, c] = mixed([1, 20, 400]), loop = [0, a, a + b, b, b + c, a + b + c, a + c, c];
    for (let k = 0; k < 8; k++) { const j = i + loop[k]; beside[2 * j] = i + loop[(k + 7) % 8]; beside[2 * j + 1] = i + loop[(k + 1) % 8]; ring[j] = i; }
    [x, y, z].forEach((v, k) => { if (v < 18) for (const d of [1, 2]) for (const far of [0, 1]) doors.push([i + STEP[k] + far * STEP[(k + 3 - d) % 3], STEP[(k + d) % 3], STEP[k]]); });
  }
  let left = 999;
  for (const [i, along, over] of mixed(doors)) {
    const j = i + along, p = i + over, q = j + over;
    if (!joined(i, j) || !joined(p, q) || ringOf(i) === ringOf(p)) continue;
    swap(i, j, p); swap(j, i, q); swap(p, q, i); swap(q, p, j);
    ring[ringOf(i)] = ringOf(p);
    left--;
  }
  if (left) return walk(); // some rings found no neighbour, which is rare
  const way = [];
  for (let i = Math.floor(Math.random() * 8000), last = -1; way.length < 8000;) {
    way.push([i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400)]);
    const next = beside[2 * i] === last ? beside[2 * i + 1] : beside[2 * i];
    last = i; i = next;
  }
  return way;
}

// make: the way as a list of LEDs. seconds: how long it grows. fresh: how much of the line behind its head is bright. dim: how bright the rest is.
// thick: 2 makes the line two LEDs thick. text: the sentence below the picture
const WAYS = {
  hilbert: { make: () => hilbert(20), seconds: 45, fresh: 0.1, dim: 0.4, text: 'Hilbert curve: one line through all 8000 LEDs, cube by cube.' },
  large: { make: () => through(hilbert(4).map(p => p.map(v => 6 * v + 0.5))), seconds: 24, fresh: 0.15, dim: 0.5, thick: 2, text: 'Hilbert curve with large steps: the same way, but only 64 corners.' },
  spiral: { make: spiral, seconds: 40, fresh: 0.1, dim: 0.35, text: 'Spiral: from the middle outwards, one layer further, and back to the middle.' },
  koch: { make: koch, seconds: 36, fresh: 0.06, dim: 0.35, text: 'Koch snowflake: a triangle gets teeth, and the teeth get teeth.' },
  sierpinski: { make: sierpinski, seconds: 36, fresh: 0.06, dim: 0.35, text: 'Sierpinski triangle: triangles made of triangles, finer with every stage.' },
  wool: { make: wool, seconds: 40, fresh: 0.1, dim: 0.4, text: 'Ball of wool: one thread, wound around and around in new directions.' },
  knot: { make: knot, seconds: 30, fresh: 0.15, dim: 0.5, text: 'Trefoil knot: a line around a rope with a knot in it.' },
  zigzag: { make: zigzag, seconds: 36, fresh: 0.1, dim: 0.35, text: 'Zigzag: layers of rows, one across the other, like cloth.' },
  walk: { make: walk, seconds: 45, fresh: 0.06, dim: 0.4, text: 'Random walk: it never crosses itself and still finds all 8000 LEDs.' },
};
const ORDER = Object.keys(WAYS), goal = new Float32Array(24000), now = new Float32Array(24000); // the light each LED should have, and has, so that nothing jumps
let kind = null, place = -1, way = [], head = 0, tail = 0, rested = 0, wait = 0; // place: of the kind in the order. head and tail: how many steps the front and the end of the line have made

function begin() {
  place = options.kind === 'all' ? (place + 1) % ORDER.length : ORDER.indexOf(options.kind);
  const { make, text } = WAYS[ORDER[place]];
  way = make().map(([x, y, z]) => x + y * 20 + z * 400);
  kind = options.kind; head = tail = rested = 0;
  say(text);
}
function move(dt) {
  const n = way.length, { seconds } = WAYS[ORDER[place]], whole = options.long >= 100, long = whole ? n : n * options.long / 100;
  head = Math.min(n, head + dt * n / seconds);
  if (head === n && whole) rested += dt;
  if (!whole) tail += Math.min(dt * n, Math.max(0, head < n ? head - long - tail : dt * n / seconds)); // a short line keeps its length and leaves with its own speed
  else if (rested > REST) tail += dt * n / LEAVE;
  if (tail >= n) { wait = DARK; way = []; }
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
function paint() {
  goal.fill(0);
  const n = way.length, { fresh, dim, thick, seconds } = WAYS[ORDER[place]], one = rgb(options.tint), two = rgb(options.tint2), near = fresh * n;
  const leaving = head === n && tail > 0, end = Math.ceil(head), tip = Math.max(3, 0.08 * n / seconds);
  for (let i = Math.floor(tail); i < end; i++) {
    const behind = leaving ? i - tail : head - i, soft = behind < near ? 1 : Math.exp(2 - 2 * behind / near), white = leaving ? 0 : 0.8 * Math.exp(-behind / tip) * (1 - rested / REST);
    const level = dim + (0.9 - dim) * soft, u = i / n;
    const c = options.paint === 'rainbow' ? hsv(0.85 * u, 1, 1) : options.paint === 'two' ? mix(one, two, u) : one.map(v => v * (0.6 + 0.4 * u));
    const r = level * (c[0] + (1 - c[0]) * white), g = level * (c[1] + (1 - c[1]) * white), b = level * (c[2] + (1 - c[2]) * white);
    for (let k = 0; k < (thick ? 8 : 1); k++) {
      const o = 3 * (way[i] + (k & 1) + (k >> 1 & 1) * 20 + (k >> 2) * 400);
      goal[o] = r; goal[o + 1] = g; goal[o + 2] = b;
    }
  }
}
function frame(t, dt) {
  if (kind !== null && kind !== options.kind && way.length) { way = []; wait = DARK; place = -1; } // another pattern was chosen
  if (way.length) move(dt);
  else if ((wait -= dt) <= 0) begin();
  if (way.length) paint(); else goal.fill(0);
  const soft = 1 - Math.exp(-dt * (way.length ? 14 : 6));
  for (let i = 0; i < 24000; i++) now[i] += (goal[i] - now[i]) * soft;
}
function voxel(x, y, z) {
  const i = (x + y * 20 + z * 400) * 3;
  if (now[i] + now[i + 1] + now[i + 2] > 0.02) return [now[i], now[i + 1], now[i + 2]];
}`;

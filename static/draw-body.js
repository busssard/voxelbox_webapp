// Turns a drawing into light in the box, inside the worker: a turning picture, a body from the potter's wheel, or a painting in space.
// It mixes light, not brightness as we see it, so that a line keeps its strength while it moves from one LED to the next.
import { N, ALL, NONE, led } from './draw.js';

const M = (N - 1) / 2, LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
const X = Uint8Array.from({ length: N * N }, (_, c) => c % N), Y = X.map((_, c) => c / N), SQUARE = Float64Array.from({ length: 2 * N + 1 }, (_, d) => (d - N) ** 2);
const clamp = v => Math.min(1, Math.max(0, v)), glide = (from, to, dt, speed) => from + (to - from) * (1 - Math.exp(-dt * speed));

// Blows a flat picture up like a balloon: how far each LED of it reaches to the front and back. Closed outlines are filled.
// The body is made of balls: every LED is the middle of the largest ball that fits into the drawing there.
export function balloon(sheet) {
  const seen = new Uint8Array(N * N), at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : x + y * N);
  const flood = start => { // all empty LEDs that hang together, and the colours around them
    const list = [start], around = new Map();
    let open = false;
    seen[start] = 1;
    for (const c of list) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = at(c % N + a, Math.floor(c / N) + b);
      if (n < 0) open = true;
      else if (sheet[n] !== NONE) around.set(sheet[n], (around.get(sheet[n]) ?? 0) + 1);
      else if (!seen[n]) { seen[n] = 1; list.push(n); }
    }
    return { list, open, around };
  };
  const full = sheet.slice(), deep = new Float32Array(N * N), lit = [], free = [];
  for (let c = 0; c < N * N; c++) if (sheet[c] === NONE && !seen[c]) {
    const { list, open, around } = flood(c);
    if (!open) { const colour = [...around].sort((a, b) => b[1] - a[1])[0][0]; for (const i of list) full[i] = colour; }
  }
  for (let c = 0; c < N * N; c++) (full[c] === NONE ? free : lit).push(c);
  // squared distances from a table: this runs for up to 400 x 400 pairs, again for every picture while the drawing grows
  const ball = lit.map(c => {
    const x = c % N, y = Math.floor(c / N);
    let r = (Math.min(x, y, N - 1 - x, N - 1 - y) + 1) ** 2;
    for (let i = 0; i < free.length; i++) { const d = SQUARE[X[free[i]] - x + N] + SQUARE[Y[free[i]] - y + N]; if (d < r) r = d; }
    return (Math.sqrt(r) - 0.5) ** 2;
  });
  for (const c of lit) {
    const x = c % N, y = Math.floor(c / N);
    let most = 0.25;
    for (let i = 0; i < ball.length; i++) { const h = ball[i] - SQUARE[X[lit[i]] - x + N] - SQUARE[Y[lit[i]] - y + N]; if (h > most) most = h; }
    deep[c] = Math.sqrt(most);
  }
  return { sheet: full, deep };
}

export function makeBody() {
  let look = { way: 'turn', spin: 0, thick: 3 }, cells = [], colours = [], sheet = null, held = false;
  let angle = 0, rest = 0, time = 0, focus = 0, size = 1, done = 0, picture = null, wide = 0; // rest: seconds since the last stroke. done: how much of the drawing is in grid
  const grid = new Int32Array(ALL).fill(NONE), sum = new Float32Array(ALL * 4);

  function show(count) { // the first strokes of the drawing, or all
    if (count < done) { grid.fill(NONE); done = 0; }
    if (count === done && picture) return;
    for (; done < count; done++) grid[cells[done]] = colours[done];
    picture = null;
  }
  function ready() {
    if (look.way === 'space') {
      picture = [];
      wide = 0;
      for (let i = 0; i < ALL; i++) if (grid[i] !== NONE) { picture.push(i); wide = Math.max(wide, Math.hypot(i % N - M, Math.floor(i / 400) - M)); }
    } else {
      const flat = grid.slice(0, N * N);
      picture = look.way === 'turn' && look.puff ? balloon(flat) : { sheet: flat, deep: null };
    }
  }

  return {
    get angle() { return angle; },
    hear(m) { // keep: how much of the list is as before
      if (m.cells) {
        if (m.keep < done) { grid.fill(NONE); done = 0; }
        cells.length = colours.length = m.keep;
        for (const c of m.cells) cells.push(c);
        for (const c of m.colours) colours.push(c);
        if (!m.calm) { rest = 0; time = 0; }
      }
      if (m.look) { if (m.look.way !== look.way) angle = focus = 0; look = m.look; }
      if ('sheet' in m) { if (m.sheet) rest = 0; sheet = m.sheet; }
      if ('held' in m) { held = m.held; rest = 0; }
      picture = null;
    },
    // put(index, red, green, blue) is called with the light of every lit LED, 0 to 1
    draw(dt, put) {
      rest = held ? 0 : rest + dt;
      let count = cells.length;
      if (look.again && rest > 2.5 && count) { // drawn, looked at, gone, and again
        time += dt;
        const pen = Math.min(8, Math.max(1.5, count / 70)), now = time % (pen + 4.4);
        count = now > pen + 4 ? 0 : Math.min(count, Math.ceil(count * now / pen));
      }
      show(count);
      if (!picture) ready();
      // while somebody draws, the picture faces the front, so that every line can be seen as it grows
      const still = rest < (look.way === 'space' ? 3 : 1.2) || !look.spin;
      if (still && look.way !== 'wheel') angle = glide(angle, Math.round(angle / 2 / Math.PI) * 2 * Math.PI, dt, 9);
      else angle += dt * look.spin / 60 * 2 * Math.PI;
      ({ turn, wheel, space })[look.way](dt, put);
    },
  };

  function turn(dt, put) {
    const c = Math.cos(angle), s = Math.sin(angle), { sheet: from, deep } = picture;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const u = (x - M) * c + (z - M) * s + M, w = Math.abs((z - M) * c - (x - M) * s), left = Math.floor(u), f = clamp((u - left - 0.5) * 1.5 + 0.5);
      if (u < -0.5 || u > N - 0.5 || (!deep && w > look.thick / 2 + 0.5)) continue;
      for (let y = 0; y < N; y++) {
        let r = 0, g = 0, b = 0;
        for (let k = 0; k < 2; k++) {
          const share = k ? f : 1 - f, a = left + k;
          if (!share || a < 0 || a >= N) continue;
          const v = from[a + y * N];
          if (v === NONE) continue;
          const half = deep ? deep[a + y * N] : look.thick / 2, part = share * clamp(half + 0.5 - w);
          r += part * LINEAR[v >> 16]; g += part * LINEAR[v >> 8 & 255]; b += part * LINEAR[v & 255];
        }
        if (r + g + b > 0.02) put(x + y * N + z * N * N, r, g, b);
      }
    }
  }

  function wheel(dt, put) { // one side of the drawing is enough, the right one counts first
    const from = picture.sheet;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const far = Math.floor(Math.hypot(x - M, z - M));
      if (far >= N / 2) continue;
      const shine = look.spin ? 0.3 + 0.7 * ((1 + Math.cos(Math.atan2(z - M, x - M) - angle)) / 2) ** 1.5 : 1; // a band of light runs around, or nobody would see it turn
      for (let y = 0; y < N; y++) {
        const right = from[N / 2 + far + y * N], v = right === NONE ? from[N / 2 - 1 - far + y * N] : right;
        if (v !== NONE) put(x + y * N + z * N * N, shine * LINEAR[v >> 16], shine * LINEAR[v >> 8 & 255], shine * LINEAR[v & 255]);
      }
    }
  }

  function space(dt, put) {
    const busy = sheet && rest < 3;
    focus = glide(focus, busy ? 1 : 0, dt, 6);
    size = glide(size, look.spin && !busy && wide > N / 2 ? N / 2 / wide : 1, dt, 3); // corners would leave the box while it turns
    if (focus > 0.02 && sheet) for (const d of sheet.frames) for (let c = 0; c < N * N; c++) { // the sheet of glass: a thin frame
      const x = c % N, y = Math.floor(c / N), i = led(sheet.side, d, c);
      if ((!(x % (N - 1)) || !(y % (N - 1))) && grid[i] === NONE) put(i, 0, 0.32 * focus, 0.36 * focus);
    }
    const c = Math.cos(angle), s = Math.sin(angle), exact = Math.abs(s) < 0.002 && c > 0 && size > 0.995;
    const mine = i => !sheet || sheet.deeps.includes([Math.floor(i / 400), Math.floor(i / N) % N, N - 1 - i % N][sheet.side]);
    if (exact) {
      for (const i of picture) { const v = grid[i], k = mine(i) ? 1 : 1 - 0.72 * focus; put(i, k * LINEAR[v >> 16], k * LINEAR[v >> 8 & 255], k * LINEAR[v & 255]); }
      return;
    }
    sum.fill(0); // every dot is shared among the eight LEDs around its new place
    for (const i of picture) {
      const x = i % N - M, z = Math.floor(i / 400) - M, v = grid[i], X = (x * c - z * s) * size + M, Y = (Math.floor(i / N) % N - M) * size + M, Z = (x * s + z * c) * size + M;
      const a = Math.floor(X), b = Math.floor(Y), d = Math.floor(Z);
      for (let k = 0; k < 8; k++) {
        const p = a + (k & 1), q = b + (k >> 1 & 1), t = d + (k >> 2);
        if (p < 0 || q < 0 || t < 0 || p >= N || q >= N || t >= N) continue;
        const part = (1 - Math.abs(X - p)) * (1 - Math.abs(Y - q)) * (1 - Math.abs(Z - t)), o = (p + q * N + t * 400) * 4;
        sum[o] += part * LINEAR[v >> 16]; sum[o + 1] += part * LINEAR[v >> 8 & 255]; sum[o + 2] += part * LINEAR[v & 255]; sum[o + 3] += part;
      }
    }
    for (let i = 0, o = 0; i < ALL; i++, o += 4) if (sum[o + 3] > 0.04) { const k = Math.min(1, 1.6 * sum[o + 3]) / sum[o + 3]; put(i, k * sum[o], k * sum[o + 1], k * sum[o + 2]); }
  }
}

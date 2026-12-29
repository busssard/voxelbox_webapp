// A drawing is a list of strokes. This file turns strokes into LEDs, and into the text of a link and back.
// A stroke: { tool: 'brush' | 'eraser' | 'fill' | 'dots', size, colour, mirror, points, side, deep, thick, twin }.
// Points are whole numbers, 8 steps per LED, and may lie up to 3 LEDs outside. A colour is 0xRRGGBB.
// In space a stroke lies on a sheet: side says from where one looks at it, deep how many LEDs it is away, thick through how many sheets the brush goes, twin that it is mirrored in depth too.
// dots (only from links) has no points, but a list of [LED, colour].
export const N = 20, ALL = N ** 3, NONE = -1, FINE = 8, OUT = 3, MOST = (N + 2 * OUT) * FINE, SIZES = [1, 2, 4];
const STICKY = 0.18; // so far a line may leave its row of LEDs before it moves to the next one, or a shaky hand would make it jump to and fro

export const toPoint = (x, y) => [x, y].map(v => Math.round(Math.min(MOST, Math.max(0, (v + OUT) * FINE)))); // from LEDs
const toLeds = ([x, y]) => [x / FINE - OUT, y / FINE - OUT];

// leaves out points that change the line by less than the given number of steps (Douglas and Peucker 1973)
export function simplify(points, most = 0.6) {
  const keep = new Set([0, points.length - 1]), todo = [[0, points.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = points[a], dx = points[b][0] - ax, dy = points[b][1] - ay, long = dx * dx + dy * dy;
    let far = most, at = 0;
    for (let i = a + 1; i < b; i++) {
      const x = points[i][0] - ax, y = points[i][1] - ay, k = long ? Math.min(1, Math.max(0, (x * dx + y * dy) / long)) : 0, d = Math.hypot(x - k * dx, y - k * dy);
      if (d > far) { far = d; at = i; }
    }
    if (at) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  const left = points.filter((_, i) => keep.has(i));
  return left.filter((p, i) => !i || p[0] !== left[i - 1][0] || p[1] !== left[i - 1][1]);
}

// a smooth line through the points in which sharp corners stay sharp: a list of [x, y, whether this is a corner] in LEDs, about a tenth of an LED apart
export function curve(points) {
  const p = points.map(toLeds), unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const along = p.map((q, i) => {
    if (!i || i === p.length - 1) return null;
    const a = unit(p[i - 1], q), b = unit(q, p[i + 1]);
    return a[0] * b[0] + a[1] * b[1] > 0.6 ? unit(p[i - 1], p[i + 1]) : null; // turns by less than 53 degrees
  });
  const line = [p[0]];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1], long = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(long * 10)), s = along[i] ?? unit(a, b), e = along[i + 1] ?? unit(a, b);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, u = 1 - t, m = 3 * u * u * t, n = 3 * u * t * t;
      line.push([0, 1].map(j => (u * u * u + m) * a[j] + (n + t * t * t) * b[j] + (m * s[j] - n * e[j]) * long / 3));
    }
    line.at(-1)[2] = i + 2 < p.length && !along[i + 1];
  }
  return line;
}

// the places where the brush is put down along a line: on whole LEDs, without doubled corners, so that it is equally thick everywhere
export function steps(line, size) {
  const shift = size % 2 ? 0 : 0.5, path = [];
  let x, y, corner = false;
  const next = (v, now) => (now === undefined || v < now - STICKY || v > now + 1 + STICKY ? Math.floor(v) : now);
  for (const p of line) {
    const X = next(p[0] + shift, x), Y = next(p[1] + shift, y);
    if (X === x && Y === y) { corner ||= p[2]; continue; }
    x = X; y = Y;
    const a = path.at(-2), b = path.at(-1);
    if (a && !corner && Math.abs(a[0] - x) === 1 && Math.abs(a[1] - y) === 1 && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1 && Math.abs(b[0] - x) + Math.abs(b[1] - y) === 1) path.pop();
    path.push([x, y]);
    corner = p[2];
  }
  return path;
}
const STAMPS = Object.fromEntries(SIZES.map(s => {
  const from = -Math.floor(s / 2), cells = [];
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (s < 4 || Math.hypot(x + 0.5 - s / 2, y + 0.5 - s / 2) <= s / 2) cells.push([from + x, from + y]);
  return [s, cells];
}));

// The area a fill would colour, from its first LED outwards. A gap of one or two LEDs in the outline does no harm.
// Nothing if the outline is open: then the area reaches all four sides, or more than one when a gap had to be closed.
export function area(sheet, cell) {
  const colour = sheet[cell], sx = cell % N, sy = Math.floor(cell / N);
  for (const wide of colour === NONE ? [1, 2, 3] : [1]) { // a block of so many LEDs has to fit through
    const free = (x, y) => {
      if (x < 0 || y < 0 || x + wide > N || y + wide > N) return false;
      for (let b = 0; b < wide; b++) for (let a = 0; a < wide; a++) if (sheet[x + a + (y + b) * N] !== colour) return false;
      return true;
    };
    const queue = [], been = new Set(), found = new Set(), go = (x, y) => { if (!been.has(x + y * N) && free(x, y)) { been.add(x + y * N); queue.push([x, y]); } };
    for (let b = 0; b < wide; b++) for (let a = 0; a < wide; a++) go(sx - a, sy - b);
    for (const [x, y] of queue) {
      for (let b = 0; b < wide; b++) for (let a = 0; a < wide; a++) found.add(x + a + (y + b) * N);
      go(x + 1, y); go(x - 1, y); go(x, y + 1); go(x, y - 1);
      if (colour !== NONE) { go(x + 1, y + 1); go(x - 1, y + 1); go(x + 1, y - 1); go(x - 1, y - 1); } // along a slanting line
    }
    const cells = [...found], edges = [c => c % N === 0, c => c % N === N - 1, c => c < N, c => c >= N * (N - 1)].filter(edge => cells.some(edge)).length;
    if (cells.length && (colour !== NONE || edges < (wide > 1 ? 2 : 4))) return cells;
  }
  return null;
}

// Which LED of the box a place on a sheet is. From the front, from above with the front edge below, or from the right.
export const led = (side, deep, c) => {
  const a = c % N, b = Math.floor(c / N);
  return side === 1 ? a + deep * N + (N - 1 - b) * N * N : side === 2 ? N - 1 - deep + b * N + a * N * N : a + b * N + deep * N * N;
};
export const sheetOf = (grid, side = 0, deep = 0) => Int32Array.from({ length: N * N }, (_, c) => grid[led(side, deep, c)]);
export const across = c => c + N - 1 - 2 * (c % N); // the same place on the other side of the middle

// the sheets a stroke lies on
export const depths = ({ deep = 0, thick = 1, twin }) => { const list = Array.from({ length: Math.min(thick, N - deep) }, (_, k) => deep + k); return [...new Set(twin ? list.flatMap(d => [d, N - 1 - d]) : list)]; };

// adds strokes to a picture. cells and colours tell what changed, one LED after the other, so that it can be shown again
export function paint(strokes, on = null) {
  const grid = on ? on.grid.slice() : new Int32Array(ALL).fill(NONE), cells = on ? on.cells.slice() : [], colours = on ? on.colours.slice() : [];
  const set = (i, colour) => { if (grid[i] !== colour) { grid[i] = colour; cells.push(i); colours.push(colour); } };
  for (const stroke of strokes) {
    const { tool, size, colour, mirror, points, dots, side = 0 } = stroke;
    if (tool === 'dots') { for (const [i, v] of dots) set(i, v); continue; }
    const same = c => c, places = depths(stroke).flatMap(d => (mirror ? [same, across] : [same]).map(way => c => [d, way(c)]));
    if (tool === 'fill') {
      const [x, y] = toLeds(points[0]).map(Math.floor);
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const areas = places.map(at => { const [d, c] = at(x + y * N); return (area(sheetOf(grid, side, d), c) ?? []).map(k => led(side, d, k)); });
      for (let i = 0; i < Math.max(...areas.map(a => a.length)); i++) for (const list of areas) if (i < list.length) set(list[i], colour);
    } else for (const [x, y] of steps(curve(points), size)) for (const [a, b] of STAMPS[size]) {
      if (x + a >= 0 && x + a < N && y + b >= 0 && y + b < N) for (const at of places) set(led(side, ...at(x + a + (y + b) * N)), tool === 'eraser' ? NONE : colour);
    }
  }
  return { grid, cells, colours };
}

// Undo and redo for { look, strokes }. The way it is shown is no step, unless another drawing was opened.
export function makeHistory(now) {
  const past = [], future = [];
  const go = (from, to) => {
    if (!from.length) return false;
    const { drawing, opened } = from.pop();
    to.push({ drawing: now, opened });
    now = opened ? drawing : { ...drawing, look: now.look };
    return true;
  };
  return {
    get now() { return now; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    look(news) { now = { ...now, look: { ...now.look, ...news } }; },
    change(strokes) { past.push({ drawing: now }); future.length = 0; now = { ...now, strokes }; },
    open(drawing) { past.push({ drawing: now, opened: true }); future.length = 0; now = drawing; },
    undo: () => go(past, future),
    redo: () => go(future, past),
  };
}

// Links and the browser's storage. A drawing is { look, strokes }, written as bytes in base64url:
// version, way + options, turns per minute, thickness, the colours used, then every stroke with the steps from point to point.
export const WAYS = ['turn', 'wheel', 'space'], LINK = 1500, SPIN = 60, THICK = 10;
const VERSION = 1, TOOLS = ['brush', 'eraser', 'fill', 'dots'];

export function pack({ look, strokes }) {
  const tints = new Map(), out = [], add = v => { while (v > 127) { out.push(v & 127 | 128); v = Math.floor(v / 128); } out.push(v); }, step = v => add(v < 0 ? -2 * v - 1 : 2 * v);
  const tint = c => { if (!tints.has(c)) tints.set(c, tints.size); return tints.get(c); };
  let colour = -1, place = 0, thick = 1;
  for (const s of strokes) {
    const own = s.tool === 'brush' || s.tool === 'fill' ? tint(s.colour) : colour, at = (s.side ?? 0) * N + (s.deep ?? 0), through = s.thick ?? 1, moved = at !== place || through !== thick;
    out.push(TOOLS.indexOf(s.tool) | Math.max(0, SIZES.indexOf(s.size)) << 2 | (s.mirror ? 16 : 0) | (s.twin ? 32 : 0) | (moved ? 64 : 0) | (own !== colour ? 128 : 0));
    if (moved) out.push(place = at, thick = through);
    if (own !== colour) add(colour = own);
    if (s.tool === 'dots') { // runs of one colour
      const runs = [];
      for (const [i, c] of s.dots) { const last = runs.at(-1); if (last && last.c === c && last.from + last.long === i) last.long++; else runs.push({ from: i, long: 1, c }); }
      add(runs.length);
      runs.reduce((end, { from, long, c }) => { add(from - end); add(long); add(tint(c)); return from + long; }, 0);
      continue;
    }
    if (s.tool !== 'fill') add(s.points.length);
    s.points.forEach(([x, y], i) => { if (i) { step(x - s.points[i - 1][0]); step(y - s.points[i - 1][1]); } else out.push(x, y); });
  }
  const strokesOut = out.splice(0);
  out.push(VERSION, WAYS.indexOf(look.way) | (look.puff ? 4 : 0) | (look.again ? 8 : 0), look.spin, look.thick);
  add(tints.size);
  for (const c of tints.keys()) out.push(c >> 16, c >> 8 & 255, c & 255);
  let text = '';
  for (const v of [...out, ...strokesOut]) text += String.fromCharCode(v);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Anybody can write a link, so nothing in it is believed: it has to be exactly what pack() would write, or it is refused (null).
export function unpack(text) {
  if (typeof text !== 'string' || !/^[\w-]+$/.test(text)) return null;
  try {
    const bytes = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    let at = 0;
    const must = ok => { if (!ok) throw new Error('not a drawing'); }, byte = () => { must(at < bytes.length); return bytes.charCodeAt(at++); };
    const read = () => { let v = 0, f = 1; for (let i = 0; i < 3; i++) { const b = byte(); v += (b & 127) * f; f *= 128; if (b < 128) return v; } must(false); }, step = () => { const v = read(); return v % 2 ? -(v + 1) / 2 : v / 2; };
    must(byte() === VERSION);
    const flags = byte(), look = { way: WAYS[flags & 3], spin: byte(), thick: byte(), puff: Boolean(flags & 4), again: Boolean(flags & 8) }, space = look.way === 'space';
    must(look.way && look.spin <= SPIN && look.thick >= 1 && look.thick <= THICK);
    const count = read();
    must(count * 3 <= bytes.length - at);
    const tints = Array.from({ length: count }, () => byte() << 16 | byte() << 8 | byte()), strokes = [];
    let colour = -1, place = 0, thick = 1;
    while (at < bytes.length) {
      const head = byte(), s = { tool: TOOLS[head & 3], size: SIZES[head >> 2 & 3], mirror: Boolean(head & 16), twin: Boolean(head & 32) };
      if (head & 64) { place = byte(); thick = byte(); }
      if (head & 128) colour = read();
      must(s.size && place < 3 * N && thick >= 1 && thick <= THICK && (space || (!place && thick === 1 && !s.twin)) && colour < count);
      Object.assign(s, { side: Math.floor(place / N), deep: place % N, thick });
      if (s.tool === 'dots') {
        s.dots = [];
        let i = 0;
        for (let runs = read(); runs > 0; runs--) {
          i += read();
          const long = read(), c = tints[read()];
          must(long && c !== undefined && i + long <= (space ? ALL : N * N));
          for (let k = 0; k < long; k++) s.dots.push([i++, c]);
        }
      } else {
        if (s.tool !== 'eraser') { must(colour >= 0); s.colour = tints[colour]; }
        const n = s.tool === 'fill' ? 1 : read();
        must(n && n <= bytes.length);
        s.points = [[byte(), byte()]];
        while (s.points.length < n) { const [x, y] = s.points.at(-1); s.points.push([x + step(), y + step()]); }
        must(s.points.every(p => p.every(v => v >= 0 && v <= MOST)));
      }
      strokes.push(s);
    }
    const drawing = { look, strokes };
    return pack(drawing) === text ? drawing : null;
  } catch { return null; }
}

// The text for a link that has room for so many characters. If the strokes do not fit, only the finished picture goes into it. Nothing if that is too long as well.
export function forLink(drawing, room) {
  const text = pack(drawing);
  if (text.length <= room) return { text, whole: true };
  const dots = [...paint(drawing.strokes).grid].flatMap((c, i) => (c === NONE ? [] : [[i, c]]));
  const short = pack({ ...drawing, strokes: [{ tool: 'dots', size: 1, dots }] });
  return short.length <= room ? { text: short, whole: false } : null;
}

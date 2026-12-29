// node tests/draw.mjs. The preset Draw: strokes to LEDs, the bodies they become, undo, links.
const dir = new URL('../static/', import.meta.url);
const D = await import(new URL('draw.js', dir)), { makeBody, balloon } = await import(new URL('draw-body.js', dir));
const { N, ALL, NONE, LINK, MOST, toPoint, simplify, curve, steps, paint, across, led, makeHistory, pack, unpack, forLink } = D;
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
let seed = 11;
const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const many = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), ring = (x, y, r, from = 0, to = 1) => many(60, t => { const a = 2 * Math.PI * (from + (to - from) * t); return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
const PINK = 0xff3296, GOLD = 0xffd000, plain = { tool: 'brush', size: 1, colour: PINK, mirror: false, twin: false, side: 0, deep: 0, thick: 1 };
const stroke = (line, more = {}) => ({ ...plain, points: simplify(line.map(([x, y]) => toPoint(x, y))), ...more }), fill = (x, y, more = {}) => stroke([[x, y]], { tool: 'fill', colour: GOLD, ...more });
const lit = grid => [...grid].flatMap((c, i) => (c === NONE ? [] : [i])), look = (more = {}) => ({ way: 'turn', spin: 0, thick: 3, puff: false, again: false, ...more });
const cell = (x, y) => x + y * N;

// strokes to LEDs
{
  const level = paint([stroke(many(200, t => [1.5 + 17 * t, 9.98 + 0.3 * (chance() - 0.5)]))]).grid, cells = lit(level);
  check('a shaky line between two rows stays in one of them', cells.length === 18 && new Set(cells.map(c => Math.floor(c / N))).size === 1, `${cells.length} LEDs`);
  let gaps = 0, corners = 0;
  for (let k = 0; k < 400; k++) {
    const [a, b, c, d] = Array.from({ length: 4 }, () => [chance() * 20, chance() * 20]), line = curve(stroke(many(50, t => [0, 1].map(j => (1 - t) ** 3 * a[j] + 3 * (1 - t) ** 2 * t * b[j] + 3 * (1 - t) * t * t * c[j] + t ** 3 * d[j]))).points), path = steps(line, 1);
    if (line.some(p => p[2])) continue; // a real corner may keep its LED
    path.forEach((p, i) => {
      if (i && Math.max(Math.abs(p[0] - path[i - 1][0]), Math.abs(p[1] - path[i - 1][1])) !== 1) gaps++;
      if (i > 1 && Math.abs(p[0] - path[i - 2][0]) === 1 && Math.abs(p[1] - path[i - 2][1]) === 1) corners++;
    });
  }
  check('400 curved lines have no gap and no doubled corner', !gaps && !corners, `${gaps} gaps, ${corners} corners`);
  const widths = D.SIZES.map(size => { const { grid } = paint([stroke([[3, 10.1], [17, 10.1]], { size })]); return [6, 9, 13].map(x => lit(grid).filter(c => c % N === x).length); });
  check('a brush is as thick everywhere as it says', widths.every((w, i) => w.every(v => v === D.SIZES[i])), JSON.stringify(widths));
  const corner = curve(stroke([[3.5, 3.5], [16.5, 3.5], [16.5, 16]]).points);
  check('sharp corners stay sharp', corner.every(([x, y]) => x < 16.51 && y > 3.49) && lit(paint([stroke([[3.5, 3.5], [16.5, 3.5], [16.5, 16]])]).grid).includes(cell(16, 3)));
  const round = curve(ring(10, 10, 8).filter((_, i) => i % 4 === 0).map(([x, y]) => toPoint(x, y)));
  const off = Math.max(...round.map(([x, y]) => Math.abs(Math.hypot(x - 10, y - 10) - 8)));
  check('a circle of 15 points looks round', off < 0.15, `at most ${off.toFixed(2)} LEDs off`);
  check('strokes that leave the picture do no harm', lit(paint([stroke([[-9, 5], [40, 5]], { size: 4 }), stroke([[-3, -3]], { size: 4 }), fill(-2, 30)]).grid).length === 80);
  check('a single dot is as large as the brush', [1, 4, 12].every((n, i) => lit(paint([stroke([[10, 10]], { size: D.SIZES[i] })]).grid).length === n));
}
// filling
{
  const closed = stroke(ring(10, 10, 7)), gap = stroke(ring(10, 10, 7, 0, 0.955)), half = stroke(ring(10, 10, 7, 0, 0.6)), gold = strokes => [...paint(strokes).grid].filter(c => c === GOLD).length;
  check('fill stays inside a closed shape', gold([closed, fill(10, 10)]) > 120 && paint([closed, fill(10, 10)]).grid[0] === NONE, `${gold([closed, fill(10, 10)])} LEDs`);
  check('fill does not run out through a small gap', gold([gap, fill(10, 10)]) > 110 && paint([gap, fill(10, 10)]).grid[0] === NONE, `${gold([gap, fill(10, 10)])} LEDs`);
  check('an open shape is not filled', !gold([half, fill(10, 10)]) && !gold([fill(10, 10)]));
  check('nor is the space beside a closed one', !gold([closed, stroke([[10, 2], [10, 19]]), fill(1, 1)]));
  check('fill gives a line another colour', gold([closed, fill(17.2, 10)]) === lit(paint([closed]).grid).length);
}
// mirror and eraser
{
  const strokes = [stroke([[2, 3], [9, 12], [4, 18]], { mirror: true, size: 2 }), stroke(ring(5, 6, 3), { mirror: true }), fill(5, 6, { mirror: true }), stroke([[1, 8], [8, 6]], { mirror: true, tool: 'eraser', colour: undefined })], { grid } = paint(strokes);
  check('mirrored drawings are the same left and right', lit(grid).length > 60 && lit(grid).every(c => grid[across(c)] === grid[c]), `${lit(grid).length} LEDs`);
  check('the eraser leaves nothing behind', !lit(paint([stroke([[2, 2], [18, 9]], { size: 2 }), stroke([[2, 2], [18, 9]], { size: 4, tool: 'eraser' })]).grid).length);
  const first = paint(strokes.slice(0, 2)), whole = paint(strokes), added = paint(strokes.slice(2), first);
  check('adding a stroke gives the same as painting all again', String(added.grid) === String(whole.grid) && String(added.cells) === String(whole.cells));
}

// the bodies. show() gives the light of all LEDs after so many seconds
const dt = 1 / 30;
function body(strokes, way, more = {}) {
  const b = makeBody(), { cells, colours } = paint(strokes);
  b.hear({ look: way, keep: 0, cells, colours, ...more });
  return { b, show(frames = 1) { let out; for (let i = 0; i < frames; i++) { out = new Float32Array(ALL); b.draw(dt, (i, r, g, bl) => { if (i < 0 || i >= ALL || !(r >= 0) || r > 1.001 || g > 1.001 || bl > 1.001) throw new Error('outside'); out[i] = Math.max(r, g, bl); }); } return out; } };
}
const heart = many(60, t => { const a = t * 2 * Math.PI; return [10 + 8 * Math.sin(a) ** 3, 9.2 - 0.5 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; });
{
  const strokes = [stroke(heart, { size: 1 })], { grid } = paint(strokes), cells = lit(grid);
  const front = body(strokes, look()).show(5), drawn = new Set(cells);
  check('it stands still exactly as it was drawn', [...front].every((v, i) => (v > 0.99) === (drawn.has(i % 400) && Math.abs(Math.floor(i / 400) - 9.5) < 1.6)|| (v > 0 && drawn.has(i % 400))));
  for (const thick of [1, 3]) {
    const { b, show } = body(strokes, look({ spin: 7, thick }));
    show(40); // it begins to turn 1.2 seconds after the last stroke
    let weakest = 9, strongest = 0, stray = 0;
    for (let k = 0; k < 270; k++) {
      const light = show(), c = Math.cos(b.angle), s = Math.sin(b.angle), seen = new Float32Array(N * N);
      for (let i = 0; i < ALL; i++) if (light[i]) {
        const x = i % N - 9.5, z = Math.floor(i / 400) - 9.5, u = x * c + z * s + 9.5, y = Math.floor(i / N) % N, a = Math.floor(u);
        for (const [q, part] of [[a, 1 - u + a], [a + 1, u - a]]) if (q >= 0 && q < N) seen[cell(q, y)] += part * light[i];
        if (!cells.some(q => Math.floor(q / N) === y && Math.abs(q % N - u) < 1.01)) stray++;
      }
      for (const q of cells) { weakest = Math.min(weakest, seen[q] / thick); strongest = Math.max(strongest, seen[q] / thick); }
    }
    check(`turning, ${thick} thick: no gap at 270 angles, nothing beside the drawing`, weakest > 0.45 && !stray, `light of a drawn LED between ${weakest.toFixed(2)} and ${strongest.toFixed(2)} of its own`);
  }
  const { b, show } = body(strokes, look({ spin: 30 }));
  show(80);
  b.hear({ held: true });
  const faced = show(60);
  check('while somebody draws it faces the front', Math.abs(Math.sin(b.angle)) < 0.01 && Math.cos(b.angle) > 0 && cells.every(c => faced[c + 9 * 400] > 0.9));
}
{ // the potter's wheel: half a circle becomes a ball
  const light = body([stroke(ring(10, 10, 9, -0.25, 0.25))], look({ way: 'wheel' })).show(), at = (x, y, z) => light[x + y * N + z * 400];
  let uneven = 0, off = 0;
  for (let i = 0; i < ALL; i++) {
    const x = i % N, y = Math.floor(i / N) % N, z = Math.floor(i / 400), v = light[i];
    if (v !== at(z, y, x) || v !== at(19 - x, y, z) || v !== at(x, y, 19 - z)) uneven++;
    if (v && Math.abs(Math.hypot(x - 9.5, y - 9.5, z - 9.5) - 8.5) > 1.3) off++;
  }
  const seen = new Uint8Array(ALL), queue = [0];
  seen[0] = 1;
  for (const i of queue) for (const [d, ok] of [[1, i % N < 19], [-1, i % N > 0], [N, i / N % N < 19], [-N, Math.floor(i / N) % N > 0], [400, i < 7600], [-400, i >= 400]]) if (ok && !seen[i + d] && !light[i + d]) { seen[i + d] = 1; queue.push(i + d); }
  check('the body from the wheel is round', !uneven && !off, `${light.filter(v => v).length} LEDs, ${off} off the ball`);
  check('and closed: nothing gets in from outside', !seen[led(0, 9, cell(9, 9))] && !seen[led(0, 9, cell(9, 5))]);
  const half = paint([stroke(ring(10, 10, 9, -0.25, 0.25))]), other = body([], look());
  other.b.hear({ look: look({ way: 'wheel' }), keep: 0, cells: half.cells.map(across), colours: half.colours });
  const left = other.show();
  check('the left half works as well as the right one', String(left) === String(light));
  const band = body([stroke([[16, 2], [16, 18]])], look({ way: 'wheel', spin: 10 })), one = band.show(), later = band.show(45);
  check('a band of light runs around the body', Math.max(...one) > 0.9 && Math.min(...one.filter(v => v)) > 0.2 && String(one) !== String(later));
}
{ // the balloon
  const { sheet, deep } = balloon(paint([stroke(ring(10, 10, 8))]).grid.slice(0, 400)), mid = deep[cell(9, 9)], wrong = Math.max(...[...deep].map((d, c) => d && Math.abs(d - Math.sqrt(Math.max(0.25, 8 ** 2 - (c % N - 9.5) ** 2 - (Math.floor(c / N) - 9.5) ** 2)))));
  check('a circle blown up is a filled ball', sheet[cell(9, 9)] === PINK && mid > 7 && mid < 9 && wrong < 2.5, `${mid.toFixed(1)} LEDs to the front, at most ${wrong.toFixed(1)} off a ball`);
  const face = balloon(paint([stroke(ring(10, 10, 8)), stroke([[7, 8]], { size: 2, colour: GOLD })]).grid.slice(0, 400)).sheet;
  check('and takes the colour of its outline, not of the eyes', face[cell(10, 13)] === PINK && face[cell(6, 7)] === GOLD);
  check('a line becomes a tube', balloon(paint([stroke([[2, 10], [18, 10]])]).grid.slice(0, 400)).deep.every(d => !d || d === 0.5));
}
{ // painting in space
  const on = (side, deep, more) => lit(paint([stroke([[4, 6]], { side, deep, ...more })]).grid).map(i => [i % N, Math.floor(i / N) % N, Math.floor(i / 400)]);
  check('the three sheets lie where they should', String([on(0, 5), on(1, 5), on(2, 5)]) === String([[4, 6, 5], [4, 5, 13], [14, 6, 4]]), 'from the front, from above, from the right');
  check('mirrored in depth, and through several layers', String(on(0, 2, { twin: true })) === String([[4, 6, 2], [4, 6, 17]]) && on(0, 18, { thick: 5 }).length === 2 && on(1, 9, { thick: 3, twin: true, mirror: true }).length === 8);
  const ball = [stroke(ring(10, 10, 6), { deep: 4, thick: 3 }), fill(10, 10, { deep: 4, thick: 3 })];
  check('fill works on every layer the brush goes through', [4, 5, 6].every(z => paint(ball).grid[led(0, z, cell(9, 9))] === GOLD) && paint(ball).grid[led(0, 7, cell(9, 9))] === NONE);
  const corner = [stroke([[1, 1], [1, 18]], { deep: 0 }), stroke([[10, 3], [10, 17]], { deep: 9, size: 2, colour: GOLD })], { grid } = paint(corner), sheet = { side: 0, frames: [9], deeps: [9] };
  const { b, show } = body(corner, look({ way: 'space' }), { sheet }), work = show(40), done = show(120), edge = led(0, 9, 7);
  check('while painting: a frame around the layer, the others are darker', work[edge] > 0.1 && work[led(0, 9, cell(9, 9))] > 0.99 && work[led(0, 0, cell(1, 9))] < 0.35);
  check('a moment later the painting stands there exactly as painted', done.every((v, i) => (v > 0.99) === (grid[i] !== NONE) && (v > 0.99 || !v)));
  const round = body(corner, look({ way: 'space', spin: 20 }), { sheet });
  round.show(200);
  let least = 99, most = 0;
  for (let i = 0; i < 90; i++) { const sum = round.show().reduce((a, v) => a + v, 0); least = Math.min(least, sum); most = Math.max(most, sum); }
  check('turning, the corners stay in the box and nothing gets lost', least > 0.7 * lit(grid).length * 0.35 && most < 1.6 * lit(grid).length, `light between ${least.toFixed(0)} and ${most.toFixed(0)}, standing still ${lit(grid).length}`);
}
{ // shown again as it was drawn
  const strokes = [stroke([[2, 4], [18, 4]]), stroke([[2, 15], [18, 15]])], { b, show } = body(strokes, look({ again: true })), rows = light => [4, 15].map(y => [...light].filter((v, i) => v > 0.5 && Math.floor(i / N) % N === y).length);
  const whole = rows(show()), seen = Array.from({ length: 150 }, () => rows(show()));
  const start = seen.findIndex(r => r[0] < whole[0]), first = seen.findIndex((r, i) => i > start && r[1] > 0);
  check('it is drawn again, one stroke after the other', start > 60 && first > start && seen[first][0] === whole[0] && String(seen.at(-1)) === String(whole), `after ${(start / 30).toFixed(1)} s, second stroke ${((first - start) / 30).toFixed(1)} s later`);
  b.hear({ keep: paint(strokes.slice(0, 1)).cells.length, cells: [cell(3, 9)], colours: [GOLD] });
  check('a new stroke shows everything at once', String(rows(show())) === String([whole[0], 0]));
}

// undo and redo
{
  const h = makeHistory({ look: look(), strokes: [] }), a = stroke([[1, 1]]), b = stroke([[5, 5]]), c = stroke([[9, 9]]);
  h.change([a]); h.change([a, b]); h.look({ spin: 33 });
  h.undo();
  check('undo takes back a stroke, not the settings', h.now.strokes.length === 1 && h.now.look.spin === 33 && h.canRedo);
  h.redo(); h.change([]); h.undo();
  check('clear can be undone', h.now.strokes.length === 2 && h.now.strokes[1] === b);
  h.change([a, b, c]);
  check('a new stroke ends redo', !h.canRedo && !h.redo());
  h.open({ look: look({ way: 'wheel' }), strokes: [c] }); h.undo();
  check('undo after opening another drawing brings back the old one with its settings', h.now.strokes.length === 3 && h.now.look.way === 'turn' && h.now.look.spin === 33);
  while (h.undo());
  check('undo goes back to the start and no further', !h.now.strokes.length && !h.canUndo && !h.undo());
}

// links
const text = d => JSON.stringify(d, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
const same = (a, b) => String(paint(a.strokes).grid) === String(paint(b.strokes).grid);
const some = (space = false) => ({ look: look({ way: space ? 'space' : ['turn', 'wheel'][chance() * 2 | 0], spin: chance() * 61 | 0, thick: 1 + chance() * 10 | 0, puff: chance() < 0.5, again: chance() < 0.5 }), strokes: Array.from({ length: 1 + chance() * 12 | 0 }, () => {
  const o = { size: D.SIZES[chance() * 3 | 0], colour: chance() * 0x1000000 | 0, mirror: chance() < 0.5, ...(space && { side: chance() * 3 | 0, deep: chance() * 20 | 0, thick: 1 + chance() * 10 | 0, twin: chance() < 0.5 }) }, tool = ['brush', 'eraser', 'fill'][chance() * 3 | 0], x = chance() * 26 - 3, y = chance() * 26 - 3;
  if (tool === 'eraser') delete o.colour;
  return stroke(tool === 'fill' ? [[x, y]] : many(1 + chance() * 40 | 0, t => [x + 9 * Math.sin(t * 5 + y), y + 9 * Math.sin(t * 7 + x)]), { ...plain, tool, ...o, ...(tool === 'eraser' && { colour: undefined }) });
}) });
{
  const all = Array.from({ length: 300 }, (_, i) => some(i % 2 === 1)), back = all.map(d => unpack(pack(d)));
  check('300 drawings come back from a link exactly', back.every((d, i) => d && text(d) === text(all[i]) && same(d, all[i])));
  const busy = { look: look(), strokes: Array.from({ length: 200 }, () => stroke(many(40, t => [chance() * 20, 10 + 9 * Math.sin(t * 9)]))) }, short = forLink(busy, LINK - 60);
  check('far too many strokes: the link holds the finished picture', pack(busy).length > LINK && !short.whole && short.text.length <= LINK - 60 && same(unpack(short.text), busy), `${pack(busy).length} characters become ${short.text.length}`);
  check('a normal drawing keeps its strokes', forLink({ look: look(), strokes: [stroke(heart), fill(10, 10)] }, LINK - 60).whole, `a filled heart takes ${pack({ look: look(), strokes: [stroke(heart), fill(10, 10)] }).length} characters`);
  const noise = { look: look({ way: 'space' }), strokes: [{ tool: 'dots', dots: Array.from({ length: 4000 }, (_, i) => [i * 2, i % 2 ? PINK : GOLD]) }] };
  check('a painting too large for any link is refused', forLink(noise, LINK - 60) === null);
}
{ // links from strangers
  const good = pack(some()), letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bad = ['', 'A', '!!!', 'AQ', null, undefined, 7, {}, good + '=', ' ' + good, good + '<script>', good.slice(0, -2), good + 'AAAA', '%00', '__proto__', 'constructor', 'AQAMAwE', 'AQAMAwH_AAAA', '_'.repeat(1400), 'A'.repeat(1e6)];
  check('broken links are refused', bad.every(t => unpack(t) === null), String(bad.map(t => unpack(t) && String(t).slice(0, 9)).filter(Boolean)));
  const raw = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''), head = [1, 0, 12, 3, 1, 255, 0, 0];
  const cases = { version: [2, 0, 12, 3, 0], way: [1, 3, 12, 3, 0], options: [1, 16, 12, 3, 0], 'turns per minute': [1, 0, 61, 3, 0], thickness: [1, 0, 12, 0, 0], 'thickness 11': [1, 0, 12, 11, 0], 'more colours than bytes': [1, 0, 12, 3, 255, 127], 'an unused colour': head,
    'a colour that is not there': [...head, 128, 1, 1, 9, 9], 'point outside': [...head, 128, 0, 1, MOST + 1, 9], 'step outside': [...head, 128, 0, 2, 0, 0, 1, 1], 'a billion points': [...head, 128, 0, 255, 255, 127, 9, 9], 'no points': [...head, 128, 0, 0],
    'brush size': [...head, 128 | 12, 0, 1, 9, 9], 'layer in a flat drawing': [...head, 128 | 64, 5, 1, 0, 1, 9, 9], 'two layers in a flat drawing': [...head, 128 | 64, 0, 2, 0, 1, 9, 9], 'layer 60': [1, 2, ...head.slice(2), 128 | 64, 60, 1, 0, 1, 9, 9], 'no layers': [1, 2, ...head.slice(2), 128 | 64, 5, 0, 0, 1, 9, 9], '11 layers': [1, 2, ...head.slice(2), 128 | 64, 5, 11, 0, 1, 9, 9], 'mirrored in depth, but flat': [...head, 128 | 32, 0, 1, 9, 9], 'dots beyond the picture': [...head, 3, 1, 0, 145, 3, 0], 'an endless run': [...head, 3, 1, 0, 255, 255, 127, 0], 'a long number for a short one': [...head, 128, 128, 0, 1, 9, 9] };
  const through = Object.entries(cases).filter(([, bytes]) => unpack(raw(bytes))).map(([name]) => name);
  check(`${Object.keys(cases).length} kinds of forged links are refused`, !through.length && unpack(raw([...head, 128, 0, 1, 9, 9])) !== null, through.join());
  let passed = 0, broken = 0;
  for (let i = 0; i < 6000; i++) { // one letter changed: refused, or a drawing in which everything is within its limits
    const from = i % 3 ? good : pack(some(true)), at = chance() * from.length | 0, d = unpack(from.slice(0, at) + letters[chance() * 64 | 0] + from.slice(at + 1));
    if (!d) continue;
    passed++;
    try { paint(d.strokes); if (d.strokes.some(s => s.points?.some(p => p.some(v => !Number.isInteger(v) || v < 0 || v > MOST)))) broken++; } catch { broken++; }
  }
  check('6000 links with one wrong letter do no harm', !broken, `${passed} were still a drawing`);
  // the most work that fits into a link: long lines to and fro with the largest brush, mirrored, through 10 layers
  const zigzag = [1, 2, ...head.slice(2), 128 | 64 | 32 | 16 | 8, 0, 10, 0], n = 260, wild = [zigzag, [n & 127 | 128, n >> 7, 0, 0], ...Array.from({ length: n - 1 }, (_, i) => (i % 2 ? [159, 3, 159, 3] : [160, 3, 160, 3]))].flat(), text = raw(wild);
  const t0 = performance.now(), d = unpack(text), t1 = performance.now();
  paint(d.strokes);
  check('the heaviest link we could think of is worked out quickly', text.length < LINK && performance.now() - t0 < 2000, `${text.length} characters, read in ${(t1 - t0).toFixed(1)} ms, painted in ${(performance.now() - t1).toFixed(0)} ms`);
}

// time per picture, through the engine as on the page
{
  const inbox = [];
  globalThis.onmessage = null;
  globalThis.postMessage = m => inbox.push(m);
  await import(new URL('engine.js', dir));
  const tell = data => globalThis.onmessage({ data }), frames = async n => { inbox.length = 0; while (inbox.filter(m => m.type === 'frame').length < n) await new Promise(r => setTimeout(r, 5)); return inbox.filter(m => m.type === 'frame'); };
  const strokes = [stroke(heart, { size: 2 }), fill(10, 10), stroke(ring(10, 9, 3), { colour: 0x2a5cff })], { cells, colours } = paint(strokes);
  tell({ type: 'set', values: { brightness: 1 } });
  for (const [name, way] of [['turning', look({ spin: 20, thick: 10 })], ['balloon', look({ spin: 20, puff: true })], ['balloon, drawn again', look({ spin: 20, puff: true, again: true })], ["potter's wheel", look({ way: 'wheel', spin: 20 })], ['a full box in space', look({ way: 'space', spin: 20 })]]) {
    tell({ type: 'draw' });
    tell({ type: 'hear', data: { look: way, keep: 0, cells, colours, ...(way.way === 'space' && { cells: Array.from({ length: ALL }, (_, i) => i), colours: Array(ALL).fill(PINK) }) } });
    const list = await frames(way.again || way.way === 'space' ? 130 : 60), ms = list.map(m => m.ms).sort((a, b) => a - b);
    check(`time per picture, ${name}`, !inbox.some(m => m.type === 'codeError') && list.at(-1).data.some(v => v) && ms[ms.length >> 1] < 10, `${ms[ms.length >> 1].toFixed(2)} ms, the slowest ${ms.at(-1).toFixed(2)} ms`);
  }
  const sheet = paint([stroke([[3, 3], [17, 3], [17, 17], [3, 17], [3, 3]], { size: 4 }), stroke([[0, 10], [20, 10]], { size: 4, colour: GOLD })]).grid.slice(0, 400), b0 = performance.now();
  for (let i = 0; i < 200; i++) balloon(sheet);
  check('time to blow up a large drawing, done anew while it grows', performance.now() - b0 < 1000, `${((performance.now() - b0) / 200).toFixed(2)} ms`);
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) paint(strokes);
  check('time to work out a drawing of 3 strokes', performance.now() - t0 < 2000, `${((performance.now() - t0) / 200).toFixed(2)} ms`);
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

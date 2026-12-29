// node tests/rocks.mjs [waves to fly]. Checks the game Spaceship: always a way through, hits, rings, lives, the same flight for the same seed, boost and laser, no flicker, colours.
import { ROCKS } from '../static/rocks.js';

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const dist = (x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c), DT = 1 / 30;
function make(code = ROCKS) { // one game with a view inside
  const log = { said: [], scores: [] };
  const game = new Function('dist', 'say', 'score', 'digits', code + `
;return { start, launch, settle, fill, frame, key, release, aim, points, pilot, light, ahead, ship, stone, plate, hoop, bar, giant, SHIP, SHAPE, MOVE, FAST, BOOST, LOAD, BAR, SAFE, DANGER, RING, STAR, LASER,
  get now() { return { phase, way, speed, wave, end, things, rings, shield, safe, loaded, sparks }; }, set: (name, value) => ({ way: v => way = v, end: v => end = v, things: v => things = v, speed: v => speed = v, shield: v => shield = v, wave: v => wave = v })[name](value) };`)(
    dist, text => log.said.push(text), (points, over = false) => log.scores.push([points, over]), text => [...String(text)].map((c, i) => [i, +c]));
  return Object.assign(game, log);
}

// 1. There is always a way through. All places of the ship at once, as bits: one number per row, one bit per column.
const STEP = 0.5, NEARLY = 0.25; // LEDs of flight between two looks, and what counts as solid there: less than in the game, because of what happens between them
const { SHAPE, SHIP, MOVE, FAST } = make(), PLACES = Int32Array.from({ length: 20 }, (_, y) => (y > 0 && y < 19 ? 0x3fffc : 0)); // columns 2 to 17, rows 1 to 18
const count = s => s.reduce((n, m) => { for (; m; m &= m - 1) n++; return n; }, 0);
const bits = (from, to) => { from = Math.max(0, Math.ceil(from)); to = Math.min(19, Math.floor(to)); return from > to ? 0 : (2 << to) - (1 << from); };
const layers = [-1, 0, 1, 2].map(() => new Int32Array(20));
function solid(game, o, deep, rows) { // one layer of a thing, 20 rows
  rows.fill(0);
  if (o.balls) for (const [a, b, c, r] of o.now) { // the same as fill(), but a whole row at once
    const round = (r + 0.5 - NEARLY) ** 2 - (deep - c) ** 2, high = Math.sqrt(round);
    if (!(round > 0)) continue; // it does not reach this layer
    for (let y = Math.max(0, Math.ceil(o.y + b - high)); y <= Math.min(19, o.y + b + high); y++) {
      const wide = Math.sqrt(round - (y - o.y - b) ** 2);
      rows[y] |= bits(o.x + a - wide, o.x + a + wide);
    }
  } else if (deep > -1.2 && deep < 1.2 + (o.long || 0)) { // a wall does not turn, so every layer of it is looked at only once
    const known = o.known ??= new Map(), k = o.long && deep > 0.5 ? deep : 0;
    if (!known.has(k)) known.set(k, Int32Array.from({ length: 20 }, (_, y) => { let m = 0; for (let x = 0; x < 20; x++) if (game.fill(o, x, y, k) > NEARLY) m |= 1 << x; return m; }));
    rows.set(known.get(k));
  }
}
function block(game, o, shut) { // adds the places where the ship would be hit by this thing right now
  layers.forEach((rows, i) => solid(game, o, SHIP + i - 1 - o.z, rows));
  for (const [a, b, c] of SHAPE) { const rows = layers[c + 1]; for (let y = 1; y < 19; y++) shut[y] |= a > 0 ? rows[y + b] >> a : rows[y + b] << -a; }
}
// Flies waves 1 to `last` of one seed. unfair: how often somebody who is in no trouble with everything in sight cannot be saved any more
// `react` seconds after the next thing has come into sight, with a ship that moves `move` LEDs per second.
function survey(seed, last, react, move) {
  const game = make(), found = { waves: 0, unfair: [], fewest: 999 };
  game.start(true, seed);
  for (let from = 0; found.waves < last; found.waves++) {
    if (found.waves) { game.set('things', []); game.launch(from); }
    const { things, end, speed } = game.now, steps = Math.ceil((end - from) / STEP), pace = move * STEP / speed; // LEDs sideways in one step
    const closed = Array.from({ length: steps + 1 }, () => new Int32Array(20)), list = things.filter(o => !o.ring).map(o => ({ o, seen: o.at - (19 + o.half - SHIP) / o.v })).sort((a, b) => a.seen - b.seen);
    let before = null, furthest = 0; // before: from which places there was a way without the newest thing, for every step
    list.forEach(({ o, seen }, n) => {
      const near = (o.half + 3) / o.v, last = Math.min(steps, Math.floor((o.at + near + (o.long || 0) - from) / STEP));
      for (let i = Math.max(0, Math.ceil((o.at - near - from) / STEP)); i <= last; i++) {
        game.set('way', from + i * STEP); game.settle(o);
        block(game, o, closed[i]);
      }
      furthest = Math.max(furthest, last);
      if (list[n + 1]?.seen - seen < 0.01) return;
      const at = Math.min(steps, Math.max(0, Math.ceil((seen + react * speed - from) / STEP))), safe = [];
      let s = PLACES;
      for (let i = furthest; i >= at; i--) { // backwards from behind the last thing in sight
        const next = new Int32Array(20), wider = Math.floor((i + 1) * pace) > Math.floor(i * pace);
        for (let y = 1; y < 19; y++) { const m = wider ? s[y - 1] | s[y] | s[y + 1] : s[y]; next[y] = (wider ? m | m << 1 | m >> 1 : m) & PLACES[y] & ~closed[i][y]; }
        safe[i] = s = next;
      }
      const was = before?.[at] ?? PLACES, lost = count(was.map((m, y) => m & ~s[y]));
      if (lost) found.unfair.push(`${o.long ? 'a tunnel' : o.gap ? 'a wall' : o.v < 1 ? 'a giant' : 'a rock'} in wave ${found.waves + 1} of seed ${seed}, ${lost} places`);
      found.fewest = Math.min(found.fewest, count(s));
      before = safe;
    });
    from = end;
  }
  return found;
}
{ // 0.45 seconds: a quarter to see it, and up to 0.15 until hands have turned a phone, see tests/tilt.mjs
  const waves = +process.argv[2] || 2000, react = +process.argv[3] || 0.45, move = +process.argv[4] || MOVE, t0 = performance.now(), unfair = [];
  let flown = 0, fewest = 999;
  for (let seed = 1; flown < waves; seed++) { const s = survey(seed * 104729, 12, react, move); flown += s.waves; unfair.push(...s.unfair); fewest = Math.min(fewest, s.fewest); }
  check('always a way through', !unfair.length && fewest > 0, unfair.length ? `${unfair.length} times not, first ${unfair.slice(0, 12).join('; ')}`
    : `${flown} waves up to ${FAST} LEDs per second, from every place that is still safe when a thing comes into sight, with ${react * 1000} ms to react, in ${Math.round(performance.now() - t0)} ms`);
}

// 2. Hits, rings and lives
const calm = (game, seed = 5) => { game.start(true, seed); game.set('things', []); game.set('end', 1e9); return game; }; // empty space
{
  // Things that come past the ship at three times the speed of the game, 0.1 seconds between two pictures, against a look every hundredth of an LED
  let missed = 0, wrong = 0, hits = 0;
  const blind = ROCKS.replace('  draw(dt, t);\n', ''); // the picture is not needed here
  for (let n = 0; n < 600; n++) {
    const game = calm(make(blind), n + 1), x = 2 + n * 7 % 16, y = 1 + n * 5 % 18;
    Object.assign(game.ship, { x, y }); game.set('speed', FAST);
    if (n % 3) game.stone(20 + n % 10 / 10, x + n * 13 % 9 - 4, y + n * 11 % 7 - 3, 1.2 + n % 5 / 3); else game.plate(20 + n % 10 / 10, [6 + n % 9, 4 + n % 9]);
    const [thing] = game.now.things;
    let most = 0; // how deep the thing gets into the ship
    for (let way = 8; way < 32; way += 0.05) { game.set('way', way); game.settle(thing); for (const [a, b, c] of SHAPE) most = Math.max(most, game.fill(thing, x + a, y + b, SHIP + c - thing.z)); }
    game.set('way', 10);
    for (let t = 0; t < 1.6; t += 0.1) game.frame(t, 0.1);
    const hit = game.now.shield === 2;
    hits += hit; missed += most > 0.7 && !hit; wrong += most < 0.5 && hit;
  }
  check('nothing flies through the ship', !missed && !wrong, `600 things at ${FAST * 3} LEDs per second, ${hits} hits, ${missed} missed, ${wrong} without contact`);

  const game = calm(make());
  for (const at of [20, 25, 60]) game.stone(at, 9.5, 10, 2); // the second one comes while nothing can hit
  const shields = [];
  for (let t = 0; t < 12; t += DT) { game.frame(t, DT); if (shields.at(-1) !== game.now.shield) shields.push(game.now.shield); }
  check('a hit costs one, then nothing hits for 2 seconds', String(shields) === '3,2,1' && game.now.things.length === 0 && game.said.includes('Hit. Shield 2 of 3'), `shield ${shields.join(', ')}, three rocks on the ship`);
  game.stone(game.now.way + 15, 9.5, 10, 2);
  for (let t = 0; t < 4; t += DT) game.frame(t, DT);
  check('the third hit ends the flight once', game.now.phase === 'over' && game.scores.filter(s => s[1]).length === 1 && game.scores.at(-1)[0] === game.points(), game.said.at(-1));
  const lit = game.light.filter((v, i) => i % 3 === 0 && v > 0.9 && Math.floor(i / 1200) === 7).length;
  check('then the points stand in the box', lit === String(game.points()).length, 'one LED per digit here, the real digits are checked in test.mjs');

  const rings = calm(make());
  for (let i = 0; i < 7; i++) rings.hoop(20 + i * 8, i === 3 ? 3 : 9 + i % 3, i === 4 ? 16 : 10); // two of the seven pass beside the ship
  rings.set('shield', 1);
  const points = [];
  for (let t = 0; t < 12; t += DT) rings.frame(t, DT);
  check('rings are counted once, five repair a hit', rings.now.rings === 5 && rings.now.shield === 2 && rings.points() === Math.floor(rings.now.way / 5) + 50, `5 of 7 rings, ${rings.points()} points after ${Math.round(rings.now.way)} LEDs`);
  check('the points only go up, and every change is told', rings.scores.every(([p], i, all) => !i || p > all[i - 1][0]) && rings.scores.at(-1)[0] === rings.points());
}

// 3. Steering
{
  const game = calm(make()), { ship } = game;
  game.key('left'); game.release('left'); game.frame(0, DT);
  check('a short press is one LED', ship.x === 8.5 && ship.y === 10);
  game.key('right'); game.key('up'); for (let i = 0; i < 15; i++) game.frame(0, DT);
  const middle = { ...ship };
  for (let i = 0; i < 60; i++) { game.key('right'); game.frame(0, DT); } // a held key repeats
  check('held down it goes on to the edge', Math.abs(middle.x - 17) < 1e-9 && Math.abs(middle.y - 1) < 1e-9 && ship.x === 17 && ship.y === 1, `${MOVE} LEDs per second, sideways and up at the same time`);
  game.release('right'); game.release('up'); game.aim({ x: 0 }); for (let i = 0; i < 30; i++) game.frame(0, DT);
  const left = { ...ship }; game.aim({ y: 1 }); game.aim({ x: 0.5, y: 7 }); for (let i = 0; i < 40; i++) game.frame(0, DT);
  check('a knob gives the place', left.x === 2 && left.y === 1 && ship.x === 9.5 && ship.y === 18, 'one direction alone too, wrong numbers do nothing');

  const demo = make(); for (let t = 0; t < 5; t += DT) demo.frame(t, DT);
  check('it starts with a flight that counts for nothing', demo.now.phase === 'demo' && !demo.scores.length && demo.now.way > 20);
  demo.key('up'); check('any key begins', demo.now.phase === 'fly' && String(demo.scores) === '0,false' && demo.now.wave === 1);
  demo.set('shield', 1); demo.set('things', []); demo.stone(demo.now.way + 8, demo.ship.x, 1, 2); for (let i = 0; i < 90; i++) { demo.key('up'); demo.frame(0, DT); }
  const still = demo.now.phase; demo.release('up'); for (let i = 0; i < 30; i++) demo.frame(0, DT);
  demo.key('up'); check('a key held at the end does not begin the next flight, a new press does', still === 'over' && demo.now.phase === 'fly');
}

// 4. The same seed is the same flight, whatever the time between two pictures
{
  const run = (seed, dt) => { const game = make(); game.start(true, seed); const seen = new Set(); for (let t = 0; t < 40 && game.now.phase === 'fly'; t += dt) { game.frame(t, dt); for (const o of game.now.things) seen.add([o.at, o.x, o.y, o.gap, o.half].join()); if (game.now.wave > 1) break; } return [...seen].join('|') + game.now.rings; };
  const flights = [run(77, 1 / 30), run(77, 1 / 30), run(77, 1 / 15), run(78, 1 / 30)];
  check('the same seed gives the same flight', flights[0] === flights[1] && flights[0] === flights[2] && flights[0] !== flights[3], `${flights[0].split('|').length} things in the first wave, also with half the pictures`);
}

// 5. Boost and laser
{
  const game = calm(make()), { FAST, BOOST, LOAD, BAR } = game, fly = seconds => { for (let i = 0; i < Math.round(seconds / DT); i++) game.frame(0, DT); };
  const shoot = () => { game.key('laser'); game.release('laser'); }, aimAt = (x, y) => Object.assign(game.ship, { x, y });
  const rates = [], pace = seconds => { for (let i = 0; i < Math.round(seconds / DT); i++) { const { way } = game.now; game.frame(0, DT); rates.push((game.now.way - way) / DT); } return rates.at(-1); };
  const before = pace(0.5); game.key('boost'); const soon = pace(0.1), on = pace(0.9); game.release('boost'); const less = pace(0.1), after = pace(0.9), jump = Math.max(...rates.map((v, i) => Math.abs(v - (rates[i - 1] ?? v))));
  check('the boost comes and goes softly', Math.abs(before - FAST) < 1e-6 && Math.abs(on - BOOST) < 1e-6 && Math.abs(after - FAST) < 1e-6 && soon > FAST + 1 && soon < BOOST - 1 && less > FAST + 1 && less < BOOST - 1 && jump <= 2,
    `${FAST} to ${BOOST} LEDs per second and back, at most ${jump.toFixed(1)} faster from one picture to the next`);
  const run = boost => { const g = make(), seen = new Set(); g.start(true, 77); g.set('shield', 99); if (boost) g.key('boost'); while (g.now.wave < 4) { g.frame(0, DT); for (const o of g.now.things) seen.add([o.at, o.x, o.y, o.gap].join()); } return [...seen].join('|'); };
  check('the boost does not change the way', run(false) === run(true), `${run(true).split('|').length} things in three waves`);
  const demo = make(); demo.key('boost'); demo.key('laser');
  check('boost and laser do not begin a flight', demo.now.phase === 'demo');

  // [what comes, what must be left of it]. The ship is at 9, 10
  aimAt(9, 10); fly(LOAD);
  const at = far => game.now.way + far, tries = {
    'the first rock in line, the next one stays': () => { game.stone(at(10), 9, 10, 2); game.stone(at(16), 9, 10, 2); return things => things.length === 1 && things[0].at > at(12); },
    'not the rocks beside it': () => { game.stone(at(8), 15, 10, 1.5); game.stone(at(8), 9, 3, 1.5); game.stone(at(14), 9, 10, 1.5); return things => things.length === 2 && things.every(o => o.at < at(12)); },
    'through a ring': () => { game.hoop(at(8), 9, 10); game.stone(at(14), 9, 10, 2); return things => things.length === 1 && things[0].ring; },
    'through the gap of a wall': () => { game.plate(at(8), [20, 20]); game.stone(at(14), 9, 10, 2); return things => things.length === 1 && things[0].gap; },
    'not through a wall': () => { game.plate(at(8), [20, 20]); game.now.things[0].gap = [0, 0, 5, 5]; game.stone(at(14), 9, 10, 2); return things => things.length === 2; },
    'not through the bar': () => { game.bar(at(8)); Object.assign(game.now.things[0], { x: 9, y: 10 }); game.stone(at(14), 9, 10, 2); return things => things.length === 2; },
  };
  const wrong = [];
  for (const name in tries) {
    game.set('things', []); fly(LOAD + 0.1); const right = tries[name]();
    shoot(); game.frame(0, 0); game.set('way', game.now.way + 1e-6); fly(DT);
    if (!right(game.now.things) || game.now.loaded > 0.1) wrong.push(name);
  }
  check('the laser breaks', !wrong.length, wrong.length ? `WRONG: ${wrong.join('; ')}` : Object.keys(tries).join('; '));

  game.set('things', []); fly(LOAD); game.giant(at(-20)); fly(DT);
  const big = game.now.things.find(o => o.v < 1), size = o => Math.max(...o.balls.map(b => b[3])), was = size(big);
  game.set('things', [big]); aimAt(Math.round(big.x), Math.round(big.y)); shoot(); fly(DT);
  check('a giant only gets smaller', game.now.things[0] === big && Math.abs(size(big) / was - 0.6) < 1e-9, `radius ${was.toFixed(1)}, then ${size(big).toFixed(1)}`);

  game.set('things', []); aimAt(9, 10); fly(LOAD + 0.1); let shots = 0;
  const shot = () => { const { loaded } = game.now; game.key('laser'); const fired = game.now.loaded < loaded; shots += fired; return fired; };
  const first = shot(); // into empty space, and the key stays down
  for (let i = 0; i < 9 / DT; i++) { game.key('laser'); fly(DT); } // a held key repeats
  const held = game.now.loaded; game.release('laser'); const second = shot(); game.release('laser');
  const early = []; for (let t = 0.5; t < LOAD; t += 0.5) { fly(0.5); if (shot()) early.push(t); game.release('laser'); }
  fly(0.6); check('one press is one shot, at most every 5 seconds', first && held > 8.9 && second && !early.length && shot() && LOAD === 5, `${shots} shots, a miss loads as long as a hit`);
  game.release('laser');

  // the bar on the side: what of it is lit, in LEDs
  const lit = () => Array.from({ length: BAR }, (_, i) => game.light[(19 + (17 - i) * 20) * 3 + 1]), empty = 0.25, bright = 0.7, levels = [];
  fly(LOAD + 0.1); shoot(); game.frame(0, 0);
  for (let i = 0; i < 10; i++) { levels.push(lit().reduce((n, v) => n + (v - empty) / (bright - empty), 0)); fly(LOAD / 10); }
  check('the bar fills evenly', levels.every((v, i) => Math.abs(v - BAR * i / 10) < 0.2), `${levels.map(v => v.toFixed(1)).join(', ')} of ${BAR} LEDs, every half a second`);
  const blink = []; for (let i = 0; i < 90; i++) { fly(DT); blink.push(lit()); }
  const turns = blink.filter((v, i) => i && v[0] >= 0.7 && blink[i - 1][0] < 0.7).length;
  check('ready, the whole bar blinks slowly', turns === 3 && blink.every(v => v.every(l => Math.abs(l - v[0]) < 1e-6)) && Math.max(...blink.map(v => v[0])) > 0.95 && Math.min(...blink.map(v => v[0])) < 0.45, `${turns} times in 3 seconds`);
}

// 6. The computer at the controls, and somebody with human eyes
const times = [];
// Sees only the LEDs, `late` pictures behind, and has only the four keys. What it does with that is the game's own pilot().
function player() {
  const mind = make();
  let down = {};
  return (game, seen, late) => {
    const { speed } = game.now, ring = [0, 0, 0, 0];
    mind.ahead.fill(99);
    for (let i = 0; i < 8000; i++) {
      const r = seen[i * 3], g = seen[i * 3 + 1], b = seen[i * 3 + 2], x = i % 20, y = Math.floor(i / 20) % 20, z = Math.floor(i / 400);
      if (z < SHIP - 1 || Math.max(r, g, b) < 0.15) continue;
      if (r < 0.05 && g > 0.3) { if (z > SHIP + 1) [x, y, z, 1].forEach((v, k) => { ring[k] += v; }); continue; }
      if (Math.abs(r - g) < 0.05 && Math.abs(r - b) < 0.05 || (g > b * 0.45 && b > r) || (r < g && b < 0.05) || (z === SHIP && r < 0.6)) continue; // the ship, a star, the shadow
      mind.ahead[i % 400] = Math.min(mind.ahead[i % 400], Math.max(0, z - SHIP - late * DT * speed));
    }
    Object.assign(mind.ship, game.ship); mind.set('speed', speed);
    mind.set('things', ring[3] > 6 ? [{ ring: 4, x: ring[0] / ring[3], y: ring[1] / ring[3], z: ring[2] / ring[3] }] : []);
    const to = mind.pilot(), now = { right: to.x > game.ship.x + 0.5, left: to.x < game.ship.x - 0.5, down: to.y > game.ship.y + 0.5, up: to.y < game.ship.y - 0.5 };
    for (const name in now) if (now[name] !== Boolean(down[name])) now[name] ? game.key(name) : game.release(name);
    down = now;
  };
}
{
  const flights = [], LATE = 9;
  for (let n = 1; n <= 3; n++) {
    const game = make(), hands = player(), film = [];
    let t = 0;
    for (game.start(true, n * 7919); t < 60 && game.now.phase === 'fly'; t += DT) {
      const t0 = performance.now(); game.frame(t, DT); times.push(performance.now() - t0);
      film.push(game.light.slice()); if (film.length > LATE + 1) film.shift();
      hands(game, film[0], film.length - 1);
    }
    flights.push({ t, wave: game.now.wave, points: game.points() });
  }
  check('one can play by looking at the LEDs', flights.every(f => f.t > 20), `${LATE / 30 * 1000} ms late, with the four keys: ${flights.map(f => `wave ${f.wave}, ${f.points} points, ${Math.round(f.t)} s`).join('; ')}`);
}

// 7. What the eyes get: no flicker, and colours that stay apart
const LINEAR = 2.2, BRIGHT = 0.8; // as in engine.js
{
  // A flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1).
  const worst = { share: 0, seen: 0 }, hidden = [];
  for (let n = 1; n <= 6; n++) {
    const game = make(), low = new Float32Array(400).fill(9), high = new Float32Array(400).fill(-9), way = new Int8Array(400), turns = Array.from({ length: 400 }, () => []);
    game.start(n % 2 === 1, n); // half of them without anybody steering, so they crash
    if (n > 2) { game.set('things', []); game.set('wave', 11); game.launch(0); } // most of them in a late wave, with more and denser things
    if (n > 4) { game.set('shield', 99); game.key('boost'); } // two with boost and laser for the whole time
    for (let t = 0; t < 30; t += DT) {
      if (game.now.phase === 'over' && n === 1 && t > 25) game.key('up');
      if (n > 4) { game.key('laser'); game.release('laser'); if (t > 20) game.release('boost'); }
      const t0 = performance.now(); game.frame(t, DT); times.push(performance.now() - t0);
      for (let i = 0; i < 400; i++) {
        let shine = 0;
        for (let z = 0; z < 20; z++) { const o = (i + z * 400) * 3; shine += 0.2126 * (BRIGHT * game.light[o]) ** LINEAR + 0.7152 * (BRIGHT * game.light[o + 1]) ** LINEAR + 0.0722 * (BRIGHT * game.light[o + 2]) ** LINEAR; }
        shine = Math.min(1, shine); low[i] = Math.min(low[i], shine); high[i] = Math.max(high[i], shine);
        if (way[i] >= 0 && high[i] - shine >= 0.1) { way[i] = -1; low[i] = shine; turns[i].push(t); } else if (way[i] <= 0 && shine - low[i] >= 0.1) { way[i] = 1; high[i] = shine; turns[i].push(t); }
        while (turns[i][0] < t - 1) turns[i].shift();
      }
      worst.share = Math.max(worst.share, turns.filter(list => list.length > 6).length / 400);
      if (game.now.phase === 'over') continue;
      const x = Math.round(game.ship.x), y = Math.round(game.ship.y); // every LED of the ship is white, and nothing is in front of it or beside it
      const at = (a, b, z) => (a < 0 || b < 0 || a > 19 || b > 19 ? [0, 0, 0] : [...game.light.subarray((a + b * 20 + z * 400) * 3, (a + b * 20 + z * 400) * 3 + 3)]);
      const white = SHAPE.every(([a, b, c]) => Math.min(...at(x + a, y + b, SHIP + c)) > 0.55), free = [-3, 3].every(a => Math.max(...at(x + a, y, 1), ...at(x + a, y, SHIP)) < 0.01);
      worst.seen++; if (!white || !free) hidden.push(`flight ${n}, ${t.toFixed(1)} s`);
    }
  }
  check('no flicker', worst.share < 0.25, `at most ${(worst.share * 100).toFixed(1)} % of the front flash more than three times in a second, 25 % would be too much`);
  check('the ship is always white with a dark edge', !hidden.length, hidden[0] ?? `${worst.seen} pictures`);

  // colours as people see them who have no red, no green or no blue cones (Machado, Oliveira and Fernandes 2009), distance in CIELAB
  const EYES = { 'all cones': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], 'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]] };
  const { DANGER, RING, STAR, LASER } = make(), found = [];
  for (const [name, m] of Object.entries(EYES)) {
    const lab = c => {
      const [r, g, b] = m.map(row => Math.min(1, Math.max(0, row.reduce((sum, v, i) => sum + v * c[i] ** LINEAR, 0)))), f = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
      const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(f);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const apart = (a, b) => dist(...lab(a), ...lab(b)), least = c => Math.min(...DANGER.map(d => apart(d, c)));
    found.push([name, least(RING), least([1, 1, 1]), apart(RING, [1, 1, 1]), apart(DANGER[3], DANGER[19]), apart(DANGER[19], STAR.map(v => v * 0.7)), Math.min(least(LASER), ...[RING, [1, 1, 1], STAR].map(c => apart(LASER, c)))].map(v => (v > 0 ? Math.round(v) : v)));
  }
  check('colour blind people can tell rocks, rings, ship, laser and depth apart', found.every(([, ...all]) => Math.min(...all) > 15), `${found.map(([name, ...all]) => `${name} ${all.join(' ')}`).join(', ')} (rock to ring, rock to ship, ring to ship, near to far, far to star, laser and its bar to everything else; 2 is just visible)`);
}
times.sort((a, b) => a - b);
check('fast enough for 30 pictures per second', times[times.length * 0.99 | 0] < 25, `${times[times.length >> 1].toFixed(2)} ms in the middle, 99 of 100 below ${times[times.length * 0.99 | 0].toFixed(1)} ms, ${times.length} pictures`);
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

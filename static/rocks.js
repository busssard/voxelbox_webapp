// The code of the game Rock belt, a preset in patterns.js. It runs in engine.js like every other pattern and can be changed in the page.
export const ROCKS = `// Rock belt: you sit behind the front and fly into the depth. Dodge everything from dark blue far away to orange right in front of you, fly through the light blue rings.
// The arrow keys or W A S D move the ship, held down. Three hits and it is over, five rings repair one. A ring is 10 points, 5 LEDs of flight are 1.
// Shift is the boost, held down. Space fires the laser at the first rock ahead, then it loads for 5 seconds: the bar on the right side fills up and blinks when it is ready.
// Everything has its place on the way, counted in LEDs from the start, and the seed decides it all, so the same seed is the same flight.
// tests/rocks.mjs flies thousands of waves and checks that there is always a way through.
const SHIP = 2, MOVE = 18; // how deep in the box the ship is, LEDs per second it moves
const SHAPE = [[0, 0, 0], [0, 0, 1], [0, 0, 2], [-1, 0, 0], [1, 0, 0], [-2, 0, -1], [-1, 0, -1], [1, 0, -1], [2, 0, -1], [0, -1, -1]]; // its LEDs: body, nose, wings and fin
const FAST = 12, BOOST = 20, PUSH = 32; // LEDs per second: always, with the boost, and how much of it comes or goes in a second
const LOAD = 5, BAR = 15; // seconds until the laser is ready again, LEDs of the bar that shows it
const SHIELD = 3, SAFE = 2, REPAIR = 5, MOST = 9999; // hits, seconds without another one, rings that repair one, points that fit into the box
const FAR = [0.22, 0.2, 0.85], MIDDLE = [0.8, 0.04, 0.42], NEAR = [1, 0.5, 0], RING = [0, 0.85, 1], STAR = [0.5, 0.65, 1], LASER = [0.7, 1, 0]; // tests/rocks.mjs checks that colour blind people can tell them apart
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);
const DANGER = Array.from({ length: 20 }, (_, z) => (z > 11 ? mix(MIDDLE, FAR, (z - 11) / 8) : mix(NEAR, MIDDLE, clamp((z - 4) / 7)))); // the colour of a rock tells how near it is
const light = new Float32Array(24000), ahead = new Float32Array(400); // ahead: how many LEDs of flight until something is there, for each place on the front
const ship = { x: 9.5, y: 10 }, held = {};
let phase, since, seed, way, speed, wave, end, things, rings, shield, safe, loaded, told, tone, sparks, door, place = null; // door: the last gap in a wall. loaded: seconds since the last shot. phase: demo, fly or over. place: where a knob wants the ship
const stars = Array.from({ length: 18 }, () => star({}, Math.random() * 20));

// the way: every kind puts its things at a place and gives back where the next one may begin. It is made for the normal speed, the boost is your own risk
function rnd(n = 1) { seed = seed * 16807 % 2147483647; return seed / 2147483647 * n; } // the same numbers for the same seed
const whole = n => Math.floor(rnd(n)), pick = list => list[whole(list.length)];
const KINDS = [rocks, ring, wall, tunnel, bar, giant]; // every wave brings a new one
function launch(from) { // the next wave
  wave++;
  let at = from + 18;
  for (let i = 0; i < 6 + Math.min(wave, 8); i++) {
    const kind = !i && phase === 'fly' ? KINDS[wave] ?? pick(KINDS) : rnd() < 0.4 ? rocks : pick(KINDS.slice(0, wave + 1));
    at = kind(at) + FAST * Math.max(0.8, 1.3 - wave * 0.05);
  }
  end = at + FAST * 1.5; // a short break
}
function stone(at, x, y, r, v = 1) { // a ball with lumps. v: how fast it comes, compared with the stars
  const balls = [[0, 0, 0, r, 1]];
  for (let i = 0; i < 3; i++) {
    const a = rnd(6.28), up = rnd(2) - 1, out = r * 0.75, flat = Math.sqrt(1 - up * up) * out;
    balls.push([Math.cos(a) * flat, Math.sin(a) * flat, up * out, r * (0.45 + rnd(0.3)), 0.6 + 0.15 * i]);
  }
  things.push({ at, v, x, y, rock: true, wide: r * 1.5 + 1, half: r * 1.5 + 1, balls, spin: [rnd(0.3) - 0.15, 0.08 + rnd(0.12)] });
}
function rocks(at) {
  const n = 3 + whole(1 + Math.min(4, wave * 0.6)), step = Math.max(2, 4 - wave * 0.25);
  for (let i = 0; i < n; i++) stone(at + i * step, rnd(19), rnd(19), 1.2 + rnd(1.6));
  return at + n * step;
}
function hoop(at, x, y) { things.push({ at, v: 1, x, y, wide: 5, half: 1.5, ring: 4 }); }
function ring(at) { // with a rock on the way to it
  stone(at, rnd(19), rnd(19), 1.5 + rnd(1));
  hoop(at + 6, 5 + whole(10), 5 + whole(10));
  return at + 6;
}
function plate(at, size, more) { // a wall over the whole box. Its gap is always where the ship can get to in time from the last one
  const far = Math.max(0, at - door.at - 6) * MOVE / FAST, gap = size.map((s, i) => Math.round(clamp(whole(21 - s), door.gap[i] + door.gap[i + 2] - s - far, door.gap[i] + far)));
  things.push({ at, v: 1, x: 9.5, y: 9.5, wide: 10, half: 1.5, gap: [...gap, ...size], ...more });
  door = { at, gap: [...gap, ...size] };
  return gap;
}
function wall(at) { // a window, a slot across or a slot from top to bottom
  const small = Math.min(2, wave * 0.3);
  at += FAST * 0.4; // a wall needs a little more room
  plate(at, pick([[10 - small, 8 - small], [20, 7 - small], [9 - small, 20]]).map(Math.round));
  return at;
}
function tunnel(at) { // a wall with a tube behind it that bends, and a ring at its end
  at += FAST * 0.4;
  const long = 14, size = [9, 7], bend = [0, 0], from = plate(at, size, { long, bend }), to = from.map((v, i) => clamp(v + rnd(10) - 5, 0, 20 - size[i]));
  to.forEach((v, i) => { bend[i] = (v - from[i]) / long; });
  door = { at: at + long, gap: [...to, ...size] };
  hoop(at + long + 3, to[0] + 4, to[1] + 3);
  return at + long + 3;
}
function bar(at) { // turns like a clock hand
  const balls = [-9, -7, -5, -3, -1, 1, 3, 5, 7, 9].map(x => [x, 0, 0, 1.5, Math.abs(x) > 6 ? 1 : 0.7]);
  things.push({ at, v: 1, x: 7 + rnd(5), y: 7 + rnd(5), wide: 11, half: 2.5, balls, spin: [(rnd() < 0.5 ? 1 : -1) * (0.06 + rnd(0.05)), 0] });
  return at;
}
function giant(at) { // comes slowly and leaves one side free, small rocks overtake it there
  const r = 4.5 + rnd(1), x = pick([4, 15]) + rnd(2) - 1, y = 4 + rnd(11), v = 0.6;
  at += 28; // it needs longer to come, and everything before it has to be gone
  stone(at, x, y, r, v);
  for (let i = 0; i < 4; i++) stone(at - 12 + i * 7, x < 10 ? 19 - rnd(4) : rnd(4), rnd(19), 1.3);
  return at + r * 1.5 / v + 6;
}

// where a thing is now, and how it has turned: this depends only on how far away it is
function settle(o) {
  o.z = SHIP + (o.at - way) * o.v;
  if (!o.balls) return;
  const a = o.z * o.spin[0] + 1, b = o.z * o.spin[1], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  o.now = o.balls.map(([x, y, z, r, shade]) => [x * ca - y * sa, (x * sa + y * ca) * cb - z * sb, (x * sa + y * ca) * sb + z * cb, r, shade]);
}
// How much of one LED a thing fills, from 0 to 1. More than a half hits. deep: how far the LED is behind the middle. tone: how bright it is painted
function fill(o, x, y, deep) {
  let most = 0;
  tone = 1;
  if (o.balls) {
    for (const [a, b, c, r, shade] of o.now) {
      const l = r + 0.5 - dist(x, y, deep, o.x + a, o.y + b, c);
      if (l > most || (l > 0.9 && shade < tone)) tone = shade;
      if (l > most) most = l;
    }
    return Math.min(1, most);
  }
  const layer = clamp(1.2 - Math.abs(deep)) ** 0.45; // a flat thing between two layers lights both, together as bright as one, so it does not flicker while it flies
  if (o.ring) return clamp(1.1 - Math.abs(dist(x, y, 0, o.x, o.y, 0) - o.ring)) * layer;
  const inside = o.long && deep > 0.5, [gx, gy, w, h] = o.gap; // behind the mouth of a tunnel
  const left = x - gx - (inside ? Math.round(o.bend[0] * deep) : 0), top = y - gy - (inside ? Math.round(o.bend[1] * deep) : 0);
  if (left >= 0 && left < w && top >= 0 && top < h) return 0;
  const rim = left >= -1 && left <= w && top >= -1 && top <= h;
  tone = !rim ? 0.4 : inside ? 0.65 + 0.25 * Math.cos(deep * 1.05) : 1; // a bright edge, and soft ribs in the tunnel, never more than two per second
  return !inside ? layer : rim && deep < o.long ? 1 : 0;
}

// flying
function start(play, from = 1 + Math.floor(Math.random() * 2147483645)) {
  phase = play ? 'fly' : 'demo'; seed = from; wave = play ? 0 : 3; // the demo shows more kinds from the start
  way = since = safe = rings = told = 0; speed = FAST; loaded = LOAD; shield = SHIELD; things = []; sparks = []; door = { at: -99, gap: [0, 0, 20, 20] };
  ship.x = 9.5; ship.y = 10;
  launch(play ? 0 : -14); // the demo begins with something in sight
  if (play) score(0);
}
const points = () => Math.min(MOST, Math.floor(way / 5) + rings * 10);
const tellPlayer = text => { if (phase !== 'demo') say(text); };
function fly(dt) {
  speed += clamp((held.boost && phase === 'fly' ? BOOST : FAST) - speed, -PUSH * dt, PUSH * dt);
  way += speed * dt; safe -= dt; loaded += dt;
  if (way > end) { launch(end); tellPlayer('Wave ' + wave + ', ' + points() + ' points, shield ' + shield + ' of ' + SHIELD); }
  const x = Math.round(ship.x), y = Math.round(ship.y);
  for (const o of things) {
    settle(o);
    if (o.ring && !o.done && o.z <= SHIP) {
      o.done = true;
      if (dist(ship.x, ship.y, 0, o.x, o.y, 0) < o.ring) catchRing(o);
    }
    if (o.ring || o.done || safe > 0 || Math.abs(o.z - SHIP) > o.half + (o.long || 0) + 3) continue;
    if (SHAPE.some(([a, b, c]) => fill(o, x + a, y + b, SHIP + c - o.z) > 0.5)) return hit(o);
  }
  things = things.filter(o => o.z > -o.half - (o.long || 0) && !(o.done && o.balls && o.v === 1)); // a rock breaks when it hits, everything else flies on
}
function catchRing(o) {
  const repaired = ++rings % REPAIR === 0 && shield < SHIELD;
  if (repaired) shield++;
  burst(RING, 16, o);
  tellPlayer((repaired ? 'Ring, and one hit repaired. ' : 'Ring. ') + points() + ' points');
}
function hit(o) {
  o.done = true; shield--; safe = SAFE;
  burst(NEAR, shield ? 20 : 45, ship);
  if (shield) return tellPlayer('Hit. Shield ' + shield + ' of ' + SHIELD);
  if (phase === 'demo') return start(false);
  phase = 'over'; since = 0; score(points(), true);
  say('The ship is lost in wave ' + wave + ', ' + points() + ' points. Press an arrow key to fly again.');
}
function inLine() { // the first thing straight ahead of the nose. Rings let the laser through
  const x = Math.round(ship.x), y = Math.round(ship.y);
  let z = 20, hit = null;
  for (const o of things) {
    if (o.ring || o.done) continue;
    settle(o);
    for (let to = SHIP + 3; to < z; to++) if (touches(o, x, y, to)) { z = to; hit = o; }
  }
  return { x, y, z, hit };
}
function touches(o, x, y, z) { // a rock also counts one LED beside the beam, nobody can aim better than that
  return o.rock ? o.now.some(([a, b, c, r]) => dist(x, y, z, o.x + a, o.y + b, o.z + c) < r + 1) : fill(o, x, y, z - o.z) > 0.5;
}
function shoot() { // walls, tunnels and the bar stop the beam, only rocks break
  const { x, y, z, hit } = inLine();
  loaded = 0;
  for (let i = SHIP + 3; i < z; i++) sparks.push({ x, y, z: i, a: 0, b: 0, c: 0, left: 0.35, tint: LASER }); // the beam: sparks that stand still
  if (!hit) return;
  burst(LASER, hit.rock ? 24 : 5, { x, y, z });
  if (hit.v < 1) hit.balls = hit.balls.map(([a, b, c, r, shade]) => [a * 0.6, b * 0.6, c * 0.6, r * 0.6, shade]); // a giant only gets smaller
  else if (hit.rock) hit.done = true;
}
function burst(c, n, { x, y, z = SHIP }) { // sparks around one place, never a flash of the whole box
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, out = 4 + Math.random() * 8;
    sparks.push({ x, y, z, a: Math.cos(a) * out, b: Math.sin(a) * out, c: Math.random() * 12 - 2, left: 0.3 + Math.random() * 0.5, tint: c });
  }
}

// steering
function key(name) {
  const fresh = !held[name];
  held[name] = true;
  if (name === 'laser' && fresh && phase === 'fly' && loaded >= LOAD) shoot();
  if (name === 'laser' || name === 'boost') return; // these two never begin a flight, somebody may still press them when the ship is lost
  place = null;
  if (phase === 'demo' || (phase === 'over' && since > 1.5 && fresh)) begin();
  if (fresh) move((name === 'right') - (name === 'left'), (name === 'down') - (name === 'up')); // a short press is one LED
}
function release(name) { held[name] = false; }
function aim(to) { // a position from a knob, 0 to 1
  place ||= { x: ship.x, y: ship.y };
  if (to.x >= 0 && to.x <= 1) place.x = 2 + to.x * 15;
  if (to.y >= 0 && to.y <= 1) place.y = 1 + to.y * 17;
  if (phase === 'demo' || (phase === 'over' && since > 1.5)) begin();
}
function begin() { start(true); say('Wave 1. Dodge the rocks, every ring is 10 points.'); }
function move(dx, dy) { ship.x = clamp(ship.x + dx, 2, 17); ship.y = clamp(ship.y + dy, 1, 18); } // the lowest line belongs to the lights of the shield
function steer(far, to) { // to: a place to go to, otherwise the keys
  if (to) move(clamp(to.x - ship.x, -far, far), clamp(to.y - ship.y, -far, far));
  else move(((held.right ? 1 : 0) - (held.left ? 1 : 0)) * far, ((held.down ? 1 : 0) - (held.up ? 1 : 0)) * far);
}
// Flies by itself: of all places that the ship can reach in time, it goes to the one that stays free the longest.
function pilot() {
  const free = Array.from({ length: 400 }, (_, i) => { // how long each place stays free, for the ship itself and with one LED around it
    const x = i % 20, y = Math.floor(i / 20), first = [99, 99];
    if (x < 2 || x > 17 || y < 1 || y > 18) return [-1, -1];
    for (let b = -2; b < 2; b++) for (let a = -3; a < 4; a++) {
      if (x + a < 0 || x + a > 19 || y + b < 0 || y + b > 19) continue;
      const v = ahead[x + a + (y + b) * 20];
      first[1] = Math.min(first[1], v);
      if (b > -2 && b < 1 && a > -3 && a < 3) first[0] = Math.min(first[0], v);
    }
    return first;
  });
  const from = Math.round(ship.x) + Math.round(ship.y) * 20, steps = new Map([[from, 0]]), first = new Map();
  const goal = things.find(o => o.ring && o.z > SHIP + 1 && o.z < 20), off = (i, o, most) => Math.max(0, dist(i % 20, Math.floor(i / 20), 0, o.x, o.y, 0) - most);
  let best = from, most = -Infinity;
  for (const [i, n] of steps) { // a Map also visits what is added on the way
    const worth = Math.min(18, free[i][0]) + Math.min(18, free[i][1]) - n * 0.4 - off(i, { x: 9.5, y: 10 }, 0) * 0.2 - (goal ? off(i, goal, 2) * 0.9 : 0);
    if (worth > most) { most = worth; best = i; }
    for (const j of [i - 1, i + 1, i - 20, i + 20, i - 21, i - 19, i + 19, i + 21]) {
      if (steps.has(j) || !(free[j]?.[0] > (n + 1) * speed / MOVE + 2.5)) continue;
      steps.set(j, n + 1); first.set(j, first.get(i) ?? j);
    }
  }
  const next = first.get(best) ?? from;
  return { x: next % 20, y: Math.floor(next / 20) };
}

// picture
function star(s, z) { // on the outer LEDs, so that the middle stays clear
  const edge = Math.floor(Math.random() * 2) * 18 + Math.floor(Math.random() * 2), along = Math.floor(Math.random() * 20);
  return Object.assign(s, Math.random() < 0.5 ? { x: edge, y: along } : { x: along, y: edge }, { z, v: 1.6 + Math.random() });
}
function put(x, y, z, c, level) {
  if (x < 0 || y < 0 || z < 0 || x > 19 || y > 19 || z > 19) return;
  const o = (x + y * 20 + z * 400) * 3;
  for (let k = 0; k < 3; k++) light[o + k] = Math.max(light[o + k], c[k] * level);
}
function draw(dt, t) {
  const push = (speed - FAST) / (BOOST - FAST); // how much of the boost is on, 0 to 1
  light.fill(0); ahead.fill(99);
  for (const s of stars) {
    s.z -= s.v * speed * dt;
    if (s.z < -1) star(s, 19 + Math.random() * 6);
    for (let k = 0; k < 2 + push * 5; k++) put(s.x, s.y, Math.round(s.z) + k, STAR, 0.7 - k * 0.3 / (1 + push * 2)); // long lines with the boost
  }
  const soon = speed * 0.8, from = v => Math.max(0, Math.ceil(v)), to = v => Math.min(19, v); // soon: the shadow comes this many LEDs before the thing
  for (const o of things) {
    settle(o);
    for (let z = from(o.z - o.half); z <= to(o.z + o.half + (o.long || 0)); z++) for (let y = from(o.y - o.wide); y <= to(o.y + o.wide); y++) for (let x = from(o.x - o.wide); x <= to(o.x + o.wide); x++) {
      const l = fill(o, x, y, z - o.z), i = x + y * 20;
      if (l <= 0) continue;
      const level = l * tone * (z < SHIP - 1 || o.done ? 0.3 : 1); // what is behind you no longer matters
      if (o.ring) {
        put(x, y, z, RING, level * (0.75 + 0.25 * Math.sin(t * 6 + x + y)));
        if (z > SHIP && z - SHIP < soon) put(x, y, SHIP, RING, 0.3);
        continue;
      }
      put(x, y, z, DANGER[z], level);
      if (l > 0.5 && z >= SHIP - 1 && !o.done) ahead[i] = Math.min(ahead[i], (z - SHIP) / o.v);
    }
  }
  for (let i = 0; i < 400; i++) { // the shadow: only the outline of what is about to arrive
    const x = i % 20, open = j => ahead[j] > soon;
    if (!open(i) && ((x && open(i - 1)) || (x < 19 && open(i + 1)) || open(i - 20) || open(i + 20))) put(x, Math.floor(i / 20), SHIP, NEAR, 0.55 - 0.3 * ahead[i] / soon);
  }
  for (const s of sparks) {
    s.left -= dt; s.x += s.a * dt; s.y += s.b * dt; s.z += s.c * dt;
    put(Math.round(s.x), Math.round(s.y), Math.round(s.z), s.tint, clamp(s.left * 3));
  }
  sparks = sparks.filter(s => s.left > 0);
  if (phase !== 'over') { drawShip(t, push); drawLoad(); }
  for (let i = 0; i < SHIELD; i++) for (let k = 0; k < 2; k++) put(6 + i * 3 + k, 19, 0, RING, i < shield ? 0.9 : 0.2);
}
function drawShip(t, push) {
  const x = Math.round(ship.x), y = Math.round(ship.y);
  for (let z = SHIP + 4; z < Math.min(20, SHIP + ahead[x + y * 20]); z += 2) put(x, y, z, STAR, 0.45); // a beam shows where it is heading, up to the first thing in the way
  for (let z = 0; z <= SHIP + 1; z++) for (let b = Math.max(0, y - 2); b < Math.min(20, y + 2); b++) { // nothing hides the ship
    const row = (b * 20 + z * 400) * 3;
    light.fill(0, row + Math.max(0, x - 3) * 3, row + Math.min(20, x + 4) * 3);
  }
  const shine = safe > 0 ? 0.8 + 0.2 * Math.cos(safe * 4 * Math.PI) : 1; // pulses twice per second as long as nothing can hit it
  for (const [a, b, c] of SHAPE) put(x + a, y + b, SHIP + c, [1, 1, 1], shine);
  const flame = 0.8 + 0.2 * Math.sin(t * 40);
  for (let k = 0; k < 2; k++) put(x, y, SHIP - 1 - k, [0.1, 0.45, 1], (0.8 - k * 0.3) * flame);
  for (const a of [-2, 2]) put(x + a, y, 0, [0.1, 0.45, 1], push * flame); // with the boost the wings burn too
}
function drawLoad() { // the bar on the right side: a third of a second for every LED. When it is full, it blinks once per second
  const full = loaded / LOAD * BAR, level = full < BAR ? 0.6 : 0.65 + 0.35 * Math.cos((loaded - LOAD) * 2 * Math.PI);
  for (let i = 0; i < BAR; i++) {
    light.fill(0, (19 + (17 - i) * 20) * 3, (20 + (17 - i) * 20) * 3); // nothing else shines through it
    put(19, 17 - i, 0, LASER, 0.12 + (level - 0.12) * clamp(full - i));
  }
}

function frame(t, dt) {
  const to = phase === 'demo' ? pilot() : place;
  if (phase === 'demo' && loaded > LOAD + 2 && inLine().hit?.rock) shoot(); // now and then, so that everybody sees it
  for (let left = dt; left > 1e-6 && phase !== 'over'; left -= 1 / 60) { // small steps, so that nothing skips the ship
    const step = Math.min(left, 1 / 60);
    steer(MOVE * step, to); fly(step);
  }
  if (phase === 'fly' && told !== points()) score(told = points());
  draw(dt, t);
  if (phase !== 'over') return;
  since += dt;
  if (since > 25) { start(false); return say('Press an arrow key to fly.'); }
  if (since < 1.2) return;
  light.fill(0); // the points as a solid number, until the next flight
  for (const [x, y] of digits(points())) for (let z = 0; z < 3; z++) put(x, y, 7 + z, z ? NEAR : [1, 0.85, 0.5], z ? 0.7 - z * 0.15 : 1);
}
function voxel(x, y, z) {
  const o = (x + y * 20 + z * 400) * 3;
  return [light[o], light[o + 1], light[o + 2]];
}
start(false, 71271); // a flight that looks good on the small picture
say('Press an arrow key to fly. Dodge the rocks, fly through the rings. Shift is the boost, Space the laser.');`;

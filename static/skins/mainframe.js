// The world of the Mainframe skin: the box stands in the middle of a machine hall, on a raised floor, like a machine that was delivered this morning.
// Around it four rows of red cabinets with lamps, tape drives, disks, a printer. Lamps change calmly, a reel turns now and then, nothing is as bright as an LED.
export const LINES = { strand: [0.72, 0.76, 0.76, 0.09], rod: [0.80, 0.84, 0.84, 0.42], truss: [0.74, 0.78, 0.78, 0.36] };

const FLOOR = -11.4, CEILING = 18.6, ROW = 54, REACH = 150, TILE = 6; // 10 LEDs are a metre, so a tile of the floor has its true 60 cm
const RED = [0.66, 0.115, 0.07], GREY = [0.52, 0.53, 0.50], DARK = [0.035, 0.037, 0.04], STEEL = [0.34, 0.35, 0.35], CARD = [0.62, 0.55, 0.38], AMBER = [1.0, 0.62, 0.26], GREEN = [0.36, 0.95, 0.42];
const LAMPS = 0, TAPES = 1, PAPER = 2, SLITS = 3, PLAIN = 4, GROUND = 5, ROOF = 6; // what the surfaces are, and the order they are drawn in: what lies on something else comes first

const VS = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in vec3 paint; layout(location=3) in vec2 place; layout(location=4) in float mark;
uniform mat4 m; out vec3 at; flat out vec3 n; flat out vec3 col; out vec2 uv; flat out float seed;
void main() { at = pos; n = normal; col = paint; uv = place; seed = mark; gl_Position = m * vec4(pos, 1.0); }`;
const FS = kind => `#version 300 es
#define KIND ${kind} // an own small program for each kind, that is quicker than one that asks everywhere what it draws
precision highp float; in vec3 at; flat in vec3 n; flat in vec3 col; in vec2 uv; flat in float seed; uniform vec3 room, eye; uniform float moved, shown; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(0.1231, 0.4567)); p += dot(p, p.yx + 33.3); return fract((p.x + p.y) * p.x * 7.13); }
float runs(float every) { float p = moved / every + seed; return floor(p) + smoothstep(0.0, 0.5, fract(p)); } // a machine works for a while, then it rests
void main() {
  vec3 l = vec3(0.0, 2.0, 0.0) - at, c = col, own = vec3(0.0);
  float far = dot(at.xz, at.xz), fog = 1.0 / (1.0 + far / 14000.0);
#if KIND == ${GROUND}
    vec2 t = at.xz / ${TILE}.0, q = floor(t), f = abs(fract(t) - 0.5), w = fwidth(t);
    float seam = max(smoothstep(0.492 - w.x, 0.497, f.x), smoothstep(0.492 - w.y, 0.497, f.y));
    c *= 0.93 + 0.12 * hash(q + 40.0);
    vec2 a = abs(q + 0.5); // in front of the cabinets every third tile has holes for the cold air
    if (max(a.x, a.y) == 7.5 && mod(q.x + q.y, 3.0) == 0.0) { vec2 h = fract(t * 12.0) - 0.5; c *= 1.0 - 0.7 * mix(smoothstep(0.34, 0.26, length(h)), 0.28, smoothstep(0.25, 0.6, max(w.x, w.y) * 12.0)); }
    c *= 1.0 - 0.55 * seam;
    float edge = max(abs(at.x), abs(at.z)); c *= 1.0 - 0.6 * smoothstep(${ROW - 9}.0, ${ROW}.0, edge) * step(min(abs(at.x), abs(at.z)), 43.0);
    vec3 r = vec3(at.x - eye.x, eye.y - at.y, at.z - eye.z); float d = min(dot(at, r), 0.0), near = dot(at, at) - d * d / dot(r, r); // the waxed floor mirrors the box as a soft light, near is how far that ray misses its middle
    float k = 1.0 / (1.0 + near / 70.0); own = room * 0.20 * k * k * (1.0 - seam);
    if (eye.y < ${FLOOR.toFixed(1)}) { c *= 0.35; own *= 0.0; } // from below: the dark side of the tiles
#elif KIND == ${LAMPS}
    vec2 q = floor(uv), f = fract(uv) - 0.5; float h = hash(q + seed * 71.0), p = moved * (0.10 + 0.16 * h) + h * 9.0, k = floor(p);
    float on = mix(step(0.62, hash(q * 1.7 + k + seed)), step(0.62, hash(q * 1.7 + k + 1.0 + seed)), smoothstep(0.0, 0.3, fract(p)));
    float small = smoothstep(0.35, 0.8, fwidth(uv.x) + fwidth(uv.y)), dot_ = mix(smoothstep(0.40, 0.24, length(f)), 0.32, small);
    own = col * dot_ * mix(0.05 + 0.62 * on, 0.26, small * 0.6);
    c = vec3(0.03);
#elif KIND == ${TAPES} // two reels behind glass, and below them the loops of tape in their columns
    float turn = runs(11.0), side = sign(uv.x); vec2 p = vec2(abs(uv.x) - 1.75, uv.y - 7.6); float r = length(p), a = atan(p.y, p.x * side) + turn * 12.5664 * side, w = fwidth(uv.x);
    c = vec3(0.045);
    float pack = 1.0 + 0.22 * side * sin(moved * 0.02 + seed * 6.0), hole = smoothstep(0.1, 0.1 + 6.0 * w, cos(3.0 * a)) * smoothstep(0.62, 0.62 + w, r) * smoothstep(1.32, 1.32 - w, r);
    vec3 reel = mix(vec3(0.46, 0.47, 0.46), r < pack ? vec3(0.12, 0.075, 0.05) : vec3(0.05), hole);
    if (r < 0.42) reel = r < 0.2 ? vec3(0.08) : ${`vec3(${RED})`};
    c = mix(c, reel, smoothstep(1.58, 1.58 - w, r));
    vec2 b = vec2(abs(uv.x) - 1.75, uv.y - (1.9 + 1.3 * sin(turn * 5.0 + side + seed * 9.0))); // the lowest point of the loop
    if (uv.y < 5.0) { float d = abs((b.y > 0.0 ? abs(b.x) : length(b)) - 0.55); c = mix(abs(b.x) < 0.8 ? vec3(0.10, 0.11, 0.11) : c, vec3(0.42, 0.33, 0.25), smoothstep(0.07 + w, 0.07, d)); }
#elif KIND == ${PAPER} // green and white stripes, and now and then the next pages
    float y = uv.y - runs(17.0) * 6.6, w = fwidth(uv.y);
    c = mix(col, vec3(0.24, 0.44, 0.28), smoothstep(-w, w, abs(fract(y / 1.1) - 0.5) - 0.25));
    vec2 q = floor(vec2(uv.x * 5.0, y / 0.275)); c *= 1.0 - 0.4 * step(0.45, hash(q)) * step(hash(q.yy), 0.8) * step(0.6, uv.x) * smoothstep(0.3, 0.1, w);
    c *= 1.0 - 0.5 * smoothstep(0.03 + w, 0.0, abs(fract(y / 6.6) - 0.5) * 6.6);
    own = c * 0.10; // a small lamp above the paper
#elif KIND == ${ROOF}
    vec2 t = at.xz / ${TILE}.0, f = abs(fract(t) - 0.5), w = fwidth(t); c *= 1.0 - 0.45 * max(smoothstep(0.48 - w.x, 0.5, f.x), smoothstep(0.48 - w.y, 0.5, f.y));
    vec2 q = floor(vec2(t.x / 3.0, t.y / 2.0)), g = fract(vec2(t.x / 3.0, t.y / 2.0)); // tubes, most of them off for the night
    float lamp = step(0.34, g.x) * step(g.x, 0.66) * step(0.06, g.y) * step(g.y, 0.94);
    c = mix(c, vec3(0.30), lamp); own = vec3(0.30, 0.33, 0.32) * lamp * step(0.62, hash(q + 5.0));
#elif KIND == ${SLITS}
    c *= 1.0 - 0.55 * smoothstep(0.55, 0.75, fract(uv.y)) * smoothstep(0.9, 0.3, fwidth(uv.y));
#endif
  vec3 night = vec3(0.35, 0.37, 0.37) * (0.74 + 0.26 * n.y), lit = room * 1.25 * sqrt(max(dot(n, l), 0.0) * inversesqrt(dot(l, l))) / (1.0 + far / 4600.0);
  c = c * (night + lit) + own;
  o = vec4(0.72 * c / (0.72 + c) * fog * shown, 1.0); // never as bright as an LED
}`;

// the triangles of the four rows, of what lies on the floor and of the ceiling, for each kind of surface. A corner has 12 numbers: place, normal, paint, place on the surface, seed
function build() {
  const kinds = () => Array.from({ length: 7 }, () => []);
  const put = (list, corners, n, paint, kind = PLAIN, uv = [[0, 0], [0, 0], [0, 0], [0, 0]], seed = 0) => { for (const i of [0, 1, 2, 0, 2, 3]) list[kind].push(...corners[i], ...n, ...paint, ...uv[i], seed); };
  const rows = [0, 1, 2, 3].map(k => {
    const list = kinds(), turn = ([x, y, z]) => { for (let i = 0; i < k; i++) [x, z] = [-z, x]; return [x, y, z]; };
    const at = (u, h, w) => turn([u, FLOOR + h, -ROW - w]); // u along the row, h above the floor, w behind its front line
    let count = k * 7;
    const front = (u0, u1, h0, h1, w, paint, kind, wide = u1 - u0, high = h1 - h0, left = 0) => put(list, [at(u0, h0, w), at(u1, h0, w), at(u1, h1, w), at(u0, h1, w)], turn([0, 0, 1]), paint, kind, [[left, 0], [left + wide, 0], [left + wide, high], [left, high]], (++count * 0.381) % 1);
    const box = (u0, u1, h0, h1, w0, w1, paint, top = paint) => {
      front(u0, u1, h0, h1, w0, paint);
      put(list, [at(u0, h1, w0), at(u1, h1, w0), at(u1, h1, w1), at(u0, h1, w1)], [0, 1, 0], top);
      for (const [u, way] of [[u0, -1], [u1, 1]]) put(list, [at(u, h0, w0), at(u, h0, w1), at(u, h1, w1), at(u, h1, w0)], turn([way, 0, 0]), paint);
    };
    const lamps = (u0, u1, h0, h1, w, paint = AMBER, size = 0.5) => front(u0, u1, h0, h1, w, paint, LAMPS, Math.round((u1 - u0) / size), Math.round((h1 - h0) / size));
    const machines = {
      tape(u) { // 8 wide
        box(u + 0.15, u + 7.85, 0.6, 17.4, 0, 8, GREY); box(u + 0.4, u + 7.6, 0, 0.6, 0.6, 7, DARK);
        front(u + 0.6, u + 7.4, 15.2, 17, -0.05, RED); lamps(u + 4.2, u + 7, 15.8, 16.4, -0.1, AMBER, 0.56);
        front(u + 0.6, u + 7.4, 5.2, 14.9, -0.05, DARK, TAPES, 6.8, 9.7, -3.4);
        front(u + 0.6, u + 7.4, 1, 4.9, -0.05, RED); front(u + 1.4, u + 6.6, 1.5, 2.7, -0.1, RED, SLITS, 1, 4);
      },
      brain(u) { // the processor with its console, 30 wide
        box(u, u + 30, 0.6, 19, 0, 10, GREY); box(u + 0.4, u + 29.6, 0, 0.6, 0.6, 9, DARK);
        front(u + 0.6, u + 29.4, 17.5, 18.6, -0.05, RED);
        front(u + 0.6, u + 29.4, 9.4, 17.2, -0.05, DARK);
        lamps(u + 1.4, u + 9.4, 12.4, 16.6, -0.1); lamps(u + 10.8, u + 19.2, 14.2, 16.6, -0.1, [1, 0.80, 0.56], 0.6); lamps(u + 20.6, u + 28.6, 12.4, 16.6, -0.1);
        lamps(u + 10.8, u + 19.2, 12.4, 13.4, -0.1, GREEN, 0.5);
        for (let i = 0; i < 12; i++) box(u + 1.8 + i * 2.3, u + 2.7 + i * 2.3, 10.3, 11.2, -0.45, 0, i % 5 === 3 ? RED : GREY); // knobs
        for (const x of [0.6, 10.4, 20.2]) front(u + x, u + x + 9.2, 1, 6.2, -0.05, RED);
        box(u + 3, u + 27, 7, 7.7, -5, 0, GREY, [0.60, 0.61, 0.57]); box(u + 4, u + 5, 0, 7, -4.4, 0, STEEL); box(u + 25, u + 26, 0, 7, -4.4, 0, STEEL);
        box(u + 17, u + 22, 7.7, 9, -4, -1, STEEL); front(u + 17.8, u + 21.2, 9, 10.6, -2.2, [0.62, 0.64, 0.58]); // the typewriter of the operator, with paper
      },
      store(u) { // 12 wide
        box(u + 0.15, u + 11.85, 0.6, 18, 0, 9, GREY); box(u + 0.4, u + 11.6, 0, 0.6, 0.6, 8, DARK);
        for (const x of [0.6, 6.15]) { front(u + x, u + x + 5.25, 1, 14.4, -0.05, RED); front(u + x + 0.8, u + x + 4.4, 1.8, 4.4, -0.1, RED, SLITS, 1, 7); }
        front(u + 0.6, u + 11.4, 14.8, 17.6, -0.05, DARK); lamps(u + 1.1, u + 10.9, 15.2, 17.2, -0.1);
      },
      disks(u) { // 12 wide, two rows of drawers
        box(u + 0.15, u + 11.85, 0.6, 12, 0, 8, GREY); box(u + 0.4, u + 11.6, 0, 0.6, 0.6, 7, DARK);
        for (const h of [1.1, 6]) for (let i = 0; i < 4; i++) { front(u + 0.6 + i * 2.75, u + 3.1 + i * 2.75, h, h + 4.5, -0.05, RED); front(u + 1.2 + i * 2.75, u + 2.5 + i * 2.75, h + 2.9, h + 3.3, -0.1, GREY); lamps(u + 1.6 + i * 2.75, u + 2.1 + i * 2.75, h + 3.6, h + 4.1, -0.1, GREEN); }
        front(u + 0.6, u + 11.4, 10.8, 11.7, -0.05, DARK);
      },
      printer(u) { // 14 wide
        box(u + 0.5, u + 13.5, 0.6, 9, 0, 8, GREY); box(u + 1, u + 13, 0, 0.6, 0.6, 7, DARK); front(u + 1, u + 13, 1, 4.6, -0.05, RED);
        box(u + 0.5, u + 13.5, 9, 13.6, 3, 8, RED, GREY); front(u + 2.6, u + 11.4, 5, 13.2, -0.1, [0.62, 0.64, 0.58], PAPER);
        lamps(u + 11.9, u + 12.9, 6, 8.6, -0.1, GREEN);
        box(u + 2.6, u + 11.4, 0, 2.2, -5.5, -1.5, [0.50, 0.55, 0.48]); // what is printed already
      },
      cards(u) { // reads and punches cards, 12 wide
        box(u + 0.5, u + 11.5, 0.6, 10, 0, 7, GREY); box(u + 1, u + 11, 0, 0.6, 0.6, 6, DARK); front(u + 1, u + 11, 1, 6.4, -0.05, RED);
        box(u + 1.4, u + 4.6, 10, 12.6, 1.2, 4, CARD); box(u + 6.6, u + 9.8, 10, 11.1, 1.2, 4, CARD); front(u + 1, u + 11, 7, 9.4, -0.05, DARK); lamps(u + 1.6, u + 6.6, 7.7, 8.7, -0.1);
      },
    };
    let u = -42;
    for (const name of [['tape', 'tape', 'tape', 'brain', 'tape', 'tape', 'tape'], ['disks', 'disks', 'disks', 'store', 'cards', 'store'], ['store', 'tape', 'tape', 'tape', 'brain', 'store'], ['disks', 'store', 'store', 'cards', 'printer', 'store']][k]) {
      const wide = { tape: 8, brain: 30, store: 12, disks: 12, printer: 14, cards: 12 }[name], gap = name === 'brain' ? 3 : 0;
      machines[name](u + gap); u += wide + 2 * gap;
    }
    for (let x = -84; x < 84; x += 12) { box(x + 0.2, x + 11.8, 0, 17 + (x / 12 + 7 + k) % 3, 30, 38, (x / 12 + k + 7) % 3 ? RED : GREY, GREY); lamps(x + 1.4, x + 10.6, 13.4, 15.4, 29.9); } // the next aisle
    front(-REACH, REACH, 0, CEILING - FLOOR, 46, [0.30, 0.31, 0.30]); // the wall
    return list;
  });
  const hall = kinds(), roof = kinds(), level = (list, h, x0, z0, x1, z1, up, paint, kind) => put(list, [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, up, 0], paint, kind);
  // where the box is being connected: one tile is up, and its cables come out
  const cable = (points, wide) => points.slice(1).forEach((b, i) => { let a = points[i]; const long = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / long * wide / 2, (b[1] - a[1]) / long * wide / 2]; a = [a[0] - e[0], a[1] - e[1]]; b = [b[0] + e[0], b[1] + e[1]]; const s = [-2 * e[1], 2 * e[0]]; put(hall, [[a[0] + s[0], a[1] + s[1]], [b[0] + s[0], b[1] + s[1]], [b[0] - s[0], b[1] - s[1]], [a[0] - s[0], a[1] - s[1]]].map(([x, z]) => [x, FLOOR + 0.12, z]), [0, 1, 0], [0.06, 0.06, 0.065]); });
  level(hall, FLOOR + 0.04, -24, -12, -18, -6, 1, [0.62, 0.63, 0.60]); level(hall, FLOOR + 0.06, -23.65, -11.65, -18.35, -6.35, 1, [0.012, 0.012, 0.014]);
  for (const s of [0, 0.7, 1.4]) cable([[-21 + s, -8.6], [-21 + s, -3.6 + s * 0.8], [-18.4 + s * 0.7, -0.6 + s * 0.4], [-13.4, -0.7 + s]], 0.2);
  const lid = [[-32.4, -11.2], [-26.8, -13.3], [-24.7, -7.7], [-30.3, -5.6]]; // the tile itself, put down beside it
  put(hall, lid.map(([x, z]) => [x, FLOOR + 0.5, z]), [0, 1, 0], [0.44, 0.45, 0.43]);
  lid.forEach((a, i) => { const b = lid[(i + 1) % 4], long = Math.hypot(b[0] - a[0], b[1] - a[1]); put(hall, [[a[0], FLOOR, a[1]], [b[0], FLOOR, b[1]], [b[0], FLOOR + 0.5, b[1]], [a[0], FLOOR + 0.5, a[1]]], [(b[1] - a[1]) / long, 0, (a[0] - b[0]) / long], STEEL); });
  level(hall, FLOOR, -REACH, -REACH, REACH, REACH, 1, [0.36, 0.37, 0.355], GROUND);
  level(roof, CEILING, -REACH, -REACH, REACH, REACH, -1, [0.20, 0.205, 0.20], ROOF);
  return [...rows, hall, roof];
}

export function createWorld(gl, program, line, buffer) {
  const parts = build(), vao = gl.createVertexArray(), data = [];
  gl.bindVertexArray(vao);
  const steps = parts[0].map((_, kind) => { // one step for each kind: its program and where its triangles are in the six parts
    const { p, m } = program(VS, FS(kind)), places = parts.map(part => { const first = data.length / 12; for (const v of part[kind]) data.push(v); return [first, part[kind].length / 12]; });
    return { p, m, places, ...Object.fromEntries(['room', 'eye', 'moved', 'shown'].map(n => [n, gl.getUniformLocation(p, n)])) };
  });
  buffer(new Float32Array(data), gl.STATIC_DRAW);
  for (const [i, size, from] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36], [4, 1, 44]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 48, from); }
  let glow = null;
  return (m, { ahead }, room, moved) => {
    const eye = ahead.map(v => -v * m[15]); // the picture is drawn from here
    glow = room.map((v, i) => (glow ? glow[i] + (v - glow[i]) * 0.12 : v)); // follows slowly, so that a quick pattern does not make the hall flicker
    gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
    gl.bindVertexArray(vao);
    // whatever is between you and the box is left out: a row when you stand behind its fronts, the ceiling when you are above it
    const shown = [ROW + eye[2], ROW - eye[0], ROW - eye[2], ROW + eye[0], 6, CEILING - eye[1]].map(far => Math.min(1, Math.max(0, far / 6)));
    for (const s of steps) {
      gl.useProgram(s.p); gl.uniformMatrix4fv(s.m, false, m); gl.uniform3fv(s.room, glow); gl.uniform3fv(s.eye, eye); gl.uniform1f(s.moved, moved);
      s.places.forEach(([first, n], i) => { if (n && shown[i]) { gl.uniform1f(s.shown, shown[i]); gl.drawArrays(gl.TRIANGLES, first, n); } });
    }
  };
}

// how a card is punched: the rows from the top are 12, 11, 0 to 9. Letters have two holes, digits one
function punched(name) {
  const holes = [...name.toUpperCase()].flatMap((sign, x) => {
    const n = 'ABCDEFGHIJKLMNOPQR*STUVWXYZ'.indexOf(sign), rows = /\d/.test(sign) ? [2 + +sign] : n < 0 ? [] : [Math.floor(n / 9), n % 9 + 3];
    return rows.map(y => `M${x * 4} ${y * 4}h2.4v3h-2.4z`);
  }).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${name.length * 4} 48' width='${name.length * 4}' height='48'><path d='${holes}' fill='#c2ad72'/></svg>`)}")`;
}

// what the page gets in this skin: the title line, the line of function keys, each for a button that the page has anyway, and the status line with the job queue
export function dress() {
  const $ = id => document.getElementById(id), make = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e; };
  const tiles = [...document.querySelectorAll('#patterns [data-id]')], chosen = () => tiles.findIndex(t => t.getAttribute('aria-checked') === 'true');
  const seen = e => e?.offsetParent && !e.disabled ? e : null, put = (e, text) => { if (e.textContent !== text) e.textContent = text; };
  const step = by => (document.body.classList.contains('pong') && $('pause').hidden ? null : tiles[(chosen() + by + tiles.length) % tiles.length]); // nobody ends a game of two by accident
  const keys = Object.entries({ F2: [() => seen($('front'))], F4: [() => seen($('send'))], F7: [() => step(-1), 'Backward'], F8: [() => step(1), 'Forward'], F9: [() => seen($('hold')) ?? seen($('pause'))] }).map(([key, [find, text]]) => {
    const name = make('span'), button = make('button', { type: 'button', onclick: () => find()?.click() }, make('b', { textContent: key + '=' }), name);
    button.setAttribute('aria-keyshortcuts', key);
    return { key, find, text, name, button };
  });
  const panel = make('div', { id: 'panel' }, make('span'), make('span'), make('time')), state = make('span'), place = make('span', { textContent: '001/001' });
  const line = make('div', {}, ...keys.map(k => k.button)), foot = make('div', { id: 'fkeys' }, line, make('div', { id: 'oia' }, state, place));
  line.setAttribute('role', 'group'); line.setAttribute('aria-label', 'Function keys');
  for (const e of [panel, foot.lastChild]) e.setAttribute('aria-hidden', 'true'); // all of it is said elsewhere on the page
  tiles.forEach(t => t.style.setProperty('--holes', punched(t.textContent)));

  const show = () => {
    const at = chosen(), air = document.body.dataset.air, number = $('air').textContent.match(/^Number (\d+)/)?.[1], others = parseInt($('queueCount').textContent);
    put(panel.children[0], 'VBX' + String(at + 1).padStart(4, '0'));
    put(panel.children[1], tiles[at]?.textContent ?? '');
    $('patterns').style.setProperty('--punched', tiles[at]?.style.getPropertyValue('--holes') || 'none');
    for (const k of keys) { const e = k.find(); k.button.hidden = !e; if (e) put(k.name, k.text ?? e.textContent); }
    put(state, { active: 'JOB IS RUNNING', waiting: `JOB ${number ?? ''}${others >= number - 1 ? ` OF ${others + 1}` : ''} IN THE QUEUE`, sending: 'JOB SENT', lost: 'JOB LOST' }[air] ?? 'READY');
  };
  const tick = () => put(panel.lastChild, new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const onKey = e => { const k = keys.find(k => k.key === e.key); if (!k || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || !foot.offsetParent || document.querySelector('dialog[open]')) return; e.preventDefault(); if (!e.repeat) k.find()?.click(); };
  const onMove = e => put(place, [e.clientY / 22, e.clientX / 9].map(v => String(Math.floor(v) + 1).padStart(3, '0')).join('/')); // line and column of the mouse
  const watch = new MutationObserver(show), timer = setInterval(tick, 1000);
  document.body.prepend(panel); document.querySelector('aside').after(foot);
  for (const id of ['send', 'pause', 'hold', 'air', 'queueCount']) watch.observe($(id), { childList: true, attributes: true });
  for (const e of [document.body, $('pad'), $('sandbox')]) watch.observe(e, { attributes: true });
  watch.observe($('patterns'), { subtree: true, attributeFilter: ['aria-checked'] });
  window.addEventListener('keydown', onKey); window.addEventListener('pointermove', onMove, { passive: true });
  tick(); show();
  return () => {
    watch.disconnect(); clearInterval(timer); panel.remove(); foot.remove();
    window.removeEventListener('keydown', onKey); window.removeEventListener('pointermove', onMove);
    for (const e of [...tiles, $('patterns')]) for (const name of ['--holes', '--punched']) e.style.removeProperty(name);
  };
}

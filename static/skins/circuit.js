// The world of the Circuit board skin: the box stands on the white board that drives it, and it is the only lamp there.
// The wiring is the real one: 20 chips, one for each layer, 20 lines with pulses on their way to the box, and 400 pads, one for each strand.
export const LINES = { strand: [0.80, 0.80, 0.78, 0.09], rod: [0.88, 0.70, 0.34, 0.5], truss: [0.78, 0.80, 0.82, 0.34] };

const FLOOR = -11.4, LAMP = 13.4, EDGE = 96; // LAMP: how high the light hangs above the floor
const WHITE = [0.86, 0.87, 0.86], GOLD = [0.80, 0.58, 0.22], INK = [0.13, 0.14, 0.15], BLACK = [0.15, 0.15, 0.17], SILVER = [0.62, 0.64, 0.66], TAN = [0.62, 0.46, 0.30], SLEEVE = [0.12, 0.20, 0.34];
const LIGHTS = 1000, SHADE = -1; // marks for what is not a plain surface

const VS = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in vec3 paint; layout(location=3) in float mark;
uniform mat4 m; out vec3 at; flat out vec3 n; out vec3 col; out float kind;
void main() { at = pos; n = normal; col = paint; kind = mark; gl_Position = m * vec4(pos, 1.0); }`;
const FS = `#version 300 es
precision highp float; in vec3 at; flat in vec3 n; in vec3 col; in float kind; uniform vec3 room; uniform float moved; out vec4 o;
void main() {
  vec3 l = vec3(0.0, ${(FLOOR + LAMP).toFixed(1)}, 0.0) - at;
  float away = length(at.xz), fog = exp(-away / 150.0);
  vec3 night = vec3(0.20, 0.21, 0.225) * (0.75 + 0.25 * n.y), lit = room * 1.7 * sqrt(max(dot(n, normalize(l)), 0.0)) / (1.0 + away * away / 4200.0); // the root lets the light reach the far parts
  if (kind < 0.0) { o = vec4(mix(vec3(1.0), night / (night + lit), -kind), 1.0); return; } // a shadow takes away what comes from the box
  vec3 c = col * (night + lit);
  if (kind >= ${LIGHTS}.0) c = col;
  else if (kind > 0.0) { // a pulse, one every few seconds on each line
    float p = fract((kind + moved * 7.0) / 80.0) * 80.0;
    c += (vec3(0.30, 0.22, 0.09) + room * 0.22) * smoothstep(5.0, 0.0, p) * smoothstep(0.0, 0.4, p);
  }
  o = vec4(0.62 * (1.0 - exp(-c * 1.9)) * fog, 1.0); // never as bright as an LED
}`;

// letters for the print on the board: one line each, through points on a grid of 2 x 4
const PRINT = { 0: '0020240400', 1: '011014', 2: '002022020424', 3: '00202202222404', 4: '0002222024', 5: '200002222404', 6: '200004242202', 7: '002014', 8: '02222000042422', 9: '220200202404',
  U: '00042420', V: '001420', O: '0020240400', X: '0024122004', E: '20000222020424', L: '000424', B: '02222000042422' };

function build() {
  const solid = [], shade = [];
  const put = (list, corners, n, c, mark = 0) => { for (const i of corners.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) list.push(...corners[i], ...n, ...c, Array.isArray(mark) ? mark[i] : mark); };
  const UP = [0, 1, 0], y = h => FLOOR + h;
  const flat = (points, h, c, mark) => { for (let i = 1; i < points.length - 1; i++) put(solid, [points[0], points[i], points[i + 1]].map(([x, z]) => [x, y(h), z]), UP, c, mark); };
  const round = (x, z, r, sides) => Array.from({ length: sides }, (_, i) => [x + r * Math.cos((i + 0.5) / sides * 2 * Math.PI), z + r * Math.sin((i + 0.5) / sides * 2 * Math.PI)]);
  const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
  // a line on the board; with a start value it carries pulses
  const track = (points, wide, h, c, start) => {
    let along = start;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), k = wide / 2 / long, s = [(a[1] - b[1]) * k, (b[0] - a[0]) * k];
      put(solid, [[a[0] + s[0], a[1] + s[1]], [b[0] + s[0], b[1] + s[1]], [b[0] - s[0], b[1] - s[1]], [a[0] - s[0], a[1] - s[1]]].map(([x, z]) => [x, y(h), z]), UP, c, start === undefined ? 0 : [along, along + long, along + long, along]);
      if (start !== undefined) along += long;
      if (i > 1) flat(round(...a, wide / 2, 8), h, c);
    }
  };
  // a part that stands on the board, with straight sides, and the shadow it throws away from the box
  const part = (outline, h, side, top = side, from = 0) => {
    const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    flat(outline, h, top);
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let n = [(b[1] - a[1]) / long, 0, (a[0] - b[0]) / long];
      if (n[0] * (a[0] - cx) + n[2] * (a[1] - cz) < 0) n = n.map(v => -v);
      put(solid, [[a[0], y(from), a[1]], [b[0], y(from), b[1]], [b[0], y(h), b[1]], [a[0], y(h), a[1]]], n, side);
      if (n[0] * a[0] + n[2] * a[1] <= 0) return; // this side is in the light
      const f = Math.min(1.9, LAMP / (LAMP - h));
      put(shade, [[a[0], y(0.06), a[1]], [b[0], y(0.06), b[1]], [b[0] * f, y(0.06), b[1] * f], [a[0] * f, y(0.06), a[1] * f]], UP, WHITE, [SHADE * 0.85, SHADE * 0.85, SHADE * 0.001, SHADE * 0.001]);
    });
  };
  const print = (text, x, z, size) => {
    for (const sign of text) { track(PRINT[sign].match(/../g).map(([a, b]) => [x + a * size, z + b * size]), size * 0.32, 0.03, INK); x += size * 3; }
  };
  const frame = (x, z, w, d) => track([...rect(x, z, w, d), rect(x, z, w, d)[0]], 0.16, 0.03, INK);

  // the board itself, with a hole in every corner
  flat([[-EDGE, -EDGE + 8], [-EDGE + 8, -EDGE], [EDGE - 8, -EDGE], [EDGE, -EDGE + 8], [EDGE, EDGE - 8], [EDGE - 8, EDGE], [-EDGE + 8, EDGE], [-EDGE, EDGE - 8]], 0, WHITE);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { flat(round(x * 84, z * 84, 5, 20), 0.03, GOLD); flat(round(x * 84, z * 84, 3, 20), 0.05, [0.02, 0.02, 0.02]); }

  // below the box: a pad for every strand
  frame(0, 0, 22.5, 22.5);
  for (let i = 0; i < 400; i++) flat(round(i % 20 - 9.5, Math.floor(i / 20) - 9.5, 0.24, 6), 0.05, GOLD);
  print('VOXELBOX', -11.2, -18.2, 0.95);

  // 20 lines from the layers to their chips, five in each quarter
  const PLACES = [[6.5, 50], [20, 46], [33, 39], [43, 28], [48, 13]];
  for (let layer = 0; layer < 20; layer++) {
    const sx = layer % 2 ? 1 : -1, sz = layer < 10 ? 1 : -1, z = Math.abs(9.5 - layer), i = Math.floor((9.5 - z) / 2), [cx, cz] = PLACES[i];
    const way = [[[13, z], [14, z + 1], [14, 40], [6.5, 47.5]], [[15, z], [16, z + 1], [16, 38], [20, 42], [20, 44]], [[17, z], [18, z + 1], [18, 21], [33, 36], [33, 38]], [[21.5, z], [43, z + 21.5], [43, 27]], [[37, z], [46, z + 9], [48, z + 11], [48, 12]]][i];
    track([[-9.5, z], [10.5, z], ...way].map(([a, b], k) => [k ? a * sx : -9.5 * sx, b * sz]), 0.3, 0.03, GOLD, 1 + (layer * 37) % 80);
    const X = cx * sx, Z = cz * sz;
    for (let k = -3; k <= 3; k++) for (const [a, b, w, d] of [[k * 0.62, 2.9, 0.3, 1], [k * 0.62, -2.9, 0.3, 1], [2.9, k * 0.62, 1, 0.3], [-2.9, k * 0.62, 1, 0.3]]) flat(rect(X + a, Z + b, w, d), 0.05, SILVER);
    part(rect(X, Z, 5, 5), 1.1, BLACK, [0.19, 0.19, 0.21]);
    flat(round(X - 1.7, Z - 1.7, 0.3, 8), 1.12, SILVER);
    part(rect(X + 5.2 * sx, Z + 1.4, 2.4, 1.2), 0.8, SILVER);
    part(rect(X + 5.2 * sx, Z - 1.2, 1.4, 0.8), 0.7, TAN);
    flat(rect(X + 5.2 * sx, Z - 2.9, 0.8, 0.5), 0.05, [0.16, 0.50, 0.26], LIGHTS); // its small light: pictures arrive
    print('U' + (layer + 1), X - 2.6, Z - 5.8, 0.42);
  }

  // power and other parts further out, a small town for the light to fall on
  const taken = [];
  for (let i = 0; taken.length < 44; i++) {
    const a = i * 2.39996, r = 60 + (i * 7.3) % 27, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), kind = taken.length % 6;
    if (Math.max(Math.abs(x), Math.abs(z)) > 88 || (Math.abs(x) > 74 && Math.abs(z) > 74) || taken.some(([p, q]) => Math.hypot(x - p, z - q) < 11)) continue;
    taken.push([x, z]);
    if (kind === 0 || kind === 3) { const big = kind ? 2.6 : 3.8; part(round(x, z, big, 16), big * 2, SLEEVE, SILVER); flat(rect(x, z, big * 1.2, 0.2), big * 2 + 0.02, INK); }
    else if (kind === 1) { part(rect(x, z, 11, 4), 1.8, BLACK); for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) part(rect(x + k * 1.2, z + s * 2.4, 0.5, 0.5), 0.9, SILVER); }
    else if (kind === 2) { part(rect(x, z, 12, 2), 1.2, BLACK); for (let k = 0; k < 6; k++) part(rect(x - 5 + k * 2, z, 0.5, 0.5), 4.2, GOLD, GOLD, 1.2); }
    else if (kind === 4) for (let k = 0; k < 4; k++) { part(rect(x, z - 3 + k * 2, 3, 1.1), 0.7, k % 2 ? TAN : BLACK, k % 2 ? TAN : BLACK); for (const s of [-1, 1]) flat(rect(x + s * 1.9, z - 3 + k * 2, 0.8, 1.3), 0.05, SILVER); }
    else { part(rect(x, z, 6, 6), 3.2, [0.30, 0.31, 0.33]); flat(round(x, z, 2.2, 16), 3.22, TAN); }
    frame(x, z, kind === 1 || kind === 2 ? 13.5 : 9, kind === 1 ? 7 : kind === 2 ? 3.6 : 9);
  }
  return [solid, shade];
}

export function createWorld(gl, program, line, buffer) {
  const { p, m: matrix } = program(VS, FS), [room, moving] = ['room', 'moved'].map(n => gl.getUniformLocation(p, n));
  const [solid, shade] = build().map(data => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(data), gl.STATIC_DRAW);
    for (const [i, size, from] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, from); }
    return { vao, n: data.length / 10 };
  });
  let glow = null;
  return (m, cam, light, moved) => {
    glow = light.map((v, i) => (glow ? glow[i] + (v - glow[i]) * 0.12 : v)); // follows slowly, so that a quick pattern does not make the board flicker
    gl.clearColor(0.022 + glow[0] * 0.04, 0.024 + glow[1] * 0.04, 0.03 + glow[2] * 0.04, 1);
    gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(p); gl.uniformMatrix4fv(matrix, false, m); gl.uniform3fv(room, glow); gl.uniform1f(moving, moved);
    gl.bindVertexArray(solid.vao); gl.drawArrays(gl.TRIANGLES, 0, solid.n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false);
    gl.bindVertexArray(shade.vao); gl.drawArrays(gl.TRIANGLES, 0, shade.n);
  };
}

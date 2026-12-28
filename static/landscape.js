// The world around the box, as the eighties imagined it: a wireframe floor, mountains and a striped sun.
// It stays darker than the LEDs, so that they are always the brightest thing in the picture.
// Every world, here or in skins/, exports LINES (the colours of the box itself) and createWorld.
export const LINES = { strand: [0.55, 0.40, 0.95, 0.10], rod: [0.18, 0.89, 0.92, 0.45], truss: [1.0, 0.18, 0.62, 0.5] };
const SKY_VS = `#version 300 es
uniform vec3 right, up, ahead; out vec3 ray;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  ray = ahead + right * p.x + up * p.y;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
const SKY_FS = `#version 300 es
precision highp float; in vec3 ray; uniform vec3 room; uniform float drop; out vec4 o;
void main() {
  vec3 d = normalize(ray), c;
  float h = d.y + drop; // 0 where the floor ends, which is a little below the true horizon
  c = mix(vec3(0.33, 0.05, 0.32), vec3(0.15, 0.03, 0.31), smoothstep(0.02, 0.24, h));
  c = mix(c, vec3(0.045, 0.012, 0.13), smoothstep(0.16, 0.62, h));
  vec2 s = vec2(dot(d, vec3(0.796, 0.0, -0.605)), h - 0.2) / 0.135; // the sun, to the left behind the box
  if (dot(d, vec3(-0.605, 0.0, -0.796)) > 0.0 && dot(s, s) < 1.0) {
    float gap = 0.42 - s.y * 0.55; // the gaps get wider towards the bottom
    if (s.y > 0.3 || fract(s.y * 5.5) > gap) c = mix(vec3(0.62, 0.07, 0.38), vec3(0.78, 0.52, 0.12), s.y * 0.5 + 0.5);
  }
  c = mix(c, mix(vec3(0.13, 0.02, 0.21), vec3(0.03, 0.008, 0.085), smoothstep(0.0, 0.25, -h)), smoothstep(0.004, -0.004, h));
  o = vec4(c + room * 0.13, 1.0);
}`;
const FLOOR = -11.4, STEP = 5, REACH = 170;

export function createWorld(gl, program, line, buffer) {
  const sky = program(SKY_VS, SKY_FS).p, at = Object.fromEntries(['right', 'up', 'ahead', 'room', 'drop'].map(n => [n, gl.getUniformLocation(sky, n)]));
  const make = data => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    return { vao, n: data.length / 7 };
  };
  // near lines are cyan, far ones magenta, and they fade towards the horizon
  const neon = (x, z) => { const r = Math.hypot(x, z), k = Math.min(1, r / 90); return [0.16 + 0.8 * k, 0.85 - 0.7 * k, 0.92 - 0.2 * k, 0.5 * Math.exp(-r / 75)]; };
  const along = [], across = [];
  for (let a = -REACH; a <= REACH; a += STEP) for (let b = -REACH; b < REACH; b += STEP * 2) {
    const c = b + STEP * 2;
    along.push(a, FLOOR, b, ...neon(a, b), a, FLOOR, c, ...neon(a, c));
    across.push(b, FLOOR, a, ...neon(b, a), c, FLOOR, a, ...neon(c, a));
  }
  // mountains all around, higher towards the back rows
  const N = 96, ROWS = 5, peaks = [], fill = [], ridges = [];
  const rough = (i, r) => Math.abs(Math.sin(i * 1.7 + r * 2.3) * 0.6 + Math.sin(i * 0.61 + r) * 0.5 + Math.sin(i * 3.1 + r * 5.1) * 0.35);
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < N; i++) {
    const a = (i + (r % 2) * 0.5) / N * 2 * Math.PI, d = 118 + r * 13;
    peaks.push([Math.sin(a) * d, FLOOR + (r ? rough(i, r) * (3.5 + r * 3.8) : 0), Math.cos(a) * d]);
  }
  const p = (r, i) => peaks[r * N + (i + N) % N], black = [0.05, 0.01, 0.12, 1];
  const edge = (a, b, r) => { const c = [0.75 - r * 0.1, 0.12 + r * 0.05, 0.72 + r * 0.04, 0.42]; ridges.push(...a, ...c, ...b, ...c); };
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < N; i++) {
    edge(p(r, i), p(r, i + 1), r);
    if (r === ROWS - 1) continue;
    const k = r % 2 ? i + 1 : i, l = r % 2 ? i : i - 1;
    edge(p(r, i), p(r + 1, k), r); edge(p(r, i), p(r + 1, l), r);
    for (const t of [[p(r, i), p(r + 1, l), p(r + 1, k)], [p(r, i), p(r, i + 1), p(r + 1, k)]]) for (const v of t) fill.push(...v, ...black);
  }
  const [floorA, floorB, hills, wires] = [along, across, fill, ridges].map(make), empty = gl.createVertexArray();

  return (m, { right, up, ahead, height }, room, moved) => {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindVertexArray(empty);
    gl.useProgram(sky);
    gl.uniform3fv(at.right, right); gl.uniform3fv(at.up, up); gl.uniform3fv(at.ahead, ahead); gl.uniform3fv(at.room, room); gl.uniform1f(at.drop, (height - FLOOR) / Math.hypot(height - FLOOR, 150));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(line.p); gl.uniformMatrix4fv(line.m, false, m);
    const draw = ({ vao, n }, mode) => { gl.bindVertexArray(vao); gl.drawArrays(mode, 0, n); };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    draw(hills, gl.TRIANGLES);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    draw(wires, gl.LINES); draw(floorA, gl.LINES);
    const slide = moved % STEP, k = m.slice(); // the lines across come slowly towards you
    for (let i = 0; i < 4; i++) k[12 + i] += m[8 + i] * slide;
    gl.uniformMatrix4fv(line.m, false, k);
    draw(floorB, gl.LINES);
    gl.depthFunc(gl.LESS);
    gl.clear(gl.DEPTH_BUFFER_BIT); // the box always stands in front
  };
}

// The world of the Windows 98 style skin, in the spirit of old screen savers: pipes grow through the dark around the box.
// The lights of the box are the only bright thing, the pipes are dull and get darker with the distance.
export const LINES = { strand: [0.55, 0.60, 0.65, 0.10], rod: [0.80, 0.82, 0.85, 0.42], truss: [0.62, 0.66, 0.70, 0.45] };

const GRID = 7, REACH = 12, HIGH = 6, ROOM = 4, PIPES = 14, LONG = 70, SIDES = 8, THICK = 1.05; // one step of a pipe is 7 LEDs long
const PAINT = [[0.60, 0.16, 0.14], [0.14, 0.44, 0.20], [0.18, 0.26, 0.62], [0.58, 0.46, 0.14], [0.14, 0.44, 0.48], [0.46, 0.46, 0.48]];
const START = 34, SPEED = 1.4, REST = 8, FADE = 4; // steps already there, steps per second, then it stands still, fades out and begins again

const VS = `#version 300 es
layout(location=0) in vec3 from; layout(location=1) in vec4 step; layout(location=2) in vec4 side; layout(location=3) in vec3 paint;
uniform mat4 m; uniform float grown, far; out vec3 n; out vec3 col; out float near;
void main() { // step: direction and when it grows, side: normal and whether this is the far end
  float part = clamp(grown - step.w, 0.0, 1.0);
  bool ball = step.xyz == vec3(0.0);
  vec3 pos = from + step.xyz * side.w * part + side.xyz * (ball ? min(1.0, part * 4.0) * ${(THICK * 1.32).toFixed(2)} : ${THICK.toFixed(2)});
  gl_Position = m * vec4(part > 0.0 ? pos : from, 1.0);
  n = side.xyz; near = smoothstep(0.62, 0.95, gl_Position.w / far); // nothing hangs between you and the box
  col = paint * (0.12 + 0.88 * exp(-length(from) / 46.0));
}`;
const FS = `#version 300 es
precision highp float; in vec3 n; in vec3 col; in float near; uniform vec3 room, ahead; uniform float light; out vec4 o;
void main() {
  if (near < 0.02) discard;
  vec3 d = normalize(n), l = normalize(vec3(-0.45, 0.8, 0.4));
  float shine = pow(max(dot(d, normalize(l - ahead)), 0.0), 24.0);
  o = vec4((col * (0.16 + 0.62 * max(dot(d, l), 0.0)) + shine * 0.16 + col * room * 0.5) * near * light, 1.0);
}`;

const DIRECTIONS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const any = n => Math.floor(Math.random() * n);

function build() { // all pipes: 14 numbers for each corner, and three corners for each triangle
  const data = [], corners = [], used = new Set(), key = p => p.join();
  const free = p => Math.abs(p[0]) <= REACH && Math.abs(p[1]) <= HIGH && Math.abs(p[2]) <= REACH && Math.max(Math.abs(p[0]), Math.abs(p[2])) > ROOM && !used.has(key(p)); // the box needs its room
  const round = i => [Math.cos(i / SIDES * 2 * Math.PI), Math.sin(i / SIDES * 2 * Math.PI)];
  // a net of rows around p. at(side, row) gives the normal and whether it is the far end
  const net = (p, d, when, paint, rows, at) => {
    const first = data.length / 14, wide = SIDES + 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < wide; i++) data.push(...p.map(v => v * GRID), ...d.map(v => v * GRID), when, ...at(round(i), j), ...paint);
    for (let j = 0; j < rows; j++) for (let i = 0; i < SIDES; i++) { const k = first + j * wide + i; corners.push(k, k + 1, k + wide, k + wide, k + 1, k + wide + 1); }
  };
  const tube = (p, d, when, paint) => net(p, d, when, paint, 1, ([x, y], end) => [d[1] * x + d[2] * y, d[2] * x + d[0] * y, d[0] * x + d[1] * y, end]);
  const ball = (p, when, paint) => net(p, [0, 0, 0], when, paint, 5, ([x, y], j) => { const r = Math.sin(j / 5 * Math.PI); return [x * r, Math.cos(j / 5 * Math.PI), y * r, 0]; });
  for (let k = 0; k < PIPES; k++) {
    const paint = PAINT[k % PAINT.length];
    let p, d = null;
    do p = [any(2 * REACH + 1) - REACH, any(2 * HIGH + 1) - HIGH, any(2 * REACH + 1) - REACH]; while (!free(p));
    used.add(key(p)); ball(p, 0, paint);
    for (let i = 0; i < LONG; i++) {
      const ways = DIRECTIONS.filter(w => free(p.map((v, j) => v + w[j])));
      if (!ways.length) break;
      const on = d && ways.includes(d) && Math.random() < 0.6 ? d : ways[any(ways.length)]; // mostly straight on
      if (d && on !== d) ball(p, i, paint);
      tube(p, on, i, paint);
      p = p.map((v, j) => v + on[j]); d = on; used.add(key(p));
    }
  }
  return [new Float32Array(data), new Uint32Array(corners)];
}

export function createWorld(gl, program, line, buffer) {
  const { p, m: matrix } = program(VS, FS), at = Object.fromEntries(['grown', 'far', 'room', 'ahead', 'light'].map(n => [n, gl.getUniformLocation(p, n)]));
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vertices = buffer(new Float32Array(0), gl.STATIC_DRAW);
  for (const [i, size, from] of [[0, 3, 0], [1, 4, 12], [2, 4, 28], [3, 3, 44]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 56, from); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  let n = 0, since = START / SPEED, before = null;
  const lay = () => { // new pipes. The array has to be bound
    const [data, corners] = build();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    n = corners.length;
  };
  lay();

  return (m, cam, room, moved) => {
    since += moved - (before ?? moved); before = moved; // moved stands still when somebody wants less motion
    const old = since - LONG / SPEED - REST;
    gl.bindVertexArray(vao);
    if (old > FADE) { lay(); since = 0; }
    gl.clearColor(0, 0, 0, 1);
    gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(p); gl.uniformMatrix4fv(matrix, false, m);
    gl.uniform1f(at.grown, since * SPEED); gl.uniform1f(at.far, m[15]); gl.uniform3fv(at.room, room); gl.uniform3fv(at.ahead, cam.ahead);
    gl.uniform1f(at.light, Math.min(1, Math.max(0, 1 - old / FADE)));
    gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0);
  };
}

// a clock in the taskbar
export function dress() {
  const clock = Object.assign(document.createElement('time'), { id: 'clock' });
  const tick = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const timer = setInterval(tick, 1000);
  tick();
  document.querySelector('.send').append(clock);
  return () => { clearInterval(timer); clock.remove(); };
}

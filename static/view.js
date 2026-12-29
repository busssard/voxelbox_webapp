// Draws the box with plain WebGL2: hanging LED strands, rods on top, a truss on each side.
// Same axes as the simulator in the VoxelBox repo: x to the right, y down, z away from you.

const N = 20, LEDS = N * N * N, FOV = Math.PI / 4.6;

const LED_VS = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 raw;
uniform mat4 m; uniform float px, size; out vec3 col; out float lit;
void main() {
  col = pow(raw, vec3(1.0 / 2.2)); // how bright a linear LED looks to the eye
  lit = max(col.r, max(col.g, col.b));
  gl_Position = m * vec4(pos, 1.0);
  gl_PointSize = px * size * (lit > 0.1 ? 0.45 + 0.55 * lit : 1.0) / gl_Position.w; // dim LEDs look smaller
}`;
const DARK_FS = `#version 300 es
precision mediump float; in vec3 col; in float lit; out vec4 o;
void main() {
  if (lit > 0.1 || length(gl_PointCoord - 0.5) > 0.5) discard;
  o = vec4(0.62, 0.60, 0.85, 0.16);
}`;
const CORE_FS = `#version 300 es
precision mediump float; in vec3 col; in float lit; out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0 || lit <= 0.1) discard;
  o = vec4(col + (1.0 - d) * 0.35 * lit, 1.0);
}`;
const GLOW_FS = `#version 300 es
precision mediump float; in vec3 col; in float lit; out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0 || lit <= 0.1) discard;
  o = vec4(col * pow(1.0 - d, 2.5) * 0.22, 1.0);
}`;
const LINE_VS = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec4 c; uniform mat4 m; out vec4 col;
void main() { col = c; gl_Position = m * vec4(pos, 1.0); }`;
const LINE_FS = `#version 300 es
precision mediump float; in vec4 col; out vec4 o; void main() { o = col; }`;

export function createView(canvas, labels) {
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) throw new Error('This browser has no WebGL2, so the preview cannot be drawn. Sending still works.');
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return { p, m: gl.getUniformLocation(p, 'm'), px: gl.getUniformLocation(p, 'px'), size: gl.getUniformLocation(p, 'size') };
  };
  const core = program(LED_VS, CORE_FS), glow = program(LED_VS, GLOW_FS), dark = program(LED_VS, DARK_FS), line = program(LINE_VS, LINE_FS);

  const buffer = (data, usage) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  };
  const at = (x, y, z) => [x - 9.5, 9.5 - y, 9.5 - z];

  const pos = new Float32Array(LEDS * 3);
  for (let i = 0; i < LEDS; i++) pos.set(at(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400)), i * 3);
  const ledVao = gl.createVertexArray();
  gl.bindVertexArray(ledVao);
  buffer(pos, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const colours = buffer(new Uint8Array(LEDS * 3), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.UNSIGNED_BYTE, true, 0, 0);

  const lineVao = gl.createVertexArray(), lineBuffer = gl.createBuffer();
  gl.bindVertexArray(lineVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  let lines = [], towers = []; // towers: where the lines of the left and of the right one begin
  function drawLines({ strand, rod, truss }) {
    lines = []; towers = [];
    const add = (a, b, c) => lines.push(...a, ...c, ...b, ...c);
    for (let z = 0; z < N; z++) {
      add(at(-0.7, -1, z), at(19.7, -1, z), rod);
      for (let x = 0; x < N; x++) add(at(x, -1, z), at(x, 19.6, z), strand);
    }
    for (const x of [-12.6, 12.6]) {
      towers.push(lines.length / 7);
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a, b * 1.0]);
      for (let i = 0; i < 4; i++) {
        const [p, q] = [c[i], c[(i + 1) % 4]];
        add([p[0], 11.2, p[1]], [p[0], -11.2, p[1]], truss);
        for (let k = 0; k < 11; k++) {
          const y = 11.2 - k * 2.036;
          add([p[0], y, p[1]], [q[0], y, q[1]], truss);
          add([p[0], y, p[1]], [q[0], y - 2.036, q[1]], truss);
        }
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.STATIC_DRAW);
  }

  const front = { yaw: 0.32, pitch: 0.16, dist: 45 };
  let home = front;
  const cam = { ...home };
  const worlds = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let world = null, dirty = true, room = [0, 0, 0], moved = 0, last = 0;
  let split = null; // two players in front of one screen, each with an own half of the picture: { places, drag }
  const stacked = () => canvas.clientHeight >= canvas.clientWidth; // they sit opposite each other, with the device in between

  function matrix(aspect, cam, over) { // over: upside down, for the one who sits opposite
    const f = 1 / Math.tan(FOV / 2), near = 1, far = 420;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const d = cam.dist * Math.max(1, (cam.wide ?? 1.25) / aspect); // step back on narrow screens
    const view = [[cy, 0, -sy, 0], [-sy * sp, cp, -cy * sp, 0], [sy * cp, sp, cy * cp, -d]]; // rows
    const a = (far + near) / (near - far), b = (2 * far * near) / (near - far);
    const way = over ? -f : f, rows = [view[0].map(v => v * way / aspect), view[1].map(v => v * way),
      view[2].map((v, i) => v * a + (i === 3 ? b : 0)), view[2].map(v => -v)];
    const m = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) m[c * 4 + r] = rows[r][c];
    return m;
  }

  function draw() {
    requestAnimationFrame(draw);
    const ratio = Math.min(devicePixelRatio, 2), w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; dirty = true; }
    if (!dirty || !w || !h) return;
    dirty = false;
    const now = performance.now();
    if (!calm.matches) moved += Math.min(100, now - last) * 0.0012;
    last = now;
    gl.enable(gl.SCISSOR_TEST);
    if (!split) return place(paint(0, 0, w, h, cam));
    const [a, b] = split.places, tall = stacked(), x = tall ? 0 : w >> 1, y = tall ? h >> 1 : 0;
    paint(0, 0, w - x, h - y, a);
    paint(x, y, w - x, h - y, b, tall);
  }
  function paint(left, bottom, w, h, cam, over) {
    const m = matrix(w / h, cam, over), px = h / 2 / Math.tan(FOV / 2);
    gl.viewport(left, bottom, w, h); gl.scissor(left, bottom, w, h);
    gl.depthMask(true); // or the clearing leaves the depth of the last picture
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), t = Math.tan(FOV / 2) * (over ? -1 : 1);
    world?.(m, { right: [cy * t * w / h, 0, -sy * t * w / h], up: [-sy * sp * t, cp * t, -cy * sp * t], ahead: [-sy * cp, -sp, -cy * cp], height: cam.dist * sp }, room, moved); // the box lights the sky a little
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT); // the box always stands in front, whatever a world leaves behind
    gl.bindVertexArray(ledVao);
    gl.useProgram(core.p); gl.uniformMatrix4fv(core.m, false, m); gl.uniform1f(core.px, px); gl.uniform1f(core.size, 0.36);
    gl.drawArrays(gl.POINTS, 0, LEDS);
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(lineVao);
    gl.useProgram(line.p); gl.uniformMatrix4fv(line.m, false, m);
    const [one, two] = towers, end = lines.length / 7, hide = cam.clear ? Math.sign(Math.sin(cam.yaw)) : 0; // from the right or the left the near tower would stand in front of the box
    gl.drawArrays(gl.LINES, 0, one);
    if (hide >= 0) gl.drawArrays(gl.LINES, one, two - one);
    if (hide <= 0) gl.drawArrays(gl.LINES, two, end - two);
    gl.bindVertexArray(ledVao); // unlit LEDs: small and faint, they never cover a lit one
    gl.useProgram(dark.p); gl.uniformMatrix4fv(dark.m, false, m); gl.uniform1f(dark.px, px); gl.uniform1f(dark.size, 0.13);
    gl.drawArrays(gl.POINTS, 0, LEDS);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(ledVao);
    gl.useProgram(glow.p); gl.uniformMatrix4fv(glow.m, false, m); gl.uniform1f(glow.px, px); gl.uniform1f(glow.size, 1.9);
    gl.drawArrays(gl.POINTS, 0, LEDS);
    return m;
  }
  function place(m) {
    for (const { el, p, margin = -Infinity } of labels) { // with a margin it never leaves the picture
      const [X, Y, Z] = at(...p), v = [0, 1, 3].map(r => m[r] * X + m[4 + r] * Y + m[8 + r] * Z + m[12 + r]);
      const inside = (share, size) => Math.max(margin, Math.min(size - margin, share * size));
      el.style.transform = `translate(${inside((v[0] / v[2] + 1) / 2, canvas.clientWidth)}px, ${inside((1 - v[1] / v[2]) / 2, canvas.clientHeight)}px) translate(-50%, -50%)`;
    }
  }

  let grip = null, holder = null; // grip: takes the presses on the box itself, see sandbox-bar.js. holder: the pointer that does it right now
  const turn = (dx, dy) => { cam.yaw -= dx; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + dy)); dirty = true; grip?.turned(); };
  const zoom = f => { cam.dist = Math.max(14, Math.min(90, cam.dist * f)); dirty = true; };
  const touches = new Map();
  const letGo = (cancelled, e) => { if (holder !== null) { holder = null; grip?.up(cancelled, e); } };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const { left, top, width, height } = canvas.getBoundingClientRect(), who = stacked() ? Number(e.clientY < top + height / 2) : Number(e.clientX > left + width / 2);
    touches.set(e.pointerId, [e.clientX, e.clientY, who]);
    if (split) split.drag(who);
    else if (touches.size > 1) letGo(true, e); // two fingers turn and zoom
    else if (!e.button && grip?.down(e)) holder = e.pointerId;
  });
  canvas.addEventListener('pointermove', e => {
    const old = touches.get(e.pointerId);
    if (!old) return grip?.hover(e);
    const now = [e.clientX, e.clientY, old[2]];
    if (split) {
      const { clientWidth: w, clientHeight: h } = canvas, far = 0.4 * (stacked() ? Math.min(h / 2, w / 1.25) : Math.min(h, w / 2.5)), way = stacked() && old[2] ? -far : far;
      split.drag(old[2], (now[0] - old[0]) / way, (now[1] - old[1]) / way);
    } else if (holder === e.pointerId) grip.move(e);
    else if (touches.size === 1) turn((now[0] - old[0]) * 0.008, (now[1] - old[1]) * 0.008);
    else {
      const other = [...touches].find(([id]) => id !== e.pointerId)[1];
      zoom(Math.hypot(old[0] - other[0], old[1] - other[1]) / Math.max(1, Math.hypot(now[0] - other[0], now[1] - other[1])));
      if (grip) turn((now[0] - old[0]) * 0.004, (now[1] - old[1]) * 0.004);
    }
    touches.set(e.pointerId, now);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { touches.delete(e.pointerId); if (holder === e.pointerId) letGo(false, e); });
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
    if (k) { e.preventDefault(); turn(...k); } else if (e.key === '+') zoom(0.9); else if (e.key === '-') zoom(1.1);
  });
  requestAnimationFrame(draw);

  return {
    show(data) {
      gl.bindBuffer(gl.ARRAY_BUFFER, colours); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      const sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 21) for (let k = 0; k < 3; k++) sum[k] += data[i + k];
      room = sum.map(s => Math.min(1, Math.sqrt(s / (data.length / 21) / 255)));
      dirty = true;
    },
    // the box axis that points most to the right on the screen
    rightAxis() {
      const c = Math.cos(cam.yaw), s = -Math.sin(cam.yaw);
      return Math.abs(c) >= Math.abs(s) ? [Math.sign(c), 0, 0] : [0, 0, Math.sign(s)];
    },
    // the surroundings of the box, a module like landscape.js
    world({ createWorld, LINES }) {
      if (!worlds.has(createWorld)) worlds.set(createWorld, createWorld(gl, program, line, buffer));
      world = worlds.get(createWorld);
      drawLines(LINES);
      dirty = true;
    },
    frontView() { Object.assign(cam, { clear: false, wide: undefined }, home); dirty = true; grip?.turned(); },
    // two places to look from, or nothing for one picture again. drag(0 or 1) when a finger or the mouse comes down on a half, and
    // drag(0 or 1, x, y) when it moves, as this player sees it, 1 is the whole way of a paddle
    split(places, drag) { split = places && { places, drag }; touches.clear(); dirty = true; },
    grip(next) { letGo(true); grip = next; },
    // the line from the eye through a point of the screen, or through the middle, in the numbers of the box: x, y down, z to the back
    ray(clientX, clientY) {
      const r = canvas.getBoundingClientRect(), aspect = r.width / r.height, t = Math.tan(FOV / 2), d = cam.dist * Math.max(1, (cam.wide ?? 1.25) / aspect);
      const X = clientX === undefined ? 0 : ((clientX - r.left) / r.width * 2 - 1) * t * aspect, Y = clientY === undefined ? 0 : (1 - (clientY - r.top) / r.height * 2) * t;
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const to = [cy * X - sy * sp * Y - sy * cp, cp * Y - sp, -sy * X - cy * sp * Y - cy * cp], far = Math.hypot(...to);
      return { from: [9.5 + sy * cp * d, 9.5 - sp * d, 9.5 - cy * cp * d], way: [to[0] / far, -to[1] / far, -to[2] / far] };
    },
    lookFrom(place) { home = place ?? front; this.frontView(); }, // another place to start from and come back to: yaw, pitch and dist, clear: without the tower in front, wide: less than 1.25 is closer on narrow screens
  };
}

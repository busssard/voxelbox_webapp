// The world of the Matrix skin: columns of signs fall all around the box, near and far, so they move against each other when you turn it.
export const LINES = { strand: [0.25, 0.85, 0.45, 0.09], rod: [0.45, 1.0, 0.6, 0.32], truss: [0.2, 0.85, 0.4, 0.42] };

// Our own signs, drawn as lines on a grid of 4 x 6: boxes, strands, corners and steps, as in the cube.
const SIGNS = ['M0 0H4V6H0Z', 'M0 0H4M2 0V6', 'M0 0V6H4', 'M4 0V3H0V6', 'M0 0L4 6M4 0L2 3', 'M0 1H4M0 3H4M0 5H4', 'M0 0V6M4 0V6M0 3H4', 'M2 0V2M2 4V6M0 3H4',
  'M0 6V2H4V6M2 0V2', 'M0 0H4L0 6H4', 'M0 0V4H4M4 0V6', 'M1 0V6M3 0V6', 'M0 0H4V3H1V6', 'M0 3L2 0L4 3M2 0V6', 'M0 0H3M4 2V6M0 2V6H2', 'M0 0V3H4V0M2 3V6',
  'M0 6L4 0M0 2V0H1M4 4V6H3', 'M0 1H4V5M0 1V3M1 5H4', 'M2 0L4 3L2 6L0 3Z', 'M0 0H4M0 6H4M2 2V4', 'M0 0V6H4V3H2', 'M4 0H1V6M1 3H4', 'M0 2H4M1 0V6M4 4V6', 'M0 0L2 2L4 0M2 2V6',
  'M0 0H2V3H4V6', 'M0 6V0L4 6V0', 'M0 3H4M0 0V3M4 3V6', 'M0 0H4M4 0L1 6', 'M0 4H4M2 4V6M0 0V4M4 0V4', 'M1 0H4M1 0V3M0 3H4V6H0', 'M0 0V2M4 0V2M2 2V6M0 6H4', 'M0 0H4V4H0V6'];
const CELL = 32, ACROSS = 8, COLUMNS = 860, REACH = 165;

const VS = `#version 300 es
layout(location=0) in vec4 place; layout(location=1) in vec4 kind; // place: top of the column and size, kind: rows, start, speed, signs
uniform mat4 m; uniform vec3 right; uniform float far, moved; out vec2 at; flat out float head, dim, seed;
void main() {
  float way = kind.x + 26.0, below;
  head = floor(mod(moved * kind.z + kind.y * way, way)); // it falls sign by sign
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  below = clamp(head - 25.0 + p.y * 26.0, 0.0, kind.x); // only the part that shines, 26 signs
  vec3 pos = place.xyz + normalize(vec3(right.x, 0.0, right.z)) * (p.x - 0.5) * place.w - vec3(0.0, below * place.w * 1.4, 0.0); // it always faces you
  gl_Position = m * vec4(pos, 1.0);
  at = vec2(p.x, below); seed = kind.w;
  dim = exp(-length(place.xz) / 80.0) * smoothstep(0.8, 1.15, dot(vec4(m[0].w, m[1].w, m[2].w, m[3].w), vec4(place.x, 0.0, place.z, 1.0)) / far); // nothing hangs between you and the box
  if (dim < 0.02) gl_Position = vec4(0.0);
}`;
const FS = `#version 300 es
precision highp float; in vec2 at; flat in float head, dim, seed; uniform sampler2D signs; out vec4 o;
void main() {
  float row = floor(at.y), behind = head - row, sign = floor(fract(sin(row * 92.1 + seed * 12.9898) * 43758.5453) * 32.0);
  vec2 cell = vec2(mod(sign, 8.0), floor(sign / 8.0)) + vec2(at.x, fract(at.y)) * 0.98 + 0.01, part = vec2(8.0, 4.0);
  float ink = textureGrad(signs, cell / part, dFdx(at) / part, dFdy(at) / part).r;
  vec3 c = behind < 1.0 ? vec3(0.60, 0.95, 0.70) : vec3(0.06, 0.78, 0.30) * exp(-behind / 9.0);
  o = vec4(c * ink * dim, 1.0);
}`;

function drawSigns(gl) {
  const c = Object.assign(document.createElement('canvas'), { width: CELL * ACROSS, height: CELL * 4 }).getContext('2d');
  c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'square';
  SIGNS.forEach((d, i) => {
    c.setTransform(4, 0, 0, 3.9, (i % ACROSS) * CELL + 8, Math.floor(i / ACROSS) * CELL + 4.5);
    c.lineWidth = 0.72;
    c.stroke(new Path2D(d));
  });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c.canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
}

export function createWorld(gl, program, line, buffer) {
  const { p, m: matrix } = program(VS, FS), [right, far, moving] = ['right', 'far', 'moved'].map(n => gl.getUniformLocation(p, n));
  drawSigns(gl); // the only texture of the page, so it stays bound
  const data = [];
  for (let i = 0; i < COLUMNS; i++) {
    const a = i * 2.39996, r = 30 + (REACH - 30) * Math.sqrt((i + 0.5) / COLUMNS), size = 1.5 + Math.random() * 1.1, rows = Math.round(26 + Math.random() * 40); // the golden angle spreads them evenly
    data.push(Math.cos(a) * r, size * 1.4 * rows * (0.35 + Math.random() * 0.3), Math.sin(a) * r, size, rows, Math.random(), 2.2 + Math.random() * 3.4, Math.floor(Math.random() * 500));
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  buffer(new Float32Array(data), gl.STATIC_DRAW);
  for (const [i, from] of [[0, 0], [1, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, from); gl.vertexAttribDivisor(i, 1); }

  return (m, cam, room, moved) => {
    gl.clearColor(0.004 + room[0] * 0.03, 0.022 + room[1] * 0.05, 0.012 + room[2] * 0.03, 1); // the box lights the dark a little
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); // signs behind each other do not add up, so they stay darker than the LEDs
    gl.useProgram(p); gl.uniformMatrix4fv(matrix, false, m);
    gl.uniform3fv(right, cam.right); gl.uniform1f(far, m[15]); gl.uniform1f(moving, moved + 40);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, COLUMNS);
    gl.blendEquation(gl.FUNC_ADD);
  };
}

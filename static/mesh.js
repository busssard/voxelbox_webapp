// Reads STL, OBJ, PLY and GLB files and turns them into a 64x64x64 grid of small cells.
export const V = 64;
const INNER = 60; // the longest side of a model covers this many cells

const text = b => new TextDecoder().decode(b);
const clamp01 = v => Math.min(1, Math.max(0, v));

function stl(buf) {
  const dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  if (buf.byteLength !== 84 + n * 50 || !n) {
    const s = text(buf);
    if (/^\s*solid/i.test(s) && /\bvertex\b/i.test(s)) {
      const pos = [];
      for (const m of s.matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)) pos.push(+m[1], +m[2], +m[3]);
      return { parts: [{ pos }], up: 'z' };
    }
    if (!n || buf.byteLength < 84 + n * 50) throw new Error('This STL file is incomplete or damaged.');
  }
  const pos = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) pos[i * 9 + k] = dv.getFloat32(96 + i * 50 + k * 4, true);
  return { parts: [{ pos }], up: 'z' };
}

function obj(buf) {
  const pos = [], col = [], idx = [];
  for (const line of text(buf).split('\n')) {
    if (line.startsWith('v ')) {
      const a = line.trim().split(/\s+/);
      pos.push(+a[1], +a[2], +a[3]);
      if (a.length >= 7) col.push(+a[4], +a[5], +a[6]);
    } else if (line.startsWith('f ')) {
      const a = line.trim().split(/\s+/).slice(1).map(s => { const i = parseInt(s, 10); return i < 0 ? pos.length / 3 + i : i - 1; });
      for (let k = 1; k < a.length - 1; k++) idx.push(a[0], a[k], a[k + 1]);
    }
  }
  const big = col.some(c => c > 1);
  return { parts: [{ pos, idx, points: !idx.length, col: col.length === pos.length && col.length ? col.map(c => big ? c / 255 : c) : null }], up: 'y' };
}

function ply(buf) {
  const bytes = new Uint8Array(buf);
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 65536)), end = /end_header\r?\n/.exec(head);
  if (!head.startsWith('ply') || !end) throw new Error('This PLY file has no valid header.');
  const elements = [];
  let format = '';
  for (const line of head.slice(0, end.index).split(/\r?\n/)) {
    const a = line.trim().split(/\s+/);
    if (a[0] === 'format') format = a[1];
    else if (a[0] === 'element') elements.push({ name: a[1], count: +a[2], props: [] });
    else if (a[0] === 'property') elements.at(-1).props.push(a[1] === 'list' ? { name: a[4], count: a[2], type: a[3] } : { name: a[2], type: a[1] });
  }
  const start = end.index + end[0].length;
  let read;
  if (format === 'ascii') {
    const tokens = text(bytes.subarray(start)).split(/\s+/);
    let i = tokens[0] === '' ? 1 : 0;
    read = () => +tokens[i++];
  } else {
    const dv = new DataView(buf), le = format === 'binary_little_endian';
    let o = start;
    const T = { char: ['getInt8', 1], uchar: ['getUint8', 1], short: ['getInt16', 2], ushort: ['getUint16', 2], int: ['getInt32', 4], uint: ['getUint32', 4], float: ['getFloat32', 4], double: ['getFloat64', 8] };
    Object.assign(T, { int8: T.char, uint8: T.uchar, int16: T.short, uint16: T.ushort, int32: T.int, uint32: T.uint, float32: T.float, float64: T.double });
    read = type => { const [f, size] = T[type], v = dv[f](o, le); o += size; return v; };
  }
  const pos = [], col = [], idx = [];
  for (const el of elements) {
    const at = names => el.props.findIndex(p => names.includes(p.name));
    const xyz = ['x', 'y', 'z'].map(n => at([n]));
    const plain = [['red', 'r', 'diffuse_red'], ['green', 'g', 'diffuse_green'], ['blue', 'b', 'diffuse_blue']].map(at);
    const splat = ['f_dc_0', 'f_dc_1', 'f_dc_2'].map(n => at([n])), opacity = at(['opacity']); // Gaussian splat scans
    const scale = plain[0] < 0 ? 1 : /char|int8/.test(el.props[plain[0]].type) ? 255 : /short|int16/.test(el.props[plain[0]].type) ? 65535 : 1;
    const row = new Array(el.props.length);
    for (let i = 0; i < el.count; i++) {
      for (let k = 0; k < row.length; k++) {
        const p = el.props[k];
        if (!p.count) { row[k] = read(p.type); continue; }
        const list = [];
        for (let n = read(p.count); n > 0; n--) list.push(read(p.type));
        if (el.name === 'face' && /^vert/.test(p.name)) for (let q = 1; q < list.length - 1; q++) idx.push(list[0], list[q], list[q + 1]);
      }
      if (el.name !== 'vertex') continue;
      if (splat[0] >= 0 && opacity >= 0 && row[opacity] < -0.85) continue; // nearly transparent splat
      pos.push(row[xyz[0]], row[xyz[1]], row[xyz[2]]);
      if (plain[0] >= 0) col.push(...plain.map(k => row[k] / scale));
      else if (splat[0] >= 0) col.push(...splat.map(k => clamp01(0.5 + 0.28209 * row[k])));
    }
  }
  if (Number.isNaN(pos.at(-1))) throw new Error('This PLY file is incomplete or damaged.');
  return { parts: [{ pos, idx, points: !idx.length, col: col.length ? col : null }], up: 'y' };
}

async function glb(buf, decodeImage) {
  const dv = new DataView(buf);
  if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('This is not a valid GLB file.');
  const size = dv.getUint32(12, true), g = JSON.parse(text(new Uint8Array(buf, 20, size))), bin = 28 + size;
  if ((g.extensionsRequired || []).some(e => /draco|meshopt/i.test(e))) throw new Error('This GLB file is compressed. Export it again without Draco or Meshopt compression.');
  const READ = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] };
  const accessor = i => {
    const a = g.accessors[i], bv = g.bufferViews[a.bufferView], [f, bytes, max] = READ[a.componentType], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const base = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || bytes * n, out = new Float64Array(a.count * n);
    for (let r = 0; r < a.count; r++) for (let c = 0; c < n; c++) out[r * n + c] = dv[f](base + r * stride + c * bytes, true) / (a.normalized ? max : 1);
    return { out, n };
  };
  const images = new Map();
  const image = async tex => {
    const i = g.textures[tex.index].source, img = g.images[i];
    if (!images.has(i)) {
      const bv = g.bufferViews[img.bufferView];
      images.set(i, bv ? await decodeImage(new Uint8Array(buf, bin + (bv.byteOffset || 0), bv.byteLength), img.mimeType) : null);
    }
    return images.get(i);
  };
  const mul = (a, b) => { // column-major 4x4
    const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return o;
  };
  const local = n => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
      2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1];
  };
  const srgb = v => Math.pow(clamp01(v), 1 / 2.2), parts = [];
  const visit = async (i, parent) => {
    const node = g.nodes[i], m = mul(parent, local(node));
    for (const p of node.mesh === undefined ? [] : g.meshes[node.mesh].primitives) {
      if ((p.mode ?? 4) !== 4 && p.mode !== 0) continue;
      const v = accessor(p.attributes.POSITION).out, pos = new Float32Array(v.length);
      for (let k = 0; k < v.length; k += 3) for (let r = 0; r < 3; r++) pos[k + r] = m[r] * v[k] + m[4 + r] * v[k + 1] + m[8 + r] * v[k + 2] + m[12 + r];
      const material = g.materials?.[p.material]?.pbrMetallicRoughness || {}, tint = (material.baseColorFactor || [1, 1, 1]).slice(0, 3).map(srgb);
      const part = { pos, points: p.mode === 0, idx: p.indices === undefined ? null : accessor(p.indices).out, tint: material.baseColorFactor ? tint : null };
      if (p.attributes.COLOR_0 !== undefined) {
        const { out, n } = accessor(p.attributes.COLOR_0);
        part.col = Array.from({ length: pos.length }, (_, k) => srgb(out[Math.floor(k / 3) * n + k % 3]));
      }
      if (material.baseColorTexture && p.attributes.TEXCOORD_0 !== undefined) {
        part.img = await image(material.baseColorTexture);
        part.uv = accessor(p.attributes.TEXCOORD_0).out;
      }
      parts.push(part);
    }
    for (const c of node.children || []) await visit(c, m);
  };
  for (const i of g.scenes?.[g.scene || 0]?.nodes || g.nodes.map((_, k) => k)) await visit(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { parts, up: 'y' };
}

export async function parseModel(name, buf, decodeImage) {
  const ext = name.toLowerCase().split('.').pop(), parser = { stl, obj, ply, glb }[ext];
  if (!parser) throw new Error(`.${ext} files cannot be read. Export the model as STL, OBJ, PLY or GLB.`);
  const model = await parser(buf, decodeImage);
  if (!model.parts.some(p => p.pos.length)) throw new Error('This file contains no 3D shape.');
  return model;
}

export function voxelise({ parts, up }) {
  const onlyPoints = parts.every(p => p.points), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let a = 0; a < 3; a++) {
    if (onlyPoints) { // stray points far away must not shrink the scan
      const v = parts.flatMap(p => Array.from({ length: Math.min(200000, p.pos.length / 3) }, (_, i) => p.pos[Math.floor(i * Math.max(1, p.pos.length / 600000)) * 3 + a])).sort((x, y) => x - y);
      lo[a] = v[Math.floor(v.length * 0.005)]; hi[a] = v[Math.ceil(v.length * 0.995) - 1];
    } else for (const p of parts) for (let i = a; i < p.pos.length; i += 3) { if (p.pos[i] < lo[a]) lo[a] = p.pos[i]; if (p.pos[i] > hi[a]) hi[a] = p.pos[i]; }
  }
  const span = Math.max(...hi.map((h, a) => h - lo[a]));
  if (!(span > 0) || !Number.isFinite(span)) throw new Error('This file contains no usable 3D shape.');
  const s = INNER / span, mid = lo.map((l, a) => (l + hi[a]) / 2);
  const shell = new Uint8Array(V ** 3), coloured = parts.some(p => p.col || p.img || p.tint);
  const sum = coloured ? new Float32Array(V ** 3 * 3) : null, hits = coloured ? new Uint32Array(V ** 3) : null;
  let triangles = 0, points = 0;

  for (const p of parts) {
    const { pos, idx, col, uv, img, tint } = p;
    const stamp = (x, y, z, i, j, k, a, b, c) => {
      const X = Math.floor((x - mid[0]) * s + V / 2), Y = Math.floor((y - mid[1]) * s + V / 2), Z = Math.floor((z - mid[2]) * s + V / 2);
      if (!(X >= 0 && Y >= 0 && Z >= 0 && X < V && Y < V && Z < V)) return;
      const cell = X + Y * V + Z * V * V;
      shell[cell] = 1;
      if (!coloured) return;
      let r = 1, g = 1, bl = 1;
      if (img) {
        let u = uv[i * 2] * a + uv[j * 2] * b + uv[k * 2] * c, v = uv[i * 2 + 1] * a + uv[j * 2 + 1] * b + uv[k * 2 + 1] * c;
        u -= Math.floor(u); v -= Math.floor(v);
        const q = (Math.min(img.h - 1, Math.floor(v * img.h)) * img.w + Math.min(img.w - 1, Math.floor(u * img.w))) * 4;
        r = img.data[q] / 255; g = img.data[q + 1] / 255; bl = img.data[q + 2] / 255;
      }
      if (col) { r *= col[i * 3] * a + col[j * 3] * b + col[k * 3] * c; g *= col[i * 3 + 1] * a + col[j * 3 + 1] * b + col[k * 3 + 1] * c; bl *= col[i * 3 + 2] * a + col[j * 3 + 2] * b + col[k * 3 + 2] * c; }
      if (tint) { r *= tint[0]; g *= tint[1]; bl *= tint[2]; }
      sum[cell * 3] += r; sum[cell * 3 + 1] += g; sum[cell * 3 + 2] += bl; hits[cell]++;
    };
    if (p.points) {
      points += pos.length / 3;
      for (let i = 0; i < pos.length / 3; i++) stamp(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], i, i, i, 1, 0, 0);
      continue;
    }
    const n = Math.floor((idx ? idx.length : pos.length / 3) / 3);
    triangles += n;
    for (let t = 0; t < n; t++) {
      const i = idx ? idx[t * 3] : t * 3, j = idx ? idx[t * 3 + 1] : t * 3 + 1, k = idx ? idx[t * 3 + 2] : t * 3 + 2;
      const A = [0, 1, 2].map(a => pos[i * 3 + a]), B = [0, 1, 2].map(a => pos[j * 3 + a]), C = [0, 1, 2].map(a => pos[k * 3 + a]);
      const len = (P, Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]);
      const steps = Math.max(1, Math.ceil(Math.max(len(A, B), len(B, C), len(C, A)) * s * 2)); // a sample every half cell leaves no holes
      if (!(steps < 1000)) continue;
      for (let u = 0; u <= steps; u++) for (let v = 0; v <= steps - u; v++) {
        const b = u / steps, c = v / steps, a = 1 - b - c;
        stamp(A[0] * a + B[0] * b + C[0] * c, A[1] * a + B[1] * b + C[1] * c, A[2] * a + B[2] * b + C[2] * c, i, j, k, a, b, c);
      }
    }
  }

  // inside = everything that cannot be reached from the corner without crossing the surface
  const outside = new Uint8Array(V ** 3), queue = new Int32Array(V ** 3);
  const spread = (from, to, visit) => {
    while (from < to) {
      const c = queue[from++], x = c % V, y = Math.floor(c / V) % V, z = Math.floor(c / V / V);
      for (const [ok, n] of [[x > 0, c - 1], [x < V - 1, c + 1], [y > 0, c - V], [y < V - 1, c + V], [z > 0, c - V * V], [z < V - 1, c + V * V]]) if (ok && visit(n, c)) queue[to++] = n;
    }
  };
  outside[0] = 1; queue[0] = 0;
  spread(0, 1, n => (!shell[n] && !outside[n] ? (outside[n] = 1) : 0));
  const solid = outside.map(o => 1 - o);
  let surface = 0, filled = 0, closedHoles = false;
  for (let i = 0; i < V ** 3; i++) { surface += shell[i]; filled += solid[i]; }
  if (filled - surface < surface * 0.05) { // open scan: inside = surface in at least 5 of the 6 directions
    const seen = new Uint8Array(V ** 3);
    for (const [d, e, f] of [[1, V, V * V], [V, 1, V * V], [V * V, 1, V]]) for (let a = 0; a < V; a++) for (let b = 0; b < V; b++) for (const dir of [1, -1]) {
      let wall = 0;
      for (let q = 0; q < V; q++) { const c = a * e + b * f + (dir > 0 ? q : V - 1 - q) * d; if (shell[c]) wall = 1; else seen[c] += wall; }
    }
    for (let i = 0; i < V ** 3; i++) if (!solid[i] && seen[i] >= 5) { solid[i] = 1; closedHoles = true; }
  }

  let colour = null;
  if (coloured) { // the inside takes the colour of the nearest surface
    colour = new Uint8Array(V ** 3 * 3);
    const done = new Uint8Array(V ** 3);
    let to = 0;
    for (let i = 0; i < V ** 3; i++) if (hits[i]) { for (let k = 0; k < 3; k++) colour[i * 3 + k] = Math.round(clamp01(sum[i * 3 + k] / hits[i]) * 255); done[i] = 1; queue[to++] = i; }
    spread(0, to, (n, c) => {
      if (!solid[n] || done[n]) return 0;
      for (let k = 0; k < 3; k++) colour[n * 3 + k] = colour[c * 3 + k];
      return (done[n] = 1);
    });
  }
  return { shell, solid, colour, up, triangles, points, closedHoles, mid, cellsPerUnit: s };
}

// Estimates how near each part of the camera picture is (Depth Anything V2) and turns it into a relief. Runs beside the page.
import { FILES } from './camera-files.js';
import { load, asUrl } from './camera-load.js';
import { makeNear } from './near.js';
import { G, exposure } from './relief.js';

const draw = side => new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true });
const colours = draw(G), MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225]; // what the model was trained with
const near = makeNear();
let ort, session, side, input, light = 1, count = 0, before = 0;

async function open() {
  const chip = await navigator.gpu?.requestAdapter().catch(() => null), half = !chip || chip.features.has('shader-f16'); // half precision is smaller, but not every graphics chip has it
  const f = await load([...FILES.near, ...(half ? FILES.nearHalf : FILES.nearFull)], share => postMessage({ type: 'progress', share }));
  ort = await import(asUrl(f.code, 'text/javascript'));
  ort.env.wasm.numThreads = 1; // more need headers that GitHub Pages cannot send
  ort.env.wasm.wasmPaths = { mjs: asUrl(f.wasmCode, 'text/javascript') };
  ort.env.wasm.wasmBinary = f.wasm;
  ort.env.logLevel = 'error';
  const start = async way => {
    side = way === 'webgpu' ? 196 : 140; // multiples of 14. A small picture is enough for 20 LEDs
    input = draw(side);
    session = await ort.InferenceSession.create(new Uint8Array(f.model), { executionProviders: [way], freeDimensionOverrides: { batch_size: 1, height: side, width: side } });
    await think(new Float32Array(side * side * 3)); // the first run prepares everything and takes longer
  };
  let slow = !chip;
  if (chip) await start('webgpu').catch(() => { slow = true; }); // some drivers promise more than they can do
  if (slow) await start('wasm');
  postMessage({ type: 'ready', slow });
}
async function think(values) {
  const out = await session.run({ pixel_values: new ort.Tensor('float32', values, [1, 3, side, side]) });
  return out.predicted_depth.getData();
}

async function look({ picture, time, mirror, size, reach }) {
  const t0 = performance.now(), edge = Math.min(picture.width, picture.height), x = (picture.width - edge) / 2, y = (picture.height - edge) / 2, n = side * side;
  input.drawImage(picture, x, y, edge, edge, 0, 0, side, side);
  const px = input.getImageData(0, 0, side, side).data, values = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) values[k * n + i] = (px[i * 4 + k] / 255 - MEAN[k]) / SPREAD[k];
  if (count++ % 10 === 0) { const now = exposure(px); light = count > 1 ? light + (now - light) * 0.3 : now; }
  const v = near.view(size);
  colours.clearRect(0, 0, G, G);
  colours.drawImage(picture, x + v.x * edge, y + v.y * edge, v.edge * edge, v.edge * edge, 0, 0, G, G);
  const pixels = colours.getImageData(0, 0, G, G).data, t1 = performance.now();
  const map = await think(values), t2 = performance.now(), dt = Math.min(1, (time - before) / 1000);
  before = time;
  const relief = near.build(map, side, pixels, { mirror, size, reach, light, dt }), small = near.picture({ mirror, reach });
  return { relief, map: small, ms: { cut: t1 - t0, model: t2 - t1, build: performance.now() - t2 } };
}

onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'open') await open();
    else { const found = await look(m); m.picture.close(); postMessage({ type: 'relief', ...found }); }
  } catch (e) { postMessage({ type: 'error', text: e.message }); }
};

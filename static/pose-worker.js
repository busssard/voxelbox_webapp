// Finds the body in each camera picture and turns it into the averaged person. Runs beside the page, so that nothing else has to wait.
import { FILES } from './camera-files.js';
import { load, asUrl } from './camera-load.js';
import { makePose } from './pose.js';

let model, place, before = 0;

async function open() {
  const f = await load(FILES.body, share => postMessage({ type: 'progress', share }));
  const { PoseLandmarker } = await import(asUrl(f.code, 'text/javascript'));
  model = await PoseLandmarker.createFromOptions({ wasmLoaderPath: asUrl(f.wasmCode, 'text/javascript'), wasmBinaryPath: asUrl(f.wasm, 'application/wasm') },
    { baseOptions: { modelAssetBuffer: new Uint8Array(f.points), delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
  postMessage({ type: 'ready' });
}
function look({ picture, time, mirror }) {
  const t0 = performance.now(), { width, height } = picture, { landmarks: [spots], worldLandmarks: [points] } = model.detectForVideo(picture, time), t1 = performance.now();
  if (!spots) return { relief: null, ms: { model: t1 - t0 } };
  if (!place || time - before > 500) place = makePose(); // somebody new starts without the smoothing of the last one
  const relief = place(points, spots, { width, height, mirror, dt: Math.max(0.001, (time - before) / 1000) });
  before = time;
  return { relief, ms: { model: t1 - t0, build: performance.now() - t1 } };
}

onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'open') await open();
    else { const found = look(m); m.picture.close(); postMessage({ type: 'relief', ...found }); }
  } catch (e) { postMessage({ type: 'error', text: e.message }); }
};

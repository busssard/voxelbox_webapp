// Finds the face in each camera picture and turns it into a relief. Runs beside the page, so that nothing else has to wait.
import { FILES } from './camera-files.js';
import { load, asUrl } from './camera-load.js';
import { makeFace, faceSize } from './face.js';
import { G, exposure } from './relief.js';

const ROOM = G * 1.5, EDGE = (ROOM - G) / 2; // the person is searched in a larger square than the box shows
const canvas = new OffscreenCanvas(ROOM, ROOM), ctx = canvas.getContext('2d', { willReadFrequently: true });
const small = new OffscreenCanvas(32, 24).getContext('2d', { willReadFrequently: true }); // the whole picture, to see how dark the room is
const person = new Float32Array(G * G), pixels = new Uint8ClampedArray(G * G * 4);
let landmarks, segments, face, last = null, before = 0, count = 0, light = 1;

async function open() {
  const f = await load(FILES.face, share => postMessage({ type: 'progress', share }));
  const { FaceLandmarker, ImageSegmenter } = await import(asUrl(f.code, 'text/javascript'));
  const wasm = () => ({ // a new address each time, because a module runs only once per address and each model needs its own run
    wasmLoaderPath: asUrl(f.wasmCode, 'text/javascript'), wasmBinaryPath: asUrl(f.wasm, 'application/wasm') });
  const model = bytes => ({ modelAssetBuffer: new Uint8Array(bytes), delegate: 'CPU' }); // on the processor it is quick enough and leaves the graphics to the preview
  landmarks = await FaceLandmarker.createFromOptions(wasm(), { baseOptions: model(f.points), runningMode: 'VIDEO', numFaces: 3 });
  segments = await ImageSegmenter.createFromOptions(wasm(), { baseOptions: model(f.person), runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
  const net = FaceLandmarker.FACE_LANDMARKS_TESSELATION; // three lines in a row are a triangle
  face = makeFace(Array.from({ length: net.length / 3 }, (_, i) => [0, 1, 2].map(k => net[i * 3 + k].start)));
  postMessage({ type: 'ready' });
}

function look({ picture, time, mirror, size }) {
  const t0 = performance.now(), { width, height } = picture;
  const faces = landmarks.detectForVideo(picture, time).faceLandmarks.map(f => Float32Array.from(f.flatMap(p => [p.x * width, p.y * height, p.z * width])));
  const t1 = performance.now(), dt = Math.max(0.001, (time - before) / 1000);
  before = time;
  if (!faces.length) { last = null; count = 0; return { relief: null, ms: { model: t1 - t0 } }; }
  // the largest face, but no jumping between two that are about the same size
  const near = f => last && Math.hypot(f[3] - last[3], f[4] - last[4]) < faceSize(last) * 0.5 ? 1.3 : 1;
  last = faces.reduce((a, b) => (faceSize(b) * near(b) > faceSize(a) * near(a) ? b : a));
  const sq = face.place(last, { width, mirror, size, dt }), k = ROOM / G;
  ctx.clearRect(0, 0, ROOM, ROOM);
  ctx.drawImage(picture, sq.x - sq.side * (k - 1) / 2, sq.y - sq.side * (k - 1) / 2, sq.side * k, sq.side * k, 0, 0, ROOM, ROOM);
  pixels.set(ctx.getImageData(EDGE, EDGE, G, G).data);
  const t2 = performance.now();
  if (count % 10 === 0) {
    small.drawImage(picture, 0, 0, 32, 24);
    const now = exposure(small.getImageData(0, 0, 32, 24).data);
    light = count ? light + (now - light) * 0.3 : now;
  }
  if (count++ % 2 === 0) { // every second picture is enough for the hair
    segments.segmentForVideo(canvas, time, ({ confidenceMasks: [mask] }) => {
      const all = mask.getAsFloat32Array();
      for (let y = 0; y < G; y++) person.set(all.subarray((y + EDGE) * ROOM + EDGE, (y + EDGE) * ROOM + EDGE + G), y * G);
    });
  }
  const t3 = performance.now(), relief = face.build(pixels, person, light);
  return { relief, map: face.picture(), ms: { model: t1 - t0, cut: t2 - t1, person: t3 - t2, build: performance.now() - t3 } };
}

onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'open') await open();
    else { const found = look(m); m.picture.close(); postMessage({ type: 'relief', ...found }); }
  } catch (e) { postMessage({ type: 'error', text: e.message }); }
};

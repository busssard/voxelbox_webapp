// Reads a model file in its own worker, so a big scan does not interrupt what is being sent.
import { parseModel, voxelise } from './mesh.js';

async function decodeImage(bytes, type) {
  const bmp = await createImageBitmap(new Blob([bytes], { type }));
  const f = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * f)), h = Math.max(1, Math.round(bmp.height * f));
  const ctx = new OffscreenCanvas(w, h).getContext('2d');
  ctx.drawImage(bmp, 0, 0, w, h);
  return { w, h, data: ctx.getImageData(0, 0, w, h).data };
}
onmessage = async ({ data: { name, buf } }) => {
  try { postMessage({ name, vol: voxelise(await parseModel(name, buf, decodeImage)) }); }
  catch (e) { postMessage({ name, error: e.message }); }
};

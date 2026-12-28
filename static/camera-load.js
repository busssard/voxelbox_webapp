// Gets the files of a camera mode: from the browser's storage, from this page, or from the public page. Used in the workers.
import { FILES } from './camera-files.js';

const HOMES = [...new Set([new URL('camera/', import.meta.url).href, 'https://busssard.github.io/voxelbox_webapp/camera/'])];

export async function load(files, progress) {
  const total = files.reduce((s, f) => s + f.bytes, 0), store = await caches.open('voxelbox-camera').catch(() => null); // no storage in some private windows
  const known = new Set(Object.values(FILES).flat().map(f => address(f)));
  for (const old of await store?.keys() ?? []) if (!known.has(old.url)) store.delete(old); // files of earlier versions
  let done = 0;
  const out = {};
  for (const f of files) {
    const key = address(f);
    let bytes = await (await store?.match(key))?.arrayBuffer();
    if (!bytes) {
      bytes = await download(f, n => progress((done + n) / total));
      await store?.put(key, new Response(bytes)).catch(() => {}); // a full disk only costs time at the next start
    }
    done += f.bytes;
    out[f.as] = bytes;
  }
  return out;
}
const address = f => new URL('camera/' + f.sha256, import.meta.url).href;
async function download(f, progress) {
  for (const home of HOMES) {
    try {
      const r = await fetch(home + f.name);
      if (!r.ok) continue;
      const all = new Uint8Array(f.bytes);
      let n = 0;
      for (const reader = r.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        all.set(value, n); // a file that is too long throws
        progress(n += value.length);
      }
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
      if ([...hash].map(b => b.toString(16).padStart(2, '0')).join('') === f.sha256) return all.buffer;
    } catch { /* try the next place */ }
  }
  throw new Error('The files for the camera could not be loaded. Check your connection and try again');
}
export const asUrl = (bytes, type) => URL.createObjectURL(new Blob([bytes], { type }));

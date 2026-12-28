// node scripts/get-camera-files.mjs: downloads the models and runtimes of the camera into static/camera/ and checks them.
// Without them the local page takes them from the public page.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FILES, LICENCES } from '../static/camera-files.js';

const dir = new URL('../static/camera/', import.meta.url), good = (f, bytes) => createHash('sha256').update(bytes).digest('hex') === f.sha256;
mkdirSync(dir, { recursive: true });
for (const f of [...Object.values(FILES).flat(), ...LICENCES]) {
  const to = new URL(f.name, dir);
  if (existsSync(to) && good(f, readFileSync(to))) { console.log('have ', f.name); continue; }
  const r = await fetch(f.from);
  if (!r.ok) throw new Error(`${f.from}: ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (!good(f, bytes)) throw new Error(`${f.name} is not the file it should be, nothing was saved`);
  writeFileSync(to, bytes);
  console.log('saved', f.name, `${(bytes.length / 1e6).toFixed(1)} MB`);
}

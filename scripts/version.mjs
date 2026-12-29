// node scripts/version.mjs: writes static/version.json, a short checksum of every file of the page. The workflow does this before it publishes, see static/update.js.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../static/', import.meta.url);
const files = readdirSync(dir, { recursive: true }).map(name => name.replaceAll('\\', '/'))
  .filter(name => /\.(js|mjs|css|html|svg)$/.test(name) && !name.startsWith('camera/')).sort(); // the files of the camera have their version in the name
writeFileSync(new URL('version.json', dir), JSON.stringify(Object.fromEntries(files.map(name => [name, createHash('sha256').update(readFileSync(new URL(name, dir))).digest('hex').slice(0, 12)]))));
console.log(files.length, 'files');

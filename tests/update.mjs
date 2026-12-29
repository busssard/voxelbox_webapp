// node tests/update.mjs. The page finds a new version of itself (static/update.js): what it loads again, when it starts once more, and when not.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { update } from '../static/update.js';

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const sum = bytes => createHash('sha256').update(Buffer.from(bytes)).digest('hex').slice(0, 12), bytes = text => new TextEncoder().encode(text);
const listOf = files => Object.fromEntries(Object.entries(files).map(([name, text]) => [name, sum(bytes(text))]));

async function visit(site, saved, { known, list = listOf(site) } = {}) { // site: what the server has. saved: what the browser remembers
  const asked = [], seen = { saved, again: 0, asked };
  const get = async (name, cache) => {
    if (name.startsWith('version.json?')) return bytes(JSON.stringify(list));
    asked.push(name + ' ' + cache);
    if (site[name] === undefined) throw new Error(name);
    return bytes(site[name]);
  };
  await update({ get, sum: async b => sum(b), known, again: () => seen.again++, store: { get: () => seen.saved, set: files => { seen.saved = files; } } });
  return seen;
}
const one = { 'app.js': 'one', 'app.css': 'one', 'index.html': 'one' }, two = { ...one, 'app.js': 'two', 'new.js': 'two' };

const first = await visit(one, null);
check('the first visit only remembers', !first.asked.length && !first.again && first.saved['app.js'] === listOf(one)['app.js']);
const same = await visit(one, first.saved);
check('nothing new, nothing loaded', !same.asked.length && !same.again);
const next = await visit(two, first.saved);
check('after a publish only what changed is loaded again, past the memory of the browser, then it starts once more', next.asked.sort().join() === 'app.js reload,new.js reload' && next.again === 1, next.asked.join(', '));
const calm = await visit(two, next.saved);
check('and only once', !calm.asked.length && !calm.again);
const guest = await visit(one, null, { known: true });
check('somebody who was here before there was a version gets everything new', guest.asked.length === 3 && guest.again === 1);
const late = await visit({ ...two, 'app.js': 'one' }, first.saved, { list: listOf(two) });
check('a file the server still has in the old version: no new start with a mix', !late.again && late.saved['app.js'] === listOf(one)['app.js'] && late.saved['new.js'] === listOf(two)['new.js']);
const later = await visit(two, late.saved);
check('the next visit catches up', later.asked.join() === 'app.js reload' && later.again === 1);
let quiet = false;
await update({ get: async () => { throw new Error('offline'); }, sum, store: { get: () => null, set() {} }, again: () => { quiet = 'started again'; } }).catch(() => { quiet = true; });
check('offline it does nothing', quiet === true);

execFileSync(process.execPath, [new URL('../scripts/version.mjs', import.meta.url).pathname]);
const file = new URL('../static/version.json', import.meta.url), list = JSON.parse(readFileSync(file, 'utf8'));
rmSync(file);
check('the list has the files of the page with their checksums', list['app.js'] === sum(readFileSync(new URL('../static/app.js', import.meta.url))) && ['index.html', 'phone.css', 'skins/win98.css', 'update.js'].every(name => list[name]) && !Object.keys(list).some(name => name.startsWith('camera/') || name === 'version.json'), `${Object.keys(list).length} files`);

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

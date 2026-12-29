// node tests/skins.mjs. Every skin has its files, nothing is loaded from other sites, the address wins over the remembered choice, and the main colours can be read.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../static'), read = f => readFileSync(`${dir}/${f}`, 'utf8');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

// starts skins.js as the head of a page would
function start(search, kept) {
  const written = [], options = [], root = { dataset: {} };
  const page = { document: { documentElement: root, write: t => written.push(t), querySelector: () => null }, location: { search, href: 'http://127.0.0.1/' + search }, URL, URLSearchParams,
    localStorage: { getItem: () => { if (kept === undefined) throw new Error('blocked'); return kept; } }, Option: class { constructor(name, value) { Object.assign(this, { name, value }); } } };
  page.window = page;
  vm.runInNewContext(read('skins.js'), page);
  page.skins.start({ append: (...o) => options.push(...o) }, null);
  return { skin: root.dataset.skin, written: written.join(), options };
}
const skins = start('').options.map(o => o.value);
check('skins', skins.length >= 5 && skins[0] === 'eighties', skins.join(', '));
check('without a choice it is the eighties, and no extra file', start('', null).skin === 'eighties' && !start('', null).written);
check('a choice is remembered', start('', 'win98').skin === 'win98');
check('the address wins', start('?skin=matrix', 'win98').skin === 'matrix' && start('?skin=matrix', 'win98').written.includes('skins/matrix.css'));
check('an unknown name is ignored', start('?skin=<b>', 'constructor').skin === 'eighties');
check('it works while the browser keeps nothing', start('').skin === 'eighties');

const light = hex => { const [r, g, b] = (hex.length === 4 ? [...hex.slice(1)].map(c => c + c) : hex.slice(1).match(/../g)).map(h => parseInt(h, 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
const base = Object.fromEntries([...read('app.css').matchAll(/(--[\w-]+): (#[0-9a-f]{3,6})\b/g)].map(m => m.slice(1)).reverse()); // the first one counts
for (const id of skins) {
  const own = id === 'eighties' ? '' : existsSync(`${dir}/skins/${id}.css`) ? read(`skins/${id}.css`) : null;
  check(id + ' has its styles', own !== null && (id === 'eighties' || own.includes(`:root[data-skin=${id}]`)));
  const world = await import(`${dir}/${existsSync(`${dir}/skins/${id}.js`) ? `skins/${id}` : 'landscape'}.js`);
  check(id + ' has a world', typeof world.createWorld === 'function' && ['strand', 'rod', 'truss'].every(k => world.LINES[k]?.length === 4));
  const v = { ...base, ...Object.fromEntries([...(own ?? '').matchAll(/(--[\w-]+): (#[0-9a-f]{3,6})\b/g)].map(m => m.slice(1)).reverse()) };
  const pairs = [['--text', '--panel'], ['--soft', '--panel'], ['--text', '--box'], ['--text', '--field'], ['--stop', '--panel'], ['--truss', '--panel']].map(([a, b]) => [a, b, contrast(v[a], v[b])]).sort((a, b) => a[2] - b[2]);
  check(id + ' can be read', pairs[0][2] >= 4.5, `lowest contrast ${pairs[0][2].toFixed(1)} (${pairs[0][0]} on ${pairs[0][1]})`);
}
// the Mainframe skin has papers of its own, and its function keys must leave the important ones to the browser
const terminal = read('skins/mainframe.css'), colour = name => terminal.match(new RegExp(`--${name}: (#[0-9a-f]{3,6})`))[1];
const printed = [['inked', 'card'], ['inked', 'paper'], ['inked', 'stripe'], ['blue', 'hall'], ['green', 'hall'], ['rose', 'hall'], ['red', 'hall'], ['hall', 'turquoise']].map(([a, b]) => [a, b, contrast(colour(a), colour(b))]).sort((a, b) => a[2] - b[2]);
check('mainframe: cards, paper and every colour of the terminal can be read', printed[0][2] >= 4.5, `lowest contrast ${printed[0][2].toFixed(1)} (${printed[0][0]} on ${printed[0][1]})`);
const keys = [...read('skins/mainframe.js').matchAll(/\b(F\d+): \[/g)].map(m => m[1]);
check('mainframe: function keys, but none that a browser needs', keys.length >= 4 && !keys.some(k => ['F1', 'F3', 'F5', 'F6', 'F11', 'F12'].includes(k)), keys.join(', '));
for (const f of readdirSync(dir + '/skins').filter(f => f.endsWith('.css'))) {
  const files = [...read('skins/' + f).matchAll(/url\((\.\.\/[^)]+)\)/g)].map(m => m[1]);
  check(`skins/${f} finds its ${files.length} files`, files.every(u => existsSync(`${dir}/skins/${u}`)), files.join(', '));
}
for (const f of readdirSync(dir + '/skins')) check(`skins/${f} loads nothing from other sites`, !/(url\(["']?|import\(["']|from ["'])(https?:)?\/\//.test(read('skins/' + f)));
process.exit(failed ? 1 : 0);

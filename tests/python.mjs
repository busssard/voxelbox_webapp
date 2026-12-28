// node tests/python.mjs. Runs every Python example in the browser's Python and as a saved file in normal Python, and compares.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url)) + '/../static';
const { compilePython, asFile } = await import(dir + '/python.js'), { EXAMPLES } = await import(dir + '/examples.js');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

const TIMES = [0, 0.7, 3.3];
const pace = picture => Math.min(...Array.from({ length: 12 }, (_, i) => { const t0 = process.cpuUsage(); picture(i / 10); const { user, system } = process.cpuUsage(t0); return (user + system) / 1000; }));
for (const { id, code } of EXAMPLES.flatMap(({ id, code, answer }) => [{ id, code }, { id: id + ', answer', code: answer }])) {
  const nothing = pace(await compilePython('def voxel(x, y, z, t):\n    pass\n')); // to compare with, because computers differ
  const picture = await compilePython(code), mine = TIMES.map(t => picture(t)), ms = pace(picture);
  const lit = mine.map(f => { let n = 0; for (let i = 0; i < 24000; i += 3) n += f[i] || f[i + 1] || f[i + 2] ? 1 : 0; return n; });
  let same = 'random, not compared';
  if (!/random|randint/.test(code)) {
    const run = spawnSync('python3', ['-c', asFile(code).replace(/if __name__[\s\S]*$/, '') + `
import sys
for t in ${JSON.stringify(TIMES)}:
    out = bytearray()
    for z in range(20):
        for y in range(20):
            for x in range(20):
                out += bytes(max(0, min(255, int(v))) for v in voxel(x, y, z, t) or (0, 0, 0))
    sys.stdout.buffer.write(out)
`], { maxBuffer: 1e7 });
    let off = run.stdout.length === 72000 ? 0 : 72000;
    mine.forEach((f, n) => f.forEach((v, i) => { off += Math.abs(v - run.stdout[n * 24000 + i]) > 1; }));
    same = off;
  }
  check('example ' + id, lit.some(n => n) && ms < 14 * nothing && (same === 0 || typeof same === 'string'), `${lit.join(', ')} lamps, ${ms.toFixed(1)} ms per picture (${(ms / nothing).toFixed(1)} times an empty one), values that differ from normal Python: ${same}`);
}

const fails = async (name, code, line, words) => {
  let e = {}; try { await compilePython(code); } catch (x) { e = x; }
  check('error: ' + name, (e.line ?? 0) === line && words.test(e.message), e.message);
};
const V = 'def voxel(x, y, z, t):\n';
await fails('typing mistake', V + '    if x == 1:\n        retrun 1, 2, 3\n', 3, /mean "return"/);
await fails('something odd', V + '    return 007, 0, 0\n', 2, /cannot read/);
await fails('nearly a name', V + '    return distence(x, y, z, 1, 1, 1), 0, 0\n', 2, /mean "distance"/);
await fails('nearly an own name', V + '    colour = 3\n    return color, 0, 0\n', 3, /mean "colour"/);
await fails('missing colon', V + '    if x == 1\n        return 1, 2, 3\n', 2, /"if".*colon/);
await fails('one equals sign', V + '    if x = 1:\n        return 1, 2, 3\n', 2, /==/);
await fails('open bracket', V + '    a = (1 + 2\n    return 1, 2, 3\n', 3, /above opens a bracket/);
await fails('open quote', V + '    a = "abc\n    return 1, 2, 3\n', 2, /second quote/);
await fails('nothing inside', V + '    if x == 1:\n    return 1, 2, 3\n', 3, /further in/);
await fails('curly quotes', V + '    print(“hi”)\n', 2, /curly/);
await fails('small true', V + '    if true:\n        return 1, 2, 3\n', 2, /True/);
await fails('missing times', V + '    return 5(x), 0, 0\n', 2, /\* missing/);
await fails('outside variable', 'n = 0\n' + V + '    n = n + 1\n    return 1, 2, 3\n', 3, /global/);
await fails('unknown module', 'import numpy\n' + V + '    return 1, 2, 3\n', 1, /"numpy"/);
await fails('input', 'a = input("x")\n' + V + '    return 1, 2, 3\n', 1, /input\(\)/);
await fails('text plus number', V + '    a = "3" + 1\n    return 1, 2, 3\n', 2, /Text and numbers/);
await fails('three brackets names', 'def voxel(x, y, z):\n    return 1, 2, 3\n', 0, /exactly like this/);
await fails('no end', V + '    return voxel(x, y, z, t)\n', 2, /without an end/);
await fails('JavaScript', 'function voxel(x, y, z, t) {\n  return [1, 0, 0];\n}\n', 1, /JavaScript/);
await fails('unknown name', V + '    return red, 0, 0\n', 2, /"red"/);
await fails('spaces', V + '    a = 1\n      b = 2\n', 3, /spaces/);
await fails('divided by zero', V + '    return 255 / x, 0, 0\n', 2, /divided/);
await fails('inside a helper', V + '    return rainbow("a")\n', 2, /.+/);
await fails('one number only', V + '    return 255\n', 0, /three numbers/);
await fails('no voxel', 'a = 1\n', 0, /def voxel/);
const good = await compilePython(V + '    return x, 7, 8\n');
await fails('after a good one', V + '    return red\n', 2, /"red"/);
check('the last good program keeps running', String(good(1).slice(3, 6)) === '1,7,8', good(1).slice(3, 6));
const { error } = console; console.error = () => {}; // MicroPython complains there about the limit
await fails('a list without end', 'a = []\nwhile True:\n    a.append([0] * 1000)\n' + V + '    return 1, 2, 3\n', 3, /memory/);
console.error = error;
check('and Python goes on after that', (await compilePython(V + '    return 4, 5, 6\n'))(0)[0] === 4);
const odd = (await compilePython(V + '    return 300, -5, 1.9\n'))(0);
check('odd colours are tamed', String(odd.slice(0, 3)) === '255,0,1', odd.slice(0, 3));
const said = []; await compilePython('print("hello")\n' + EXAMPLES[0].code, t => said.push(t)); check('print works', said.join('') === 'hello', said);

// the learning page: every example with its code, answer, link and picture, and only messages that the app really shows
const read = name => readFileSync(dir + '/' + name, 'utf8'), page = read('learn.html');
for (const { id } of EXAMPLES) check('learning page: ' + id, ['id="', 'data-code="', 'data-answer="'].every(a => page.includes(a + id + '"')) && page.includes(`"./?example=${id}"`) && page.includes(`src="learn/${id}.jpg"`) && existsSync(`${dir}/learn/${id}.jpg`));
for (const [, kind, id] of page.matchAll(/data-(code|answer)="(\w+)"/g)) if (!EXAMPLES.some(e => e.id === id && e[kind])) check(`learning page: unknown ${kind} ${id}`, false);
const app = read('python.js') + read('app.js');
for (const [, text] of page.matchAll(/<dt>(.*?)<\/dt>/g)) check('learning page: message "' + text + '"', text.split(/^This line|"\w+"|\b150\b/).every(part => app.includes(part.trim())));
check('learning page: no broken links inside', [...page.matchAll(/href="#(\w+)"/g)].every(m => page.includes(`<section id="${m[1]}"`)));

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

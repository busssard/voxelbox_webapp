// node tests/python.mjs. Runs every Python example in the browser's Python and as a saved file in normal Python, and compares.
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url)) + '/../static';
const { compilePython, asFile } = await import(dir + '/python.js'), { EXAMPLES } = await import(dir + '/examples.js');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

const TIMES = [0, 0.7, 3.3];
for (const { id, code } of EXAMPLES) {
  const picture = await compilePython(code), mine = TIMES.map(t => Uint8Array.from(picture(t))), a = [];
  for (let i = 0; i < 12; i++) { const t0 = performance.now(); picture(i / 10); a.push(performance.now() - t0); }
  const lit = mine.map(f => { let n = 0; for (let i = 0; i < 24000; i += 3) n += f[i] || f[i + 1] || f[i + 2] ? 1 : 0; return n; }), ms = Math.min(...a);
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
  check('example ' + id, lit.some(n => n) && ms < 100 && (same === 0 || typeof same === 'string'), `${lit.join(', ')} lamps, ${ms.toFixed(1)} ms per picture, values that differ from normal Python: ${same}`);
}

const fails = async (name, code, line, words) => {
  let e = {}; try { await compilePython(code); } catch (x) { e = x; }
  check('error: ' + name, (e.line ?? 0) === line && words.test(e.message), e.message);
};
const V = 'def voxel(x, y, z, t):\n';
await fails('typing mistake', V + '    if x == 1:\n        retrun 1, 2, 3\n', 3, /cannot read/);
await fails('missing colon', V + '    if x == 1\n        return 1, 2, 3\n', 2, /colon/);
await fails('unknown name', V + '    return red, 0, 0\n', 2, /"red"/);
await fails('spaces', V + '    a = 1\n      b = 2\n', 3, /spaces/);
await fails('divided by zero', V + '    return 255 / x, 0, 0\n', 2, /divided/);
await fails('inside a helper', V + '    return rainbow("a")\n', 2, /.+/);
await fails('one number only', V + '    return 255\n', 0, /three numbers/);
await fails('no voxel', 'a = 1\n', 0, /def voxel/);
const odd = (await compilePython(V + '    return 300, -5, 1.9\n'))(0);
check('odd colours are tamed', String(odd.slice(0, 3)) === '255,0,1', odd.slice(0, 3));
const said = []; await compilePython('print("hello")\n' + EXAMPLES[0].code, t => said.push(t)); check('print works', said.join('') === 'hello', said);

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

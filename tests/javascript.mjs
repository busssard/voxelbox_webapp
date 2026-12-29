// node tests/javascript.mjs. The code window for JavaScript: every example runs in the engine and shows the same as its Python twin, and mistakes are explained in plain words with their line.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url)) + '/../static';
const inbox = [];
globalThis.onmessage = null;
globalThis.postMessage = m => inbox.push(m);
await import(dir + '/engine.js');
const { JS_EXAMPLES, explain } = await import(dir + '/javascript.js'), { EXAMPLES } = await import(dir + '/examples.js'), { PATTERNS } = await import(dir + '/patterns.js');
const { compilePython } = await import(dir + '/python.js'), { near } = await import(dir + '/slips.js');
const tell = m => globalThis.onmessage({ data: m });
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };

function hsv(h, s, v) { // as in engine.js
  h = (((h % 1) + 1) % 1) * 6;
  v = Math.min(1, Math.max(0, v));
  const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), u = v * (1 - s * (1 - f));
  return [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][i % 6];
}
const make = code => new Function('hsv', 'dist', 'colour', 'say', 'options', code + '\n;return { voxel, frame: typeof frame === "function" ? frame : null, key: typeof key === "function" ? key : null, release: typeof release === "function" ? release : null, touch: typeof touch === "function" ? touch : null };')(hsv, (x, y, z, a, b, c) => Math.hypot(x - a, y - b, z - c), [1, 0, 0], () => {}, {});
function picture(p, t, dt = 1 / 30) {
  const out = new Float32Array(24000);
  p.frame?.(t, dt);
  for (let i = 0; i < 8000; i++) { const c = p.voxel(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400), t); if (c) out.set(c.map(v => Math.min(1, Math.max(0, v))), i * 3); }
  return out;
}

// the examples
check('every example has its own id and name', new Set([...JS_EXAMPLES, ...EXAMPLES].map(e => e.id)).size === JS_EXAMPLES.length + EXAMPLES.length && new Set(JS_EXAMPLES.map(e => e.name)).size === JS_EXAMPLES.length);
check('every Python example has a twin', EXAMPLES.every(e => JS_EXAMPLES.some(j => j.id === 'js-' + e.id && j.name === e.name)), EXAMPLES.map(e => e.id).join(', '));
check('the tile starts with one of them', JS_EXAMPLES.some(e => e.code === PATTERNS.find(p => p.id === 'own').code));
for (const { id, code } of JS_EXAMPLES) {
  inbox.length = 0;
  tell({ type: 'code', code, restart: true });
  const wrong = inbox.find(m => m.type === 'codeError'), mine = make(code), twin = EXAMPLES.find(e => 'js-' + e.id === id);
  let off = 0, info = 'no twin';
  if (twin && !/random/.test(code)) { // colours may differ a little: 255 steps there, whatever one writes here
    const py = await compilePython(twin.code);
    for (const t of [0, 0.7, 3.3]) { const a = picture(mine, t), b = py(t); for (let i = 0; i < 24000; i++) if (Math.abs(a[i] - b[i] / 255) > 0.04) off++; }
    info = `${off} of 72000 lights differ from Python`;
  }
  check('example ' + id, !wrong && off === 0 && (id === 'js-touch' || picture(mine, 1).some(v => v > 0)), wrong?.text ?? info);
}
{
  const steer = make(JS_EXAMPLES.find(e => e.id === 'js-steer').code), middle = light => { let s = 0, n = 0; for (let i = 0; i < 8000; i++) if (light[i * 3] + light[i * 3 + 1] + light[i * 3 + 2] > 0) { s += i % 20; n++; } return s / n; };
  const before = middle(picture(steer, 0));
  steer.key('right'); for (let i = 0; i < 10; i++) steer.frame(0, 1 / 30); steer.release('right');
  const there = middle(picture(steer, 0));
  check('the ball can be steered', there > before + 3 && Math.abs(middle(picture(steer, 0)) - there) < 0.01, `from ${before.toFixed(1)} to ${there.toFixed(1)}`);
  const box = make(JS_EXAMPLES.find(e => e.id === 'js-touch').code), lit = () => picture(box, 0).filter(v => v > 0.3).length, dark = lit();
  box.touch({ from: [9, 9, 0], to: [9, 9, 19], on: true });
  for (let i = 0; i < 15; i++) box.frame(0, 1 / 30);
  check('touching the box makes light', lit() > dark + 50, `${dark} and then ${lit()} lights`);
}

// where a mistake is, and what the page says. The engine tells the line of everything that goes wrong while the code runs
const run = code => { inbox.length = 0; tell({ type: 'code', code, restart: true }); return inbox.find(m => m.type === 'codeError'); };
const V = 'function voxel(x, y, z, t) {\n';
const says = (name, code, line, words) => { const m = run(code), text = m && explain(m.text, code, m.line); check('mistake: ' + name, m?.line === line && words.test(text), m ? `line ${m.line}: ${text}` : 'nothing was wrong'); };
says('a name that does not exist', V + '  return [red, 0, 0];\n}', 2, /nothing called "red" yet/);
says('nearly an own name', V + '  const colours = 1;\n  return [colurs, 0, 0];\n}', 3, /mean "colours"/);
says('nearly a helper', V + '  return hvs(x, 1, 1);\n}', 2, /mean "hsv"/);
says('a name from Python', V + '\n  return rainbow(x);\n}', 3, /called hsv/);
says('sin without Math', V + '  return [sin(x), 0, 0];\n}', 2, /Math\.sin/);
says('a const that changes', 'const n = 0;\n' + V + '  n = 1;\n  return [1, 1, 1];\n}', 3, /let/);
says('something empty', V + '  const a = [];\n  return [a[1].b, 0, 0];\n}', 3, /so it has no "b"/);
says('a missing times', V + '  return [5(x), 0, 0];\n}', 2, /\* missing/);
says('used too early', V + '  const a = b;\n  const b = 1;\n  return [a, b, 0];\n}', 2, /"b" is used before/);
says('no end', V + '  return voxel(x, y, z, t);\n}', 2, /without an end/);
says('inside frame', 'function frame(t) {\n  lit.clear();\n}\n' + V + '}', 2, /nothing called "lit" yet/);
says('one number only', V + '  return 1;\n}', 0, /three numbers in square brackets/);
says('no voxel', 'const a = 1;', 0, /needs a function called voxel/);
says('Python', 'def voxel(x, y, z, t):\n    return 1, 0, 0\n', 0, /looks like Python/);
check('code that cannot be read says so', [V + '  if (x === 1 {\n}\n}', V + '  return [1, 0, 0;\n}', V].every(code => { const m = run(code); return m.unread && !m.line; }), 'the page finds the line itself, with lineOfMistake()');
{
  const code = V + '  if (t > 0.05) return [x.a.b, 0, 0];\n  return [1, 0, 0];\n}';
  inbox.length = 0; tell({ type: 'code', code, restart: true });
  while (!inbox.some(m => m.type === 'codeError')) await new Promise(done => setTimeout(done, 10));
  check('a mistake that comes later has its line too', inbox.find(m => m.type === 'codeError').line === 2);
}

// the same mistakes as the browsers say them
const LINE = 'let a = 1;\n';
for (const [message, code, line, words] of [
  ['Uncaught SyntaxError: Unexpected token \'}\'', LINE + 'if (a {', 2, /missing or too much/], ['Uncaught SyntaxError: Unexpected end of input', LINE, 1, /never closed/], ['SyntaxError: missing } after function body', LINE, 1, /never closed/],
  ['Uncaught SyntaxError: missing ) after argument list', LINE, 1, /round bracket/], ['Uncaught SyntaxError: Invalid or unexpected token', 'let a = “hi”;', 1, /curly/], ['Uncaught SyntaxError: Invalid or unexpected token', 'let a = "hi;', 1, /second quote/],
  ['SyntaxError: "" string literal contains an unescaped line break', 'let a = "hi;', 1, /second quote/], ['Uncaught SyntaxError: Unexpected identifier \'and\'', 'if (a and b) {', 1, /&& for and/], ['Uncaught SyntaxError: Invalid left-hand side in assignment', LINE, 1, /===/],
  ['Uncaught SyntaxError: Identifier \'a\' has already been declared', LINE, 1, /"a" is made twice/], ['SyntaxError: redeclaration of let a', LINE, 1, /"a" is made twice/], ['invalid assignment to const \'a\'', LINE, 1, /let/], ['can\'t access property "b", a is undefined', LINE, 1, /no "b"/],
  ['Can\'t find variable: red', LINE, 1, /"red" yet/], ['undefined is not an object (evaluating \'a.b\')', LINE, 1, /no "b"/], ['too much recursion', LINE, 1, /without an end/], ['something new', LINE, 1, /^something new$/],
]) { const text = explain(message, code, line); check('in plain words: ' + message, words.test(text), text); }

inbox.length = 0; tell({ type: 'code', code: 'console.log("hello", [1, 2]);\n' + JS_EXAMPLES[0].code, restart: true });
check('console.log shows up on the page', inbox.some(m => m.type === 'print' && m.text === 'hello [1,2]'));
check('one slip apart', near('retrun', 'return') && near('colr', 'color') && !near('sin', 'sin') && !near('red', 'blue'));

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

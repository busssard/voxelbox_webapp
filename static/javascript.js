// The code window for JavaScript: examples from easy to hard, and mistakes in plain words. The Python examples are in examples.js, the ones with the same name show the same picture.
import { near } from './slips.js';

export const JS_EXAMPLES = [
  { id: 'js-lamp', name: 'One lamp', code: `// One lamp. x to the right, y down, z to the back, each from 0 to 19
function voxel(x, y, z, t) {
  if (x === 10 && y === 10 && z === 0) return [1, 0, 0]; // red, green, blue, each from 0 to 1
}
` },
  { id: 'js-floor', name: 'A floor', code: `// A floor. y is 19 at the very bottom
function voxel(x, y, z, t) {
  if (y === 19) return [0, 0.31, 1];
}
` },
  { id: 'js-colours', name: 'All the colours', code: `// All the colours. Right: more red, down: more green, back: more blue
function voxel(x, y, z, t) {
  return [x / 19, y / 19, z / 19];
}
` },
  { id: 'js-wall', name: 'A wall that moves', code: `// A wall that moves. t is the time in seconds
function voxel(x, y, z, t) {
  const wall = Math.floor(t * 5) % 20;
  if (x === wall) return [1, 0.63, 0];
}
` },
  { id: 'js-ball', name: 'A ball', code: `// A ball: all lamps closer than 7 to the middle
function voxel(x, y, z, t) {
  const d = dist(x, y, z, 9.5, 9.5, 9.5);
  if (d < 7) return [1, 0.16, 0.47];
}
` },
  { id: 'js-breathe', name: 'A ball that breathes', code: `// A ball that breathes. Math.sin() swings, so the size swings too
function voxel(x, y, z, t) {
  const size = 6 + 3 * Math.sin(t * 2);
  const d = dist(x, y, z, 9.5, 9.5, 9.5);
  if (d < size) return hsv(d / 12 + t / 10, 1, 1); // a colour of the rainbow
}
` },
  { id: 'js-helix', name: 'A rainbow that turns', code: `// Write your own. Useful: hsv(h, s, v), dist(x, y, z, a, b, c), colour, Math.
function voxel(x, y, z, t) {
  const a = Math.atan2(z - 9.5, x - 9.5) + y * 0.3 + t * 2;
  const d = Math.hypot(x - 9.5, z - 9.5);
  if (d > 9.6) return;
  return hsv(y / 20 + t / 10, 1, Math.cos(a * 2) * 3 - 1.4);
}` },
  { id: 'js-sea', name: 'The sea', code: `// The sea: two waves on top of each other
function voxel(x, y, z, t) {
  let height = 9 + 3 * Math.sin(x * 0.5 + t * 2);
  height += 2 * Math.cos(z * 0.5 + t);
  if (Math.abs(y - height) < 1) return [0.47, 0.86, 1];
  if (y > height) return [0, 0.16, 0.51];
}
` },
  { id: 'js-spiral', name: 'A double spiral', code: `// A double spiral: two balls per level, opposite each other
function voxel(x, y, z, t) {
  const angle = y * 0.4 + t * 2;
  const a = 6 * Math.cos(angle), b = 6 * Math.sin(angle);
  if (dist(x, y, z, 9.5 + a, y, 9.5 + b) < 2.2) return [1, 0.35, 0];
  if (dist(x, y, z, 9.5 - a, y, 9.5 - b) < 2.2) return [0, 0.51, 1];
}
` },
  { id: 'js-snow', name: 'Snow', code: `// Snow: 80 flakes, each with a place and a speed
const flakes = [];
for (let i = 0; i < 80; i++) {
  flakes.push({ x: any(20), y: any(20), z: any(20), speed: 2 + Math.random() * 4 });
}
function any(n) { return Math.floor(Math.random() * n); }

const lit = new Set();

// frame() runs once before each picture
function frame(t) {
  lit.clear();
  for (const f of flakes) lit.add(f.x + ',' + Math.floor(f.y + f.speed * t) % 20 + ',' + f.z);
}
function voxel(x, y, z, t) {
  if (lit.has(x + ',' + y + ',' + z)) return [0.86, 0.92, 1];
  if (y === 19) return [0.24, 0.31, 0.47];
}
` },
  { id: 'js-steer', name: 'A ball to steer', code: `// A ball to steer. key() hears the arrow keys and the keys below the picture
let ball = { x: 9.5, y: 9.5 };
let held = {};

function key(name) { held[name] = true; }
function release(name) { held[name] = false; }

// dt is the time since the last picture
function frame(t, dt) {
  const step = 12 * dt;
  if (held.left) ball.x -= step;
  if (held.right) ball.x += step;
  if (held.up) ball.y -= step;
  if (held.down) ball.y += step;
  ball.x = Math.min(16, Math.max(3, ball.x)); // it stays in the box
  ball.y = Math.min(16, Math.max(3, ball.y));
}
function voxel(x, y, z, t) {
  const d = dist(x, y, z, ball.x, ball.y, 9.5);
  if (d < 3.5) return hsv(t / 8, 0.8, 1 - d / 6);
}
` },
  { id: 'js-touch', name: 'Touch the box', code: `// Touch the box, and a ball of light grows where your finger points
let rings = [];

// from and to: where the line from your eye goes into the box and out of it
function touch({ from, to, on }) {
  if (!on) return;
  const place = from.map((v, i) => (v + to[i]) / 2);
  rings.push({ place, age: 0 });
  if (rings.length > 6) rings.shift();
}
function frame(t, dt) {
  for (const r of rings) r.age += dt;
  rings = rings.filter(r => r.age < 3);
}
function voxel(x, y, z, t) {
  for (const r of rings) {
    const d = dist(x, y, z, ...r.place);
    const light = 1 - Math.abs(d - r.age * 5);
    if (light > 0) return hsv(r.age / 4, 0.9, light * (1 - r.age / 3));
  }
  if (y === 19) return [0.1, 0.1, 0.25];
}
` },
];

const MATH = 'sin cos tan sqrt abs floor round min max random hypot atan2 pow PI'.split(' ');
const OTHER = { distance: 'dist', rainbow: 'hsv', print: 'console.log', True: 'true', False: 'false', None: 'null', int: 'Math.floor', randint: 'Math.floor(Math.random() * 20)', len: '.length' }; // what the same thing is called in Python
const COMMON = 'return if else for while function const let voxel frame hsv dist colour options say key release touch true false null console letters digits'.split(' ');
const NOT_CODE = /\/\/.*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;

export function explain(message, code = '', line = 0) { // what a browser says about a mistake, in plain words. Chrome, Firefox and Safari use different ones
  const what = message.replace(/^Uncaught /, '').replace(/^\w*Error: /, ''), here = (code.split('\n')[line - 1] ?? '').replace(NOT_CODE, ''), found = (...rules) => rules.map(r => r.exec(what)).find(Boolean)?.slice(1).find(Boolean);
  if (/^\s*def \w+\(/m.test(code)) return 'This looks like Python. This window reads JavaScript, the tile "Python" reads Python.';
  if (/[“”„‘’‚]/.test(here)) return 'This line has curly quotes. JavaScript needs straight ones: "';
  const name = found(/^(\S+) is not defined/, /^Can't find variable: (\S+)/);
  if (name) {
    if (MATH.includes(name)) return `In JavaScript it is called Math.${name}`;
    if (OTHER[name]) return `In JavaScript it is called ${OTHER[name]}`;
    const plain = code.replace(NOT_CODE, ''), own = [/\b(?:const|let|var|function)\s+([A-Za-z_]\w*)/g, /[({,]\s*([A-Za-z_]\w*)/g].flatMap(r => [...plain.matchAll(r)].map(m => m[1]));
    const letters = w => [...w].sort().join(''), meant = [...own, ...COMMON.filter(w => w.length > 3 || letters(w) === letters(name))].find(w => near(name, w)); // three letters are like many others
    return meant ? `There is nothing called "${name}". Did you mean "${meant}"?` : `There is nothing called "${name}" yet. Check the spelling, or make it first: let ${name} = 0;`;
  }
  const empty = found(/^Cannot read propert.*\(reading '(.+?)'\)/, /access property "(.+?)"/, /evaluating '.*?([\w$]+)'\)$/);
  if (empty) return `Something in this line is still empty (undefined), so it has no "${empty}".`;
  const twice = found(/^Identifier '(.+?)' has already been declared/, /^redeclaration of \w+ (\S+)/, /declare a \w+ variable twice: '(.+?)'/);
  if (twice) return `The name "${twice}" is made twice. Leave out const or let the second time.`;
  const early = found(/^Cannot access '(.+?)' before/, /lexical declaration '(.+?)' before/);
  if (early) return `"${early}" is used before the line that makes it.`;
  if (/constant variable|assignment to const|readonly property/.test(what)) return 'A const keeps its value. Use let for something that changes.';
  const no = found(/^(.+?) is not a function/);
  if (no) return `"${no}" is not a function, so it cannot have round brackets after it. Is a * missing, or is the name wrong?`;
  if (/call stack|too much recursion/.test(what)) return 'A function calls itself without an end.';
  if (/^voxel\(\) has to|^The code needs/.test(what)) return what;
  const word = /\b(elif|and|or|not|def)\b/.exec(here)?.[1];
  if (word) return `JavaScript has no "${word}". It writes ${{ elif: 'else if', and: '&& for and', or: '|| for or', not: '! for not', def: 'function' }[word]}.`;
  if (/end of (input|script)|missing \} /.test(what)) return 'A bracket { ( or [ is opened and never closed.';
  if (/missing \) /.test(what)) return 'A round bracket ) is missing, or a comma.';
  if (/Invalid or unexpected token|unterminated|escape/i.test(what)) return 'Something here cannot be read, often a text without its second quote.';
  if (/left-hand side/.test(what)) return 'To ask whether two things are equal, use three signs: ===';
  if (/^(unexpected|expected|missing)/i.test(what)) return 'Something is missing or too much, here or one line above: a bracket, a comma, or a sign like + or *.';
  return what;
}

// The line of a mistake that keeps the code from starting. Only an error of a whole script tells it, so the code is read as one in a worker. It never runs, it stops at the first word.
export function lineOfMistake(code) {
  return new Promise(done => {
    const url = URL.createObjectURL(new Blob(['throw 0;' + code], { type: 'text/javascript' })), worker = new Worker(url), last = code.trimEnd().split('\n').length;
    const end = line => { clearTimeout(late); worker.terminate(); URL.revokeObjectURL(url); done(line); }, late = setTimeout(end, 2000, 0);
    worker.onerror = e => { e.preventDefault(); end(/SyntaxError/.test(e.message) ? Math.min(e.lineno, last) : 0); };
  });
}

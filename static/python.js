// Python in the browser: MicroPython runs the code of the code window, 8000 lamps for every picture.
import { loadMicroPython } from './python/micropython.mjs';

const HELPERS = `from math import *
from random import random, randint

def distance(x, y, z, a, b, c):
    return sqrt((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2)

def rainbow(h, light=1):
    h = h % 1 * 6
    i = int(h)
    full = int(255 * light)
    up = int(full * (h - i))
    down = full - up
    return ((full, up, 0), (down, full, 0), (0, full, up), (0, down, full), (up, 0, full), (full, 0, down))[i]
`;
const LOOP = `from uctypes import addressof as _address
_leds = bytearray(24000)
def _picture(t):
    b = _leds
    f = voxel
    i = 0
    if 'frame' in globals():
        frame(t)
    for z in range(20):
        for y in range(20):
            for x in range(20):
                c = f(x, y, z, t)
                if c:
                    r, g, v = c
                    b[i] = 0 if r < 0 else 255 if r > 255 else int(r)
                    b[i + 1] = 0 if g < 0 else 255 if g > 255 else int(g)
                    b[i + 2] = 0 if v < 0 else 255 if v > 255 else int(v)
                else:
                    b[i] = b[i + 1] = b[i + 2] = 0
                i += 3
    return _address(b)
`;
const OURS = ['_picture', 'distance', 'rainbow', 'input'];

const without = (word, i) => word.slice(0, i) + word.slice(i + 1), sorted = word => [...word].sort().join('');
const near = (a, b) => a !== b && a.length > 2 && b.length > 1 && (sorted(a) === sorted(b) || [...a].some((_, i) => without(a, i) === b || (a.length === b.length && without(a, i) === without(b, i))) || [...b].some((_, i) => without(b, i) === a)); // one slip apart
const COMMON = 'return if else elif for while def import from range print distance rainbow sin cos sqrt random randint voxel frame append int abs min max'.split(' ');

function lookAt(code, line) { // what is probably wrong where Python stopped reading
  if (/^\s*function voxel\(/m.test(code)) return 'This looks like JavaScript. This window reads Python, the tile "Your own" reads JavaScript.';
  const lines = code.split('\n').map(l => l.replace(/#.*$/, '').trimEnd()), here = lines[line - 1] ?? '';
  let n = line - 1;
  while (n > 0 && !lines[n - 1].trim()) n--;
  const above = lines[n - 1] ?? '', deep = l => /^\s*/.exec(l)[0].length, count = (l, signs) => [...l].filter(c => signs.includes(c)).length;
  const starts = l => /^\s*(def|if|elif|else|for|while)\b/i.exec(l)?.[1];
  for (const [l, where] of [[here, 'This line'], [above, 'The line above']]) {
    if (/^ *\t/.test(l)) return `${where} starts with a tab. Python wants the same everywhere, so use 4 spaces.`;
    if (CURLY.test(l)) return `${where} has curly quotes. Python needs straight ones: "`;
    if (/^\s*(Def|If|Elif|Else|For|While|Return|Import|From)\b/.test(l)) return `Python words are written small: ${l.trim().split(/\W/)[0].toLowerCase()}`;
    if (starts(l) && count(l, '([{') === count(l, ')]}') && !/:/.test(l)) return `${where} starts with "${starts(l)}", so it needs a colon at the end :`;
    if (/^\s*(el)?if\b[^=!<>]*[^=!<>]=[^=]/.test(l)) return `To ask whether two things are equal, use two signs: ==`;
    if (count(l, '([{') > count(l, ')]}')) return `${where} opens a bracket and does not close it.`;
    if (count(l, '([{') < count(l, ')]}')) return `${where} closes a bracket that was never opened.`;
    if (count(l, '"') % 2) return `${where} has a text without the second quote "`;
  }
  const word = /^\s*(\w+) *[\w"'(:]/.exec(here)?.[1], meant = word && COMMON.slice(0, 9).find(w => near(word, w));
  if (meant) return `Did you mean "${meant}" instead of "${word}"?`;
  if (above.endsWith(':') && deep(here) <= deep(above)) return 'After a line that ends with a colon, the next line starts 4 spaces further in.';
  return 'Python cannot read this line. Look for a missing colon, bracket or quote, here or one line above.';
}

const CURLY = /[“”„‘’‚]/;
export function explain(message, code = '') { // the last lines of a Python error in plain words, and where it is
  const steps = [...message.matchAll(/"program", line (\d+)(?:, in (\S+))?/g)].filter(m => !OURS.includes(m[2]));
  const line = steps.length ? +steps.at(-1)[1] : 0, last = message.trim().split('\n').at(-1), [, type, what = ''] = /^(\w+)(?:: ?(.*))?$/.exec(last) ?? [, '', last];
  const name = /(?:name|named|attribute) '(.+?)'/.exec(what)?.[1], takes = /^(\w+)\(\) takes (\d+) .* but (\d+)/.exec(what);
  const text = (() => {
    if (what === "name 'voxel' isn't defined" && !line) return 'The program needs a function that starts with: def voxel(x, y, z, t):';
    if (type === 'SyntaxError') return lookAt(code, line);
    if (type === 'IndentationError') return 'The spaces at the start of this line do not fit. Lines that belong together start at the same column.';
    if (type === 'NameError') {
      if (!name) return 'This line changes something that was made outside of the function. Add a line with "global" and its name at the start of the function.';
      if (CURLY.test(name)) return 'This line has curly quotes. Python needs straight ones: "';
      if (/^(true|false|none)$/.test(name)) return `Python writes ${name[0].toUpperCase() + name.slice(1)} with a capital letter.`;
      const meant = [...COMMON, ...code.replace(/#.*/g, '').match(/[A-Za-z_]\w*/g)].find(w => near(name, w));
      return `Python does not know "${name}". ${meant ? `Did you mean "${meant}"?` : 'Is it spelled right, and defined before you use it?'}`;
    }
    if (type === 'ZeroDivisionError') return 'Here something is divided by zero.';
    if (type === 'ImportError') return `There is no "${name}" in this window. For voxel you only need math and random, and both are already there.`;
    if (type === 'IndexError') return 'The list is shorter than that. The first thing in a list has number 0.';
    if (type === 'KeyError') return `The dictionary has no entry ${what}.`;
    if (type === 'AttributeError') return `Python does not know ".${name}" here. Is it spelled right?`;
    if (type === 'MemoryError') return 'The program needs too much memory. Is there a list that keeps growing?';
    if (type === 'EOFError') return 'input() does not work here, nobody can type an answer into a cube.';
    if (/pystack|recursion/.test(what)) return 'The function calls itself again and again without an end.';
    if (!line && /positional|argument/.test(what)) return 'These two lines have to look exactly like this: def voxel(x, y, z, t): and, if you use it, def frame(t):';
    if (!line && /TypeError|ValueError/.test(type)) return 'voxel has to give back three numbers: red, green, blue. For example: return 255, 0, 0';
    if (takes) return `${takes[1]} needs ${takes[2]} values in its brackets, here it gets ${takes[3]}.`;
    if (/unsupported types/.test(what) && /'str'/.test(what)) return 'Text and numbers do not mix here. "3" is a text, 3 is a number.';
    if (/isn't callable/.test(what)) return 'There is a bracket behind something that is not a function. Is a * missing?';
    if (/math domain/.test(what)) return 'This has no result, like the square root of a number below zero.';
    return last;
  })();
  return Object.assign(new Error(line ? `Line ${line}: ${text}` : text), { line });
}

// A list that grows for ever may take this much, more could take the browser down with it.
const { grow } = WebAssembly.Memory.prototype, MOST = 200 * 1024 * 1024;
WebAssembly.Memory.prototype.grow = function (pages) {
  if (this.buffer.byteLength + pages * 65536 > MOST) throw new RangeError('too much memory');
  return grow.call(this, pages);
};

// One MicroPython for all programs, two at the same time crash the browser tab. Every program gets its own fresh names,
// and the last good one keeps running until the next one has made its first picture.
const FRAME = `
def input(*_):
    raise EOFError
_base = dict(globals())
_space = _live = None
def _first():
    return _space['_picture'](0)
def _next(t):
    return _live(t)
`;
let python = null, say = () => {};
async function startPython() {
  const url = new URL('./python/micropython.wasm', import.meta.url).href, print = text => say(text);
  const py = await loadMicroPython({ url, heapsize: 8 * 1024 * 1024, stdout: print, stderr: print });
  py.runPython(HELPERS + FRAME);
  return { py, first: py.globals.get('_first'), next: py.globals.get('_next') };
}

export async function compilePython(code, print = () => {}) {
  const { py, first, next } = await (python ??= startPython().catch(e => { python = null; throw e; }));
  const exec = text => { py.globals.set('_code', text); py.runPython('exec(compile(_code, "program", "exec"), _space)'); };
  const leds = at => py._module.HEAPU8.subarray(at, at + 24000); // 24000 colour values from 0 to 255
  const attempt = (f, forget) => {
    try { return f(); } catch (e) {
      forget.forEach(name => py.globals.set(name, null)); // a program that filled the memory must not keep it
      for (let i = 0; i < 2; i++) try { py.runPython('import gc\ngc.collect()'); } catch { /* the first try may still be out of memory */ }
      throw e.name === 'PythonError' ? explain(String(e.message), code) : e;
    }
  };
  say = print;
  attempt(() => {
    py.runPython('_space = dict(_base)');
    exec(code);
    exec(LOOP);
    first(); // fails here rather than while it is live
    py.runPython('_live = _space["_picture"]');
  }, ['_space']);
  return t => attempt(() => leds(next(t)), ['_space', '_live']);
}

// the same program as a file for normal Python 3
export const asFile = code => `# Made with VoxelBox studio. Start it with:  python3 my_visual.py
# It then shows up in the app, in "Live from a script" (server.py has to run).
# Straight to the real box:  python3 my_visual.py voxelbox.coderdojo.red
${HELPERS}

# ---- your code ----
${code.trimEnd()}
# ---- end of your code ----


def send_forever():
    import socket
    import sys
    import time
    box = (sys.argv[1] if len(sys.argv) > 1 else "127.0.0.1", 5005)
    # LEDs are brighter in the middle than a screen, this evens it out (at 80 % brightness)
    level = [int((i / 255 * 0.8) ** 2.2 * 255 + 0.5) for i in range(256)]
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    print("sending to", box[0], "- stop with Ctrl+C")
    start = time.time()
    picture = 0
    try:
        while True:
            t = time.time() - start
            if "frame" in globals():
                frame(t)
            leds = bytearray()
            for z in range(20):
                for y in range(20):
                    for x in range(20):
                        for value in voxel(x, y, z, t) or (0, 0, 0):
                            leds.append(level[max(0, min(255, int(value)))])
            sock.sendto(leds, box)
            picture += 1
            time.sleep(max(0, start + picture / 30 - time.time()))
    except KeyboardInterrupt:
        for i in range(3):
            sock.sendto(bytes(24000), box)


if __name__ == "__main__":
    send_forever()
`;

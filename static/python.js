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
const OURS = ['_picture', 'distance', 'rainbow'];

export function explain(message) { // the last lines of a Python error in plain words, and where it is
  const steps = [...message.matchAll(/line (\d+)(?:, in (\S+))?/g)].filter(m => !OURS.includes(m[2]));
  const line = steps.length ? +steps.at(-1)[1] : 0, last = message.trim().split('\n').at(-1), [, type, what = ''] = /^(\w+)(?:: (.*))?$/.exec(last) ?? [, '', last];
  const name = /name '(.+?)'/.exec(what)?.[1];
  const text = type === 'NameError' ? `Python does not know "${name}". Is it spelled right, and defined before you use it?`
    : type === 'IndentationError' ? 'The spaces at the start of this line do not fit. Lines that belong together start at the same column.'
      : type === 'SyntaxError' ? 'Python cannot read this line. Look for a missing colon, bracket or quote, here or one line above.'
        : type === 'ZeroDivisionError' ? 'Here something is divided by zero.'
          : !line && /TypeError|ValueError/.test(type) ? 'voxel has to give back three numbers: red, green, blue. For example: return 255, 0, 0'
            : last;
  return Object.assign(new Error(line ? `Line ${line}: ${text}` : text), { line });
}

export async function compilePython(code, print = () => {}) {
  const py = await loadMicroPython({ url: new URL('./python/micropython.wasm', import.meta.url).href, heapsize: 8 * 1024 * 1024, stdout: print, stderr: print });
  py.runPython(HELPERS);
  try { py.runPython(code); } catch (e) { throw explain(String(e.message)); }
  py.runPython("_ok = callable(globals().get('voxel'))");
  if (!py.globals.get('_ok')) throw new Error('The program needs a function that starts with: def voxel(x, y, z, t):');
  py.runPython(LOOP);
  const picture = py.globals.get('_picture');
  const run = t => { // 24000 colour values from 0 to 255
    let at;
    try { at = picture(t); } catch (e) { throw explain(String(e.message)); }
    return py._module.HEAPU8.subarray(at, at + 24000);
  };
  run(0); // fails here rather than while it is live
  return run;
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

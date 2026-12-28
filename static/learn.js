// Fills learn.html: the code comes from examples.js, in the same colours as in the app, and the first picture becomes a cube to try out.
import { EXAMPLES } from './examples.js';
import { paint } from './editor.js';
import { createView } from './view.js';
import * as landscape from './landscape.js';

for (const kind of ['code', 'answer']) for (const pre of document.querySelectorAll(`[data-${kind}]`)) {
  const code = document.createElement('code');
  paint(code, EXAMPLES.find(e => e.id === pre.dataset[kind])[kind].trimEnd(), 'python');
  pre.replaceChildren(code);
  pre.tabIndex = 0; // long lines can be scrolled with the keyboard
}
document.querySelector('.wave .curve').setAttribute('d', 'M' + Array.from({ length: 115 }, (_, i) => `${60 + i * 5} ${(85 - 60 * Math.sin(i / 9)).toFixed(1)}`).join('L'));

// find a lamp: a way of lit lamps from the corner to it
const finder = document.getElementById('finder'), canvas = document.createElement('canvas'), names = document.createElement('div');
names.className = 'names';
canvas.setAttribute('aria-hidden', 'true');
finder.querySelector('.view').append(canvas, names);
const labels = [['0', [-1, -1, 0]], ['x 19', [21, 0, 0]], ['y 19', [-1.4, 19, 0]], ['z 19', [0, -2, 20]]].map(([text, p]) => {
  const el = document.createElement('span');
  el.textContent = text;
  names.append(el);
  return { el, p };
});
try {
  const view = createView(canvas, labels);
  view.world(landscape);
  const sliders = [...finder.querySelectorAll('input')], where = document.getElementById('where');
  const show = () => {
    const leds = new Uint8Array(24000), [x, y, z] = sliders.map(s => +s.value), set = (a, b, c, ...colour) => leds.set(colour, (a + b * 20 + c * 400) * 3);
    for (let i = 0; i < 20; i++) { set(i, 0, 0, 30, 0, 0); set(0, i, 0, 0, 22, 0); set(0, 0, i, 0, 0, 60); }
    for (let i = 0; i <= x; i++) set(i, 0, 0, 255, 0, 0);
    for (let i = 1; i <= y; i++) set(x, i, 0, 0, 200, 0);
    for (let i = 1; i <= z; i++) set(x, y, i, 0, 40, 255);
    set(x, y, z, 255, 255, 255);
    view.show(leds);
    sliders.forEach(s => { s.nextElementSibling.value = s.value; });
    where.textContent = `From the corner, this lamp is ${x} to the right, ${y} down and ${z} to the back.`;
  };
  sliders.forEach(s => { s.oninput = show; });
  show();
  finder.classList.add('live');
  finder.querySelector('.sliders').hidden = where.hidden = false;
} catch { canvas.remove(); names.remove(); } // no WebGL2, the picture stays

// the lamp of the part you are reading is lit
const links = [...document.querySelectorAll('nav a')], parts = links.map(a => document.querySelector(a.hash));
const light = () => {
  const now = Math.max(0, parts.findLastIndex(p => p.getBoundingClientRect().top < innerHeight * 0.35));
  links.forEach((a, i) => { if (i === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
};
addEventListener('scroll', light, { passive: true });
light();

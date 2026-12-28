// The Sandbox on the page: the palette and the tools below the picture, and pouring by mouse, finger, keys or by tilting the device.
// The world itself runs in the worker, in sandbox.js. Everything goes there through send(data), as plain data.
import { through } from './sandbox.js';

const HOME = { yaw: 0.5, pitch: 0.48, dist: innerWidth > 820 ? 50 : 45 }; // from above, so that the floor can be pointed at
const WAIT = 90; // milliseconds: a second finger that comes within this time means turning, not pouring
const ICONS = { // wireframes, one per kind, so that nobody has to tell materials apart by colour alone
  powder: 'M2 20L12 5l10 15zM12 5v15M7 12.5L12 20l5-7.5M7 12.5h10',
  liquid: 'M2 8c3.5-4 6.5 4 10 0s6.5 4 10 0M2 13.5c3.5-4 6.5 4 10 0s6.5 4 10 0M2 19c3.5-4 6.5 4 10 0s6.5 4 10 0',
  gas: 'M6 21c-4-4 4-6 0-10s2-6 0-8M12 21c-4-4 4-6 0-10s2-6 0-8M18 21c-4-4 4-6 0-10s2-6 0-8',
  solid: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  eraser: 'M3 15L13 4l8 7-10 10H7zM8 9.5l8 7',
};
const ERASER = { id: 'eraser', name: 'Eraser', is: 'eraser', tint: [0.97, 0.94, 1] };

export function createSandbox($, { view, send, say, store }) {
  let active = false, list = [], material = 'sand', size = 3, tapping = false, poured = false, keys = false;
  let pending = 0, down = false, away = [0, 1], back = 0, start = null, told = [0, 1, 0]; // start: how the device was held at first
  const found = new Set(store.get('sandbox:found', [])), touch = matchMedia('(pointer: coarse)').matches;

  const css = c => { // dark ones a little brighter, to be readable on the page
    const f = Math.max(1, 0.8 / Math.max(...c)), white = Math.max(0, 0.45 - (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) * f);
    return `rgb(${c.map(v => Math.round((v * f * (1 - white) + white) * 255)).join(' ')})`;
  };
  const icon = is => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[is]}"/></svg>`;
  function tell(text) { // for a moment, then the hint for the first steps comes back
    clearTimeout(back);
    say(text);
    back = setTimeout(() => active && hint(), 6000);
  }
  const hint = () => say(poured ? '' : touch ? 'Hold a finger on the box to pour. Turn the view beside it, or with two fingers.'
    : 'Hold the mouse on the box to pour. Drag beside it to turn the view.');

  function showPalette() {
    const known = list.filter(m => !m.tip || found.has(m.id));
    if (material !== 'eraser' && !known.some(m => m.id === material)) material = known[0]?.id;
    $('palette').replaceChildren(...[...known, ERASER].map(m => {
      const b = document.createElement('button');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', m.id === material);
      b.dataset.material = m.id;
      b.innerHTML = icon(m.is);
      b.style.setProperty('--tint', css(m.tint));
      b.append(m.name);
      b.onclick = () => { material = m.id; for (const o of $('palette').children) o.setAttribute('aria-checked', o === b); hand({}); };
      return b;
    }), ...list.filter(m => m.tip && !found.has(m.id)).map(m => { // still to be found
      const b = document.createElement('button');
      b.className = 'secret';
      b.textContent = '?';
      b.title = m.tip;
      b.setAttribute('aria-label', `Something new to find. ${m.tip}`);
      b.onclick = () => tell(`Something new to find: ${m.tip}`);
      return b;
    }));
  }
  const hand = m => send({ hand: { material, size, away, ...m } });

  // pointing: the line from the eye through the pointer. The world finds out what it meets
  const on = e => { const ray = view()?.ray(e.clientX, e.clientY); return ray && through(ray.from, ray.way) ? ray : null; };
  function begin(ray) { pending = 0; down = true; hand({ ray, on: true, tap: tapping }); }
  let last = null;
  const grip = {
    down(e) {
      const ray = on(e);
      if (!ray) return false;
      if (!poured) { poured = true; hint(); }
      last = ray;
      if (e.pointerType === 'touch') pending = setTimeout(() => begin(last), WAIT); else begin(ray);
      return true;
    },
    move(e) { const ray = on(e); if (ray) { last = ray; if (down) hand({ ray }); } },
    up(cancelled, e) {
      if (pending) { clearTimeout(pending); pending = 0; if (!cancelled) begin(last); }
      if (!down) return;
      down = false;
      const gone = cancelled || e?.pointerType === 'touch';
      setTimeout(() => { if (!down) hand({ on: false, gone }); }, cancelled ? 0 : 60); // a short press pours a little too
    },
    hover(e) { const ray = on(e); $('view').style.cursor = ray ? 'crosshair' : ''; if (ray) hand({ ray }); else hand({ gone: true }); },
    turned() { // which way leads away from the viewer, for the keys
      const { way } = view().ray(), [x, , z] = way, to = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
      if (String(to) !== String(away)) { away = to; hand({}); }
    },
  };

  // tilting: the way down of the device, turned so that the way it was held at first is straight down
  function tilted({ beta, gamma }) {
    if (beta === null) return;
    const rad = Math.PI / 180, b = beta * rad, g = gamma * rad, a = (screen.orientation?.angle ?? 0) * rad;
    const gx = Math.cos(b) * Math.sin(g), gy = -Math.sin(b), out = -Math.cos(b) * Math.cos(g);
    const right = gx * Math.cos(a) - gy * Math.sin(a), up = gx * Math.sin(a) + gy * Math.cos(a);
    start ??= [up, out, Math.hypot(up, out) || 1];
    const fall = (up * start[0] + out * start[1]) / start[2], near = -(out * start[0] - up * start[1]) / start[2]; // in the picture: downwards, and towards the viewer
    const gravity = [right * away[1] - near * away[0], fall, -right * away[0] - near * away[1]];
    if (gravity.every((v, i) => Math.abs(v - told[i]) < 0.04)) return;
    told = gravity;
    send({ gravity });
  }
  async function tilt(want) {
    if (want && await DeviceOrientationEvent.requestPermission?.().catch(() => 'denied') === 'denied') return tell('This browser does not let the page know how you hold the device.');
    start = null; told = [0, 1, 0];
    window[want ? 'addEventListener' : 'removeEventListener']('deviceorientation', tilted);
    $('tilt').setAttribute('aria-pressed', want);
    send({ gravity: null });
    if (want) tell('Tilt your device and everything flows that way.');
  }

  let tabbed = false;
  window.addEventListener('keydown', e => { if (e.key === 'Tab') tabbed = true; }, true);
  window.addEventListener('pointerdown', () => { tabbed = false; }, true);

  for (const b of $('brush').children) b.onclick = () => {
    size = +b.dataset.size;
    for (const o of $('brush').children) o.setAttribute('aria-checked', o === b);
    hand({});
  };
  for (const b of document.querySelectorAll('#sandbox [data-order]')) b.onclick = () => send({ order: b.dataset.order });
  for (const b of document.querySelectorAll('#sandbox [data-world]')) b.onclick = () => send({ world: b.dataset.world });
  $('tapTool').onclick = () => {
    tapping = !tapping;
    $('tapTool').setAttribute('aria-pressed', tapping);
    if (tapping) tell('Press on the box to open a tap, it keeps pouring. Press on it again to close it.');
  };
  $('tilt').hidden = !touch || !('DeviceOrientationEvent' in window);
  $('tilt').onclick = () => tilt($('tilt').getAttribute('aria-pressed') !== 'true');

  return {
    get active() { return active; },
    get keys() { return keys; },
    toggleKeys() { keys = !keys; $('showKeys').setAttribute('aria-pressed', keys); },
    ownsSpace: target => !target.matches?.(tabbed ? 'button, summary, a, input' : 'summary, a, input') || target.dataset.material === material, // on a button that was reached with Tab, Space presses it
    sync(now) { // chosen, left, or its code was changed
      if (now) send({ palette: true, found: [...found] });
      if (active === now) return;
      active = now;
      $('sandbox').hidden = !now;
      view()?.lookFrom(now ? HOME : null);
      view()?.grip(now ? grip : null);
      $('view').style.cursor = '';
      if (now) { grip.turned(); hand({}); hint(); } else { clearTimeout(back); clearTimeout(pending); pending = 0; down = false; hand({ on: false, gone: true }); if ($('tilt').getAttribute('aria-pressed') === 'true') tilt(false); }
    },
    paused(on) {
      $('hold').textContent = on ? 'Go on' : 'Pause';
      $('oneStep').hidden = !on;
    },
    hear(m) { // from the world
      if (m.palette) { list = m.palette; showPalette(); }
      if (m.found && !found.has(m.found)) {
        found.add(m.found);
        store.set('sandbox:found', [...found]);
        showPalette();
        tell(`New: ${list.find(o => o.id === m.found)?.name}. You can pour it now.`);
      }
      if (m.say) tell(m.say);
      if ('taps' in m) $('closeTaps').hidden = !m.taps;
    },
  };
}

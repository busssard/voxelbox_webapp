// The Spaceship on a phone: steering by moving the phone. The sensors of the browser and the two buttons are here, tilt.js works out where the ship goes.
// What the sensors say stays in this page: it is not kept and not sent.
import { makeTilt } from './tilt.js';

const HOLD = 'Hold the phone the way you like, then tap the picture to fly.';
const help = swap => `Turn the phone like a steering wheel for left and right, tip it ${swap ? 'away from' : 'towards'} you to climb. A tap on the picture sets the middle again.`;

export function createMotion($, { store, input, steers, say }) { // steers: whether somebody holds a direction key down right now
  const tilt = makeTilt(), touch = matchMedia('(pointer: coarse)').matches, ask = window.DeviceOrientationEvent?.requestPermission; // iPhones ask, and only during a press
  let on = false, flying = false, swap = store.get('motionSwap', false), last = 0, was = {}, silent = 0, lock = null, run = 0;
  const info = (text, bad = false) => { $('motionInfo').textContent = text; $('motionInfo').classList.toggle('bad', bad); };

  function hear(e) {
    if (e.beta === null || e.gamma === null) return; // a computer says once that it has no sensors
    $('motion').hidden = false; // here they are, so it can be offered
    if (!on) return window.removeEventListener('deviceorientation', hear);
    clearTimeout(silent);
    const { x, y } = tilt.move(e, screen.orientation?.angle ?? window.orientation ?? 0, (e.timeStamp - last) / 1000);
    last = e.timeStamp;
    if (!flying || steers()) was = {}; // the keys win, and after them the ship comes back to where the phone wants it
    else if (x !== was.x || y !== was.y) { was = { x, y }; input(1, { x, y: swap ? 1 - y : y }); }
  }
  async function start() {
    const mine = ++run;
    if (await ask?.call(DeviceOrientationEvent).catch(() => 'denied') === 'denied') return info('This browser does not let the page know how you hold the phone. Allow it and press again, or steer with the keys.', true);
    if (mine !== run) return; // another tile in the meantime
    on = true;
    show();
    tilt.centre();
    window.addEventListener('deviceorientation', hear);
    silent = setTimeout(() => stop('The sensors of this phone say nothing. The keys still steer.'), 1500);
    navigator.wakeLock?.request('screen').then(l => { if (on && mine === run) lock = l; else l.release(); }, () => {}); // or the phone goes dark, because nobody touches it
    if (!flying) say(HOLD);
    $('view').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function stop(problem = '', tell = true) {
    run++;
    clearTimeout(silent);
    window.removeEventListener('deviceorientation', hear);
    lock?.release();
    lock = null;
    info(problem, Boolean(problem));
    if (tell && !flying) say('Press an arrow key to fly.');
    on = false;
    show();
  }
  function show() {
    $('motionGo').setAttribute('aria-pressed', on);
    $('motionSwap').setAttribute('aria-pressed', swap);
    $('motionSwap').hidden = !on;
    if (on) info(help(swap));
  }

  $('motionGo').onclick = () => (on ? stop() : start());
  $('motionSwap').onclick = () => { store.set('motionSwap', swap = !swap); was = {}; show(); };
  $('view').addEventListener('click', e => { // a tap beside the picture is only a thumb that missed its key
    const box = $('view').getBoundingClientRect();
    if (!on || Math.abs(e.clientX - box.x - box.width / 2) > box.height / 2) return;
    tilt.centre();
    if (!flying) input(1, { x: 0.5, y: 0.5 }); // begins a flight, but not at once after the last one
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) stop(); });

  return {
    choose(now) { // the tile of the Spaceship, or another one
      if (!now) { stop('', false); $('motion').hidden = true; } // the other one has its own words
      else if (touch && ask) $('motion').hidden = false;
      else if (touch) window.addEventListener('deviceorientation', hear);
    },
    fly(now) { if (now && !flying) tilt.centre(); flying = now; }, // a flight begins or ends. How the phone is held then is the middle
    words: text => (on ? text.replace('Press an arrow key', 'Tap the picture') : text),
  };
}

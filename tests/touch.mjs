// node tests/touch.mjs. A finger or the mouse on the box, without a browser: what the presets get from static/touch.js, with and without drag: true.
import { createTouch } from '../static/touch.js';
import { PATTERNS } from '../static/patterns.js';

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const timers = new Map(); let now = 0, count = 0; // the clock of the test
globalThis.setTimeout = (f, ms) => { timers.set(++count, [now + ms, f]); return count; };
globalThis.clearTimeout = id => timers.delete(id);
const wait = ms => { now += ms; for (const [id, [at, f]] of [...timers]) if (at <= now) { timers.delete(id); f(); } };

function make(drag) { // the box is where x and y are from 0 to 200, seen straight from the front
  const got = []; let grip = null;
  const view = { ray: (x, y) => ({ from: [x / 10 - 0.5, y / 10 - 0.5, -30], way: [0, 0, 1] }), grip: g => { grip = g; } };
  const finger = createTouch({ canvas: { style: {} }, view: () => view, send: m => got.push(m) });
  finger.show(true, ...(drag === undefined ? [] : [drag]));
  const e = (x, y, pointerType) => ({ clientX: x, clientY: y, pointerType, timeStamp: now });
  return { got, finger, on: () => Boolean(grip), down: (x, y, type = 'touch') => grip.down(e(x, y, type)), move: (x, y, type = 'touch') => grip.move(e(x, y, type)), up: (x, y, type = 'touch', cancelled = false) => grip.up(cancelled, e(x, y, type)),
    list: () => got.map(m => `${m.on ? 'on' : 'off'} ${Math.round(m.from[0] * 10 + 5)} ${Math.round(m.from[1] * 10 + 5)}${m.tap ? ' tap' : ''}${m.swipe ? ' ' + m.swipe : ''}`).join(', ') };
}
const is = (name, got, want) => check(name, got === want, got === want ? got || 'nothing' : `${got || 'nothing'} instead of ${want || 'nothing'}`);

// Presets without drag, as Fish tank, Rubber ducks, Tiger and lion and Pong
for (const drag of [undefined, false]) {
  const say = text => `${text}${drag === undefined ? '' : ', also with drag: false'}`;
  { const t = make(drag); t.down(50, 60); wait(80); const early = t.got.length; wait(20); const later = t.list(); wait(300); t.up(50, 60); check(say('a finger counts after 90 ms, so that a second one can turn the view'), early === 0 && later === 'on 50 60' && t.list() === 'on 50 60, off 50 60'); }
  { const t = make(drag); t.down(50, 60); wait(30); t.up(53, 62); is(say('a quick tap'), t.list(), 'on 50 60, off 50 60 tap'); }
  { const t = make(drag); t.down(50, 60); wait(30); t.up(50, 60, 'touch', true); is(say('two fingers are nothing'), t.list(), ''); }
  { const t = make(drag); t.down(50, 60); wait(100); t.move(90, 60); t.up(90, 60, 'touch', true); is(say('a press that is called off is no tap and no swipe'), t.list(), 'on 50 60, on 90 60, off 90 60'); }
  { const t = make(drag), taken = [t.down(-20, 60), t.down(230, 60), t.down(50, 60, 'mouse')]; is(say('beside the box a finger turns the view, the mouse counts at once'), `${taken} ${t.list()}`, 'false,false,true on 50 60'); }
  { const t = make(drag); t.down(50, 60); wait(100); t.move(120, 60); t.move(240, 60); wait(300); t.up(240, 60); is(say('a finger that leaves the box stays at the edge'), t.list(), 'on 50 60, on 120 60, off 120 60'); }
}
{ // with drag: true
  const t = make(true); t.down(-20, 60); t.move(-60, 60); wait(400); t.up(-60, 60); is('drag: true, a finger counts at once and beside the box', t.list(), 'on -20 60, on -60 60, off -60 60');
  const m = make(true); is('there the mouse turns the view as always', String(m.down(-20, 60, 'mouse')), 'false');
  const far = make(true); far.down(-300, 60); check('a line beside the box is as far away as the box', Math.abs(far.got[0].from[2] - 9.5) < 45 && Math.abs(far.got[0].to[2] - far.got[0].from[2] - 20) < 1e-9 && far.got[0].from[2] > -30);
}
{ // swipes
  const swipe = (x, y, ms) => { const t = make(true); t.down(100, 100); wait(ms); t.move(100 + x, 100 + y); t.up(100 + x, 100 + y); const { tap, swipe } = t.got.at(-1); return swipe || (tap ? 'tap' : 'none'); };
  is('a quick stroke is a swipe', [[0, 80, 150], [0, -80, 150], [80, 10, 150], [-80, -10, 150]].map(a => swipe(...a)).join(' '), 'down up right left');
  is('a slow, short or askew one is not, and a tap is none', [[0, 80, 400], [0, 40, 100], [70, 70, 100], [3, 4, 100]].map(a => swipe(...a)).join(' '), 'none none none tap');
}
{ // switching from one preset to another
  const t = make(true); t.finger.show(true, false); is('the next preset does not keep the drag of the last one', String(t.down(-20, 60)), 'false');
  t.finger.show(false); check('without touch() the view has all fingers', !t.on());
}
const drags = PATTERNS.filter(p => p.drag), touching = PATTERNS.filter(p => /\bfunction touch\(/.test(p.code ?? ''));
check('only presets with touch() ask for drag', drags.every(p => touching.includes(p)), `${drags.map(p => p.name).join(', ')}. As before: ${touching.filter(p => !p.drag).map(p => p.name).join(', ')}`);
check('the ones without drag know nothing of swipes', touching.filter(p => !p.drag).every(p => !/\bswipe\b/.test(p.code)));
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

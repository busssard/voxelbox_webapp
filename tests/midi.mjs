// node tests/midi.mjs. Checks the MIDI part without a device: messages, default layouts, assigning, places, limits per picture, players.
import { createReader, createDesk, layoutOf, actions } from '../static/midi.js';
import { PATTERNS, TILES } from '../static/patterns.js';

let failed = 0;
const same = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); if (!ok) failed++; };

// reading messages
{
  const read = createReader(), short = bytes => read(bytes).map(c => [c.kind, c.number, c.channel, +c.value?.toFixed(2), c.on]);
  same('press and let go', [short([0x90, 60, 127]), short([0x80, 60, 64])], [[['note', 60, 1, 1, true]], [['note', 60, 1, 0, false]]]);
  same('a press without force is letting go', short([0x99, 36, 0]), [['note', 36, 10, 0, false]]);
  same('knob from 0 to 1', [short([0xb0, 7, 0]), short([0xb0, 7, 127])], [[['knob', 7, 1, 0, false]], [['knob', 7, 1, 1, true]]]);
  same('status left out, several in one', short([0xb2, 1, 0, 2, 127, 3, 0]), [['knob', 1, 3, 0, false], ['knob', 2, 3, 1, true], ['knob', 3, 3, 0, false]]);
  same('status left out, next message', short([4, 127]), [['knob', 4, 3, 1, true]]);
  same('clock in the middle', short([0x90, 0xf8, 64, 0xfe, 127]), [['note', 64, 1, 1, true]]);
  same('clock, sysex, pressure and half messages say nothing', [[0xf8], [0xf0, 1, 2, 3, 0xf7], [5, 6], [0xd0, 9], [0xa0, 1, 2], [0x90, 5], []].flatMap(short), []);
  same('pitch wheel in the middle', short([0xe0, 0, 64]), [['wheel', 0, 1, 0.5, false]]);
  same('program', short([0xc0, 3]), [['program', 3, 1, 1, true]]);
  same('all notes off', read([0xb0, 123, 0]), [{ kind: 'silence' }]);
}

function make(names = ['nanoKONTROL2'], saved = {}) {
  const log = [], where = { speed: 0.3, brightness: 0.5, size: 0.4, spin: 0.2 };
  const store = { get: (k, d) => (k in saved ? JSON.parse(saved[k]) : d), set: (k, v) => { saved[k] = JSON.stringify(v); } };
  const desk = createDesk({ presets: PATTERNS, store, at: k => where[k], input: (...a) => log.push(['input', ...a]), turn: (...a) => log.push(['turn', ...a]),
    set: v => { Object.assign(where, v); log.push(['set', v]); }, show: id => log.push(['show', id]), step: by => log.push(['step', by]) });
  names.forEach((name, i) => desk.add('id' + i, name));
  const send = (...bytes) => desk.hear('id0', bytes), send2 = (...bytes) => desk.hear('id1', bytes);
  const did = f => { log.length = 0; f(); return log.splice(0); };
  const press = (number, s = send) => did(() => { s(0xb0, number, 127); s(0xb0, number, 0); });
  return { desk, send, send2, did, press, where, saved };
}
const keys = (player, name) => [['input', player, name, true], ['input', player, name, false]];

// the nanoKONTROL2
{
  const { desk, send, did, press } = make();
  same('found under its names', ['nanoKONTROL2', 'nanoKONTROL2 SLIDER/KNOB', 'nanoKONTROL2 1 SLIDER/KNOB', 'nanoKONTROL2 _ CTRL', 'MPK mini'].map(n => layoutOf(n) === layoutOf('nanoKONTROL2')), [true, true, true, true, false]);
  same('player 1 like the arrow keys', [61, 42, 41, 45].map(n => press(n)), ['up', 'left', 'down', 'right'].map(k => keys(1, k)));
  same('player 2 on the right', [54, 69, 70, 71].map(n => press(n)), ['up', 'left', 'down', 'right'].map(k => keys(2, k)));
  same('the numbers of the VoxelBox script too', [115, 116, 118].map(n => press(n)), ['left', 'down', 'right'].map(k => keys(1, k)));
  same('Forward is the boost of Spaceship, Rewind the laser', [44, 43, 113].map(n => press(n)), ['boost', 'laser', 'laser'].map(k => keys(1, k)));
  same('Cycle pauses once per press', press(46), [['input', 1, 'pause']]);
  same('S 1 and S 2 show the first two patterns', [press(32), press(33)], [[['show', PATTERNS[0].id]], [['show', PATTERNS[1].id]]]);
  same('Track goes back and forth', [press(58), press(59)], [[['step', -1]], [['step', 1]]]);
  same('the buttons follow the order of the page', [...Array(8).keys()].map(i => press(32 + i)[0][1]), TILES.flatMap(([, list]) => list).slice(0, 8).map(p => p.id));
  const without = PATTERNS.filter(p => !desk.controls(desk.devices[0])['show ' + p.id]);
  same('the first 22 patterns have a button each', without.filter(p => PATTERNS.indexOf(p) < 22).map(p => p.id), []);
  same('every game and everything to play with has one, only the last of the list are reached with Track', without.filter(p => p.game || p.act).map(p => p.id), []);
  same('knob 1 and fader 1 place the paddle, up is the top', did(() => { send(0xb0, 16, 127); send(0xb0, 0, 127); desk.frame(); }), [['input', 1, { x: 1, y: 0 }]]);
  same('knob 8 and fader 8 are player 2', did(() => { send(0xb0, 23, 0); send(0xb0, 7, 0); desk.frame(); }), [['input', 2, { x: 0, y: 1 }]]);
}

// limits
{
  const { desk, send, did, where } = make();
  same('two hundred messages, one change per picture', did(() => { for (let i = 0; i < 100; i++) { send(0xb0, 16, i); send(0xb0, 0, i); } desk.frame(); desk.frame(); }), [['input', 1, { x: 99 / 127, y: 1 - 99 / 127 }]]);
  const steps = did(() => { send(0xb0, 2, 127); for (let i = 0; i < 30; i++) desk.frame(); }).map(([, v]) => +v.brightness.toFixed(2));
  same('a fader that stands elsewhere glides', steps, [0.6, 0.7, 0.8, 0.9, 1]);
  same('and arrives exactly', where.brightness, 1);
  same('two settings in one change', did(() => { send(0xb0, 1, 38); send(0xb0, 3, 127); desk.frame(); }), [['set', { speed: 38 / 127, colour: 1 }]]);
  same('nothing waits, nothing is sent', did(() => desk.frame()), []);
  same('the first movement of a turning knob only tells where it stands', did(() => { send(0xb0, 20, 64); desk.frame(); }), []);
  same('then it turns in steps of 5 degrees', did(() => { for (const v of [66, 66, 68, 60]) { send(0xb0, 20, v); desk.frame(); } }), [['turn', 'turn', 5], ['turn', 'turn', 10], ['turn', 'turn', -25]]);
}

// a keyboard, pads, small controllers
{
  const { desk, send, did } = make(['Some keyboard']), play = (note, status = 0x90) => did(() => send(status, note, 90)).map(a => a.slice(1, 3).join(' ')).join();
  same('left of middle C is player 1', [48, 49, 50, 52, 55].map(n => play(n)), ['1 left', '1 up', '1 down', '1 right', '1 pause']);
  same('from middle C on player 2', [60, 61, 62, 64, 65].map(n => play(n)), ['2 left', '2 up', '2 down', '2 right', '']);
  same('A and B are laser and boost', [57, 59, 69, 71].map(n => did(() => { send(0x90, n, 90); send(0x80, n, 0); })), [keys(1, 'laser'), keys(1, 'boost'), keys(2, 'laser'), keys(2, 'boost')]);
  same('up stays until both black keys are let go', [did(() => { send(0x90, 51, 9); send(0x80, 49, 0); }).filter(a => !a[3]), did(() => send(0x80, 51, 0))], [[], [['input', 1, 'up', false]]]);
  same('all notes off lets go of the rest', did(() => send(0xb0, 123, 0)).map(a => a.slice(1).join(' ')), ['1 left false', '1 down false', '1 right false', '2 left false', '2 up false', '2 down false', '2 right false']);
  same('pads on channel 10', [36, 37, 38, 41, 42, 43, 44, 45, 46, 49, 52].map(n => play(n, 0x99)), ['1 left', '1 down', '1 right', '1 up', '1 laser', '1 boost', '2 left', '2 down', '2 right', '2 up', '']);
  same('program change shows a pattern', did(() => send(0xc0, 1)), [['show', PATTERNS[1].id]]);
  same('a program that does not exist does nothing', did(() => send(0xc0, 100)), []);
  same('knobs of small controllers', did(() => { send(0xb0, 70, 127); send(0xb0, 22, 0); desk.frame(); }), [['input', 1, { x: 1, y: 1 }]]);
  same('pedal and other controls do nothing', did(() => { send(0xb0, 64, 127); send(0xb0, 11, 9); desk.frame(); }), []);
}

// assigning
{
  const t = make(), { desk, send, did, press } = t;
  desk.assign('speed');
  same('a fader that trembles is not taken', [did(() => { send(0xb0, 22, 60); send(0xb0, 22, 61); send(0xb0, 22, 60); }), desk.learning], [[], 'speed']);
  send(0x90, 5, 100);
  same('a key cannot be a knob', [desk.learning, desk.news], ['speed', 'That is a key. This needs a knob or a fader.']);
  send(0x80, 5, 0); send(0xb0, 22, 70);
  same('a moved knob is taken', [desk.learning, desk.news], [null, 'Knob 7: Speed']);
  same('and works', did(() => { send(0xb0, 22, 40); desk.frame(); }), [['set', { speed: 40 / 127 }]]);
  same('the default fader still works', did(() => { send(0xb0, 1, 41); desk.frame(); }), [['set', { speed: 41 / 127 }]]);
  desk.assign('2 up');
  same('nothing moves while it waits', did(() => send(0xb0, 45, 127)), []);
  same('letting go after assigning does nothing', did(() => send(0xb0, 45, 0)), []);
  same('the button has its new job', press(45), keys(2, 'up'));
  desk.assign('1 laser'); send(0xb0, 60, 127); send(0xb0, 60, 0);
  same('any button can be the laser', [desk.news, press(60)], ['Marker set: Player 1, laser', keys(1, 'laser')]);
  const more = make(); more.desk.assign('1 tip'); more.press(61);
  same('and any button can tip a piece over', [more.desk.news, more.press(61)], ['Marker ◀: Player 1, tip it over', keys(1, 'tip')]);
  desk.assign('');
  send(0xb0, 46, 127); send(0xb0, 46, 0);
  same('a control can be switched off', [press(46), desk.last.does], [[], 'Nothing']);
  desk.assign('show snake'); desk.assign(null);
  same('cancelled', press(42), keys(1, 'left'));
  same('saved for this device', JSON.parse(t.saved['midi:nanoKONTROL2']).own, { 'knob 22 1': 'speed', 'knob 45 1': '2 up', 'knob 60 1': '1 laser', 'knob 46 1': '' });
  same('other devices keep their layout', make(['nanoKONTROL2 SLIDER/KNOB'], t.saved).press(45), keys(1, 'right'));
  const later = make(['nanoKONTROL2'], t.saved);
  same('still there next time', later.press(45), keys(2, 'up'));
  same('the list knows the controls', [desk.controls(desk.devices[0]).speed, desk.controls(desk.devices[0])['1 height']], [['Knob 7', 'Fader 2'], ['Fader 1']]);
  later.desk.reset('id0');
  same('back to the default layout', [later.press(45), JSON.parse(t.saved['midi:nanoKONTROL2']).own], [keys(1, 'right'), {}]);
}

// several devices
{
  const t = make(['Pads', 'Pads']), { desk, send, send2, did } = t;
  same('two with the same name', desk.devices.map(d => d.label), ['Pads', 'Pads (2)']);
  send(0x90, 60, 9); send(0x80, 60, 0);
  same('one device, two halves', desk.devices.map(d => d.seat), [0, 0]);
  same('the second one that is used is player 2', [did(() => send2(0x90, 48, 9)), desk.devices.map(d => d.seat)], [[['input', 2, 'left', true]], [1, 2]]);
  same('then all keys of the first are player 1', did(() => send(0x90, 60, 9)), [['input', 1, 'left', true]]);
  same('pulled out while a key is down', did(() => desk.remove('id1')), [['input', 2, 'left', false]]);
  same('nothing is heard from it any more', did(() => send2(0x90, 48, 9)), []);
  same('back with another id of the browser', did(() => { desk.add('new', 'Pads'); desk.hear('new', [0x90, 48, 9]); }), [['input', 2, 'left', true]]);
  desk.seat('new', 1);
  same('chosen by hand, and remembered', [did(() => desk.hear('new', [0x90, 52, 9])), JSON.parse(t.saved['midi:Pads (2)'])], [[['input', 1, 'right', true]], { own: {}, fixed: true, seat: 1 }]);
}

// every action of the default layouts is in the list to choose from
{
  const known = new Set(actions(PATTERNS).flatMap(([, list]) => list.map(([id]) => id)));
  same('no unknown actions', ['nanoKONTROL2', 'Keys'].flatMap(name => { const { desk } = make([name]); return Object.keys(desk.controls(desk.devices[0])).filter(a => !known.has(a)); }), []);
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

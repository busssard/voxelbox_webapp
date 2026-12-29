// MIDI controllers for the games and the settings. This file is only loaded for people who open its panel or have connected a device before.
// createReader understands the messages, the layouts say what a control does at first, createDesk decides what happens,
// and createMidi is the part for the browser: permission, devices that come and go, and the panel.

const GLIDE = 0.1; // of the whole way, per picture: a fader that stands somewhere else does not make the picture flash
const TURN = 5; // degrees, as with the yellow handle
const MIDDLE_C = 60;

// Messages of one device: { kind, number, channel, value from 0 to 1, on }
export function createReader() {
  let status = 0; // some devices leave it out if it stays the same
  return bytes => {
    const found = [];
    let data = [];
    for (const byte of bytes) {
      if (byte >= 0xf8) continue; // clocks, also in the middle of another message
      if (byte >= 0x80) { status = byte < 0xf0 ? byte : 0; data = []; continue; }
      if (!status) continue; // belongs to something that is not for us
      const type = status >> 4, channel = (status & 15) + 1;
      data.push(byte);
      if (data.length < (type === 0xc || type === 0xd ? 1 : 2)) continue;
      const [number, high] = data;
      data = [];
      if (type === 9 || type === 8) found.push({ kind: 'note', number, channel, value: type === 9 ? high / 127 : 0, on: type === 9 && high > 0 }); // a press without any force means let go
      else if (type === 0xb && number < 120) found.push({ kind: 'knob', number, channel, value: high / 127, on: high > 76 }); // buttons send this too
      else if (type === 0xb && (number === 120 || number === 123)) found.push({ kind: 'silence' });
      else if (type === 0xe) found.push({ kind: 'wheel', number: 0, channel, value: (number + high * 128) / 16383, on: high > 76 });
      else if (type === 0xc) found.push({ kind: 'program', number, channel, value: 1, on: true });
    }
    return found;
  };
}

// What a control can do. "1 left" is a key of player 1, "1 across" the place of a paddle or a ship, "show snake" a preset.
const KEYS = { left: 'Left', right: 'Right', up: 'Up', down: 'Down', boost: 'Boost', laser: 'Laser', turn: 'Turn a piece', tip: 'Tip it over' }, PLACES = { across: 'Position left and right', height: 'Position up and down' };
const SETTINGS = { speed: 'Speed', brightness: 'Brightness', colour: 'Colour' };
const MODEL = { size: 'Size', spin: 'Turns per minute', turn: 'Turn', tilt: 'Tilt', roll: 'Roll' };
const isPlace = action => /^(\d (across|height)|speed|brightness|colour|size|spin|turn|tilt|roll)$/.test(action); // needs a knob or a fader
export function actions(presets) { // groups for the list: [title, [[action, name], ...]]
  const player = n => [`Player ${n}`, Object.entries({ ...KEYS, ...PLACES }).map(([id, name]) => [`${n} ${id}`, name])];
  return [player(1), player(2), ['Game', [['pause', 'Pause']]], ['Picture', Object.entries(SETTINGS)], ['3D model', Object.entries(MODEL)],
    ['Patterns', [['previous', 'The one before'], ['next', 'The next one'], ...presets.map(p => [`show ${p.id}`, p.name])]], ['Nothing', [['', 'Switch a control off']]]];
}

// Korg nanoKONTROL2 in its CC mode with the factory settings. 113 to 118 are the same buttons in util/KorgKontrol2.py of the VoxelBox repo (MIT).
const NANO = { 41: 'Play', 42: 'Stop', 43: 'Rewind', 44: 'Forward', 45: 'Record', 46: 'Cycle', 58: 'Track ◀', 59: 'Track ▶', 60: 'Marker set', 61: 'Marker ◀', 62: 'Marker ▶',
  113: 'Rewind', 114: 'Forward', 115: 'Stop', 116: 'Play', 117: 'Cycle', 118: 'Record' };
for (let i = 0; i < 8; i++) Object.entries({ Fader: 0, Knob: 16, S: 32, M: 48, R: 64 }).forEach(([name, first]) => { NANO[first + i] = `${name} ${i + 1}`; });
const NANO_DOES = {
  'Knob 1': '1 across', 'Fader 1': '1 height', 'Knob 8': '2 across', 'Fader 8': '2 height',
  'Marker ◀': '1 up', Stop: '1 left', Play: '1 down', Record: '1 right', Cycle: 'pause', // like the arrow keys of a computer
  Forward: '1 boost', Rewind: '1 laser', // left of them, for the other hand
  'M 7': '2 up', 'R 6': '2 left', 'R 7': '2 down', 'R 8': '2 right',
  'Fader 2': 'speed', 'Fader 3': 'brightness', 'Fader 4': 'colour', 'Fader 5': 'size', 'Fader 6': 'spin', 'Knob 5': 'turn', 'Knob 6': 'tilt', 'Knob 7': 'roll',
  'Track ◀': 'previous', 'Track ▶': 'next',
};
// The patterns in the order of the page. There are more patterns than buttons: the last ones, for people who write code, are reached with Track ▶
const NANO_PATTERNS = ['S 1', 'S 2', 'S 3', 'S 4', 'S 5', 'S 6', 'S 7', 'S 8', 'M 1', 'M 2', 'M 3', 'M 4', 'M 5', 'M 6', 'R 1', 'R 2', 'R 3', 'R 4', 'R 5', 'Marker set', 'Marker ▶', 'M 8'];
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const nano = {
  fits: name => /nanoKONTROL2/i.test(name),
  name: c => c.kind === 'knob' && NANO[c.number],
  does(c, presets) {
    const name = this.name(c), at = NANO_PATTERNS.indexOf(name);
    return at < 0 ? NANO_DOES[name] : presets[at] && `show ${presets[at].id}`;
  },
};
const any = {
  fits: () => true,
  name: c => (c.kind === 'wheel' ? 'Pitch wheel' : c.kind === 'program' ? `Program ${c.number + 1}` : c.kind === 'knob' ? `Control ${c.number}`
    : c.channel === 10 ? `Pad ${c.number}` : `Key ${NOTES[c.number % 12]}${Math.floor(c.number / 12) - 1}`),
  does(c, presets) {
    if (c.kind === 'program') return presets[c.number] && `show ${presets[c.number].id}`;
    if (c.kind === 'wheel') return '1 height';
    if (c.kind === 'knob') { // the numbers of the eight knobs on many small controllers. 1 is also the modulation wheel
      const at = [1, 21, 70].map(first => c.number - first).find(i => i >= 0 && i < 8);
      return ['1 across', '1 height', 'speed', 'brightness', 'colour', 'size', '2 across', '2 height'][at];
    }
    if (c.channel === 10) { // pads, 4 in a row from 36 at the bottom left: two rows for each player
      const at = c.number - 36, name = { 0: 'left', 1: 'down', 2: 'right', 3: 'pause', 5: 'up', 6: 'laser', 7: 'boost' }[at & 7];
      return at < 0 || at > 15 || !name ? undefined : name === 'pause' ? name : `${at < 8 ? 1 : 2} ${name}`;
    }
    const name = { 0: 'left', 1: 'up', 2: 'down', 3: 'up', 4: 'right', 7: 'pause', 9: 'laser', 11: 'boost' }[c.number % 12]; // C, D and E, and the black keys between them. G, A and B
    return name && (name === 'pause' ? name : `${c.number < MIDDLE_C ? 1 : 2} ${name}`);
  },
};
export const layoutOf = name => [nano, any].find(l => l.fits(name));
const idOf = c => `${c.kind} ${c.number} ${c.channel}`;

// Takes the messages of all devices and moves the page.
//   input(player, what, down)  as in app.js: a key, or the place of a paddle
//   set({ speed: 0.5, ... })   settings as places from 0 to 1, at(name) tells where one stands now
//   turn(axis, degrees)        the 3D model
//   show(id), step(by)         a preset, or the next one
//   changed()                  the panel shows something old
export function createDesk({ presets, input, set, at, turn, show, step, changed = () => {}, store }) {
  const devices = new Map(), goals = new Map(), turned = {}; // goals: where the settings and paddles should go with the next pictures
  let learning = null, last = null, news = '';

  function add(id, name) { // or it is back
    let d = devices.get(id) ?? [...devices.values()].find(o => o.name === name && !o.here); // some browsers give it a new id
    if (d) { devices.delete(d.id); devices.set(d.id = id, d); }
    else {
      const same = [...devices.values()].filter(o => o.name === name).length, label = same ? `${name} (${same + 1})` : name;
      d = { id, name, label, layout: layoutOf(name), read: createReader(), down: new Map(), used: false, seat: 0, own: {}, fixed: false, pads: false, ...store.get('midi:' + label, {}) };
      devices.set(id, d);
    }
    d.here = true;
    changed();
  }
  function remove(id) {
    const d = devices.get(id);
    if (!d?.here) return;
    d.here = false;
    silence(d);
    changed();
  }
  const save = d => store.set('midi:' + d.label, { own: d.own, ...(d.fixed && { fixed: true, seat: d.seat }) });

  // One controller is for both players, each has one half. With the second one that is used, everybody has an own one.
  function sit(d) {
    if (d.used) return;
    d.used = true;
    const others = [...devices.values()].filter(o => o !== d && o.here && o.used);
    if (others.length === 1 && !others[0].seat && !others[0].fixed) others[0].seat = 1;
    if (others.length && !d.fixed) d.seat = [1, 2].find(s => !others.some(o => o.seat === s)) ?? 0;
  }
  function doing(d, c) { // own assignments count as they are, the default layout follows the seat
    const own = d.own[idOf(c)];
    if (own !== undefined) return own;
    const action = d.layout.does(c, presets) ?? '';
    return d.seat && /^\d /.test(action) ? d.seat + action.slice(1) : action;
  }

  function hear(id, bytes) {
    const d = devices.get(id);
    if (!d?.here) return;
    for (const c of d.read(bytes)) {
      if (c.kind === 'silence') { silence(d); continue; }
      sit(d);
      if (c.kind === 'note') d.pads = c.channel === 10;
      if (learning && learn(d, c)) continue;
      const action = doing(d, c);
      last = { device: d, control: c, action };
      act(d, c, action);
    }
    changed();
  }
  function act(d, c, action) {
    const key = idOf(c);
    if (isPlace(action) && c.kind !== 'note' && c.kind !== 'program') return void goals.set(action, c.value);
    if (!c.on) return release(d, key);
    if (d.down.has(key)) return; // a fader on its way up
    if (c.kind !== 'program') d.down.set(key, action); // that one has no end
    if (action === 'pause') input(1, 'pause');
    else if (action === 'next' || action === 'previous') step(action === 'next' ? 1 : -1);
    else if (action.startsWith('show ')) show(action.slice(5));
    else if (/^\d (left|right|up|down|boost|laser|turn|tip)$/.test(action)) { input(+action[0], action.slice(2), true); if (c.kind === 'program') input(+action[0], action.slice(2), false); }
  }
  function release(d, key) {
    const action = d.down.get(key);
    d.down.delete(key);
    if (/^\d /.test(action) && !isPlace(action) && ![...devices.values()].some(o => [...o.down.values()].includes(action))) input(+action[0], action.slice(2), false); // unless another one is held for the same
  }
  function silence(d) { for (const key of [...d.down.keys()]) release(d, key); }

  // Once per picture: however many messages arrived, each thing changes at most once.
  function frame() {
    if (!goals.size) return;
    const places = {}, values = {};
    for (const [action, goal] of goals) {
      const [player, axis] = action.split(' ');
      if (axis) (places[player] ??= {})[axis === 'across' ? 'x' : 'y'] = axis === 'across' ? goal : 1 - goal; // a fader goes up, y goes down
      else if (action === 'turn' || action === 'tilt' || action === 'roll') {
        const now = Math.round(goal * 360 / TURN) * TURN, before = turned[action];
        turned[action] = now;
        if (before !== undefined && now !== before) turn(action, now - before); // the first movement only tells where the knob stands
      } else if (action === 'colour') values.colour = goal;
      else {
        const now = at(action), way = goal - now;
        values[action] = Math.abs(way) < GLIDE * 1.01 ? goal : now + Math.sign(way) * GLIDE;
        if (values[action] !== goal) continue; // goes on with the next picture
      }
      goals.delete(action);
    }
    for (const player in places) input(+player, places[player]);
    if (Object.keys(values).length) set(values);
  }

  // Assigning: the next control that is moved does this from now on.
  function assign(action) { // null stops waiting
    for (const d of devices.values()) silence(d);
    learning = action === null ? null : { action, first: new Map() };
    news = '';
    changed();
  }
  function learn(d, c) {
    const { action, first } = learning, key = idOf(c);
    if (!isPlace(action)) { if (!c.on) return true; } // let go, or the lower half of a fader
    else if (c.kind === 'note' || c.kind === 'program') { news = 'That is a key. This needs a knob or a fader.'; return true; }
    else {
      if (!first.has(key)) first.set(key, c.value);
      if (Math.abs(c.value - first.get(key)) < 0.04) return true; // a fader that only trembles
    }
    d.own[key] = action;
    save(d);
    learning = null;
    news = `${nameOf(d, c)}: ${describe(action)}`;
    d.down.set(key, ''); // until it is let go it does nothing yet
    return true;
  }
  function reset(id) { const d = devices.get(id); silence(d); d.own = {}; save(d); news = ''; changed(); }
  function seat(id, n) { const d = devices.get(id); silence(d); d.seat = n; d.fixed = true; save(d); changed(); }

  const names = new Map(actions(presets).flatMap(([title, list]) => list.map(([id, name]) => [id, /^(Player|3D)/.test(title) ? `${title}, ${name.toLowerCase()}` : name])));
  const describe = action => (action ? names.get(action) ?? 'Nothing' : 'Nothing');
  const nameOf = (d, c) => d.layout.name(c) || any.name(c);
  function controls(d) { // for every action the names of its controls, the ones next to the middle of a keyboard first
    const found = {};
    const put = c => { const list = found[doing(d, c)] ??= [], name = nameOf(d, c); if (!list.includes(name)) list.push(name); };
    for (const id in d.own) { const [kind, number, channel] = id.split(' '); put({ kind, number: +number, channel: +channel }); }
    for (let i = 0; i < 128; i++) put({ kind: 'knob', number: i, channel: 1 });
    put({ kind: 'wheel', number: 0, channel: 1 });
    for (let i = 0; i < 128; i++) put({ kind: 'note', number: i % 2 ? MIDDLE_C - (i + 1) / 2 : MIDDLE_C + i / 2, channel: d.pads ? 10 : 1 });
    return found;
  }

  return { add, remove, hear, frame, assign, reset, seat, describe, controls,
    get devices() { return [...devices.values()]; }, get learning() { return learning?.action ?? null; }, get news() { return news; },
    get last() { return last && { ...last, name: nameOf(last.device, last.control), does: describe(last.action) }; } };
}

const NO_MIDI = 'This browser cannot use MIDI. Chrome, Edge and Firefox on a computer can, and Chrome on Android. Safari cannot, and on iPhones and iPads no browser can.';
const REFUSED = 'MIDI is not allowed for this page. To change that, press the symbol left of the address, allow MIDI devices there and press the button again.';
const FIREFOX = 'Firefox did not allow it. It says no by itself if no MIDI device is plugged in, so plug it in first. Then press the button again and accept the small add-on that Firefox offers for this page.';
const WRONG_MODE = 'This nanoKONTROL2 is set to a mode for music programs. Unplug it, hold SET MARKER and CYCLE, and plug it in again.';

// app: presets, input(player, what, down), take(...names) after the fields of these settings were changed, turn(axis, degrees), show(id), step(by)
export function createMidi($, store, app) {
  let access = null, due = 0, trouble = '', drawn = '';
  const ports = new Map(), busy = new Map(); // that we listen to, and the names of those that another program keeps
  const share = field => (field.value - field.min) / (field.max - field.min);
  const desk = createDesk({ ...app, store, at: name => share($(name)), changed: () => { due ||= requestAnimationFrame(draw); },
    set(values) {
      for (const name in values) { const field = $(name); field.value = name === 'colour' ? hue(values[name]) : +field.min + values[name] * (field.max - field.min); }
      app.take(...Object.keys(values));
    } });

  async function connect() {
    $('midiGo').disabled = true;
    const asking = setTimeout(() => say('If the browser asks, press "Allow".'), 500);
    try {
      access = await navigator.requestMIDIAccess();
      trouble = '';
      store.set('midi', true);
      access.onstatechange = look;
      look();
    } catch (e) {
      trouble = !/NotAllowed|Security/.test(e.name) ? `MIDI does not work here right now: ${e.message}` : /Firefox/.test(navigator.userAgent) ? FIREFOX : REFUSED;
    }
    clearTimeout(asking);
    $('midiGo').disabled = false;
    draw();
  }
  function look() { // what is plugged in now
    const here = [...access.inputs.values()].filter(p => p.state === 'connected' && !/^Midi Through/i.test(p.name)); // Linux always has that one
    for (const id of [...ports.keys()]) if (!here.some(p => p.id === id)) { ports.delete(id); busy.delete(id); desk.remove(id); }
    for (const port of here) {
      if (ports.has(port.id)) continue;
      const name = port.name || 'MIDI device';
      ports.set(port.id, port);
      desk.add(port.id, name);
      port.onmidimessage = e => desk.hear(port.id, e.data);
      port.open().catch(() => { busy.set(port.id, name); draw(); });
    }
    draw();
  }
  function disconnect() {
    access.onstatechange = null;
    for (const [id, port] of ports) { port.onmidimessage = null; port.close(); desk.remove(id); }
    ports.clear(); busy.clear();
    access = null;
    desk.assign(null);
    store.set('midi', false);
    draw();
  }

  // the panel
  const say = text => { $('midiState').textContent = text; $('midiState').hidden = !text; };
  function state(list, last) { // what the visitor should know or do, or nothing
    if (!navigator.requestMIDIAccess) return NO_MIDI;
    if (!access) return trouble;
    if (busy.size) return `${[...busy.values()].join(' and ')} is used by another program. Close that program, then plug the device in again.`;
    if (!list.length) return 'Plug in a MIDI device and it appears here.';
    return last?.device.layout === nano && last.control.kind !== 'knob' ? WRONG_MODE : '';
  }
  function draw() {
    cancelAnimationFrame(due); due = 0;
    if (!$('midi').open) return;
    const list = desk.devices.filter(d => d.here), { last, learning } = desk, recent = last?.device.here ? last.device : list[0];
    $('midiGo').hidden = Boolean(access) || !navigator.requestMIDIAccess;
    $('midiBody').hidden = !access;
    say(state(list, last));
    $('midiLast').hidden = $('midiAssign').hidden = !list.length;
    $('midiName').textContent = last ? last.name : 'Move something';
    $('midiDoes').textContent = last ? last.does : 'and see what it does';
    $('midiLast').style.setProperty('--at', last ? last.control.value : 0);
    $('midiNews').textContent = desk.news || (learning === null ? '' : `Now move a control or press a key. It will be: ${desk.describe(learning)}.`);
    $('midiStop').hidden = learning === null;
    if (learning === null) $('midiAction').value = 'none';
    const now = JSON.stringify([list.map(d => [d.id, d.seat, d.own]), recent?.id, recent?.pads]);
    if (now === drawn) return; // the rest changes seldom, and an open list must stay open
    drawn = now;
    $('midiDevices').replaceChildren(...list.map(row));
    if (recent) fillActions(recent);
  }
  function row(d) {
    const li = document.createElement('li'), label = document.createElement('label'), select = document.createElement('select');
    select.append(...['Both players', 'Player 1', 'Player 2'].map((name, n) => new Option(name, n, false, n === d.seat)));
    select.onchange = () => desk.seat(d.id, +select.value);
    label.append(d.label, select);
    li.append(label);
    if (Object.keys(d.own).length) {
      const back = document.createElement('button');
      back.className = 'quiet'; back.textContent = 'Back to the default layout';
      back.onclick = () => desk.reset(d.id);
      li.append(back);
    }
    return li;
  }
  function fillActions(d) { // each with the controls that do it already
    const by = desk.controls(d);
    $('midiAction').replaceChildren(new Option('Choose what it should do', 'none'), ...actions(app.presets).map(([title, list]) => {
      const group = document.createElement('optgroup');
      group.label = title;
      group.append(...list.map(([id, name]) => new Option(id && by[id] ? `${name} (${by[id].slice(0, 2).join(', ')})` : name, id)));
      return group;
    }));
    $('midiAction').value = desk.learning ?? 'none';
  }
  $('midiGo').onclick = connect;
  $('midiOff').onclick = disconnect;
  $('midiStop').onclick = () => desk.assign(null);
  $('midiAction').onchange = e => desk.assign(e.target.value === 'none' ? null : e.target.value);
  $('midi').addEventListener('toggle', draw);
  draw();
  if (navigator.requestMIDIAccess && store.get('midi')) navigator.permissions?.query({ name: 'midi' }).then(p => { if (p.state === 'granted') connect(); }, () => {}); // no question comes, so no press is needed
  return { frame: desk.frame };
}
function hue(v) { // 0 and 1 are red
  return '#' + [0, 8, 4].map(n => { const k = (n + v * 12) % 12; return Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join('');
}

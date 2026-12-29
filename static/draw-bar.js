// The drawing area below the picture: finger, pen and mouse, tools, undo, the shelf and links. draw.js knows the strokes, draw-body.js makes them light up in the box.
// The Game of life uses the painting in space too, for "My drawing": then every LED with a colour is a living cell, and patterns.js shows it.
import { N, NONE, depths, led, SIZES, LINK, SPIN, THICK, toPoint, simplify, curve, paint, sheetOf, across, makeHistory, pack, unpack, forLink } from './draw.js';

const HOME = 'https://busssard.github.io/voxelbox_webapp/'; // a link to 127.0.0.1 would not help anybody else
const TINTS = { Red: '#ff2412', Orange: '#ff7a00', Yellow: '#ffd000', Green: '#22e03c', Turquoise: '#00e0d0', Blue: '#2a5cff', Violet: '#9a30ff', Pink: '#ff3296', White: '#fff0dc' };
const EXAMPLES = { // drawn with this page, a butterfly, a cat, a goblet and a tree
  butterfly: 'AQAMAwf_Mpb_egD_0ACaMP8A4NAqXP__8NyQAAlbYA8vJS8pCxcSADAWNCYSPAGSATxMlAICNUMKCpADB1t1NQIlHgAwICAiDxo5kgREkJQFAUCQlAYCaFAAiAEQA2NDCyUTGQ',
  cat: 'AQQMAwT_egD_MpYi4Dz_8NyUAAloOy8ALy8TDgFMDTAOQCw2ShSQAQI8NAAglAICTWAAEJABAWh8kAMEZIQNEhMACw8QAj57MQs',
  goblet: 'AQEMAwMA4ND_Mpb_0ACQAAiUJAJIEzYrIBEQADoSGD4QkAECbDxAABJsUJACAmyLEgA',
  tree: 'AQIGAQYi4DwQsGCwUBD_JBL_0AD_MpbAJwEAD61oDTwlMDcaOwA3GSUvDTsOOyYvOBk8ADgaJjAOPAJoaMAcAQEPgmgFFg0SEwoXABMJDREFFQYVDhEUCRgAFAoOEgYWAmhowBsBAA-VaAkmFyAjEicAIxEXHwklCiUYHyQRKAAkEhggCiYCaGjAGgEBD51oCS4dJCkULwApEx0jCS0KLR4jKhMwACoUHiQKLgJoaMAZAQAPoGgLMB0oLRYvAC0VHScLLwwvHicuFTAALhYeKAwwAmhowBgBAQ-daAkuHSQpFC8AKRMdIwktCi0eIyoTMAAqFB4kCi4CaGjAFwEAD5VoCSYXICMSJwAjERcfCSUKJRgfJBEoACQSGCAKJgJoaMAWAQEPg2gDGA8SFQwXABULDxEDFwQXEBEWCxgAFgwQEgQYAmho5AkBAgJoWACgAfQEAQMBSEB0KwEBUEjEBQEEATinxA0BBQGIpw',
};
const MODES = { turn: 'Turning', wheel: "Potter's wheel", space: 'Paint in space' };
const PLACES = [ // the sheet of glass in the painting in space: its name, where it leads to, and where to look at it from
  ['Front', 'Paint from the front', 'front to back', { yaw: 0.32, pitch: 0.16, dist: 37 }],
  ['Above', 'Paint from above', 'top to bottom', { yaw: 0.25, pitch: 0.95, dist: 44 }],
  ['Side', 'Paint from the right', 'right to left', { yaw: 1.25, pitch: 0.16, dist: 37 }],
];
const START = { turn: 'Draw here', wheel: 'Draw one side of a vase', space: 'Paint on this layer', life: 'Draw living cells here' };
const ICONS = {
  brush: 'M20 3L10 13M8 13c-3 0-3 4-5 6 4 1.500 8 .5 8-3 0-2-1.500-3-3-3z', eraser: 'M9 20L3 14 14 3l7 7L11 20zM8 9l7 7M9 20h12', fill: 'M11 3l8 8-8 8-8-8zM19 14c2 3 2 5 0 5s-2-2 0-5zM3 11h16',
  mirror: 'M12 2v20M9 6L3 18h6zM15 6l6 12h-6z', twin: 'M3 8l6-4v12l-6 4zM15 8l6-4v12l-6 4z', undo: 'M8 4L3 9l5 5M3 9h11a6 6 0 010 11h-4', redo: 'M16 4l5 5-5 5M21 9H10a6 6 0 000 11h4', clear: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
const button = (id, name, tip = name) => `<button id="${id}" aria-label="${name}" title="${tip}">${icon(id.slice(4).toLowerCase())}</button>`;
const hex = c => '#' + c.toString(16).padStart(6, '0');

export function createDraw($, { store, send: post, say, view }) {
  const area = $('drawer');
  area.innerHTML = `
    <div id="drawWay" class="choice" role="radiogroup" aria-label="What the drawing becomes">${Object.entries(MODES).map(([id, name]) => `<button role="radio" data-way="${id}">${name}</button>`).join('')}</div>
    <div id="drawLife" class="choice" role="radiogroup" aria-label="Draw or watch"><button id="lifeDraw" role="radio">Draw</button><button id="lifeGo" role="radio">Let it live</button></div>
    <div id="drawSheet" hidden>
      <span class="choice" role="radiogroup" aria-label="Where the layer stands">${PLACES.map(([name, tip], i) => `<button role="radio" data-side="${i}" aria-label="${tip}" title="${tip}">${name}</button>`).join('')}</span>
      <label><span id="drawDeepName"></span><input id="drawDeep" type="range" min="0" max="${N - 1}"><output id="drawDeepOut"></output></label>
    </div>
    <div id="padRoom"><canvas id="drawPad" aria-label="Drawing area. Draw with the finger, a pen or the mouse."></canvas><p id="drawHint"></p></div>
    <div id="drawTints" role="radiogroup" aria-label="Colour">${Object.entries(TINTS).map(([name, c]) => `<button role="radio" data-tint="${c}" aria-label="${name}" title="${name}" style="--tint:${c}"></button>`).join('')}<label title="Any colour"><input type="color" id="drawTint" aria-label="Any colour"></label></div>
    <div id="drawTools">
      <span role="radiogroup" aria-label="Tool">${['Brush', 'Eraser', 'Fill'].map(t => button('draw' + t, t)).join('')}</span>
      <span role="radiogroup" aria-label="Size of the brush">${SIZES.map(s => `<button role="radio" data-size="${s}" aria-label="${s} LED${s > 1 ? 's' : ''} wide" title="${s} LED${s > 1 ? 's' : ''} wide"></button>`).join('')}</span>
      <span>${button('drawMirror', 'Mirror left and right')}${button('drawTwin', 'Mirror front and back')}</span>
      <span>${button('drawUndo', 'Undo', 'Undo (Ctrl+Z)')}${button('drawRedo', 'Redo', 'Redo (Ctrl+Y)')}${button('drawClear', 'Clear')}</span>
    </div>
    <div id="drawSettings" class="settings">
      <label>Turns per minute <output id="drawSpinOut"></output><input id="drawSpin" type="range" min="0" max="${SPIN}"></label>
      <label id="drawThickRow"><span id="drawThickName"></span> <output id="drawThickOut"></output><input id="drawThick" type="range" min="1" max="${THICK}"></label>
      <label id="drawPuffRow">Blow it up like a balloon <input id="drawPuff" type="checkbox"></label>
      <label>Show again how it was drawn <input id="drawAgain" type="checkbox"></label>
    </div>
    <div id="drawShelf"><button id="drawKeep" class="quiet"></button><button id="drawShare" class="quiet">Share as a link</button><div id="drawKept" role="group" aria-label="Kept drawings"></div></div>`;

  const pad = $('drawPad'), g = pad.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const saved = store.get('draw', {}), tools = { draw: { name: 'brush', size: 2, colour: 0xff3296, mirror: false, twin: false, side: 0, deep: 9, ...store.get('draw:tool', {}) },
    life: { name: 'brush', size: 2, mirror: false, twin: false, ...store.get('life:tool', {}), colour: 0xffe680, side: 0, deep: 0 } }; // for the Game of life, always from the first layer. Thinner lines die out at once
  const blank = way => ({ look: { way, spin: way === 'space' ? 6 : 12, thick: way === 'space' ? 1 : 3, puff: false, again: false }, strokes: [] });
  // the first two ways share one drawing, the painting in space is another one, and so are the first cells for the Game of life
  const sheets = Object.fromEntries(['turn', 'space', 'life'].map(id => {
    const old = unpack(saved[id]), drawing = old && (old.look.way === 'space') === (id !== 'turn') ? old : null;
    const first = drawing ?? unpack({ turn: EXAMPLES.butterfly, space: EXAMPLES.tree }[id]) ?? blank('space');
    return [id, { history: makeHistory(first), example: drawing ? null : first.strokes }]; // the first stroke replaces the example
  }));
  const send = m => { if (active) post(life ? world() : m); }, sample = d => d.history.now.strokes === d.example; // another preset must not hear about drawings
  let doc = sheets[saved.now === 'space' ? 'space' : 'turn'], active = false, picture, line = null, dirty = true, back = 0;
  let tool = tools.draw, life = false, lives = false, own = doc; // life: the drawing is for the Game of life. lives: it lives right now. own: the drawing of the painter meanwhile

  const look = () => doc.history.now.look, strokes = () => doc.history.now.strokes;
  const save = () => {
    const text = Object.fromEntries(Object.entries(sheets).filter(([, d]) => !sample(d)).map(([id, d]) => [id, pack(d.history.now)]));
    try { store.set('draw', { ...text, now: (life ? own : doc) === sheets.space ? 'space' : 'turn' }); } catch { tell('The storage of this browser is full, so this drawing is not remembered.'); }
  };
  function tell(text) { say(text); clearTimeout(back); back = setTimeout(() => active && say(''), 6000); }

  // the drawing as it is now, for the box and for the page
  const inSpace = () => look().way === 'space';
  const place = () => ({ side: tool.side, deep: tool.deep, thick: look().thick, twin: tool.twin }); // where the next stroke in space goes
  const glass = () => (inSpace() ? { side: tool.side, deeps: depths(place()), frames: tool.twin ? [tool.deep, N - 1 - tool.deep] : [tool.deep] } : null);
  function world() { // all that the Game of life has to know, see hear() in patterns.js
    const cells = [], frame = [], { grid } = line?.now ?? picture;
    for (let i = 0; i < grid.length; i++) if (grid[i] !== NONE) cells.push(i);
    for (const d of glass().frames) for (let c = 0; c < N * N; c++) if (!(c % N % (N - 1)) || !(Math.floor(c / N) % (N - 1))) frame.push(led(tool.side, d, c));
    return { cells, frame, lives };
  }
  function setLives(on) { if (line) return; lives = on; send(); showTools(); }
  function refresh(now) {
    picture = now ?? paint(strokes());
    send({ look: look(), keep: 0, cells: picture.cells, colours: picture.colours, sheet: glass() });
    showTools(); if (!life) showTile(); save();
    dirty = true;
  }
  function change(strokes, now) { doc.history.change(strokes); refresh(now); }
  const undo = () => { if (!line && doc.history.undo()) refresh(); }, redo = () => { if (!line && doc.history.redo()) refresh(); };
  function setLook(news) { doc.history.look(news); send({ look: look(), ...('thick' in news && inSpace() && { sheet: glass() }) }); showTools(); save(); }

  // drawing
  let pen = 0; // when a pen was used last: then the hand that lies on the screen does not draw
  const spot = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N]; };
  function live() {
    const { points, ...rest } = line.stroke, stroke = { ...rest, points: simplify(points) };
    line.curve = curve(stroke.points);
    const now = paint([stroke], line.base), keep = line.base.cells.length;
    send({ keep, cells: now.cells.slice(keep), colours: now.colours.slice(keep), held: true });
    Object.assign(line, { now, done: stroke });
    dirty = true;
  }
  function begin(id, at) {
    const [x, y] = at.map(v => Math.min(N - 1, Math.max(0, Math.floor(v)))), takes = life && tool.name === 'brush' && picture.grid[led(tool.side, tool.deep, x + y * N)] !== NONE; // on a living cell the brush takes away
    lives = false;
    const stroke = { tool: takes ? 'eraser' : tool.name, size: tool.size, mirror: tool.mirror, ...(inSpace() && place()), points: [toPoint(...at)] };
    if (stroke.tool !== 'eraser') stroke.colour = tool.colour;
    const anew = sample(doc) && tool.name === 'brush'; // fill and eraser work on the example itself
    line = { id, stroke, anew, base: anew ? paint([]) : picture };
    send({ ...(anew && { keep: 0, cells: [], colours: [] }), sheet: glass() });
    live();
  }
  function go(places) {
    const { points } = line.stroke;
    for (const at of places) { const p = toPoint(...at), last = points.at(-1); if (p[0] !== last[0] || p[1] !== last[1]) points.push(p); }
    line.fresh = dirty = true; // worked out once per picture of the screen, however many points came in
  }
  pad.onpointerdown = e => {
    if (e.pointerType === 'pen') pen = e.timeStamp;
    if (line || e.button || (e.pointerType === 'touch' && pen && e.timeStamp - pen < 5000)) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    begin(e.pointerId, spot(e));
  };
  pad.onpointermove = e => {
    if (line?.id !== e.pointerId || tool.name === 'fill') return;
    if (e.pointerType === 'pen') pen = e.timeStamp;
    const list = e.getCoalescedEvents?.() ?? [];
    go((list.length ? list : [e]).map(spot));
  };
  const finish = keep => {
    if (!line) return;
    if (line.fresh && keep) live();
    const { done, now, base, anew } = line, changed = now.cells.length > base.cells.length;
    line = null;
    send({ held: false });
    if (keep && changed) change([...(anew ? [] : strokes()), done], now);
    else { refresh(); if (keep && done.tool === 'fill') tell('This shape is open somewhere, so nothing was filled. Close the gap and try again.'); }
  };
  pad.onpointerup = e => { if (line?.id === e.pointerId) finish(true); };
  pad.onpointercancel = e => { if (line?.id === e.pointerId) finish(false); };
  pad.oncontextmenu = e => e.preventDefault();

  // painting in space: the sheet of glass, and painting on it in the picture of the box itself
  function setSheet(news) {
    if (line) return;
    const turned = 'side' in news && news.side !== tool.side;
    setTool(news);
    send({ sheet: glass() });
    if (turned) view()?.lookFrom(PLACES[tool.side][3]);
  }
  const deeper = by => setSheet({ deep: Math.min(N - 1, Math.max(0, tool.deep + by)) });
  let rolled = 0, pending = 0, last = null;
  pad.onwheel = e => {
    if (!inSpace()) return;
    e.preventDefault();
    rolled += e.deltaMode ? Math.sign(e.deltaY) * 60 : e.deltaY; // a wheel turns in steps, a touchpad glides
    if (Math.abs(rolled) >= 50) { deeper(Math.sign(rolled)); rolled = 0; }
  };
  function onGlass(e, room = 0.3) { // where the pointer meets the sheet, or nothing beside it
    const { from, way } = view().ray(e.clientX, e.clientY), axis = 2 - tool.side, far = ((tool.side === 2 ? N - 1 - tool.deep : tool.deep) - from[axis]) / way[axis];
    if (!(far > 0) || Math.abs(way[axis]) < 0.05) return null; // looking along the glass
    const [x, y, z] = from.map((v, i) => v + far * way[i] + 0.5), at = [[x, y], [x, N - z], [z, y]][tool.side];
    return at.every(v => v > -room && v < N + room) ? at : null;
  }
  const grip = {
    down(e) {
      last = line ? null : onGlass(e);
      if (!last) return false;
      if (e.pointerType === 'touch') pending = setTimeout(() => { pending = 0; begin('glass', last); }, 90); else begin('glass', last); // a second finger means turning the view
      return true;
    },
    move(e) {
      const at = onGlass(e, 3);
      if (!at) return;
      last = at;
      if (line?.id === 'glass' && tool.name !== 'fill') go([at]);
    },
    up(cancelled) {
      if (pending) { clearTimeout(pending); pending = 0; if (!cancelled) begin('glass', last); }
      if (line?.id === 'glass') finish(!cancelled);
    },
    hover(e) { $('view').style.cursor = onGlass(e) ? 'crosshair' : ''; },
    turned() {},
  };

  // The page shows the LEDs themselves, joined to smooth shapes, and the line under the finger as it is drawn.
  function shapes(sheet, unit, alpha) {
    const paths = new Map(), at = c => [(c % N + 0.5) * unit, (Math.floor(c / N) + 0.5) * unit];
    for (let c = 0; c < N * N; c++) {
      const colour = sheet[c];
      if (colour === NONE) continue;
      if (!paths.has(colour)) paths.set(colour, new Path2D());
      const path = paths.get(colour), [x, y] = at(c);
      path.moveTo(x, y); path.lineTo(x, y);
      for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (c % N + a >= 0 && c % N + a < N && sheet[c + a + b * N] === colour) { path.moveTo(x, y); path.lineTo(...at(c + a + b * N)); }
    }
    g.globalAlpha = alpha;
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = unit * 1.06; // no gap between two colours
    for (const [colour, path] of paths) { g.strokeStyle = hex(colour); g.stroke(path); }
    g.globalAlpha = 1;
  }
  function draw() {
    if (!active) return;
    requestAnimationFrame(draw);
    if (line?.fresh) { line.fresh = false; live(); }
    const wide = Math.round(pad.clientWidth * Math.min(devicePixelRatio, 2));
    if (pad.width !== wide) { pad.width = pad.height = wide; dirty = true; }
    if (!dirty || !wide) return;
    dirty = false;
    const unit = wide / N, sheet = sheetOf((line?.now ?? picture).grid, ...(inSpace() ? [tool.side, tool.deep] : [])), css = getComputedStyle(pad);
    g.clearRect(0, 0, wide, wide);
    if (tool.mirror || look().way === 'wheel') { g.fillStyle = css.getPropertyValue('--line'); g.globalAlpha = 0.45; for (let y = 0; y < N; y += 0.5) g.fillRect(wide / 2 - unit * 0.03, y * unit, unit * 0.06, unit * 0.25); g.globalAlpha = 1; }
    if (look().way === 'wheel') shapes(sheet.map((v, c) => (v === NONE ? sheet[across(c)] : v)), unit, 0.22); // the other half of the body
    if (inSpace()) { // what lies behind shines through like on tracing paper, what lies in front has rings
      const { grid } = line?.now ?? picture, { side, deep } = tool, shine = [1, 2, 3].map(() => new Int32Array(N * N).fill(NONE));
      for (let c = 0; c < N * N; c++) for (let d = deep + 1; d < N; d++) { const v = grid[led(side, d, c)]; if (v !== NONE) { shine[Math.min(2, Math.floor((d - deep) / 2))][c] = v; break; } }
      shine.forEach((s, i) => shapes(s, unit, [0.36, 0.22, 0.12][i]));
      if (deep) sheetOf(grid, side, deep - 1).forEach((v, c) => {
        if (v === NONE || sheet[c] !== NONE) return;
        g.strokeStyle = hex(v); g.lineWidth = unit * 0.07; g.beginPath(); g.arc((c % N + 0.5) * unit, (Math.floor(c / N) + 0.5) * unit, unit * 0.3, 0, 7); g.stroke();
      });
    }
    shapes(sheet, unit, 1);
    if (line?.curve && line.done.tool !== 'fill') {
      g.lineCap = g.lineJoin = 'round';
      g.lineWidth = unit * tool.size;
      g.strokeStyle = line.done.tool === 'eraser' ? css.getPropertyValue('--field') : hex(tool.colour);
      g.beginPath();
      for (const [x, y] of line.curve) g.lineTo(x * unit, y * unit);
      if (line.curve.length === 1) g.lineTo(line.curve[0][0] * unit, line.curve[0][1] * unit);
      g.stroke();
    }
    for (let c = 0; c < N * N; c++) { // one dot for each LED, brighter where it is lit
      g.fillStyle = sheet[c] === NONE ? css.color : '#fff';
      g.globalAlpha = sheet[c] === NONE ? 0.24 : 0.55;
      g.beginPath();
      g.arc((c % N + 0.5) * unit, (Math.floor(c / N) + 0.5) * unit, unit * (sheet[c] === NONE ? 0.07 : 0.1), 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // tools
  function lookAt() { // the place to look from, and whether one can paint on the box itself
    view()?.lookFrom(PLACES[inSpace() ? tool.side : 0][3]);
    view()?.grip(inSpace() ? grip : null);
    if (!inSpace()) $('view').style.cursor = '';
    else if (sample(doc) && !life) tell('You can also paint straight on the glass frame here.');
  }
  const check = (list, is) => { for (const b of list) b.setAttribute('aria-checked', is(b)); };
  function showTools() {
    const l = look();
    check($('drawWay').children, b => b.dataset.way === l.way);
    for (const id of ['drawWay', 'drawTints', 'drawSettings', 'drawShelf']) $(id).hidden = life;
    $('drawLife').hidden = !life;
    check($('drawLife').children, b => (b.id === 'lifeGo') === lives);
    $('lifeGo').disabled = picture.grid.every(c => c === NONE);
    check($('drawTints').querySelectorAll('button'), b => b.dataset.tint === hex(tool.colour));
    const own = !Object.values(TINTS).includes(hex(tool.colour));
    $('drawTint').value = hex(tool.colour);
    $('drawTint').parentElement.classList.toggle('own', own);
    check($('drawTools').querySelectorAll('[data-size]'), b => +b.dataset.size === tool.size);
    for (const name of ['brush', 'eraser', 'fill']) { const b = $('draw' + name[0].toUpperCase() + name.slice(1)); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', tool.name === name); }
    $('drawMirror').setAttribute('aria-pressed', tool.mirror);
    $('drawUndo').disabled = !doc.history.canUndo; $('drawRedo').disabled = !doc.history.canRedo; $('drawClear').disabled = !strokes().length;
    $('drawHint').textContent = !strokes().length || sample(doc) ? START[life ? 'life' : l.way] : '';
    $('drawSpin').value = l.spin; $('drawSpinOut').value = l.spin || 'still';
    $('drawThick').value = l.thick; $('drawThickOut').value = `${l.thick} LED${l.thick > 1 ? 's' : ''}`;
    $('drawPuff').checked = l.puff; $('drawAgain').checked = l.again;
    $('drawThickName').textContent = l.way === 'space' ? 'Brush goes through' : 'Thickness';
    if (l.way === 'space') $('drawThickOut').value = `${l.thick} layer${l.thick > 1 ? 's' : ''}`;
    $('drawTwin').setAttribute('aria-pressed', tool.twin);
    $('drawTwin').hidden = $('drawSheet').hidden = l.way !== 'space';
    document.body.classList.toggle('inspace', active && l.way === 'space');
    check($('drawSheet').querySelectorAll('button'), b => +b.dataset.side === tool.side);
    $('drawDeep').value = tool.deep; $('drawDeepOut').value = tool.deep + 1; $('drawDeepName').textContent = `Layer, ${PLACES[tool.side][2]}`;
    $('drawThickRow').hidden = l.way === 'wheel' || (l.way === 'turn' && l.puff); $('drawPuffRow').hidden = l.way !== 'turn';
    showShelf();
  }
  const setTool = news => { Object.assign(tool, news); store.set(life ? 'life:tool' : 'draw:tool', tool); dirty = true; showTools(); };
  for (const b of $('drawWay').children) b.onclick = () => { doc = sheets[b.dataset.way === 'space' ? 'space' : 'turn']; doc.history.look({ way: b.dataset.way }); refresh(); lookAt(); };
  $('lifeDraw').onclick = () => setLives(false);
  $('lifeGo').onclick = () => setLives(true);
  $('drawLife').onkeydown = e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }; // holding Enter must not flicker
  for (const b of $('drawSheet').querySelectorAll('button')) b.onclick = () => setSheet({ side: +b.dataset.side });
  $('drawDeep').oninput = e => setSheet({ deep: +e.target.value });
  $('drawTwin').onclick = () => setSheet({ twin: !tool.twin });
  for (const b of $('drawTints').querySelectorAll('button')) b.onclick = () => setTool({ colour: parseInt(b.dataset.tint.slice(1), 16), name: tool.name === 'eraser' ? 'brush' : tool.name });
  $('drawTint').oninput = e => setTool({ colour: parseInt(e.target.value.slice(1), 16), name: tool.name === 'eraser' ? 'brush' : tool.name });
  for (const b of $('drawTools').querySelectorAll('[data-size]')) b.onclick = () => setTool({ size: +b.dataset.size, name: tool.name === 'fill' ? 'brush' : tool.name });
  $('drawBrush').onclick = () => setTool({ name: 'brush' });
  $('drawEraser').onclick = () => setTool({ name: 'eraser' });
  $('drawFill').onclick = () => setTool({ name: 'fill' });
  $('drawMirror').onclick = () => setTool({ mirror: !tool.mirror });
  $('drawUndo').onclick = undo; $('drawRedo').onclick = redo;
  $('drawClear').onclick = () => change([]);
  $('drawSpin').oninput = e => setLook({ spin: +e.target.value });
  $('drawThick').oninput = e => setLook({ thick: +e.target.value });
  $('drawPuff').onchange = e => setLook({ puff: e.target.checked });
  $('drawAgain').onchange = e => setLook({ again: e.target.checked });
  window.addEventListener('keydown', e => {
    if (!active || !(e.ctrlKey || e.metaKey) || e.altKey || e.target.matches?.('textarea, input:not([type=checkbox], [type=range], [type=color])')) return;
    const key = e.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    e.preventDefault();
    if (key === 'y' || e.shiftKey) redo(); else undo();
  });

  // the shelf and links
  const kept = () => store.get('draw:shelf', []).filter(t => typeof t === 'string');
  function thumb(canvas, drawing) {
    const { grid } = drawing, data = new ImageData(N, N);
    for (let i = 0; i < grid.length; i++) if (grid[i] !== NONE) { const o = i % 400 * 4; if (!data.data[o + 3]) data.data.set([grid[i] >> 16, grid[i] >> 8 & 255, grid[i] & 255, 255], o); }
    canvas.width = canvas.height = N;
    canvas.getContext('2d').putImageData(data, 0, 0);
  }
  function showTile() { const c = document.querySelector('[data-id=draw] canvas'); if (c && doc) thumb(c, picture); }
  function open(drawing) { // from the shelf or a link. The drawing before comes back with Undo
    doc = sheets[drawing.look.way === 'space' ? 'space' : 'turn'];
    doc.history.open(drawing);
    refresh();
    if (active) lookAt();
  }
  let shown = '';
  function showShelf() {
    const list = kept(), now = pack(doc.history.now), mine = list.includes(now);
    $('drawKeep').textContent = mine ? 'Take off the shelf' : 'Put on the shelf';
    $('drawKeep').disabled = !strokes().length || (sample(doc) && !mine);
    $('drawShare').disabled = !strokes().length;
    const press = () => { for (const b of $('drawKept').children) b.setAttribute('aria-pressed', b.dataset.text === now); };
    if (shown === list.join() && $('drawKept').children.length) return press(); // the small pictures are drawn only when the shelf changes
    shown = list.join();
    $('drawKept').replaceChildren(...[...list, ...Object.values(EXAMPLES).filter(t => !list.includes(t))].flatMap((text, i) => {
      const drawing = unpack(text);
      if (!drawing) return [];
      const b = document.createElement('button'), c = document.createElement('canvas');
      b.setAttribute('aria-label', `${i < list.length ? 'Drawing' : 'Example'} ${i + 1}, ${MODES[drawing.look.way]}`);
      b.dataset.text = text;
      thumb(c, paint(drawing.strokes));
      b.append(c);
      b.onclick = () => { if (text !== pack(doc.history.now)) open(drawing); };
      return [b];
    }));
    press();
  }
  $('drawKeep').onclick = () => {
    const now = pack(doc.history.now), list = kept();
    try { store.set('draw:shelf', list.includes(now) ? list.filter(t => t !== now) : [now, ...list]); } catch { return tell('The storage of this browser is full. Take a drawing off the shelf first.'); }
    showShelf();
  };
  $('drawShare').onclick = async () => {
    const base = (location.protocol === 'https:' ? location.origin + location.pathname : HOME) + '#draw=', link = forLink(doc.history.now, LINK - base.length);
    if (!link) return tell('This painting is too large for a link.');
    const url = base + link.text, note = link.whole ? '' : ' There were too many strokes for a link, so it holds the finished picture without the order of the strokes.';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); tell(`The link is copied, ${url.length} characters. The drawing is inside the link itself.${note}`); }
    } catch (e) { if (e.name !== 'AbortError') prompt('Copy this link', url); }
  };
  function fromLink() { // whether the address holds a drawing. Then it is taken out of the address
    const text = /^#draw=(.*)$/s.exec(location.hash)?.[1];
    if (text === undefined) return false;
    history.replaceState(null, '', location.pathname + location.search);
    const drawing = text.length <= LINK ? unpack(text) : null;
    if (!drawing) { tell('This link does not hold a drawing that can be read.'); return true; }
    const id = drawing.look.way === 'space' ? 'space' : 'turn', own = pack(sheets[id].history.now);
    if (!sample(sheets[id]) && sheets[id].history.now.strokes.length && !kept().includes(own)) try { store.set('draw:shelf', [own, ...kept()]); } catch { /* Undo still brings it back */ }
    open(drawing);
    return true;
  }

  picture = paint(strokes());
  showTools();
  return {
    showTile, fromLink,
    show(on, forLife = false) { // forLife: the first cells of the Game of life
      const other = on && forLife !== life;
      if (other) {
        finish(true);
        life = forLife;
        if (life) own = doc;
        doc = life ? sheets.life : own;
        tool = life ? tools.life : tools.draw;
      }
      area.hidden = !on;
      document.body.classList.toggle('drawing', on);
      const was = active;
      active = on;
      if (!on || other) lives = false;
      if (on) refresh(); // the worker has just begun a new program
      if (on === was && !other) return;
      clearTimeout(back);
      if (on) lookAt(); else { finish(true); view()?.grip(null); $('view').style.cursor = ''; }
      document.body.classList.toggle('inspace', on && inSpace());
      if (on && !was) draw();
      if (on) window.scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' }); // on a phone the tiles are far below
    },
  };
}

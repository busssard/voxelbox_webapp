// node tests/mic.mjs [folder]. Checks the picture of the microphone preset with sounds made of numbers, nobody real.
// With a folder it only writes these sounds there as WAV files, for a browser with a fake microphone:
// chromium --use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=speech.wav
import { writeFileSync } from 'node:fs';
import { makeSound, PITCH, PACE } from '../static/sound.js';
import { PATTERNS } from '../static/patterns.js';

let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const RATE = 48000, DT = 1 / 30, mean = a => a.reduce((s, v) => s + v, 0) / a.length;

// sounds. Loudness in decibels, 0 is the loudest a microphone can say
const random = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const make = (seconds, f) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => f(i / RATE));
const gain = db => 10 ** (db / 20);
const tone = (hz, seconds, db = -20) => make(seconds, t => gain(db) * Math.SQRT2 * Math.sin(2 * Math.PI * hz * t));
const hiss = (seconds, db = -65, seed = 1) => { const r = random(seed); return make(seconds, () => gain(db) * Math.sqrt(12) * (r() - 0.5)); };
const mix = (...all) => Float32Array.from(all[0], (v, i) => all.reduce((s, a) => s + (a[i] ?? 0), 0));
const after = (seconds, a) => { const out = new Float32Array(a.length + seconds * RATE); out.set(a, seconds * RATE); return out; };
const louder = (a, db) => a.map(v => v * gain(db));
const level = (a, db) => louder(a, db - 10 * Math.log10(mean(Array.from(a, v => v * v))));
const claps = (seconds, every = 0.6, seed = 3) => { const r = random(seed); return level(make(seconds, t => { const s = t % every; return (r() - 0.5) * (Math.exp(-s / 0.006) + 0.06 * Math.exp(-s / 0.09)); }), -30); };
function speech(seconds, seed = 4) { // a buzz of 95 to 205 Hz, shaped by the mouth, in syllables with s and pauses between them
  const r = random(seed), VOWELS = [[730, 1090, 2440], [270, 2290, 3010], [300, 870, 2240], [530, 1840, 2480], [570, 840, 2410]], out = new Float32Array(seconds * RATE), base = 95 + r() * 110, was = VOWELS[0].map(() => [0, 0]);
  for (let i = 0, turn = 0; i < out.length;) {
    if (r() < 0.12) { i += Math.round((0.25 + r() * 0.5) * RATE); continue; }
    const s = r() < 0.5 ? 0.03 + r() * 0.07 : 0, long = 0.1 + r() * 0.16, vowel = VOWELS[Math.floor(r() * 5)], hz = base * (0.85 + r() * 0.4), strong = 0.5 + r() / 2;
    for (let j = 0; j < (s + long) * RATE && i < out.length; j++, i++) {
      const t = j / RATE, u = (t - s) / long;
      if (t < s) { out[i] = 0.5 * (r() - 0.5) * Math.sin(Math.PI * t / s); continue; }
      const push = Math.floor(turn) !== Math.floor(turn += hz * (1.1 - 0.2 * u) / RATE) ? 1 : 0;
      out[i] = strong * Math.sin(Math.PI * Math.min(1, u)) ** 0.6 * vowel.reduce((sum, f, k) => { const q = Math.exp(-Math.PI * (60 + 40 * k) / RATE), m = was[k], y = push + 2 * q * Math.cos(2 * Math.PI * f / RATE) * m[0] - q * q * m[1]; m[1] = m[0]; m[0] = y; return sum + y / (1 + k); }, 0);
    }
  }
  return level(out, -32);
}
function music(seconds) { // a drum, a bass, a chord and a tune at 124 beats per minute
  const r = random(5), CHORDS = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]], saw = p => 2 * (p % 1) - 1;
  return level(make(seconds, t => {
    const b = t * 124 / 60, k = (b % 1) * 60 / 124, half = (b * 2 % 1) * 30 / 124, chord = CHORDS[Math.floor(b / 4) % 4], note = chord[[0, 2, 1, 2, 0, 1, 2, 1][Math.floor(b * 2) % 8]] * 4;
    return 0.9 * Math.sin(2 * Math.PI * (48 * k + 2.7 * (1 - Math.exp(-k / 0.03)))) * Math.exp(-k / 0.12) + (Math.floor(b) % 2) * (r() - 0.5) * Math.exp(-k / 0.07)
      + 0.35 * saw(chord[0] / 2 * t) * Math.exp(-half / 0.2) + 0.1 * chord.reduce((s, f) => s + saw(f * t), 0) + 0.25 * Math.sin(2 * Math.PI * note * t) * Math.exp(-half / 0.15);
  }), -20);
}
const beats = (hz, kind) => { const r = random(7); return make(4, t => (t * hz % 1 < 0.5 ? 0.3 : 0) * (kind === 'noise' ? 2 * r() - 1 : Math.sin(2 * Math.PI * t * (kind === 'low' ? 110 : Math.floor(t * hz) % 2 ? 150 : 2000)))); };

const [, , folder] = process.argv;
if (folder) {
  for (const [name, a] of Object.entries({ silence: hiss(10), tone: tone(440, 10), speech: speech(10), claps: claps(10), music: music(10) })) {
    const b = Buffer.alloc(44 + a.length * 2);
    b.write('RIFF'); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt32LE(0x10001, 20); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt32LE(0x100002, 32); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
    a.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
    writeFileSync(`${folder}/${name}.wav`, b);
  }
  process.exit(0);
}

const hsv = (h, s, v) => { h = (((h % 1) + 1) % 1) * 6; const i = Math.floor(h), f = h - i; return [[v, f * v, 0], [(1 - f) * v, v, 0], [0, v, f * v], [0, (1 - f) * v, v], [f * v, 0, v], [v, 0, (1 - f) * v]][i % 6]; }; // s is always 1 here
const times = [];
// Plays a sound 30 pictures per second, in pieces of 256 samples as they come from the microphone. each(light, t) sees every picture. rate: of the microphone
function play(a, options = {}, each = () => {}, rate = RATE) {
  const sound = makeSound();
  for (let n = 1, done = 0; n * DT * rate <= a.length; n++) {
    const t0 = performance.now();
    for (; done + 256 <= n * DT * rate; done += 256) sound.hear(a.subarray(done, done + 256), rate);
    const light = sound.draw(DT, { look: 'wave', paint: 'one', ...options }, [1, 1, 1], hsv);
    times.push(performance.now() - t0);
    each(light, n * DT, sound);
  }
  return sound;
}
const at = (light, x, y, z) => light[(x + y * 20 + z * 400) * 3];
const height = (light, x, z = 0) => { let sum = 0, all = 0; for (let y = 0; y < 20; y++) { const v = at(light, x, y, z); sum += v * y; all += v; } return all ? 10 - sum / all : 0; }; // of the line in one column, in LEDs above the middle
const top = (light, x, z = 0) => { for (let y = 0; y < 20; y++) if (at(light, x, y, z) > 0.3) return 19 - y; return -1; }; // how high a column reaches from the ground
const line = light => Array.from({ length: 20 }, (_, x) => height(light, x)), last = (a, options) => { let end; play(a, options, light => { end = light; }); return end; };
const quiet = hiss(9);

// 1. Tones
{
  const found = PITCH.map(hz => { const light = last(mix(quiet, after(1, tone(hz, 1.5))).subarray(0, 2.4 * RATE), { look: 'bands' }); const tops = Array.from({ length: 20 }, (_, x) => top(light, x)); return { at: tops.indexOf(Math.max(...tops)), high: Math.max(...tops), beside: tops.filter((_, x) => Math.abs(x - tops.indexOf(Math.max(...tops))) > 2).reduce((a, b) => Math.max(a, b), 0) }; });
  check('every pitch has its column', found.every((f, k) => f.at === k && f.high >= 14), `${Math.round(PITCH[0])} to ${Math.round(PITCH[19])} Hz from left to right`);
  check('and lights only the columns next to it', found.every(f => f.beside <= 3), `three columns further no higher than ${Math.max(...found.map(f => f.beside))} of 19`);
  const bend = [140, 440, 1000, 3300].map(hz => { const a = mix(quiet, after(1, tone(hz, 1.5))).subarray(0, 2.4 * RATE); let s; s = play(a); return 100 * 2 ** (s.pitch / 3) / hz; });
  check('it hears pitches between two columns', bend.every(r => Math.abs(r - 1) < 0.06), bend.map(r => `${((r - 1) * 100).toFixed(1)} %`).join(', ') + ' away');
  const slow = Float32Array.from({ length: 16000 * 2.4 }, (_, i) => (i > 16000 ? 0.2 : 0.0005) * Math.sin(2 * Math.PI * 1000 * i / 16000)); let light;
  play(slow, { look: 'bands' }, l => { light = l; }, 16000);
  check('a microphone with 16000 samples per second is right too', top(light, 10) >= 14 && top(light, 19) < 3, '1000 Hz in column 10');
}

// 2. The waveform
{
  const waves = [];
  for (const hz of [120, 400, 1500, 6000]) {
    const got = line(last(mix(quiet, after(1, tone(hz, 1.5))).subarray(0, 2.4 * RATE)));
    const high = Math.max(...got.map(Math.abs));
    let best = [Infinity]; // the sine that fits best
    for (let n = 0.6; n < 4; n += 0.05) for (let p = 0; p < 2 * Math.PI; p += 0.1) { const e = mean(got.map((v, x) => (v / high - Math.sin(p + x / 20 * n * 2 * Math.PI)) ** 2)); if (e < best[0]) best = [e, n]; }
    waves.push([hz, best[1], Math.sqrt(best[0]), high]);
  }
  check('a pure tone is a sine over nearly the whole height', waves.every(w => w[2] < 0.15 && w[3] > 6.5) && waves.every((w, i) => !i || w[1] > waves[i - 1][1]), waves.map(([hz, n, e]) => `${hz} Hz ${n.toFixed(1)} waves, ${(e * 100).toFixed(0)} % off`).join('; '));
  const buzz = make(2.4, t => (t < 1 ? 0 : 0.2 * (2 * (t * 200 % 1) - 1))), got = line(last(mix(buzz, quiet))), runs = got.slice(1).map((v, i) => (v > got[i] ? 'u' : 'd')).join('').match(/u+|d+/g).slice(1, -1).map(r => r.length);
  check('a saw goes up slowly and falls fast', runs.length && Math.max(...runs) >= 8 && Math.max(...runs) > 1.3 * Math.min(...runs, 20 - Math.max(...runs)), got.map(v => v.toFixed(0)).join(' '));

  // the same tone stands still and makes straight ridges
  let before, jump = 0; play(mix(quiet, after(1, tone(330, 6))).subarray(0, 6 * RATE), {}, (light, t) => { const now = line(light); if (t > 2) jump = Math.max(jump, ...now.map((v, x) => Math.abs(v - before[x]))); before = now; });
  check('a held tone stands still', jump < 2, `moves by ${jump.toFixed(1)} LEDs at most from picture to picture`);
}

// 3. It runs back at an even speed, and nothing is lost
{
  const click = mix(quiet, after(2, make(0.04, t => 0.5 * Math.sin(2 * Math.PI * 500 * t)))), way = [];
  let first = 0, high = 0;
  play(click.subarray(0, 5.5 * RATE), {}, (light, t) => {
    const spread = Array.from({ length: 20 }, (_, z) => { let s = 0; for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) if (Math.abs(y - 10) > 3) s += at(light, x, y, z) ** 2.2; return s; });
    if (!first && spread[0] > 1) first = t; if (t > 2 && t < 2.2) high = Math.max(high, ...line(light).map(Math.abs));
    const far = spread.reduce((m, v, z) => (v > 0.05 ? z : m), -1); // the head of it
    if (first && far > 0 && far < 19) (way[far] ??= t);
  });
  const speed = 17 / (way[18] - way[1]), uneven = Math.max(...way.slice(1).map((t, i) => [t, i + 1]).map(([t, z]) => Math.abs(t - way[1] - (z - 1) / PACE)));
  check('a short sound is seen in the next picture', first - 2 < 2 * DT && high > 6, `${Math.round((first - 2) * 1000)} ms after it began, ${high.toFixed(0)} LEDs high`);
  check('and runs back at an even speed', Math.abs(speed - PACE) < 0.1 && uneven < 0.06, `${speed.toFixed(2)} layers per second, at most ${Math.round(uneven * 1000)} ms off, ${(20 / speed).toFixed(1)} seconds in the box`);
}

// 4. Silence, quiet rooms and loud rooms
{
  for (const db of [-90, -65, -52]) { let most = 0, high = 0; play(hiss(8, db, 11), { more: 400 }, (light, t) => { if (t > 4) most = Math.max(most, ...line(light).map(Math.abs)); }); play(hiss(8, db, 11), { look: 'bands' }, (light, t) => { if (t > 4) for (let x = 0; x < 20; x++) high = Math.max(high, top(light, x)); });
    check(`silence at ${db} decibels is a flat line`, most < 0.6 && high <= 3, `at most ${most.toFixed(1)} LEDs, also with the highest sensitivity, ${high} in the spectrum`); }
  let end = 0; play(hiss(20, -30, 12), {}, (light, t) => { if (t > 15) end = Math.max(end, ...line(light).map(Math.abs)); });
  check('a loud fan becomes a flat line too', end < 1.5, `${end.toFixed(1)} LEDs after 15 seconds`);
  const talk = mix(hiss(9, -72), speech(9)), rooms = [-14, 0, 20].map(db => { const h = []; play(louder(talk, db), {}, (light, t, s) => { if (t > 1.5) h.push(s.height); }); return h; });
  const apart = Math.max(...[0, 2].map(r => mean(rooms[r].map((v, i) => Math.abs(v - rooms[1][i])))));
  check('quiet and loud rooms look alike', apart < 0.05 && mean(rooms[1]) > 0.4 && Math.min(...rooms[1]) < 0.25, `speech at -46, -32 and -12 decibels differs by ${(apart * 100).toFixed(1)} % of the height, ${Math.round(mean(rooms[1]) * 100)} % in the middle`);
  const crowd = mix(...Array.from({ length: 14 }, (_, i) => speech(9, 100 + i))), hall = level(crowd, -28), near = []; play(mix(hall, louder(speech(9), 18)), {}, (light, t, s) => { if (t > 2) near.push(s.height); });
  check('somebody near stands out in a full hall', Math.max(...near) > 0.95 && Math.min(...near) < 0.55, `between ${Math.round(Math.min(...near) * 100)} and ${Math.round(Math.max(...near) * 100)} % of the height`);
  const off = makeSound(); off.hear(tone(440, 1), RATE); let light; for (let i = 0; i < 120; i++) light = off.draw(DT, { paint: 'one' }, [1, 1, 1], hsv);
  check('when the microphone stops, the box calms down', Math.max(...line(light).map(Math.abs)) < 0.3 && off.silent > 3.9, 'flat after 4 seconds');
  const more = [25, 100, 400].map(more => { const h = []; play(talk, { more }, (_, t, s) => { if (t > 1.5) h.push(s.height); }); return mean(h); });
  check('the slider for the sensitivity', more[0] < 0.3 && more[2] > more[1] * 1.2, more.map(v => `${Math.round(v * 100)} %`).join(', ') + ' of the height at 25, 100 and 400');
}

// 5. No flashes: a flash is a change of a tenth of the full brightness and back. More than three per second on a quarter of the picture could cause a seizure (WCAG 2.3.1). Seen from three sides.
{
  const SIDES = { front: (x, y) => x + y * 20, side: (x, y, z) => z + y * 20, above: (x, y, z) => x + z * 20 }, worst = [0, ''];
  const [looks, paints] = ['look', 'paint'].map(id => PATTERNS.find(p => p.id === 'mic').options.find(o => o.id === id).choices.map(([value]) => value)), seen = new Set();
  const sounds = { speech: mix(quiet, speech(5)), claps: mix(quiet, claps(5)), music: mix(quiet, music(5)), applause: mix(...Array.from({ length: 12 }, (_, i) => claps(5, 0.22 + i * 0.013, 30 + i))) };
  for (const hz of [3.5, 5, 7, 14]) for (const kind of ['noise', 'two tones']) sounds[`${kind} ${hz} times per second`] = mix(hiss(5, -60), after(1, beats(hz, kind)));
  for (const [name, a] of Object.entries(sounds)) for (const look of looks) for (const paint of paints) {
    const eyes = Object.entries(SIDES).map(([side, cell]) => ({ side, cell, low: new Float32Array(400).fill(9), high: new Float32Array(400).fill(-9), way: new Int8Array(400), turns: Array.from({ length: 400 }, () => []) }));
    play(a, { look, paint }, (light, t) => {
      if (name === 'speech' && Math.abs(t - 2) < DT / 2) seen.add(light.join());
      const shine = eyes.map(() => new Float32Array(400));
      for (let i = 0; i < 8000; i++) {
        const v = [0.2126, 0.7152, 0.0722].reduce((s, w, k) => s + w * (0.8 * light[i * 3 + k]) ** 2.2, 0); // as in engine.js
        if (v) eyes.forEach((e, s) => { shine[s][e.cell(i % 20, Math.floor(i / 20) % 20, Math.floor(i / 400))] += v; });
      }
      eyes.forEach(({ side, low, high, way, turns }, s) => {
        for (let i = 0; i < 400; i++) {
          const v = Math.min(1, shine[s][i]); low[i] = Math.min(low[i], v); high[i] = Math.max(high[i], v);
          if (way[i] >= 0 && high[i] - v >= 0.1) { way[i] = -1; low[i] = v; turns[i].push(t); } else if (way[i] <= 0 && v - low[i] >= 0.1) { way[i] = 1; high[i] = v; turns[i].push(t); }
          while (turns[i][0] < t - 1) turns[i].shift();
        }
        const share = turns.filter(list => list.length > 6).length / 400;
        if (share > worst[0]) worst.splice(0, 2, share, `${name}, ${look}, colour ${paint}, from ${side === 'front' ? 'the front' : side === 'side' ? 'the side' : 'above'}`);
      });
    });
  }
  check('no flashes', worst[0] < 0.2, `at most ${(worst[0] * 100).toFixed(1)} % flash more than three times in a second (${worst[1]}), 25 % would be too much. ${Object.keys(sounds).length} sounds in ${looks.length * paints.length} ways`);
  check('every choice gives another picture', seen.size === looks.length * paints.length, [...looks, ...paints].join(', '));
}
times.sort((a, b) => a - b);
check('fast enough for 30 pictures per second', times[times.length * 0.99 | 0] < 12, `${times[times.length >> 1].toFixed(2)} ms in the middle, 99 of 100 below ${times[times.length * 0.99 | 0].toFixed(1)} ms, ${times.length} pictures`);
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

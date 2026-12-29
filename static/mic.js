// The microphone preset: asks for the microphone and leads its sound to the engine, which makes the picture (sound.js).
// Sound only goes from the microphone to that worker, it is not kept and not sent.
import { neon } from './relief.js';

const HELLO = 'Press "Start microphone", then speak, clap or play music.';
const REFUSED = {
  NotAllowedError: 'The microphone is not allowed. Allow it for this page in the browser, then start it again.',
  NotFoundError: 'No microphone found on this device.', OverconstrainedError: 'No microphone found on this device.',
  NotReadableError: 'The microphone does not start. Perhaps another program is using it.',
};

export function createMic($, { store, say, send }) {
  let audio = null, stream = null, way = null, run = 0; // way: the last station of the sound on this page
  const info = (text, bad = false) => { $('micInfo').textContent = text; $('micInfo').classList.toggle('bad', bad); };

  async function start() {
    const mine = ++run;
    $('micGo').textContent = 'Stop microphone';
    info('Allow the microphone, if the browser asks.');
    try {
      if (!navigator.mediaDevices || !window.AudioWorkletNode) throw new Error('this browser has none for this page');
      const context = audio = new AudioContext(); // before anything else, iPhones allow it only during the press
      context.onstatechange = () => { if (mine === run && context.state !== 'running') context.resume().catch(() => {}); }; // after a phone call
      context.resume().catch(() => {});
      const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }; // made for calls, they swallow music and claps
      const s = await open(raw);
      if (mine !== run) return s.getTracks().forEach(t => t.stop()); // stopped while the browser was asking
      stream = s;
      stream.getAudioTracks()[0].onended = () => stop('The microphone was switched off.');
      await context.audioWorklet.addModule('mic-worklet.js');
      if (mine !== run) return;
      way = new AudioWorkletNode(context, 'pass-on', { channelCount: 1, channelCountMode: 'explicit' });
      context.createMediaStreamSource(stream).connect(way).connect(context.destination); // gives no sound out, but without an end Safari does not run it
    } catch (e) {
      if (mine === run) stop(REFUSED[e.name] ?? `The microphone does not start (${e.message}).`);
      return;
    }
    connect();
    say('');
    list();
    $('view').scrollIntoView({ block: 'start', behavior: 'smooth' }); // on phones the button is far below the box
  }
  async function open(raw) { // the microphone somebody chose here, or the standard one of the system
    const chosen = store.get('mic', null), get = which => navigator.mediaDevices.getUserMedia({ video: false, audio: { ...raw, ...which } });
    if (!chosen) return get();
    const one = await get({ deviceId: { exact: chosen.id } }).catch(e => { if (REFUSED[e.name] !== REFUSED.NotFoundError) throw e; });
    if (one) return one;
    const other = await get(); // unplugged, or it has a new number. With the permission the browser tells the names
    const same = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'audioinput' && d.label && d.label === chosen.name);
    if (!same) return other;
    other.getTracks().forEach(t => t.stop());
    return get({ deviceId: { exact: same.deviceId } });
  }
  async function list() { // which one listens, and which others there are. Browsers tell the names only after the permission
    const track = stream?.getAudioTracks()[0], all = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
    if (!track || track !== stream?.getAudioTracks()[0]) return; // stopped in the meantime
    info(`Listening with: ${track.label || 'your microphone'}`);
    $('micWhich').replaceChildren(...all.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
    $('micWhich').value = track.getSettings().deviceId;
    $('micRow').hidden = all.length < 2;
  }
  function connect() { // from the audio thread straight into the engine, so nothing on the page can hold it up
    const { port1, port2 } = new MessageChannel();
    way.port.postMessage(null, [port1]);
    send({ port: port2, rate: audio.sampleRate }, [port2]);
  }
  function halt() { // the browser's sign for the microphone goes off
    run++;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    audio?.close().catch(() => {});
    audio = stream = way = null;
    $('micGo').textContent = 'Start microphone';
    $('micRow').hidden = true;
    info('');
  }
  function stop(problem = '') {
    halt();
    info(problem, Boolean(problem));
    say(problem || HELLO);
    send(null);
  }

  $('micGo').onclick = () => ($('micGo').textContent === 'Stop microphone' ? stop() : start());
  $('micWhich').onchange = () => { store.set('mic', { id: $('micWhich').value, name: $('micWhich').selectedOptions[0].text }); halt(); start(); };
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (stream) list(); }); // one was plugged in or out
  window.addEventListener('pagehide', () => { if (stream) stop(); });

  { // the small picture on the button: the line of a sound, and older ones behind it
    const c = document.querySelector('[data-id=mic] canvas').getContext('2d'), high = (x, old) => 7 * Math.sin((x + old * 2) / 2.7) * Math.sin((x + 2) / 7.5) * (1 - old / 5);
    for (const old of [2, 1, 0]) for (let x = 0; x < 20; x++) {
      const a = Math.round(high(x, old)), b = Math.round(high(x + 1, old)), y = 11 - old * 2;
      c.fillStyle = `rgb(${neon(Math.abs(a) / 6).map(v => 255 * v * [1, 0.45, 0.25][old])})`;
      c.fillRect(x, y - Math.max(a, b), 1, Math.max(1, Math.abs(a - b)));
    }
  }
  return {
    show(on) { $('micBox').hidden = !on; if (!on) halt(); else if (way) connect(); else if (!audio) say(HELLO); }, // the engine has just begun a new picture
  };
}

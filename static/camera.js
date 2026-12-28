// The camera preset: asks for the camera, shows the small picture, and hands each picture to a worker that makes a relief of it.
// Pictures only go from the video to that worker, they are not kept and not sent.
const MODES = {
  face: { worker: 'face-worker.js', size: 'The first start loads 8 MB.', wait: 'Look into the camera.', lost: 'No face in the picture. Look into the camera.' },
};
const REFUSED = {
  NotAllowedError: 'The camera is not allowed. Allow it for this page in the browser, then start it again.',
  NotFoundError: 'No camera found on this device.', OverconstrainedError: 'No camera found on this device.',
  NotReadableError: 'The camera does not start. Perhaps another program is using it.',
};

export function createCamera($, { size, say, show }) {
  const video = $('mirror'), mode = MODES.face;
  let stream = null, worker = null, ready = false, busy = false, fresh = false, seen = 0, last = 0, pace = 1 / 30, back = false, wanted = { facingMode: 'user' }, run = 0;
  const times = window.cameraTimes = {}; // milliseconds per step, a running average. Type cameraTimes in the browser's console to see them
  const info = (text, bad = false) => { $('cameraInfo').textContent = text; $('cameraInfo').classList.toggle('bad', bad); };
  const note = (name, ms) => { times[name] = times[name] === undefined ? ms : times[name] + (ms - times[name]) * 0.05; };

  async function start() {
    const mine = ++run;
    $('cameraGo').textContent = 'Stop camera';
    info('Allow the camera, if the browser asks.');
    try {
      if (!navigator.mediaDevices) throw new Error('this browser has none for this page');
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...wanted, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
      if (mine !== run) return s.getTracks().forEach(t => t.stop()); // stopped while the browser was asking
      stream = s;
    } catch (e) {
      if (mine === run) stop(REFUSED[e.name] ?? `The camera does not start (${e.message}).`);
      return;
    }
    const [track] = stream.getVideoTracks();
    track.onended = () => stop('The camera was switched off.');
    back = track.getSettings().facingMode === 'environment';
    video.classList.toggle('flip', !back);
    video.srcObject = stream;
    video.hidden = false;
    video.play().catch(() => {}); // stopped before it began
    $('view').scrollIntoView({ block: 'start', behavior: 'smooth' }); // on phones the button is far below the box
    nextPicture();
    info('');
    if (worker) return;
    say('Loading');
    worker = new Worker(mode.worker, { type: 'module' });
    worker.onmessage = answer;
    worker.onerror = () => stop('This browser cannot run the camera part. A current Chrome, Edge, Firefox or Safari can.');
    worker.postMessage({ type: 'open' });
    const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    $('cameraFlip').hidden = !stream || list.filter(d => d.kind === 'videoinput').length < 2;
  }
  function stop(problem = '') { // also when the visitor picks another preset, so that the camera light goes off
    run++;
    halt();
    worker?.terminate();
    worker = null;
    ready = busy = false;
    $('cameraGo').textContent = 'Start camera';
    $('cameraFlip').hidden = true;
    info(problem || mode.size, Boolean(problem));
    say(problem);
    show(null);
  }
  function halt() {
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    stream = video.srcObject = null;
    video.hidden = true;
  }

  function nextPicture() { // fresh is set once for each new picture of the camera
    const mine = stream, on = () => { if (mine !== stream) return; fresh = true; look(); nextPicture(); };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(on); else setTimeout(on, 33);
  }
  async function look() {
    if (!ready || busy || !fresh || video.readyState < 2) return;
    busy = true; fresh = false;
    const time = performance.now();
    const picture = await createImageBitmap(video).catch(() => null);
    if (!picture || !worker) { picture?.close(); busy = false; return; }
    note('grab', performance.now() - time);
    worker.postMessage({ type: 'picture', picture, time, mirror: !back, size: size() }, [picture]);
  }
  function answer({ data: m }) {
    if (m.type === 'progress') say(`Loading, ${Math.floor(m.share * 100)} %`);
    else if (m.type === 'error') stop(m.text);
    else if (m.type === 'ready') { ready = true; say(mode.wait); seen = performance.now(); look(); }
    else if (m.type === 'relief') {
      const now = performance.now();
      busy = false;
      if (m.relief) {
        if (last) pace += (Math.min(1, (now - last) / 1000) - pace) * 0.2;
        last = seen = now;
        say('');
        show(m.relief, pace * 0.8);
      } else if (now - seen > 600) { last = 0; say(mode.lost); show(null); }
      for (const [name, ms] of Object.entries(m.ms)) note(name, ms);
      note('every', pace * 1000);
      look();
    }
  }

  $('cameraGo').onclick = () => ($('cameraGo').textContent === 'Stop camera' ? stop() : start());
  $('cameraFlip').onclick = async () => { // phones know front and back, a computer only has a list
    const now = stream?.getVideoTracks()[0]?.getSettings() ?? {}, list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const next = list[(list.findIndex(d => d.deviceId === now.deviceId) + 1) % list.length];
    wanted = now.facingMode || !next ? { facingMode: back ? 'user' : 'environment' } : { deviceId: { exact: next.deviceId } };
    halt();
    start();
  };
  window.addEventListener('pagehide', () => { if (stream) stop(); });
  info(mode.size);

  { // the small picture on the button: a face
    const c = document.querySelector('[data-id=camera] canvas').getContext('2d'), box = (colour, ...cells) => { c.fillStyle = colour; for (const [x, y, w, h] of cells) c.fillRect(x, y, w, h); };
    box('#c98a63', [4, 4, 12, 13], [5, 17, 10, 1], [6, 18, 8, 1]);
    box('#5b3a24', [5, 1, 10, 3], [4, 2, 12, 3], [3, 4, 1, 6], [16, 4, 1, 6], [5, 7, 4, 1], [11, 7, 4, 1]);
    box('#f4f6ff', [5, 9, 4, 1], [11, 9, 4, 1]);
    box('#111', [6, 9, 2, 1], [12, 9, 2, 1]);
    box('#7d4f35', [9, 12, 2, 1]);
    box('#b3343c', [7, 15, 6, 1]);
  }
  return {
    show(on) { $('cameraBox').hidden = !on; if (on) { if (!stream) say('Press "Start camera" and look into it.'); } else if (stream || worker) stop(); else run++; },
    note,
  };
}

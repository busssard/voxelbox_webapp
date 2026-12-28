// The direct connection between two players (WebRTC data channels), and the check of everything that comes in over it.
// Two channels: "say" loses nothing (hello, who sends to the box, goodbye), "fast" is for the game: a late message is worthless.
import { ADDRESSES } from './pair.js';

// They tell a computer its own public address, so that the other one can reach it. They see the address and nothing of the game.
export const STUN = ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'];
const COLLECT = 2500; // ms to collect the own addresses
const FAST = 60, SAY = 5; // messages read per second, a game needs 30 and hardly any
export const WIN = 7, LIVES = 3, PHASES = ['count', 'ready', 'play', 'point', 'over'];

const within = (v, low, high) => typeof v === 'number' && v >= low && v <= high; // false for NaN too
const parse = (text, most) => { try { return typeof text === 'string' && text.length <= most ? JSON.parse(text) : null; } catch { return null; } };
const LIMITS = { n: [1, 1e9], at: [0, 1e12], x: [0, 19], y: [0, 19], dx: [-1, 1], dy: [-1, 1] }; // number of the message, the sender's clock in ms, the paddle and where it is going
const some = (m, ...keys) => { // only these values, or null if one of them is outside its limits
  const got = {};
  for (const key of keys) { if (!within(m?.[key], ...LIMITS[key])) return null; got[key] = m[key]; }
  return got;
};
const list = (v, least, most, read) => { const all = Array.isArray(v) && v.length >= least && v.length <= most ? v.map(read) : [null]; return all.includes(null) ? null : all; };
const number = (low, high, whole) => v => (within(v, low, high) && (!whole || Number.isInteger(v)) ? v : null);
function readPad(m) { const pad = some(m, ...Object.keys(LIMITS)); return pad && Number.isInteger(m.n) ? pad : null; }
function readBall(m) {
  const p = list(m?.p, 3, 3, number(-5, 25)), v = list(m?.v, 3, 3, number(-60, 60)), tone = [0, 1, 2, 3].includes(m?.tone) ? m.tone : 0; // the colour, pages from before it do not send one
  return p && v ? { p, v, tone } : null;
}
const readPhase = m => (within(m.echo, 0, 1e12) && PHASES.includes(m.phase) && within(m.left, 0, 10) ? { echo: m.echo, phase: m.phase, left: m.left } : null);
function readState(m) { // the host's paddle, and everything about the game
  const pad = readPad(m), game = pad && readPhase(m), ball = game && readBall(m), points = ball && list(m.points, 2, 2, number(0, WIN, true));
  return points ? { ...pad, ...game, ...ball, points } : null;
}
function readFour(m) { // the same for a game of four: lives, up to three balls and all paddles
  const head = some(m, 'n', 'at'), game = head && Number.isInteger(m.n) && [0, 1, 2, 3].includes(m.last) && readPhase(m);
  const count = game && list(m.count, 4, 4, number(0, LIVES, true)), balls = count && list(m.balls, 1, 3, readBall), pads = balls && list(m.pads, 4, 4, p => some(p, 'x', 'y', 'dx', 'dy'));
  return pads ? { ...head, ...game, last: m.last, count, balls, pads } : null;
}
export const readFast = (text, fromHost, four) => { const m = parse(text, four ? 1200 : 400); return !fromHost ? readPad(m) : four ? readFour(m) : readState(m); };
export function readSay(text) { // exactly one thing at a time
  const m = parse(text, 200);
  if (!m || typeof m !== 'object') return null;
  if (typeof m.hello === 'string') return { hello: m.hello, sends: m.sends === true };
  if (typeof m.away === 'boolean') return { away: m.away };
  if (['want', 'done', 'host', 'guest', ''].includes(m.box)) return { box: m.box };
  const side = v => [0, 1, 2, 3].includes(v), nobody = v => side(v) || v === -1; // for a game of four, see four.js
  if ('go' in m) return side(m.go) && side(m.host) && nobody(m.holder) ? { go: m.go, host: m.host, holder: m.holder } : null;
  if (nobody(m.holder)) return { holder: m.holder };
  if (nobody(m.wish)) return { wish: m.wish };
  if (side(m.group - 1)) return { group: m.group };
  if (typeof m.sends === 'boolean') return { sends: m.sends };
  for (const word of ['again', 'bye', 'now']) if (m[word] === true) return { [word]: true };
  return null;
}
// Who sends the game to the box at its start, if somebody was sending a game against the computer: that goes on, but never from both.
export const goesOn = (host, guest) => (host ? 'host' : guest ? 'guest' : '');
export function limiter(perSecond, clock = () => performance.now()) { // true as long as there are not too many
  let left = 2 * perSecond, at = clock();
  return () => {
    const now = clock();
    left = Math.min(2 * perSecond, left + (now - at) / 1000 * perSecond); at = now;
    return left >= 1 && Boolean(left--);
  };
}

function slim(sdp) { // only what is needed to find each other: UDP, public addresses first, not too many
  const lines = sdp.split('\r\n').filter(Boolean), is = l => l.startsWith('a=candidate:');
  const ways = lines.filter(l => is(l) && / udp /i.test(l)).sort((a, b) => / host/.test(a) - / host/.test(b)).slice(0, ADDRESSES);
  return [...lines.filter(l => !is(l)), ...ways].join('\r\n') + '\r\n';
}

// sending() tells whether this page sends to the box. opened(mine, theirs) once both have said hello with the number of the same game, and whether they send. fast(text) and said(message) for what arrives, closed() when the connection ends.
export function createPeer({ sending, opened, fast, said, closed }) {
  const pc = new RTCPeerConnection({ iceServers: STUN.length ? [{ urls: STUN }] : [] });
  const say = pc.createDataChannel('say', { negotiated: true, id: 0 }), quick = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  const mayFast = limiter(FAST), maySay = limiter(SAY);
  let game = '', greeted = false, welcomed = false, done = false, mine = false, theirs = false;

  function hello() {
    if (!greeted && game && say.readyState === 'open' && quick.readyState === 'open') { greeted = true; mine = sending(); peer.say({ hello: game, sends: mine }); ready(); }
  }
  function ready() { if (greeted && welcomed) { welcomed = false; opened(mine, theirs); } }
  function end() { if (!done) { peer.close(); closed(); } }
  say.onopen = quick.onopen = hello;
  say.onclose = quick.onclose = end;
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') end(); };
  quick.onmessage = ({ data }) => { if (!done && mayFast()) fast(data); };
  say.onmessage = ({ data }) => {
    const m = !done && maySay() && readSay(data);
    if (!m) return;
    if (!('hello' in m)) return said(m);
    if (m.hello !== game) return end(); // not the game we agreed on
    welcomed = true; theirs = m.sends; ready();
  };

  const peer = {
    async describe(offer) { // the own offer, or the answer to one
      if (offer) await pc.setRemoteDescription({ type: 'offer', sdp: offer });
      const collected = new Promise(found => {
        pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') found(); };
        setTimeout(found, COLLECT);
      });
      await pc.setLocalDescription();
      await collected;
      return slim(pc.localDescription.sdp);
    },
    agree(number, answer) { // both have confirmed this game
      game = number;
      if (answer) pc.setRemoteDescription({ type: 'answer', sdp: answer }).catch(end);
      hello();
    },
    say(message) { if (say.readyState === 'open') say.send(JSON.stringify(message)); },
    fast(message) { if (quick.readyState === 'open' && quick.bufferedAmount < 2000) quick.send(JSON.stringify(message)); },
    close() { done = true; pc.close(); },
  };
  return peer;
}

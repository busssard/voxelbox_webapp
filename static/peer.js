// The direct connection between two players (WebRTC data channels), and the check of everything that comes in over it.
// Two channels: "say" loses nothing (hello, who sends to the box, goodbye), "fast" is for the game: a late message is worthless.
import { ADDRESSES } from './pair.js';

// They tell a computer its own public address, so that the other one can reach it. They see the address and nothing of the game.
export const STUN = ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'];
const COLLECT = 2500; // ms to collect the own addresses
const FAST = 60, SAY = 5; // messages read per second, a game needs 30 and hardly any
export const WIN = 7, PHASES = ['count', 'ready', 'play', 'point', 'over'];

const within = (v, low, high) => typeof v === 'number' && v >= low && v <= high; // false for NaN too
const parse = (text, most) => { try { return typeof text === 'string' && text.length <= most ? JSON.parse(text) : null; } catch { return null; } };
const LIMITS = { n: [1, 1e9], at: [0, 1e12], x: [0, 19], y: [0, 19], dx: [-1, 1], dy: [-1, 1] }; // number of the message, the sender's clock in ms, the paddle and where it is going
function readPad(m) {
  const pad = {};
  for (const key in LIMITS) { if (!within(m?.[key], ...LIMITS[key])) return null; pad[key] = m[key]; }
  return Number.isInteger(m.n) ? pad : null;
}
function readState(m) { // the host's paddle, and everything about the game
  const pad = readPad(m);
  if (!pad || !within(m.echo, 0, 1e12) || !PHASES.includes(m.phase) || !within(m.left, 0, 10)) return null;
  const lists = { points: [2, 0, WIN], p: [3, -5, 25], v: [3, -60, 60] };
  for (const key in lists) {
    const [size, low, high] = lists[key];
    if (!Array.isArray(m[key]) || m[key].length !== size || !m[key].every(v => within(v, low, high))) return null;
    pad[key] = m[key].slice();
  }
  const tone = [0, 1, 2, 3].includes(m.tone) ? m.tone : 0; // the colour of the ball, pages from before it do not send one
  return pad.points.every(Number.isInteger) ? { ...pad, tone, echo: m.echo, phase: m.phase, left: m.left } : null;
}
export const readFast = (text, fromHost) => { const m = parse(text, 400); return fromHost ? readState(m) : readPad(m); };
export function readSay(text) { // exactly one thing at a time
  const m = parse(text, 200);
  if (!m || typeof m !== 'object') return null;
  if (typeof m.hello === 'string') return { hello: m.hello, sends: m.sends === true };
  if (typeof m.away === 'boolean') return { away: m.away };
  if (['want', 'done', 'host', 'guest', ''].includes(m.box)) return { box: m.box };
  return m.again === true ? { again: true } : m.bye === true ? { bye: true } : null;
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

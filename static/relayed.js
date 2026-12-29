// The way over the public servers, for two players who cannot reach each other directly: guest networks, mobile ones, or a page behind a strict router.
// It has the functions of peer.js, so the game does not notice, but it sends only 8 messages per second. Each one is sealed for the other player, see pass() in online.js.
//   { via: number of the game, n: number of the message, f: news of the game as in "fast", s: [[k, words]] as in "say", a: the last k that arrived }
// A lost f does not matter, the next one is newer. The words in s are repeated in every message until the other side has confirmed them with a.
import { readSay } from './peer.js';

const EVERY = 125, CALM = 1000, WORDS = 8; // ms between two messages, the same without news, and words in one message at most
const whole = (v, low) => Number.isInteger(v) && v >= low && v < 1e9;
export function readVia(m, game) { // null if anything about it is wrong
  if (!m || m.via !== game || !whole(m.n, 1) || !whole(m.a, 0) || !(m.f === undefined || (typeof m.f === 'string' && m.f.length <= 400))) return null;
  if (!Array.isArray(m.s) || m.s.length > WORDS || !m.s.every(w => Array.isArray(w) && whole(w[0], 1) && typeof w[1] === 'string' && w[1].length <= 200)) return null;
  return { n: m.n, a: m.a, f: m.f, s: m.s.map(([k, text]) => [k, text]) };
}

// pass(message, sure) sends: sure to all servers, otherwise to two of them. The others are those of createPeer().
export function createRelayed({ game, pass, sending, opened, fast, said, closed, clock = () => performance.now() }) {
  const mine = sending(), open = []; // open: words that are not confirmed yet
  let n = 0, k = 0, heard = 0, newest = 0, news, at = -CALM, done = false, asked = false; // heard: the last word that arrived. asked: something has to be confirmed

  function send(sure) {
    at = clock(); asked = false;
    pass({ via: game, n: ++n, a: heard, s: open.slice(0, WORDS), ...(news === undefined ? {} : { f: news }) }, sure);
    news = undefined;
  }
  function tick() {
    const quiet = clock() - at;
    if (!done && (news !== undefined || open.length || asked ? quiet >= EVERY - 10 : quiet >= CALM)) send(false);
  }
  const timer = setInterval(tick, EVERY / 2);
  const peer = {
    say(message) { if (done) return; open.push([++k, JSON.stringify(message)]); send(true); },
    fast(message) { news = JSON.stringify(message); }, // only the newest one goes out
    receive(message) {
      const m = !done && readVia(message, game);
      if (!m) return;
      while (open.length && open[0][0] <= m.a) open.shift();
      for (const [number, text] of m.s) {
        asked = true;
        if (number !== heard + 1) continue; // known already
        heard = number;
        const word = readSay(text);
        if (!word) continue;
        if (!('hello' in word)) said(word); else if (word.hello === game) opened(mine, word.sends); else { peer.close(); closed(); }
        if (done) return;
      }
      if (m.n <= newest) return; // overtaken by a newer one
      newest = m.n;
      if (m.f !== undefined) fast(m.f);
    },
    close() { done = true; clearInterval(timer); },
  };
  peer.say({ hello: game, sends: mine });
  return peer;
}

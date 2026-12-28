// A fake box for tests, with the rules of the real one: every message has to be binary with exactly 24000 bytes, anything else ends the connection.
import { createServer } from 'node:http';
import { acceptSocket } from './websocket.mjs';

export const FRAME = 24000, RULE = 'each message must be binary, with 24000 bytes';
// a frame that shows its number, and whether anything in it was mixed up
export const picture = n => { const f = new Uint8Array(FRAME).fill(1 + n % 250); new DataView(f.buffer).setUint32(0, n + 1); return f; };
function read(data) { // the number, 'dark' or 'broken'
  const f = Buffer.from(data), n = f.readUInt32BE(0), fill = n ? 1 + (n - 1) % 250 : 0;
  return f.subarray(4).every(b => b === fill) ? (n ? n - 1 : 'dark') : 'broken';
}

// look: for real pictures of the page, which have no number. Then frames has only 'lit' and 'dark'
export async function startBox({ port = 0, look = false } = {}) {
  const box = { frames: [], times: [], visits: 0, gone: 0, visitors: new Set(), wrong: 0 };
  const server = createServer((_, answer) => answer.writeHead(426).end());
  server.on('upgrade', (request, socket, head) => {
    const visitor = acceptSocket(request, socket, head);
    box.visits++;
    box.visitors.add(visitor);
    visitor.addEventListener('message', ({ data }) => {
      if (!(data instanceof ArrayBuffer) || data.byteLength !== FRAME) { box.wrong++; return visitor.close(1003, RULE); }
      box.frames.push(!look ? read(data) : new Uint8Array(data).some(b => b) ? 'lit' : 'dark');
      box.times.push(performance.now());
    });
    visitor.addEventListener('close', () => { box.gone++; box.visitors.delete(visitor); });
  });
  await new Promise(done => server.listen(port, '127.0.0.1', done));
  box.port = server.address().port;
  box.url = `ws://127.0.0.1:${box.port}`;
  box.cut = () => { for (const v of box.visitors) v.socket.destroy(); };
  box.stop = () => { box.cut(); server.close(); };
  return box;
}
export const wait = ms => new Promise(done => setTimeout(done, ms));
export const until = async (test, ms = 4000) => { const end = Date.now() + ms; while (!test() && Date.now() < end) await wait(5); return Boolean(test()); };
export const gaps = times => times.slice(1).map((t, i) => t - times[i]);

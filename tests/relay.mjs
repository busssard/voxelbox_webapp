// A small Nostr relay for tests, plain Node: it keeps and passes on whatever it gets and checks nothing.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const frame = text => {
  const body = Buffer.from(text), n = body.length;
  return Buffer.concat([n < 126 ? Buffer.from([0x81, n]) : Buffer.from([0x81, 126, n >> 8, n & 255]), body]); // up to 64 KB is enough here
};
const fits = (e, f) => (!f.kinds || f.kinds.includes(e.kind)) && ['d', 'p'].every(n => !f['#' + n] || e.tags.some(t => t[0] === n && f['#' + n].includes(t[1]))) && !(e.created_at < f.since);

export async function startRelay({ port = 0, accept = () => true } = {}) {
  const relay = { stored: new Map(), got: [], asked: [], clients: new Map() };
  const server = createServer((_, answer) => answer.end('relay'));
  relay.send = (socket, ...message) => socket.write(frame(JSON.stringify(message)));
  relay.pass = (e, keep = true) => { // to the store and to everyone who asked for it
    if (keep) relay.stored.set(e.kind >= 30000 ? e.kind + e.pubkey + JSON.stringify(e.tags) : e.id, e);
    for (const [socket, lists] of relay.clients) for (const [name, filters] of lists) if (filters.some(f => fits(e, f))) relay.send(socket, 'EVENT', name, e);
  };
  relay.stop = () => { for (const socket of relay.clients.keys()) socket.destroy(); server.close(); };

  function receive(socket, text) {
    const [type, first, ...rest] = JSON.parse(text);
    if (type === 'REQ') {
      relay.asked.push(rest);
      relay.clients.get(socket).set(first, rest);
      const list = rest.flatMap(f => [...relay.stored.values()].filter(e => fits(e, f)).sort((a, b) => b.created_at - a.created_at).slice(0, f.limit));
      for (const e of list) relay.send(socket, 'EVENT', first, e);
      relay.send(socket, 'EOSE', first);
    } else if (type === 'CLOSE') relay.clients.get(socket).delete(first);
    else if (type === 'EVENT') {
      relay.got.push(first);
      const yes = accept(first);
      relay.send(socket, 'OK', first.id, yes, yes ? '' : 'blocked: not here');
      if (yes) relay.pass(first);
    }
  }
  server.on('upgrade', (request, socket) => {
    const key = createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
    relay.clients.set(socket, new Map()); // the lists it asked for
    let data = Buffer.alloc(0);
    socket.on('error', () => {});
    socket.on('close', () => relay.clients.delete(socket));
    socket.on('data', chunk => {
      data = Buffer.concat([data, chunk]);
      while (data.length >= 6) {
        let n = data[1] & 127, at = 2;
        if (n === 126) { n = data.readUInt16BE(2); at = 4; }
        if (data.length < at + 4 + n) return;
        const body = data.subarray(at + 4, at + 4 + n).map((b, i) => b ^ data[at + (i & 3)]), kind = data[0] & 15;
        data = data.subarray(at + 4 + n);
        if (kind === 8) return socket.end(Buffer.from([0x88, 0]));
        if (kind === 1) receive(socket, body.toString());
      }
    });
  });
  await new Promise(done => server.listen(port, '127.0.0.1', done));
  relay.port = server.address().port;
  relay.url = `ws://127.0.0.1:${relay.port}`;
  return relay;
}

// The server side of a WebSocket in plain Node, as small as it gets: addEventListener for message and close, send(data) and close(code, reason).
import { createHash } from 'node:crypto';

const TOO_BIG = 1 << 20; // bytes of one message

export function acceptSocket(request, socket, head) {
  const answer = createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${answer}\r\n\r\n`);
  return new Socket(socket, head);
}

class Socket extends EventTarget {
  #data = []; #size = 0; #parts = []; #kind = 0; #closing = false;
  constructor(socket, head) {
    super();
    this.socket = socket;
    socket.setNoDelay(true);
    socket.on('error', () => {});
    socket.on('close', () => { this.#closing = true; this.dispatchEvent(new Event('close')); });
    socket.on('data', chunk => this.#read(chunk));
    if (head.length) this.#read(head);
  }
  send(data) { this.#write(typeof data === 'string' ? 1 : 2, Buffer.from(data)); }
  close(code = 1000, reason = '') {
    if (this.#closing) return;
    this.#write(8, Buffer.concat([Buffer.from([code >> 8, code & 255]), Buffer.from(reason)]));
    this.#closing = true;
    this.socket.end();
    setTimeout(() => this.socket.destroy(), 1000).unref(); // if the other side never answers
  }
  #write(kind, body) {
    const n = body.length, long = Buffer.alloc(8);
    long.writeBigUInt64BE(BigInt(n));
    if (!this.#closing) this.socket.write(Buffer.concat([Buffer.from(n < 126 ? [0x80 | kind, n] : n < 65536 ? [0x80 | kind, 126, n >> 8, n & 255] : [0x80 | kind, 127, ...long]), body]));
  }
  #read(chunk) {
    this.#data.push(chunk);
    this.#size += chunk.length;
    while (this.#size >= 6 && !this.#closing) {
      if (this.#data[0].length < 14 && this.#data.length > 1) this.#data = [Buffer.concat(this.#data)];
      const start = this.#data[0], kind = start[0] & 15, short = start[1] & 127, at = short === 126 ? 4 : short === 127 ? 10 : 2;
      if (this.#size < at + 4) return;
      const n = short === 126 ? start.readUInt16BE(2) : short === 127 ? Number(start.readBigUInt64BE(2)) : short;
      if (!(start[1] & 128) || n > TOO_BIG || (kind > 7 && n > 125)) return this.close(1002, 'not understood'); // browsers always mask
      if (this.#size < at + 4 + n) return;
      const all = Buffer.concat(this.#data), mask = all.subarray(at, at + 4), body = new Uint8Array(all.subarray(at + 4, at + 4 + n)); // a copy
      for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      this.#data = [all.subarray(at + 4 + n)];
      this.#size = this.#data[0].length;
      if (kind === 8) return this.close(1000);
      if (kind === 9) this.#write(10, body);
      if (kind > 7) continue;
      if (kind) { this.#kind = kind; this.#parts = []; }
      this.#parts.push(body);
      if (this.#parts.reduce((sum, p) => sum + p.length, 0) > TOO_BIG) return this.close(1009, 'too big');
      if (!(start[0] & 128)) continue; // more parts of the same message follow
      const whole = this.#parts.length === 1 ? body : new Uint8Array(Buffer.concat(this.#parts));
      this.dispatchEvent(new MessageEvent('message', { data: this.#kind === 2 ? whole.buffer : new TextDecoder().decode(whole) }));
    }
  }
}

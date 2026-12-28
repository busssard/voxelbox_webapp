// Straight from the page to the box: a WebSocket, every message is one frame of 24000 bytes and nothing else.
export const BOX = 'wss://voxelbox.coderdojo.red:5007'; // the only place with this address

const FRAME = 24000, PATIENCE = 5000; // bytes, and ms for one try to connect
const AGAIN = [500, 1000, 2000, 4000, 8000]; // ms to wait before each new try, when the connection breaks while sending
const plain = text => text.replace(/[^\x20-\x7e]/g, '').trim().replace(/\.$/, '').slice(0, 120); // words of the box

// One answer to QUEUE as text, if the box sends it over this connection: counts and our own place, never the addresses of others.
// The same as understand() in server.py.
export function understand(text) {
  const me = /^you are ([^\s,]+)/m.exec(text)?.[1], rows = [...text.matchAll(/^(\d{1,4}) (\S+) (.+)$/gm)], mine = rows.find(r => r[2] === me);
  if (!me) return null;
  const state = mine?.[3].split(',')[0], seconds = /\b(\d{1,5}) s\b/.exec(mine?.[3] ?? '')?.[1];
  return { queue: rows.length, ...(mine && { position: +mine[1] }), ...(['active', 'waiting'].includes(state) && { state }), ...(seconds && { seconds: +seconds }) };
}

// Runs in engine.js. tell() gets { type: 'box', box } when frames may come, or { type: 'box', error, text } if it does not work at all,
// then { type: 'sent', ... } like the answers of server.py, { type: 'again', text } when the connection broke and it tries again,
// and { type: 'sendError', text } when it gives up. text is what the box says about it, often nothing.
export function openBox(tell, url = BOX, make = u => new WebSocket(u)) {
  let ws = null, begun = false, ended = false, tries = 0, sent = 0, fresh = 0, timer = 0;

  function connect() {
    const mine = ws = make(url);
    const lost = (text = '', code = 0) => {
      if (mine !== ws || ended) return;
      clearTimeout(timer);
      ws = null;
      mine.close();
      const refused = code > 1001 && code < 1010 && code !== 1005 && code !== 1006; // the box does not want these frames, so do not go on
      if (begun && !refused && tries < AGAIN.length) {
        tell({ type: 'again', text });
        timer = setTimeout(connect, AGAIN[tries++]);
        return;
      }
      ended = true;
      tell(begun ? { type: 'sendError', text: text ? `the box says "${text}"` : 'the connection to the box broke and does not come back' } : { type: 'box', error: true, text });
    };
    timer = setTimeout(lost, PATIENCE);
    mine.onopen = () => {
      if (mine !== ws || ended) return;
      clearTimeout(timer);
      if (!begun) tell({ type: 'box', box: new URL(url).hostname });
      begun = true;
      fresh = sent;
    };
    mine.onmessage = e => { const status = typeof e.data === 'string' && understand(e.data.slice(0, 20000)); if (status && !ended) tell({ type: 'queue', status }); };
    mine.onclose = e => lost(plain(e.reason ?? ''), e.code);
    mine.onerror = () => setTimeout(lost, 100); // browsers tell the reason just after this
  }
  connect();

  return {
    send(frame) {
      if (ended || ws?.readyState !== 1 || ws.bufferedAmount >= 3 * FRAME) return; // never build up a queue, a late frame is worthless
      ws.send(frame);
      sent++;
      if (sent - fresh > 150) tries = 0; // it holds again
      tell({ type: 'sent', sent, other: false });
    },
    close() { // the box keeps showing the last frame, so leave it dark
      ended = true;
      clearTimeout(timer);
      if (ws?.readyState === 1) ws.send(new Uint8Array(FRAME));
      ws?.close();
    },
  };
}

// node tests/send.mjs. The page sends straight to the box (static/box.js), here to a fake box on this computer with the rules of the real one.
import { createServer } from 'node:net';
import { createServer as createWeb } from 'node:http';
import { openBox, understand, watchQueue, used, FAIR, BOX, STATUS } from '../static/box.js';
import { acceptSocket } from './websocket.mjs';
import { startBox, picture, wait, until, gaps, FRAME, RULE } from './box.mjs';

let failed = 0;
const Real = WebSocket, real = url => new Real(url); // a test below puts another one in its place
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
async function open(url, make) {
  const news = [], start = performance.now(), page = openBox(m => news.push(m), url, make);
  await until(() => news.length, 6000);
  return { news, page, last: () => news.at(-1), kind: type => news.filter(m => m.type === type), ms: performance.now() - start };
}
async function steady(page, count, from = 0) { // like the clock in engine.js
  const start = performance.now();
  for (let i = 0; i < count; i++) {
    page.send(picture(from + i));
    await wait(Math.max(0, start + (i + 1) * 1000 / 30 - performance.now()));
  }
}

{
  const q = understand('you are 1.2.3.4, active\n1 9.9.9.9 active, 14 s left\n2 1.2.3.4 waiting, 14 s until its turn\nOK\n');
  check('the queue as text: own place, no addresses', JSON.stringify(q) === '{"queue":2,"position":2,"state":"waiting","seconds":14}', JSON.stringify(q));
  check('not in the queue, or something else', JSON.stringify(understand('you are 1.2.3.4, not sending\nOK')) === '{"queue":0}' && understand('hello') === null);
}
check('the address is encrypted, otherwise browsers refuse it', BOX.startsWith('wss://'));
{ // alone, because it measures time
  const box = await startBox(), { news, page, last } = await open(box.url);
  check('the box answers', last().type === 'box' && last().box === '127.0.0.1');
  await steady(page, 90);
  await wait(100);
  const between = gaps(box.times);
  check('all frames complete and in order', box.frames.length === 90 && box.frames.every((n, i) => n === i), `${box.frames.length} of 90, longest gap ${Math.max(...between).toFixed(0)} ms`);
  check('the page counts them', last().type === 'sent' && last().sent === 90 && last().other === false);
  page.close();
  check('stop: one dark frame, then closed', await until(() => box.gone === 1) && box.frames.join().endsWith(',89,dark') && !box.wrong && last().type === 'sent' && news.length === 91);
  page.send(picture(1));
  await wait(50);
  check('nothing after that', box.frames.length === 91);
  box.stop();
}
const tests = {
  async 'the connection breaks'() {
    const box = await startBox(), { page, last, kind } = await open(box.url);
    await steady(page, 10);
    box.cut();
    check('broken: the page says so and tries again', await until(() => kind('again').length === 1) && last().text === '');
    await until(() => box.visits === 2 && box.visitors.size);
    await steady(page, 10, 100);
    await wait(50);
    check('and goes on by itself', box.visits === 2 && box.frames.includes(105) && kind('box').length === 1 && !kind('sendError').length, `${box.frames.length} frames in two connections`);
    box.cut();
    await until(() => kind('again').length === 2);
    page.close();
    await wait(1300);
    check('stop also ends the new tries', box.visits === 2);
    box.stop();
  },
  async 'the box does not want it'() {
    const box = await startBox(), { page, last, kind } = await open(box.url);
    page.send(new Uint8Array(FRAME + 6)); // the real page never does that
    check('a refusal: its reason, and no new try', await until(() => last().type === 'sendError') && last().text === `the box says "${RULE}"` && box.wrong === 1 && !kind('again').length, last().text);
    await wait(700);
    check('really no new try', box.visits === 1);
    box.stop();
  },
  async 'the box is not there'() {
    const box = await startBox();
    box.stop();
    const { last, ms } = await open(box.url);
    check('no box: known at once', last().type === 'box' && last().error && !last().box && ms < 500, `${ms.toFixed(0)} ms`);
  },
  async 'the box is silent'() {
    const held = new Set(), silent = createServer(s => { held.add(s); s.on('error', () => {}); });
    await new Promise(done => silent.listen(0, '127.0.0.1', done));
    const { last, ms } = await open(`ws://127.0.0.1:${silent.address().port}`);
    check('a silent box: given up after 5 seconds', last().type === 'box' && last().error && ms > 4900 && ms < 5600, `${ms.toFixed(0)} ms`);
    for (const s of held) s.destroy();
    silent.close();
  },
  async 'a slow network'() { // the browser reports how much waits, so a stand in with that number is enough
    const got = [], ws = { readyState: 1, bufferedAmount: 0, send: f => got.push(f.length), close() {} };
    const { page, last } = await open('ws://127.0.0.1', () => { setTimeout(() => ws.onopen(), 5); return ws; });
    page.send(picture(0));
    ws.bufferedAmount = 3 * FRAME - 1; page.send(picture(1));
    ws.bufferedAmount = 3 * FRAME; page.send(picture(2)); page.send(picture(3));
    ws.bufferedAmount = 0; page.send(picture(4));
    check('frames are dropped while 3 of them wait', got.length === 3 && last().sent === 3 && got.every(n => n === FRAME));
  },
  async 'a box that hangs up every time'() {
    const box = await startBox(), { page, kind } = await open(box.url), clock = setInterval(() => page.send(picture(1)), 33);
    const cut = setInterval(box.cut, 100);
    await until(() => kind('again').length === 3);
    clearInterval(cut);
    check('the tries become slower', box.visits <= 4, `${box.visits} connections`);
    clearInterval(clock); page.close(); box.stop();
  },
};
await Promise.all(Object.entries(tests).map(([name, test]) => test().catch(e => check(name, false, e.stack))));
{ // the real worker, last because it replaces WebSocket and fetch: when the box is not there, its frames have to go to server.py
  const posted = [], said = [];
  globalThis.onmessage = null;
  globalThis.postMessage = m => said.push(m);
  globalThis.WebSocket = class { constructor() { setTimeout(() => this.onclose({ code: 1006, reason: '' })); } close() {} };
  globalThis.fetch = async (url, { body }) => { posted.push([url, body.length]); return { ok: true, text: async () => '{"sent":1}' }; };
  await import('../static/engine.js');
  const say = data => globalThis.onmessage({ data });
  say({ type: 'code', code: 'function voxel() { return [1, 1, 1]; }' });
  say({ type: 'box', on: true });
  await until(() => said.some(m => m.type === 'box'));
  say({ type: 'set', values: { sending: true, server: 'http://helper', run: 1 } });
  check('no box: the frames go to server.py', said.some(m => m.type === 'box' && m.error) && await until(() => posted.length > 3) && posted.every(([url, size]) => url === 'http://helper/frame' && size === FRAME), `${posted.length} frames`);
  say({ type: 'set', values: { sending: false } });
}
{ // a minute on the box for everybody while others wait
  const me = (state, queue) => ({ state, queue, position: state === 'active' ? 1 : 2 }), run = (n, says, here = 1) => { let s = 0; for (let i = 0; i < n * 30; i++) s += used(says, here, 1 / 30); return Math.round(s); };
  check('alone on the box nothing is used up', FAIR === 60 && run(600, me('active', 1)) === 0);
  check('with somebody behind every second counts, waiting does not', run(30, me('active', 3)) === 30 && run(90, me('waiting', 3)) === 0);
  check('thrown out of the queue nothing counts', run(30, { queue: 2 }) === 0);
  check('without news from the box the turns are shared among those who send from this page', run(60, null, 1) === 0 && run(180, null, 3) === 60);
}
{ // the queue from port 5006, once that is a WebSocket. Here it is one already
  let queue = ['1.2.3.4 active, nobody is waiting'], whole = true, words = [], open = new Set(), news = [];
  const web = createWeb((_, answer) => answer.end()), list = () => ['you are 1.2.3.4, active', ...queue.map((q, i) => `${i + 1} ${q}`), 'OK'];
  web.on('upgrade', (...all) => {
    const line = acceptSocket(...all), say = lines => (whole ? line.send(lines.join('\n') + '\n') : lines.forEach(l => line.send(l)));
    open.add(line); say(list());
    line.addEventListener('message', ({ data }) => { for (const word of data.trim().split('\n')) { words.push(word); say(word === 'QUEUE' ? list() : ['sharing: on', 'planes missing: 3, 17', 'OK']); } });
  });
  await new Promise(done => web.listen(0, '127.0.0.1', done));
  const url = `ws://127.0.0.1:${web.address().port}`, watch = watchQueue(m => news.push(m), { url, make: real, often: () => true });
  check('port 5006 as a WebSocket: own place, alone without seconds, and the missing planes', await until(() => news.at(-1)?.missing.length === 2) && JSON.stringify(news.at(-1)) === '{"queue":1,"position":1,"state":"active","missing":[3,17]}', JSON.stringify(news.at(-1)));
  whole = false; queue = ['9.9.9.9 active, 14 s left', '1.2.3.4 waiting, 14 s until its turn'];
  check('also when every line is a message of its own', await until(() => news.at(-1)?.queue === 2) && news.at(-1).position === 2 && news.at(-1).seconds === 14, JSON.stringify(news.at(-1)));
  queue = ['9.9.9.9 active, 9 s left'];
  check('thrown out: the queue without us', await until(() => news.at(-1)?.queue === 1) && news.at(-1).position === undefined, JSON.stringify(news.at(-1)));
  for (const line of open) line.socket.destroy();
  check('gone: it says so, and comes back after 2 s', await until(() => news.at(-1) === null) && await until(() => news.at(-1)?.queue === 1, 5000));
  check('it only ever asks QUEUE and STATUS', [...new Set(words)].sort().join() === 'QUEUE,STATUS');
  watch.close(); web.close();
  const plain = createServer(s => { s.on('error', () => {}); s.write('you are 1.2.3.4, not sending\nOK\n'); s.on('data', () => s.write('ERR unknown command, try HELP\n')); }); // as the port is today
  let tries = 0; plain.on('connection', () => tries++);
  await new Promise(done => plain.listen(0, '127.0.0.1', done));
  const quiet = [], other = watchQueue(m => quiet.push(m), { url: `ws://127.0.0.1:${plain.address().port}`, make: real });
  await wait(1500); check('plain text over TCP, as today: quiet, and not again and again', !quiet.length && tries === 1 && STATUS === 'wss://voxelbox.coderdojo.red:5006', `${tries} try`);
  other.close(); plain.close();
}
console.log(failed ? `${failed} FAILED` : 'all passed', `${(performance.now() / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);

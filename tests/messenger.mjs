// node tests/messenger.mjs. Runs scripts/messenger.mjs against a fake status port and a relay on this computer, and listens like a page.
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRelay } from './relay.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), script = join(root, 'scripts/messenger.mjs');
const { connect, drafts, newSecret, ownPlace, publicKey, readEvent, sign } = await import(root + '/static/online.js');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const wait = ms => new Promise(done => setTimeout(done, ms));
const until = async (test, ms = 8000) => { const end = Date.now() + ms; while (!test() && Date.now() < end) await wait(20); return Boolean(test()); };

// the fake status port, with the words of the real one
let queue = ['203.0.113.7'];
const asked = new Set(), status = createServer(socket => {
  const list = () => `you are 203.0.113.99, not sending\n${queue.map((who, i) => `${i + 1} ${who} ${i ? `waiting, ${i * 20} s until its turn` : queue.length > 1 ? 'active, 20 s left' : 'active, nobody is waiting'}\n`).join('')}OK\n`;
  socket.write(list());
  socket.on('error', () => {});
  socket.on('data', d => { for (const word of d.toString().trim().split('\n')) { asked.add(word); socket.write(word === 'QUEUE' ? list() : 'planes missing: 3, 17\nOK\n'); } });
});
await new Promise(done => status.listen(0, '127.0.0.1', done));

const folder = mkdtempSync(join(tmpdir(), 'messenger-')), file = join(folder, 'key'), relay = await startRelay();
const run = (args, env = {}) => { const p = spawn(process.execPath, [script, ...args], { env: { ...process.env, MESSENGER_KEY: file, ...env } }); p.text = ''; p.stdout.on('data', d => { p.text += d; }); p.stderr.on('data', d => { p.text += d; }); p.done = new Promise(done => p.on('close', done)); return p; };
const none = run([]); check('without a key it only says how to make one', await none.done === 1 && /--new-key/.test(none.text));
const made = run(['--new-key']); await made.done;
const key = made.text.trim().split('\n').at(-1);
check('a new key can be read only by its owner', /^[0-9a-f]{64}$/.test(key) && (statSync(file).mode & 0o777) === 0o600);
const twice = run(['--new-key']); check('a key is never written over', await twice.done === 1);
const other = run([]); check('a key the page does not know sends nothing', await other.done === 1 && !relay.got.length);

const page = connect({ relays: [relay.url], secret: newSecret(), messenger: key }), stranger = connect({ relays: [relay.url], secret: newSecret() });
await until(() => page.state === 'ready' && stranger.state === 'ready');
const messenger = run(['127.0.0.1', String(status.address().port)], { RELAYS: relay.url });
check('the page hears how many are in the queue', await until(() => page.news()?.rows.length === 1), JSON.stringify(page.news()?.rows));
check('a page that knows another key does not believe it', stranger.news() === null);
await wait(1500);
const began = Date.now() / 1000; queue = [...queue, '198.51.100.20'];
check('a new place shows up', await until(() => page.news().rows.length === 2));
const mine = ownPlace(page.news(), [began]);
check('and the page finds it as its own', mine.says.position === 2 && mine.says.state === 'waiting' && mine.says.queue === 2, JSON.stringify(mine.says));
check('somebody who began long before is not mistaken for it', ownPlace(page.news(), [began - 60]).says.position === undefined);
queue = ['198.51.100.20'];
await until(() => page.news().rows.length === 1); const turn = ownPlace(page.news(), [began], mine.known);
check('it is followed to the front, alone there is no time limit', turn.says.position === 1 && turn.says.state === 'active' && !('seconds' in turn.says), JSON.stringify(turn.says));
queue = ['203.0.113.50'];
await until(() => page.news().rows[0]?.[0] !== turn.known); const out = ownPlace(page.news(), [began], turn.known);
check('thrown out: no place any more, the queue is still known', out.says.position === undefined && out.says.queue === 1, JSON.stringify(out.says));
const again = ownPlace(page.news(), [began, page.news().rows[0][0] - 0.5], turn.known - 10); // the page connected once more, just before this place appeared
check('a new connection finds its new place', again.says.position === 1, JSON.stringify(again.says));
check('missing planes are passed on', await until(() => page.news().missing.join() === '3,17'), JSON.stringify(page.news().missing));
check('only QUEUE and STATUS are ever asked', [...asked].sort().join() === 'QUEUE,STATUS', [...asked].join());
check('no address leaves this program', !/\d+\.\d+\.\d+\.\d+/.test(JSON.stringify(relay.got).replace(/\d+\.\d+(?=[,\]}])/g, '')) && !/203\.0|198\.51/.test(JSON.stringify(relay.got) + messenger.text), `${relay.got.length} messages`);
{
  const t = Math.floor(Date.now() / 1000), secret = newSecret(), me = await publicKey(secret), read = async (rows, missing = [], at = Date.now() / 1000) => readEvent(await sign(secret, drafts.box(rows, missing, t, at)), t, me);
  check('news with wrong content is ignored', await read([[t, 1, 5]]) && !await read([[t, 2, 5]]) && !await read([[t, 1]]) && !await read(Array(41).fill([t, 0, 5])) && !await read([], [20]) && !await read([], [], t - 60));
}
messenger.kill(); await messenger.done;
check('old news is not believed', await until(() => page.news() === null, 24000));
page.close(); stranger.close(); relay.stop(); status.close(); rmSync(folder, { recursive: true });
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

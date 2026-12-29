// node scripts/messenger.mjs [host] [port]
// Reads the queue of the box from its status port all the time and passes it on to every visitor of the page, signed.
// One of these has to run somewhere, best on a computer that is always on. Without it the page knows less, but works.
// No addresses are passed on or written down: each place in the queue has only the time when it appeared, so a page can find its own place.
// The key is made once with: node scripts/messenger.mjs --new-key
import { connect as dial } from 'node:net';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { connect, newSecret, publicKey, MESSENGER } from '../static/online.js';

const file = process.env.MESSENGER_KEY ?? join(homedir(), '.config/voxelbox/messenger.key');
const relays = process.env.RELAYS?.split(','); // only for tests
const log = text => console.log(new Date().toLocaleTimeString('de-CH'), text);

if (process.argv[2] === '--new-key') {
  if (existsSync(file)) { console.log(`There is a key already: ${file}`); process.exit(1); }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, newSecret(), { mode: 0o600 });
  console.log(`New key in ${file}. Put its public half into MESSENGER in static/online.js:\n${await publicKey(readFileSync(file, 'utf8'))}`);
  process.exit(0);
}
if (!existsSync(file)) { console.log('No key yet. Make one with: node scripts/messenger.mjs --new-key'); process.exit(1); }
const [host = 'voxelbox.coderdojo.red', port = 5006] = process.argv.slice(2);
const secret = readFileSync(file, 'utf8').trim(), key = await publicKey(secret);
if (key !== MESSENGER && !relays) { console.log(`The page believes only the key in MESSENGER in static/online.js, and this one is different:\n${key}`); process.exit(1); }

const page = connect({ secret, messenger: key, ...(relays && { relays }) });
const first = new Map(); // address: when it appeared, and when it was seen last. Stays in this program
let missing = [], last = '', sentAt = 0;

function places(lines, now) { // the answer to QUEUE: [since, active, seconds] for each place. No seconds when nobody else waits
  const rows = lines.map(l => /^\d{1,4} (\S+) (\w+)(?:, (\d{1,5}) s)?/.exec(l)).filter(Boolean).slice(0, 40);
  for (const [, who] of rows) first.set(who, { since: first.get(who)?.since ?? now, seen: now });
  for (const [who, { seen }] of first) if (now - seen > 3) first.delete(who); // one lost answer is nothing
  return rows.map(([, who, state, s]) => [Math.round(first.get(who).since * 10) / 10, state === 'active' ? 1 : 0, s ? Number(s) : null]);
}
function pass(rows) { // at once when something changed, otherwise every 5 seconds
  const now = Date.now(), shape = JSON.stringify([rows.map(r => [r[0], r[1]]), missing]);
  if (page.state !== 'ready' || (shape === last && now - sentAt < 5000)) return;
  if (shape !== last) log(`${rows.length} in the queue`);
  last = shape; sentAt = now;
  page.tellBox(rows, missing);
}
function listen(wait = 2000) {
  const line = dial(Number(port), host);
  let text = '', timer, asked = 0;
  line.setTimeout(8000, () => line.destroy());
  line.on('connect', () => {
    log(`Connected to ${host}, port ${port}`);
    wait = 2000;
    timer = setInterval(() => line.write(asked++ % 30 ? 'QUEUE\n' : 'STATUS\nQUEUE\n'), 1000);
  });
  line.on('data', data => {
    text += data;
    if (text.length > 20000) return line.destroy();
    for (let end; (end = text.search(/^OK\r?\n/m)) >= 0;) {
      const lines = text.slice(0, end).split(/\r?\n/);
      text = text.slice(text.indexOf('\n', end) + 1);
      const gone = lines.find(l => l.startsWith('planes missing:'));
      if (gone) missing = [...gone.matchAll(/\b1?\d\b/g)].map(Number);
      if (lines.some(l => l.startsWith('you are '))) pass(places(lines, Date.now() / 1000));
    }
  });
  line.on('error', () => {});
  line.on('close', () => { clearInterval(timer); setTimeout(() => listen(Math.min(30000, wait * 2)), wait); });
}
listen();

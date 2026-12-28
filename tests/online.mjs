// node tests/online.mjs [folder with the page files]. Checks signatures, untrusted events, several relays at once and what a game reports.
// Everything runs on this computer, no public relay is asked.
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRelay } from './relay.mjs';

const here = dirname(fileURLToPath(import.meta.url)), dir = resolve(process.argv[2] || here + '/../static');
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) failed++; };
const wait = ms => new Promise(done => setTimeout(done, ms));
const until = async (test, ms = 3000) => { const end = Date.now() + ms; while (!test() && Date.now() < end) await wait(10); return Boolean(test()); };
const { connect, sign, eventId, readEvent, cleanName, newSecret, drafts, MAX_SCORE, BOARDS } = await import(dir + '/online.js');
const { schnorr, etc } = await import(dir + '/secp256k1.js');
const now = () => Math.floor(Date.now() / 1000);

// signatures against the official list, https://github.com/bitcoin/bips/blob/master/bip-0340/test-vectors.csv
{
  const rows = readFileSync(here + '/bip340.csv', 'utf8').trim().split(/\r?\n/).slice(1).map(r => r.split(',')), hex = s => etc.hexToBytes(s.toLowerCase());
  let signed = 0, right = 0;
  for (const [, secret, key, random, message, sig, result] of rows) {
    if (secret) signed += etc.bytesToHex(schnorr.getPublicKey(hex(secret))) === key.toLowerCase() && etc.bytesToHex(await schnorr.signAsync(hex(message), hex(secret), hex(random))) === sig.toLowerCase();
    right += await schnorr.verifyAsync(hex(sig), hex(message), hex(key)) === (result === 'TRUE');
  }
  check('BIP-340 vectors', rows.length === 19 && right === 19 && signed === rows.filter(r => r[1]).length, `${right} of ${rows.length} verified as listed, ${signed} signed to the same bytes`);
}

// event ids: this one was computed with Python, hashlib.sha256(json.dumps([...], separators=(',', ':'), ensure_ascii=False).encode())
{
  const e = { pubkey: 'f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9', created_at: 1800000000, kind: 30078, tags: [['d', 'voxelbox-snake-walls']], content: '{"name":"Zoë \\"Z\\" 蛇","score":12}' };
  check('event id', await eventId(e) === '9967bfc3acd8a55a712188ae9dc4c6d695b4df2bfca1083ca563006c742e9d4f');
}

// one event at a time
const ann = newSecret(), bob = newSecret(), cat = newSecret(), t = now();
const good = await sign(ann, drafts.score('walls', 'Ann', 12, t));
{
  const raw = (over, content = { name: 'Ann', score: 12 }) => sign(ann, { ...drafts.score('walls', 'Ann', 12, t), content: JSON.stringify(content), ...over });
  const here = content => sign(ann, { ...drafts.here(true, 0, t), content: JSON.stringify(content) });
  const got = await readEvent(good);
  check('a right event is read', got?.board === 'walls' && got.name === 'Ann' && got.score === 12 && got.player === good.pubkey);
  const flip = s => s.slice(0, -1) + (s.endsWith('0') ? '1' : '0');
  const wrong = {
    'bad signature': { ...good, sig: flip(good.sig) },
    'signature of someone else': { ...good, sig: (await sign(bob, drafts.score('walls', 'Ann', 12, t))).sig },
    'changed score': { ...good, content: good.content.replace('12', '13') },
    'wrong id': { ...good, id: flip(good.id) },
    'absurd score': await raw({}, { name: 'Ann', score: MAX_SCORE + 1 }),
    'score zero': await raw({}, { name: 'Ann', score: 0 }),
    'negative score': await raw({}, { name: 'Ann', score: -5 }),
    'half a point': await raw({}, { name: 'Ann', score: 1.5 }),
    'score as text': await raw({}, { name: 'Ann', score: '12' }),
    'HTML in the name': await raw({}, { name: '<img src=x>', score: 12 }),
    'name too long': await raw({}, { name: 'A'.repeat(17), score: 12 }),
    'name with a direction switch': await raw({}, { name: 'Ann\u202e', score: 12 }),
    'empty name': await raw({}, { name: '', score: 12 }),
    'no name': await raw({}, { score: 12 }),
    'timestamp in the future': await raw({ created_at: t + 3600 }),
    'timestamp from before the game': await raw({ created_at: 1500000000 }),
    'unknown board': await raw({ tags: [['d', 'voxelbox-snake-other']] }),
    'other kind': await raw({ kind: 1 }),
    'content is not JSON': await raw({ content: 'hello' }),
    'content is null': await raw({ content: 'null' }),
    'old sign of life': await sign(ann, drafts.here(true, 0, t - 120)),
    'sending since the future': await here({ playing: false, sending: t + 30 }),
    'sending since 1970': await here({ playing: false, sending: 1 }),
    'sending since two days ago': await here({ playing: false, sending: t - 172800 }),
    'negative start of sending': await here({ playing: false, sending: -1 }),
    'start of sending as text': await here({ playing: false, sending: String(t) }),
    'no start of sending': await here({ playing: true }),
    'queue of the box below zero': await here({ playing: true, sending: 0, box: -1 }),
    'queue of the box too long': await here({ playing: true, sending: 0, box: 201 }),
    'half a person in the queue': await here({ playing: true, sending: 0, box: 1.5 }),
    'queue of the box as text': await here({ playing: true, sending: 0, box: '<b>3</b>' }),
    'queue of the box is null': await here({ playing: true, sending: 0, box: null }),
    'nothing': null, 'empty object': {}, 'text': 'x',
  };
  const told = await Promise.all([0, 200, undefined, 201, 'x'].map(async n => (await readEvent(await sign(ann, drafts.here(true, 0, t, n)))).box));
  check('the queue of the box is read from 0 to 200, and nothing else is sent', String(told) === '0,200,,,', String(told));
  const read = []; for (const [name, e] of Object.entries(wrong)) if (await readEvent(e).catch(() => 'threw') !== null) read.push(name);
  const at = {}; for (const board of Object.keys(BOARDS)) for (const more of [0, 1]) at[board + more] = (await readEvent(await sign(ann, drafts.score(board, 'Ann', BOARDS[board].most + more, t))))?.board;
  check('every board has its own highest score', Object.keys(BOARDS).every(b => at[b + 0] === b && !at[b + 1]) && new Set(Object.values(BOARDS).map(b => b.about)).size === 3, Object.entries(BOARDS).map(([b, { about, most }]) => `${b}: ${about}, up to ${most}`).join('; '));
  check('refuses wrong events', !read.length, read.length ? 'accepted: ' + read.join(', ') : Object.keys(wrong).join(', '));
  check('names', cleanName('  Ann \n Lee ') === 'Ann Lee' && cleanName('<b>Ann</b>') === 'bAnn/b' && cleanName('🐍'.repeat(20)) === '🐍'.repeat(16) && cleanName('a' + '\u0301'.repeat(30)).length < 4 && cleanName('\u200b\u202e') === '');
  const signs = ['a', 'é', 'e\u0301', '\u0301', '\u0327', ' ', '\n', '<', '\u200d', '🐍', '\ud800', '한', '\u1100', '\u1161', '蛇', '\u0338', '\u3000'];
  let twice = 0;
  for (let i = 0; i < 20000; i++) { const n = cleanName(Array.from({ length: 1 + i % 24 }, () => signs[Math.random() * signs.length | 0]).join('')); twice += cleanName(n) !== n; }
  check('a cleaned name stays as it is', !twice, '20000 random names');
}

// several relays at once
{
  const [a, b, c] = [await startRelay(), await startRelay(), await startRelay({ accept: e => e.kind !== 38512 })], dead = 'ws://127.0.0.1:9';
  const later = (secret, name, score, s) => sign(secret, drafts.score('walls', name, score, t - 50 + s));
  a.pass(await later(bob, 'Bob', 5, 0)); b.pass(await later(bob, 'Bob', 9, 10)); b.pass(await later(cat, 'Cat', 7, 0));
  a.pass({ ...good, content: good.content.replace('12', '99') }); b.pass(await sign(cat, drafts.score('open', 'Cat', 30, t))); a.pass(await sign(cat, drafts.score('rocks', 'Cat', 3120, t)));
  a.pass(await sign(cat, drafts.here(true, now() - 5, t))); b.pass(await sign(bob, drafts.here(true, 0, t - 50)));
  const page = connect({ relays: [a.url, dead, b.url, c.url], secret: ann }), list = (p = page, board = 'walls') => p.top(board).map(r => r.name + r.score + (r.me ? '*' : '')).join(' ');
  check('starts as connecting', page.state === 'connecting');
  check('two relays are merged, best score per player, the forged one is ignored', await until(() => list() === 'Bob9 Cat7'), list());
  check('the board without walls is separate', await until(() => list(page, 'open') === 'Cat30'), list(page, 'open'));
  check('and so is the one of Rock belt', await until(() => list(page, 'rocks') === 'Cat3120'), list(page, 'rocks'));
  check('ready although one relay is dead', page.state === 'ready');
  check('someone who played a moment ago shows at once, someone silent for 50 s does not', await until(() => page.others().playing === 1) && page.others().onBox === 1, JSON.stringify(page.others()));

  const second = connect({ relays: [a.url, b.url], secret: bob });
  await until(() => second.state === 'ready');
  const sent = await page.publish('walls', ' Ann ', 8);
  check('publishing counts who took it', sent.asked === 3 && sent.took === 2, JSON.stringify(sent));
  check('the other player sees the new score', await until(() => list(second) === 'Bob9* Ann8 Cat7'), list(second));
  check('and the own entry is marked', list() === 'Bob9 Ann8* Cat7');
  await page.publish('walls', 'Ann L', 20);
  check('a better score replaces the older one', await until(() => list(second) === 'Ann L20 Bob9* Cat7') && [...a.stored.values()].filter(e => e.pubkey === good.pubkey && e.sig !== good.sig && e.content.includes('Ann')).length === 1, list(second));
  a.pass(await sign(ann, drafts.score('walls', 'Ann L', 3, now()))); await wait(100);
  check('a lower score does not', list(second).startsWith('Ann L20'));

  await page.here(true, 0);
  check('playing arrives', await until(() => second.others().playing === 2), JSON.stringify(second.others()));
  check('oneself does not count', page.others().playing === 1);
  await page.here(false, 0);
  check('the end arrives', await until(() => second.others().playing === 1));
  await page.here(true, now() - 5); await until(() => second.others().onBox === 2);
  // the queue for the box: cat since 5 s, ann (page) since 20 s, bob (second) since 10 s, and dan, who does not play
  const s = now(); a.pass(await sign(cat, drafts.here(true, s - 5, s))); b.pass(await sign(newSecret(), drafts.here(false, s - 30, s))); await page.here(false, s - 20); await second.here(false, s - 10);
  await until(() => page.queue(s - 20).sending === 4 && second.queue(s - 10).sending === 4);
  const queue = [page.queue(s - 20), second.queue(s - 10), page.queue(0)];
  check('the queue goes by starting time', queue.map(q => `${q.place} of ${q.sending}`).join(', ') === '2 of 4, 3 of 4, 0 of 3', queue.map(q => `${q.place} of ${q.sending}`).join(', '));
  check('sending without playing is not playing', page.others().playing === 1 && page.others().onBox === 1);
  await second.here(false, 0); check('who stops leaves the queue', await until(() => page.queue(s - 20).sending === 3));
  // the real queue, told by those whose server.py asks the box
  check('nobody told the real queue', second.boxQueue() === undefined);
  b.pass(await sign(cat, drafts.here(true, s - 5, now() + 1, 4))); await until(() => second.boxQueue() === 4); await wait(1100);
  await page.here(true, s - 20, 7);
  check('the newest real queue counts, not the own one', await until(() => second.boxQueue() === 7) && await until(() => page.boxQueue() === 4), `${second.boxQueue()} and ${page.boxQueue()}`);
  { const clock = Date.now, queue = []; for (const ahead of [73, 76]) { Date.now = () => clock() + ahead * 1000; queue.push(second.boxQueue()); Date.now = clock; }
    check('it is believed for 75 seconds', queue[0] === 7 && queue[1] === undefined, String(queue)); }
  await page.here(true, s - 20); await until(() => second.others().playing === 2);
  const clock = Date.now; let ahead = 44; Date.now = () => clock() + ahead * 1000;
  const early = second.others().playing; ahead = 46; const late = second.others().playing, gone = second.queue(0).sending; Date.now = clock;
  check('playing and sending end after 45 seconds of silence', early >= 1 && late === 0 && gone === 0, `after 44 s: ${early}, after 46 s: ${late}`);

  b.stop(); await wait(100);
  await page.publish('walls', 'Ann L', 21);
  check('goes on when a relay goes away', page.state === 'ready' && second.state === 'ready' && await until(() => list(second) === 'Ann L21 Bob9* Cat7'), list(second));
  a.stop();
  check('says so when none is left', await until(() => second.state === 'unreachable') && list(second).startsWith('Ann L21'), 'the last list stays');
  const again = await startRelay({ port: a.port });
  check('comes back by itself', await until(() => second.state === 'ready', 8000));
  page.close(); second.close(); await wait(50);
  check('closing leaves no connection', again.clients.size === 0 && c.clients.size === 0);
  again.stop(); c.stop();
}

// a relay that floods
{
  const flood = await startRelay(), page = connect({ relays: [flood.url], secret: ann });
  await until(() => page.state === 'ready');
  const kim = newSecret(), noise = { ...good, sig: '0'.repeat(128) }, t0 = performance.now();
  for (let i = 0; i < 20000; i++) flood.pass({ ...noise, id: i.toString(16).padStart(64, '0') }, false);
  flood.pass(await sign(kim, drafts.score('walls', 'Kim', 4, now())), false);
  await wait(300);
  check('reads only so much from one relay', !page.top('walls').length, `20000 events dropped or refused in ${Math.round(performance.now() - t0)} ms`);
  page.close(); flood.stop();
}

// what a game reports, in the real engine
{
  const inbox = [];
  globalThis.onmessage = null; globalThis.postMessage = m => inbox.push(m);
  await import(dir + '/engine.js');
  const { PATTERNS } = await import(dir + '/patterns.js'), { code } = PATTERNS.find(p => p.id === 'snake');
  const tell = m => globalThis.onmessage({ data: m }), set = values => tell({ type: 'set', values }), run = code => { inbox.length = 0; tell({ type: 'code', code, restart: true }); };
  const reports = () => inbox.filter(m => m.type === 'score'), over = () => reports().find(m => m.over);
  tell({ type: 'thumbs', list: [{ id: 'snake', code }] });
  check('thumbnails report nothing', !reports().length && inbox.some(m => m.type === 'thumb'));
  set({ speed: 0, options: { wrap: false } }); run(code); await wait(100);
  check('the compile check reports nothing', !reports().length && inbox.some(m => m.type === 'codeOk'));
  tell({ type: 'key', name: 'up' });
  check('the first key starts the game', reports().length === 1 && reports()[0].points === 0 && !reports()[0].over);
  set({ speed: 20 }); await until(over);
  check('game over is reported once', reports().filter(m => m.over).length === 1 && !over().used.wrap && !over().slow, JSON.stringify(over()));
  tell({ type: 'key', name: 'up' });
  check('a key starts the next game', reports().at(-1).points === 0 && !reports().at(-1).over);
  set({ options: { wrap: true } }); set({ options: { wrap: false } }); inbox.length = 0; await until(over);
  check('without walls for a moment counts as without walls', over().used.wrap === true);
  inbox.length = 0; tell({ type: 'key', name: 'up' }); await until(over);
  check('and the game after that has walls again', !over().used.wrap);
  inbox.length = 0; tell({ type: 'key', name: 'up' }); set({ speed: 0.5 }); set({ speed: 20 }); await until(over);
  check('slow motion is noted', over().slow === true);
  inbox.length = 0; tell({ type: 'key', name: 'up' }); set({ speed: 0 }); set({ speed: 20 }); await until(over);
  check('a pause is not slow motion', !over().slow);
  set({ speed: 0 }); run(code.replace('  place();\n', '  place(); food = [9, 9, 5];\n')); set({ speed: 1 }); await until(() => reports().length);
  check('eating reports the points', reports()[0]?.points === 1 && !reports()[0].over, JSON.stringify(reports()[0]));
  const old = code.replace(/ score\(.*?\);/g, '');
  run(old); await wait(50); tell({ type: 'key', name: 'up' }); await wait(50);
  check('saved Snake code without the call still runs', !old.includes('score(') && !reports().length && !inbox.some(m => m.type === 'codeError') && inbox.some(m => m.type === 'frame' && m.data.some(v => v)));
  run('let score = 0; const f = () => { score++; };\nfunction voxel() { f(); return [1, 0, 0]; } // the end'); await wait(50);
  check('saved code with its own variable called score still runs', !inbox.some(m => m.type === 'codeError') && inbox.some(m => m.type === 'frame' && m.data[0]));
}
{ // Rock belt in the real engine: only a flight that somebody began counts
  const inbox = []; globalThis.postMessage = m => inbox.push(m);
  const { code } = (await import(dir + '/patterns.js')).PATTERNS.find(p => p.id === 'rocks'), tell = m => globalThis.onmessage({ data: m }), reports = () => inbox.filter(m => m.type === 'score');
  tell({ type: 'set', values: { speed: 3 } }); tell({ type: 'code', code, restart: true }); await wait(400);
  check('the demo of Rock belt reports nothing', !reports().length && inbox.some(m => m.type === 'codeOk') && inbox.some(m => m.type === 'say' && /Press an arrow key/.test(m.text)));
  tell({ type: 'key', name: 'up' }); await until(() => reports().at(-1)?.points > 2);
  check('a key begins with 0 points, then they go up', reports()[0]?.points === 0 && !reports()[0].over && reports().at(-1).points > 2, reports().map(m => m.points).join(', '));
  tell({ type: 'aim', player: 1, x: 0.5, y: 0.5 }); await until(() => reports().at(-1).over, 40000); // stays in the middle until it is hit three times
  check('the end is reported once', reports().filter(m => m.over).length === 1 && reports().at(-1).points === Math.max(...reports().map(m => m.points)), JSON.stringify(reports().at(-1)));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);

// Other people: the queue for the box in the corner of the picture, the players and the leaderboards of the games, and who looks for an opponent in Pong. online.js talks to the servers.
// It connects when the page opens, unless the visitor switched it off.
import { connect, cleanName, newSecret, seconds, BOARDS } from './online.js';

const GAMES = { snake: 'Snake', rocks: 'Spaceship', dodge: 'Block dodge', bricks: 'Brick breaker', stack: 'Block stacker' }; // presets with a leaderboard. Snake has two, the others one that is named like the preset
const TITLES = { walls: ' with walls', open: ' without walls', rocks: '', dodge: '', bricks: '', stack: '' }, UNITS = { walls: 'eaten', open: 'eaten', rocks: 'points', dodge: 'points', bricks: 'points', stack: 'points' };
const BEAT = 20000, CALM = 5000, AWAY = 60000, AGAIN = 30000; // ms: between signs of life, at least between two games, not playing any more after so long without a key, until a score is sent again

export function createBoard($, store) {
  const best = store.get('online:best', {}); // per board: score is the own best, published what the others know
  let on = store.get('online', true) !== false, now = { game: '', edited: false, wrap: false, live: false };
  let link = null, timer = 0, soon = 0, checked = 0, game = null, shown = 'walls', since = 0, sent = { playing: false, since: 0, queue: undefined, at: 0 }; // since: when sending to the box began
  let told = null; // the queue as the box itself tells it, if server.py can ask it
  let late = false, touched = 0, publishing = false, retry = 0, result = '', rows = ''; // late: reports may still come from the preset before this one

  const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; $(id).hidden = !text; };
  const open = board => (best[board]?.score ?? 0) > (best[board]?.published ?? 0);
  const unsent = () => [shown, ...Object.keys(BOARDS)].find(open);
  const boardOf = wrap => (now.game === 'snake' ? (wrap ? 'open' : 'walls') : now.game);

  function update() {
    $('board').hidden = !on || !now.game && !$('boardPong').textContent && !$('boardFour').textContent; // only where there is something to show
    $('boardOn').hidden = on; $('boardOff').hidden = !on; $('boardBody').hidden = !on; $('boardSnake').hidden = !now.game;
    put('boardTitle', on && now.game ? `Leaderboard${TITLES[shown]}` : 'Other people');
    $('queue').hidden = !link && !told;
    const counted = link?.queue(since), real = told?.queue ?? link?.news()?.rows.length ?? link?.boxQueue(), ready = told || link?.state === 'ready'; // real: from the box, or counted among the visitors of this page
    put('queueCount', !ready || real === undefined ? '?' : String(Math.max(0, real - 1)));
    put('queuePlace', !ready ? 'waiting, connecting' : real === undefined ? 'waiting, no news' : real ? 'waiting, 1 on the box' : 'waiting, the box is free');
    put('queueOurs', link?.state === 'ready' ? `${counted.sending} via this page` : ''); // everyone who sends from this page, also from other devices, oneself included
    if (!link) return put('waits', '');
    const state = link.state, top = link.top(shown), { playing, onBox } = link.others(), looking = link.looking(), four = link.lookingFour();
    put('boardPong', state !== 'ready' || !looking ? '' : `${looking === 1 ? '1 person is' : `${looking} people are`} looking for an opponent in Pong`);
    put('boardFour', state !== 'ready' || !four ? '' : `${four === 1 ? '1 person is' : `${four} people are`} looking for a game of four in Pong`);
    put('waits', state !== 'ready' || !(looking + four) ? '' : `${looking + four === 1 ? '1 person is' : `${looking + four} people are`} waiting in Pong. Play`); // on the picture, for whoever looks at something else
    put('boardPlayers', state !== 'ready' ? '' : !playing ? 'Nobody else is playing right now'
      : playing === 1 ? `1 other person is playing${onBox ? ', on the real box' : ''}`
        : `${playing} others are playing${onBox ? `, ${onBox === 1 ? 'one' : onBox} of them on the real box` : ''}`);
    put('boardState', !now.game ? '' : state === 'connecting' ? 'Connecting to the public servers' : state === 'unreachable' ? 'None of the servers can be reached right now, trying again'
      : top.length ? '' : 'No scores yet, be the first');
    if (rows !== (rows = JSON.stringify(top))) $('boardList').replaceChildren(...top.map((entry, i) => {
      const row = document.createElement('tr');
      row.classList.toggle('me', entry.me);
      row.append(...[i + 1, entry.name, entry.score].map(text => Object.assign(document.createElement('td'), { textContent: text, dir: 'auto' })));
      if (entry.me) row.children[1].append(' (you)');
      return row;
    }));
    put('boardBest', best[shown] ? `Your best${TITLES[shown]}: ${best[shown].score} ${UNITS[shown]}` : '');
    put('boardResult', open(shown) || result ? result || 'Your score is sent as soon as a server can be reached.' : '');
    put('boardRule', now.edited ? `You changed the ${GAMES[now.game]} code, so your games do not count here. Press "Undo my changes" below to take part again.` : '');
  }

  function pulse() { // tells the others when playing or sending starts or ends, and now and then in between
    checked = Date.now();
    const playing = Boolean(now.game) && Boolean(game && !game.over) && checked - touched < AWAY, quiet = checked - sent.at;
    const queue = told?.queue; // every page that knows it passes it on, for visitors who cannot ask the box themselves
    if (link?.state === 'ready' && (since !== sent.since || (playing !== sent.playing ? quiet > CALM : (playing || since || told) && quiet > (queue === sent.queue ? BEAT : CALM)))) {
      sent = { playing, since, queue, at: checked };
      link.here(playing, since, queue);
    }
    publish();
    update();
  }
  async function publish() { // every new best goes out by itself, and again later if no server took it
    const board = unsent();
    if (!board || publishing || link?.state !== 'ready' || Date.now() < retry) return;
    const { score } = best[board], name = $('playerName').value;
    publishing = true;
    const { took, asked } = await link.publish(board, name, score);
    publishing = false;
    retry = took ? 0 : Date.now() + AGAIN;
    if (took) best[board].published = $('playerName').value === name ? score : 0;
    store.set('online:best', best);
    result = took ? `Sent to ${took} of ${asked} servers.` : 'No server took your score, trying again soon.';
    update();
  }
  function start() {
    let secret = store.get('online:secret', null);
    if (!secret) store.set('online:secret', secret = newSecret());
    link = connect({ secret, changed: () => { clearTimeout(soon); soon = setTimeout(update, 50); } });
    timer = setInterval(pulse, 1000);
  }
  async function stop() {
    const old = link, tell = sent.playing || sent.since;
    link = null; clearInterval(timer);
    sent = { playing: false, since: 0, queue: undefined, at: 0 };
    if (tell) await old.here(false, 0);
    old.close();
  }
  function follow() { // connected only while the visitor wants it
    if (on && !link) start(); else if (!on && link) stop();
    pulse();
  }

  $('boardOn').onclick = () => { store.set('online', on = true); follow(); };
  $('boardOff').onclick = () => { store.set('online', on = false); follow(); };
  $('playerName').value = store.get('online:name', '') || `Player ${1000 + Math.floor(Math.random() * 9000)}`;
  store.set('online:name', $('playerName').value);
  $('playerName').onchange = () => { // a new name replaces the old one on the servers
    const name = $('playerName').value = cleanName($('playerName').value) || store.get('online:name', '');
    if (name === store.get('online:name', '')) return;
    store.set('online:name', name);
    for (const board of Object.values(best)) board.published = 0;
    store.set('online:best', best);
    retry = 0;
    publish();
  };
  $('boardForm').onsubmit = e => { e.preventDefault(); $('playerName').blur(); };
  const touch = () => { touched = Date.now(); };
  for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, touch, true);

  return {
    touch, // somebody is there, for controls that are neither keys nor touch
    get link() { return link; },
    join() { store.set('online', on = true); follow(); return link; }, // for a button that needs the servers, also if they were switched off
    sync(values) { // settings that matter here
      const old = now;
      now = { ...values, game: values.game in GAMES ? values.game : '' };
      if (now.game !== old.game) late = true;
      if (now.game && (late || now.wrap !== old.wrap)) shown = boardOf(now.wrap || (game && !game.over && game.used.wrap));
      since = now.live ? since || seconds() : 0;
      follow();
    },
    box(says) { // null without an answer from the box
      const news = JSON.stringify(says) !== JSON.stringify(told);
      told = says;
      if (news) update();
    },
    sending: () => link?.queue(since).sending ?? 0, // how many send from this page, oneself too
    news: () => link?.news() ?? null, // the queue of the box from the messenger
    frameSent() { if (Date.now() - checked > 1000) pulse(); }, // timers nearly stop in a hidden tab, sending does not
    report(m) { // from the running game, null when its program was replaced
      if (!m) late = false; else if (late) return;
      game = m;
      if (m && now.game) shown = boardOf(m.used.wrap);
      const counts = m?.over && now.game && !now.edited && Number.isInteger(m.points) && m.points <= BOARDS[shown].most;
      if (counts && m.points > (best[shown]?.score ?? 0)) {
        best[shown] = { ...best[shown], score: m.points };
        store.set('online:best', best);
        result = '';
      }
      pulse();
    },
  };
}

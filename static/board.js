// Other people: the leaderboard and players of Snake, who looks for an opponent in Pong, and the queue for the box next to the send button. online.js talks to the servers.
// Nothing connects before the visitor presses the button.
import { connect, cleanName, newSecret, MAX_SCORE } from './online.js';

const TITLES = { walls: 'with walls', open: 'without walls' };
const BEAT = 20000, CALM = 5000, AWAY = 60000; // ms: between signs of life, at least between two games, not playing any more after so long without a key

export function createBoard($, store) {
  const best = store.get('online:best', {}); // per board: score is the own best, published what the others know
  let on = store.get('online', false) === true, now = { snake: false, edited: false, wrap: false, slow: false, live: false };
  let link = null, timer = 0, soon = 0, checked = 0, game = null, shown = 'walls', since = 0, sent = { playing: false, since: 0, at: 0 }; // since: when sending to the box began
  let touched = 0, publishing = false, result = '', rows = '';

  const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; $(id).hidden = !text; };
  const open = board => (best[board]?.score ?? 0) > (best[board]?.published ?? 0);
  const offered = () => [shown, 'walls', 'open'].find(open);

  function update() {
    $('boardAsk').hidden = on; $('boardBody').hidden = !on; $('boardSnake').hidden = !now.snake;
    put('boardTitle', on && now.snake ? `Leaderboard ${TITLES[shown]}` : 'Other people');
    if (!link) return put('queue', '');
    const { sending, place } = link.queue(since);
    put('queue', link.state !== 'ready' ? '' : `${!sending ? 'Nobody from this page is sending right now.' : place && sending === 1 ? 'You are the only one sending from this page.'
      : `${sending === 1 ? '1 person from this page is' : `${sending} people from this page are`} sending${place ? `. You are number ${place}.` : ' right now.'}`} People who send without this page are not counted.`);
    const state = link.state, top = link.top(shown), { playing, onBox } = link.others(), offer = offered();
    const looking = link.looking();
    put('boardPong', state !== 'ready' || !looking ? '' : `${looking === 1 ? '1 person is' : `${looking} people are`} looking for an opponent in Pong`);
    put('boardPlayers', state !== 'ready' ? '' : !playing ? 'Nobody else is playing right now'
      : playing === 1 ? `1 other person is playing${onBox ? ', on the real box' : ''}`
        : `${playing} others are playing${onBox ? `, ${onBox === 1 ? 'one' : onBox} of them on the real box` : ''}`);
    put('boardState', state === 'connecting' ? 'Connecting to the public servers' : state === 'unreachable' ? 'None of the servers can be reached right now, trying again'
      : !now.snake ? 'The queue for the box is shown next to the send button.' : top.length ? '' : 'No scores yet, be the first');
    if (rows !== (rows = JSON.stringify(top))) $('boardList').replaceChildren(...top.map((entry, i) => {
      const row = document.createElement('tr');
      row.classList.toggle('me', entry.me);
      row.append(...[i + 1, entry.name, entry.score].map(text => Object.assign(document.createElement('td'), { textContent: text, dir: 'auto' })));
      if (entry.me) row.children[1].append(' (you)');
      return row;
    }));
    $('boardForm').hidden = !offer;
    if (offer) put('boardBest', `Your best ${TITLES[offer]}: ${best[offer].score} eaten`);
    $('boardPublish').disabled = publishing || state !== 'ready';
    put('boardResult', result);
    put('boardRule', now.edited ? 'You changed the Snake code, so your games do not count here. Press "Undo my changes" below to take part again.'
      : now.slow || game?.slow ? 'Games below normal speed (1.00x) do not count here.' : '');
  }

  function pulse() { // tells the others when playing or sending starts or ends, and now and then in between
    checked = Date.now();
    const playing = now.snake && Boolean(game && !game.over) && checked - touched < AWAY, quiet = checked - sent.at;
    if (link?.state === 'ready' && (since !== sent.since || (playing !== sent.playing ? quiet > CALM : (playing || since) && quiet > BEAT))) {
      sent = { playing, since, at: checked };
      link.here(playing, since);
    }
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
    sent = { playing: false, since: 0, at: 0 };
    if (tell) await old.here(false, 0);
    old.close();
  }
  function follow() { // connected only while the visitor wants it
    if (on && !link) start(); else if (!on && link) stop();
    pulse();
  }

  $('boardOn').onclick = () => { store.set('online', on = true); follow(); };
  $('boardOff').onclick = () => { store.set('online', on = false); follow(); };
  $('playerName').value = store.get('online:name', '');
  $('boardForm').onsubmit = async e => {
    e.preventDefault();
    const name = cleanName($('playerName').value), board = offered(), { score } = best[board];
    $('playerName').value = name;
    if (!name) { result = 'Please enter a name.'; return update(); }
    store.set('online:name', name);
    publishing = true; result = 'Publishing'; update();
    const { took, asked } = await link.publish(board, name, score);
    publishing = false;
    result = took ? `Published on ${took} of ${asked} servers.` : 'No server took the score, please try again later.';
    if (took) { best[board].published = score; store.set('online:best', best); }
    update();
  };
  for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => { touched = Date.now(); }, true);

  return {
    get link() { return link; },
    join() { store.set('online', on = true); follow(); return link; }, // for another button that needs the servers
    sync(values) { // settings that matter here
      if (values.wrap !== now.wrap || values.snake !== now.snake) shown = values.wrap || (game && !game.over && game.used.wrap) ? 'open' : 'walls';
      now = values;
      since = now.live ? since || Math.floor(Date.now() / 1000) : 0;
      follow();
    },
    frameSent() { if (Date.now() - checked > 1000) pulse(); }, // timers nearly stop in a hidden tab, sending does not
    report(m) { // from the running game, null when its program was replaced
      game = m;
      if (m) shown = m.used.wrap ? 'open' : 'walls';
      const counts = m?.over && now.snake && !now.edited && !m.slow && Number.isInteger(m.points) && m.points <= MAX_SCORE;
      if (counts && m.points > (best[shown]?.score ?? 0)) {
        best[shown] = { ...best[shown], score: m.points };
        store.set('online:best', best);
        result = '';
      }
      pulse();
    },
  };
}

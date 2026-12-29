// The skins: how the page and the world behind the box look. Runs in the head, before anything is painted, so that nobody sees the wrong look first.
// A new skin is one line here and one file, skins/<id>.css. A world of its own is a module like landscape.js, without one it keeps the landscape.
(() => {
  const SKINS = {
    eighties: { name: 'Eighties' }, // app.css itself
    matrix: { name: 'Matrix', world: './skins/matrix.js' },
    win98: { name: 'Windows 98 style', world: './skins/win98.js' },
    circuit: { name: 'Circuit board', world: './skins/circuit.js' },
    mainframe: { name: 'Mainframe', world: './skins/mainframe.js' },
  };
  const root = document.documentElement;
  const kept = () => { try { return localStorage.getItem('skin'); } catch { return null; } };
  const world = id => import(SKINS[id].world ?? './landscape.js');
  let worn = [new URLSearchParams(location.search).get('skin'), kept()].find(id => Object.hasOwn(SKINS, id)) ?? 'eighties'; // the address wins, but only a choice is kept
  let undress; // takes away what the last skin added

  if (worn !== 'eighties') document.write(`<link rel="stylesheet" href="skins/${worn}.css">`); // written, because only then the browser waits for it
  root.dataset.skin = worn;
  world(worn).catch(() => {}); // on its way while the page loads

  const style = id => new Promise((done, failed) => {
    const href = `skins/${id}.css`;
    if (id === 'eighties' || document.querySelector(`link[href="${href}"]`)) return done();
    document.querySelector('link[rel=stylesheet]').before(Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: done, onerror: e => { e.target.remove(); failed(e); } })); // where the first one is written too
  });
  async function wear(id, view) {
    worn = id;
    const [module] = await Promise.all([world(id), style(id)]);
    if (id !== worn) return; // somebody chose again meanwhile
    root.dataset.skin = id;
    undress?.();
    undress = module.dress?.();
    view?.world(module);
  }

  window.skins = {
    start(select, view) {
      select.append(...Object.entries(SKINS).map(([id, { name }]) => new Option(name, id)));
      select.value = worn;
      select.onchange = async () => {
        const id = select.value, address = new URL(location.href);
        try { await wear(id, view); } catch { select.value = worn = root.dataset.skin; return; } // no network
        try { localStorage.setItem('skin', id); } catch { /* a private window */ }
        address.searchParams.set('skin', id); // so that the address can be shared
        history.replaceState(null, '', address);
      };
      wear(worn, view).catch(() => {});
    },
  };
})();

// The public page looks for a newer version of itself. Browsers keep every file for up to ten minutes, each one for itself, so after a publish old
// and new files can meet, and buttons are missing or stand in the wrong place. version.json (scripts/version.mjs writes it when the page is published)
// has a checksum of every file. What has changed since the last visit is loaded again, and then the page starts once more, if nobody has touched it yet.
export async function update({ get, store, again, sum, known = false }) { // known: somebody has been here before, but not since there is a version.json
  const now = JSON.parse(new TextDecoder().decode(await get('version.json?' + Date.now(), 'no-store'))), old = store.get() ?? (known ? {} : now);
  const changed = Object.keys(now).filter(name => now[name] !== old[name]), kept = { ...now };
  await Promise.all(changed.map(async name => { // a file that is not there yet stays as it was, the next visit tries again
    if (await get(name, 'reload').then(sum).catch(() => '') !== now[name]) kept[name] = old[name];
  }));
  store.set(kept);
  const done = changed.filter(name => kept[name] === now[name]);
  if (done.length && done.length === changed.length) again();
  return done;
}

if (globalThis.location?.protocol === 'https:') {
  let touched = false;
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { touched = true; }, { once: true, capture: true });
  update({
    get: async (name, cache) => {
      const r = await fetch(name, { cache });
      if (!r.ok) throw new Error(name);
      if (name === 'index.html') await Promise.all(['./', location.href].map(url => fetch(url, { cache }))); // the browser keeps it under these names
      return r.arrayBuffer();
    },
    store: {
      get: () => { try { return JSON.parse(localStorage.getItem('version')); } catch { return null; } },
      set: files => localStorage.setItem('version', JSON.stringify(files)),
    },
    sum: async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 6).map(v => v.toString(16).padStart(2, '0')).join(''),
    again: () => { if (!touched) location.reload(); }, // otherwise the next start is new
    known: localStorage.getItem('settings') !== null,
  }).catch(() => {}); // no version.json, or offline: then the page is as it is
}

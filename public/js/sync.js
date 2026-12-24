// Keeps the whole board in step with the signed-in account (table board_data).
//
// The board is split into items, one row each: "w:<id>" per widget (its place, size,
// settings, look and entries), "prefs" (themes and appearance) and "coords" (home place).
// A null value marks something deleted. For every item we remember `base`: a hash of the
// value last agreed with the server and the server's time for it. Comparing both sides
// with the base shows who changed:
//   only the server → take it;  only this device → send it;  both → merge, then send.
// `base` is saved inside the board itself (board.sync), so the two never disagree.
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Key order differs between JSON from Postgres and from here, so sort it.
function stable(v) {
  if (Array.isArray(v)) return `[${v.map((x) => stable(x ?? null)).join()}]`;
  if (isObject(v)) return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join()}}`;
  return JSON.stringify(v ?? null);
}

export function hash(value) {
  const s = stable(value);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + s.length.toString(36);
}
const NOTHING = hash(null);

// Both sides changed the same item: keep everything either side has. Where one value has
// to win (the same setting, the same day's text), it is this device's.
export function merge(mine, theirs) {
  if (isObject(mine) && isObject(theirs)) {
    const out = { ...theirs };
    for (const k of Object.keys(mine)) out[k] = k in theirs ? merge(mine[k], theirs[k]) : mine[k];
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const name = (x) => (isObject(x) ? x.id : typeof x === 'string' ? x : undefined);
    if (![...mine, ...theirs].every((x) => name(x) !== undefined)) return mine;
    const have = new Set(mine.map(name));
    return [...mine, ...theirs.filter((x) => !have.has(name(x)))];
  }
  return mine ?? theirs;
}

// local: {
//   items()                 → { key: value } as it is now
//   apply(changes, how)     → put { key: value | null } on the board; how: 'below' keeps this
//                             device's widgets under the incoming ones, 'replace' drops them
//   meta() / setMeta(m)     → { user, base }
//   busy()                  → true while the visitor is in the middle of something
//   untouched()             → true while the board is still the starting one
//   choose(kind)            → asks what to do on a first sign-in (see connect)
//   status(state, message)
// }
export function createSync(cloud, local) {
  let timer = null, running = false, again = false, asking = false;

  async function connect(user) {
    const rows = await cloud.boardItems();
    if (cloud.user?.id !== user) return false;
    const remote = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const live = Object.fromEntries(Object.entries(remote).filter(([, v]) => v !== null));
    const hasBoard = Object.keys(live).some((k) => k.startsWith('w:'));
    const another = local.meta() && local.meta().user !== user;
    let choice = 'upload';
    if (hasBoard) choice = local.untouched() ? 'account' : 'ask';
    else if (another) choice = 'ask';
    if (choice === 'ask') {
      asking = true;
      try { choice = await local.choose(hasBoard ? 'merge' : 'empty'); } finally { asking = false; }
      if (cloud.user?.id !== user) return false;
      if (choice === 'out') { cloud.signOut(); return false; }
    }
    if (choice === 'account' || choice === 'fresh') local.apply(live, 'replace');
    else local.apply(live, 'below');
    local.setMeta({ user, base: Object.fromEntries(rows.map((r) => [r.key, { h: hash(r.value), at: r.updated_at }])) });
    return true;
  }

  async function pass() {
    const user = cloud.user?.id;
    if (!user) return;
    if (local.meta()?.user !== user && !await connect(user)) return;

    const base = { ...local.meta().base };
    const index = await cloud.boardIndex();
    const changed = new Map(index.filter((r) => base[r.key]?.at !== r.updated_at).map((r) => [r.key, r]));
    const rows = changed.size ? await cloud.boardItems([...changed.keys()]) : [];
    if (cloud.user?.id !== user) return;

    // From here to the end of the loop nothing waits, so the board can't change meanwhile.
    const waiting = new Set();
    if (rows.length && local.busy()) {
      rows.forEach((r) => waiting.add(r.key)); // don't change things under the visitor's hands
      soon(5000);
    } else if (rows.length) {
      const now = local.items();
      const take = {};
      for (const { key, value, updated_at } of rows) {
        const mine = now[key] ?? null;
        const theirs = hash(value);
        const touched = hash(mine) !== (base[key]?.h ?? NOTHING);
        let next = value;
        if (touched) next = mine === null ? value : value === null ? mine : merge(mine, value);
        if (hash(next) !== hash(mine)) take[key] = next;
        base[key] = { h: theirs, at: updated_at };
      }
      if (Object.keys(take).length) local.apply(take);
      local.setMeta({ user, base });
    }

    const now = local.items();
    const send = [];
    for (const key of new Set([...Object.keys(now), ...Object.keys(base)])) {
      if (waiting.has(key)) continue;
      const value = now[key] ?? null;
      const h = hash(value);
      if (h !== (base[key]?.h ?? NOTHING)) send.push({ key, value, h });
    }
    if (!send.length) return;
    const saved = await cloud.saveBoardItems(user, send.map(({ key, value }) => ({ key, value })));
    if (cloud.user?.id !== user) return;
    for (const r of saved) base[r.key] = { h: send.find((s) => s.key === r.key).h, at: r.updated_at };
    local.setMeta({ user, base });
  }

  async function now() {
    clearTimeout(timer);
    timer = null;
    if (!cloud.signedIn()) return;
    if (running) { again = true; return; }
    running = true;
    local.status('syncing');
    try {
      await pass();
      if (cloud.signedIn()) local.status('synced');
    } catch (err) {
      console.warn('Board sync failed:', err.message);
      local.status('error', err.message);
      soon(30_000);
    } finally {
      running = false;
      if (again) { again = false; soon(); }
    }
  }

  function soon(ms = 2000) {
    if (!cloud.signedIn() || asking) return;
    clearTimeout(timer);
    timer = setTimeout(now, ms);
  }

  setInterval(() => { if (!document.hidden && !timer) now(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden || timer) now(); });
  window.addEventListener('online', () => now());
  return { now, soon };
}

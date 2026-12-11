import { h } from '../dom.js';
import { dayKey, shiftDay, parseDay, onNewDay } from '../days.js';
import { cloud } from '../cloud.js';

// Recurring daily checklist.
// - The task list lives in settings (one per line).
// - What was done each day is kept in widget.state.log ({ 'YYYY-MM-DD': [task, ...] })
//   on this device, and, when signed in (Board settings), in the Supabase table
//   checklist_log, so the history follows you between devices.
// - The card shows today's progress as a ring; clicking it opens a table of days × tasks.
const KEEP_DAYS = 120;   // local history kept on this device
const SYNC_DAYS = 120;   // history fetched from Supabase
const PAGE_DAYS = 14;    // rows shown at first in the table
const R = 42, C = 2 * Math.PI * R;

const parseItems = (text) => [...new Set(String(text || '').split('\n').map((s) => s.trim()).filter(Boolean))];

const CHEERS = [
  'Everything’s checked off. Nice work!',
  'All done for today. Well played.',
  'Every box ticked. Enjoy the rest of your day!',
  'That’s the whole list. Great job.',
];
const cheerFor = (key) => CHEERS[Number(key.slice(-2)) % CHEERS.length];

function burst(host) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  const colors = ['var(--blue)', 'var(--orange)', 'var(--ok)', '#fff'];
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 40 + Math.random() * 60;
    const piece = h('span');
    piece.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    piece.style.setProperty('--dy', `${Math.sin(angle) * dist - 20}px`);
    piece.style.setProperty('--r', `${Math.random() * 540 - 270}deg`);
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 60}ms`;
    layer.append(piece);
  }
  host.append(layer);
  setTimeout(() => layer.remove(), 1200);
}

// ---- state helpers ----

// Older saves kept only today's ticks as { day, done }.
function logOf(widget) {
  const s = widget.state;
  if (!s.log) {
    s.log = {};
    if (s.day && Array.isArray(s.done) && s.done.length) s.log[s.day] = [...s.done];
  }
  return s.log;
}

function trim(log) {
  const cutoff = shiftDay(dayKey(), -KEEP_DAYS);
  for (const k of Object.keys(log)) if (k < cutoff || !log[k].length) delete log[k];
  return log;
}

function doneOn(widget, key) {
  return logOf(widget)[key] || [];
}

// Pending changes not yet saved to Supabase: { 'day|task': done }.
function queue(widget, day, task, done, api) {
  const pending = { ...(widget.state.pending || {}), [`${day}|${task}`]: done };
  api.setState({ pending });
}

let syncing = null;
// Push pending changes, then pull the history and merge it in. Resolves to a status
// string for the popup footer.
function sync(widget, api) {
  if (!cloud.signedIn()) return Promise.resolve('local');
  syncing ||= (async () => {
    // First sync for this account: upload what was ticked on this device before signing in.
    if (widget.state.syncedUser !== cloud.user?.id) {
      const pending = { ...(widget.state.pending || {}) };
      for (const [day, tasks] of Object.entries(logOf(widget))) {
        for (const task of tasks) if (!(`${day}|${task}` in pending)) pending[`${day}|${task}`] = true;
      }
      api.setState({ pending, syncedUser: cloud.user?.id });
    }
    const pending = widget.state.pending || {};
    const rows = Object.entries(pending).map(([k, done]) => {
      const i = k.indexOf('|');
      return { day: k.slice(0, i), task: k.slice(i + 1), done };
    });
    await cloud.saveChecklist(rows);
    // Only clear what was sent; ticks made meanwhile stay queued.
    const left = { ...(widget.state.pending || {}) };
    for (const k of Object.keys(pending)) if (left[k] === pending[k]) delete left[k];

    const remote = await cloud.checklistLog(shiftDay(dayKey(), -SYNC_DAYS));
    const log = { ...logOf(widget) };
    const byDay = {};
    for (const r of remote || []) (byDay[r.day] ||= []).push(r);
    for (const [day, list] of Object.entries(byDay)) {
      const set = new Set(log[day] || []);
      for (const r of list) {
        if (`${day}|${r.task}` in left) continue; // a newer local change wins
        if (r.done) set.add(r.task); else set.delete(r.task);
      }
      log[day] = [...set];
    }
    api.setState({ log: trim(log), pending: left });
    return 'synced';
  })().catch((err) => {
    console.warn('Checklist sync failed:', err.message);
    return 'offline';
  }).finally(() => { syncing = null; });
  return syncing;
}

function setDone(widget, api, day, task, on) {
  const log = { ...logOf(widget) };
  const set = new Set(log[day] || []);
  if (on) set.add(task); else set.delete(task);
  log[day] = [...set];
  api.setState({ log: trim(log) });
  if (cloud.signedIn()) queue(widget, day, task, on, api);
}

// ---- the ring ----

function ring(done, total) {
  const pct = total ? done / total : 0;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'check-ring');
  svg.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS(svg.namespaceURI, 'circle');
  const fill = document.createElementNS(svg.namespaceURI, 'circle');
  for (const c of [track, fill]) {
    c.setAttribute('cx', '50');
    c.setAttribute('cy', '50');
    c.setAttribute('r', String(R));
  }
  track.setAttribute('class', 'ring-bg');
  fill.setAttribute('class', 'ring-progress');
  fill.style.strokeDasharray = String(C);
  fill.style.strokeDashoffset = String(C); // animated to its value after insertion
  fill.dataset.offset = String(C * (1 - pct));
  if (pct === 0) fill.style.opacity = '0';   // no dot from the round line cap at 0
  svg.append(track, fill);
  return svg;
}

export default {
  type: 'checklist',
  title: 'Daily checklist',
  description: 'Things to do every day, shown as a ring. Click it for your history.',
  defaultSize: 'small',
  defaults: { items: 'Drink a glass of water\nStretch for 5 minutes\nRead 10 pages\nGo outside' },
  fields: [{ key: 'items', label: 'Items (one per line)', type: 'textarea' }],
  initialState: () => ({ log: {}, pending: {} }),

  render(body, widget, api) {
    let shown = null; // last drawn fraction, so the ring animates from there

    function draw() {
      const items = parseItems(widget.settings.items);
      const key = dayKey();
      const done = doneOn(widget, key).filter((t) => items.includes(t)).length;
      const all = items.length > 0 && done === items.length;
      body.classList.toggle('all-done', all);

      const svg = ring(done, items.length);
      const centre = h('span', { class: 'ring-centre' },
        items.length
          ? [h('span', { class: 'ring-count', style: `--chars:${`${done}/${items.length}`.length}` }, `${done}/${items.length}`), h('span', { class: 'ring-sub' }, all ? 'all done' : 'today')]
          : h('span', { class: 'ring-sub' }, 'Add items in settings'));
      body.replaceChildren(
        h('button', {
          type: 'button', class: 'card-open check-open', 'data-hold-ok': '',
          'aria-label': items.length ? `${done} of ${items.length} done today. Open checklist history` : 'Open daily checklist',
          onclick: () => api.openPanel(),
        }, h('span', { class: 'ring-wrap' }, svg, centre)));

      // Animate the green line from the previous value (or empty) to the new one.
      const fill = svg.querySelector('.ring-progress');
      if (shown !== null) fill.style.strokeDashoffset = String(C * (1 - shown));
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.strokeDashoffset = fill.dataset.offset; }));
      shown = items.length ? done / items.length : 0;
    }

    draw();
    sync(widget, api).then((status) => { if (status === 'synced' && body.isConnected) draw(); });
    const offDay = onNewDay(draw);
    const onCloud = () => sync(widget, api).then(() => body.isConnected && draw());
    document.addEventListener('cloudchange', onCloud);
    return () => { offDay(); document.removeEventListener('cloudchange', onCloud); };
  },

  panelTitle: () => 'Daily checklist',

  panel(body, widget, api) {
    let days = PAGE_DAYS;
    const items = parseItems(widget.settings.items);
    const status = h('span', { class: 'muted' });
    const wrap = h('div', { class: 'log-wrap' });
    const more = h('button', { type: 'button', class: 'btn btn-small', onclick: () => { days += PAGE_DAYS; draw(); } }, 'Show earlier days');

    const setStatus = (s) => {
      status.textContent = !cloud.signedIn()
        ? 'Saved on this device. Sign in under Board settings to log to Supabase.'
        : s === 'offline' ? 'Couldn’t reach Supabase. Saved here and will sync later.'
        : s === 'saving' ? 'Saving to Supabase…'
        : `Logged to Supabase as ${cloud.user?.email || 'you'}`;
    };

    function row(key) {
      const today = key === dayKey();
      const done = doneOn(widget, key);
      const count = items.filter((t) => done.includes(t)).length;
      const date = parseDay(key);
      const tr = h('tr', { class: today ? 'is-today' : '' },
        h('th', { scope: 'row' },
          h('span', { class: 'log-date' }, today ? 'Today' : date.toLocaleDateString([], { weekday: 'short' })),
          h('span', { class: 'log-day muted' }, date.toLocaleDateString([], { month: 'short', day: 'numeric' }))),
        ...items.map((task) => {
          const box = h('input', { type: 'checkbox', checked: done.includes(task), 'aria-label': `${task}, ${date.toLocaleDateString([], { dateStyle: 'medium' })}` });
          box.addEventListener('change', () => toggle(key, task, box));
          return h('td', {}, h('label', { class: 'log-check' }, box));
        }),
        h('td', { class: `log-count${count === items.length && items.length ? ' full' : ''}` }, `${count}/${items.length}`));
      return tr;
    }

    function draw() {
      if (!items.length) {
        wrap.replaceChildren(h('p', { class: 'muted' }, 'Add tasks in this widget’s settings to start logging.'));
        more.hidden = true;
        return;
      }
      const keys = Array.from({ length: days }, (_, i) => shiftDay(dayKey(), -i));
      const scroll = wrap.querySelector('.log-scroll')?.scrollLeft || 0;
      const table = h('table', { class: 'log-table' },
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col', class: 'log-corner' }, 'Date'),
          ...items.map((t) => h('th', { scope: 'col', title: t }, h('span', {}, t))),
          h('th', { scope: 'col', class: 'log-count' }, 'Done'))),
        h('tbody', {}, ...keys.map(row)));
      const scroller = h('div', { class: 'log-scroll' }, table);
      wrap.replaceChildren(scroller);
      scroller.scrollLeft = scroll;
      more.hidden = days >= KEEP_DAYS;
    }

    function toggle(key, task, box) {
      const wasAll = items.every((t) => doneOn(widget, key).includes(t));
      setDone(widget, api, key, task, box.checked);
      const tr = box.closest('tr');
      tr.replaceWith(row(key));
      if (box.checked) {
        const isAll = items.every((t) => doneOn(widget, key).includes(t));
        if (isAll && !wasAll && key === dayKey()) {
          burst(body);
          status.textContent = cheerFor(key);
          setTimeout(() => setStatus(cloud.signedIn() ? 'saving' : 'local'), 2500);
        }
      }
      if (cloud.signedIn()) {
        setStatus('saving');
        clearTimeout(toggle.t);
        toggle.t = setTimeout(() => sync(widget, api).then((s) => { setStatus(s); draw(); }), 500);
      }
    }

    body.append(wrap, h('div', { class: 'panel-foot log-foot' }, status, more));
    draw();
    setStatus(cloud.signedIn() ? 'saving' : 'local');
    if (cloud.signedIn()) sync(widget, api).then((s) => { setStatus(s); draw(); });
    return () => clearTimeout(toggle.t);
  },
};

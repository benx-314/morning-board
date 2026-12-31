import { h, uid } from './dom.js';
import { loadBoard, saveBoard } from './store.js';
import { WIDGETS, byType } from './widgets/index.js';
import { cloud, linkMessage } from './cloud.js';
import { showCustomize, saveThemeAs } from './customize.js';
import { createSync, hash } from './sync.js';
import { getHome, setHome } from './place.js';

// ---------- layout model ----------
// The board is a 4-column grid. Each widget has a cell position (x, y) and a size in
// cells (w columns × h rows, from 1×1 up to 4×4), picked in the widget's settings.
// Widgets declare a starting preset: small = 1×1, medium = 2×1, large = 2×2.
// On wide screens widgets sit exactly at their cells (gaps allowed). On narrower
// screens they flow in reading order (by y, then x).
const COLS = 4;
const MAX_ROWS = 4;
const PRESETS = { small: [1, 1], medium: [2, 1], large: [2, 2] };
const HOLD_DELAY = 120;  // ms before the ring appears (so ordinary clicks show nothing)
const HOLD_FILL = 800;   // ms for the ring to fill

const grid = document.getElementById('grid');
const emptyMsg = document.getElementById('empty');
const editBar = document.getElementById('edit-bar');
const ring = document.getElementById('hold-ring');
const picker = document.getElementById('picker');
const pickerList = document.getElementById('picker-list');
const settingsDialog = document.getElementById('settings');
const settingsForm = document.getElementById('settings-form');
const settingsFields = document.getElementById('settings-fields');
const toast = document.getElementById('toast');
const wide = window.matchMedia('(min-width: 961px)');

const cleanups = new Map(); // widget id -> cleanup fn
let editing = false;

const dims = (w) => [w.w, w.h];
const clampDims = (cw, ch) => [
  Math.max(1, Math.min(COLS, Math.round(cw) || 1)),
  Math.max(1, Math.min(MAX_ROWS, Math.round(ch) || 1)),
];

// Small line icons (fixed markup, no user data).
const ICONS = {
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
};
// One per widget type, for the "Add a widget" grid.
const WIDGET_ICONS = {
  greeting: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/>',
  weather: '<path d="M8 19h8.6a3.6 3.6 0 0 0 .6-7.15 5.2 5.2 0 0 0-10-1A4.1 4.1 0 0 0 8 19z"/><path d="M4.5 8.5a4 4 0 0 1 5.6-3.9"/>',
  news: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M7.5 9h5v4h-5zM15.5 9h1.5M15.5 12.5H17M7.5 16H17"/>',
  fact: '<path d="M9.2 17.5h5.6M10.2 20.5h3.6M12 3.5a6 6 0 0 0-3.4 10.9c.4.3.6.8.6 1.3h5.6c0-.5.2-1 .6-1.3A6 6 0 0 0 12 3.5z"/>',
  checklist: '<path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/>',
  todo: '<path d="M4 6.5l1.4 1.4L8 5.3M4 13l1.4 1.4L8 11.8M11.5 7H20M11.5 13.5H20M11.5 19.5H20M5 19.5h1.5"/>',
  goal: '<path d="M6 21V4M6 5h11l-2.4 3.5L17 12H6"/>',
  countdown: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.500M16 3.5c0 4.500-8 4.500-8 8.500s8 4 8 8.500"/>',
  journal: '<path d="M6 4h11a1.500 1.500 0 0 1 1.500 1.500V20H7.500A1.500 1.500 0 0 1 6 18.500zM9.500 4v16M12.500 8.500h3"/>',
  dream: '<path d="M19 14.500A7.500 7.500 0 1 1 9.500 5a7.500 7.500 0 0 0 9.500 9.500z"/><path d="M15.500 4.500h3.500l-3.500 4H19"/>',
  drawing: '<path d="M4.500 19.500l1-4L16 5a2.100 2.100 0 0 1 3 3L8.500 18.500zM14 7l3 3"/>',
  note: '<path d="M9.500 8C7 9 6 11 6 13.500V17h4.500v-4.500H8M18 8c-2.500 1-3.500 3-3.500 5.500V17H19v-4.500h-2.500"/>',
  text: '<path d="M5 7.5V5h14v2.5M12 5v14M9 19h6"/>',
  runnews: '<path d="M3.500 16.500v-5l3 .5 3-3.500 3.500 4.500 6 1.500a2 2 0 0 1 1.500 2v1a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM11 9.500l1.500-1M12.800 11.500l1.500-1"/>',
  runfact: '<path d="M10 3.500h4M10.500 3.500v6L5.500 18a1.700 1.700 0 0 0 1.500 2.500h10a1.700 1.700 0 0 0 1.500-2.500l-5-8.500v-6M8 15h8"/>',
};
function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = ICONS[name]
    || `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${WIDGET_ICONS[name] || ''}</svg>`;
  return t.content.firstElementChild;
}
const byReadingOrder = (a, b) => a.y - b.y || a.x - b.x;

function overlaps(a, b) {
  const [aw, ah] = dims(a), [bw, bh] = dims(b);
  return a.x < b.x + bw && b.x < a.x + aw && a.y < b.y + bh && b.y < a.y + ah;
}

function fits(w, x, y, placed) {
  if (x < 0 || y < 0 || x + dims(w)[0] > COLS) return false;
  const probe = { ...w, x, y };
  return !placed.some((p) => p !== w && overlaps(probe, p));
}

function firstFree(w, placed) {
  for (let y = 0; ; y++) {
    for (let x = 0; x <= COLS - dims(w)[0]; x++) if (fits(w, x, y, placed)) return { x, y };
  }
}

function nearestFree(w, placed) {
  const maxY = Math.max(w.y, ...placed.map((p) => p.y + dims(p)[1])) + 2;
  let best = null, bestD = Infinity;
  for (let y = 0; y <= maxY; y++) {
    for (let x = 0; x <= COLS - dims(w)[0]; x++) {
      if (!fits(w, x, y, placed)) continue;
      const d = Math.abs(x - w.x) + Math.abs(y - w.y) * 1.01 + (y < w.y ? 0.5 : 0); // prefer staying / moving down
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best || firstFree(w, placed);
}

// Lay everything out in the given order, each in the first free cell.
function packAll(list) {
  const placed = [];
  for (const w of list) {
    Object.assign(w, firstFree(w, placed));
    placed.push(w);
  }
}

// `fixed` keeps its cell; anything it now overlaps moves to the nearest free cell.
function settle(fixed) {
  if (fixed.x + dims(fixed)[0] > COLS) fixed.x = COLS - dims(fixed)[0];
  const placed = [fixed];
  for (const w of board.widgets.filter((w) => w !== fixed).sort(byReadingOrder)) {
    if (!fits(w, w.x, w.y, placed)) Object.assign(w, nearestFree(w, placed));
    placed.push(w);
  }
}

// ---------- board state ----------

function makeWidget(type, settings) {
  const def = byType[type];
  return {
    id: uid(),
    type,
    w: (PRESETS[def.defaultSize] || PRESETS.small)[0],
    h: (PRESETS[def.defaultSize] || PRESETS.small)[1],
    x: 0,
    y: 0,
    settings: { ...def.defaults, ...settings },
    state: def.initialState ? def.initialState() : {},
    ...(def.defaultLook ? { look: { ...def.defaultLook } } : {}),
  };
}

function defaultBoard() {
  const widgets = ['greeting', 'todo', 'note', 'countdown'].map((type) => makeWidget(type));
  packAll(widgets);
  return { version: 2, widgets };
}

// Fills in what a saved widget is missing.
function tidy({ size, ...w }) {
    // Older saves stored a named size (small / medium / large) instead of w × h.
    const [cw, ch] = Number.isFinite(w.w) && Number.isFinite(w.h)
      ? clampDims(w.w, w.h)
      : PRESETS[size] || PRESETS[byType[w.type].defaultSize] || PRESETS.small;
    return {
      ...w,
      w: cw,
      h: ch,
      settings: { ...byType[w.type].defaults, ...w.settings },
      state: w.state || (byType[w.type].initialState?.() ?? {}),
    };
}
// board.sync = { user, base } is what this board last agreed with the account (sync.js).
let board = loadBoard() || defaultBoard();
board.widgets = board.widgets.filter((w) => byType[w.type]).map(tidy);
{
  // Older saves have no positions, or positions that no longer fit: re-pack in saved order.
  const valid = board.widgets.every((w, i) =>
    Number.isInteger(w.x) && Number.isInteger(w.y) && fits(w, w.x, w.y, board.widgets.slice(0, i)));
  if (!valid) packAll(board.widgets);
  board.version = 2;
}

let warnedFull = false;
const persist = () => {
  sync.soon();
  if (saveBoard(board) || warnedFull) return;
  warnedFull = true;
  showToast('Browser storage is full, so recent changes may not be saved.');
};
const sync = createSync(cloud, {
  items: accountItems,
  apply: applyItems,
  meta: () => board.sync,
  setMeta: (m) => { board.sync = m; saveBoard(board); },
  // Not while something is being typed, dragged, drawn or set up.
  busy: () => editing || !!drag || !!hold || !!document.querySelector('dialog[open]')
    || !!document.activeElement?.closest?.('.card :is(input, textarea, select)'),
  untouched: () => {
    const plain = (list) => hash(list.map(({ type, settings, state, look }) => ({ type, settings, state, look })).sort((a, b) => a.type.localeCompare(b.type)));
    return plain(board.widgets) === plain(defaultBoard().widgets);
  },
  choose: askSyncChoice,
  status: showSyncStatus,
});
const find = (id) => board.widgets.find((w) => w.id === id);
const cardFor = (id) => grid.querySelector(`.card[data-id="${CSS.escape(id)}"]`);

// ---------- rendering ----------

// Marks card bodies (and [data-fit] previews inside them) whose content doesn't fit,
// so CSS can fade the bottom edge instead of cutting text mid-line. The fade on a
// scrolling body goes away once it's scrolled to the end.
let fitQueued = false;
function checkFit() {
  fitQueued = false;
  for (const el of grid.querySelectorAll('.card-body, .card-body [data-fit]')) {
    const over = el.scrollHeight > el.clientHeight + 1;
    el.toggleAttribute('data-overflow', over);
    el.toggleAttribute('data-scrolled-end', over && el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
  }
}
const queueFit = () => {
  if (fitQueued) return;
  fitQueued = true;
  requestAnimationFrame(checkFit);
};
const fitResize = new ResizeObserver(queueFit);
new MutationObserver(queueFit).observe(grid, { childList: true, subtree: true, characterData: true });
grid.addEventListener('scroll', queueFit, { capture: true, passive: true });
document.fonts?.ready.then(queueFit);
document.fonts?.addEventListener?.('loadingdone', queueFit);
document.addEventListener('lookchange', () => { queueFit(); if (editing) drawGuides(); });

function renderBody(widget, card) {
  cleanups.get(widget.id)?.();
  cleanups.delete(widget.id);
  const body = card.querySelector('.card-body');
  body.replaceChildren();
  const api = {
    setState(patch) {
      widget.state = { ...widget.state, ...patch };
      persist();
    },
    openSettings: () => openSettings(widget.id),
    openPanel: () => openPanel(widget.id),
  };
  try {
    const cleanup = byType[widget.type].render(body, widget, api);
    if (typeof cleanup === 'function') cleanups.set(widget.id, cleanup);
  } catch (err) {
    console.error(`Widget "${widget.type}" failed to render`, err);
    body.replaceChildren(h('p', { class: 'muted' }, 'This widget hit an error.'));
  }
}

// ---------- the account's copy (sync.js) ----------

function accountItems() {
  const out = {};
  for (const w of board.widgets) {
    const state = { ...w.state };
    for (const k of byType[w.type].cache || []) delete state[k]; // downloaded data, not the visitor's
    out[`w:${w.id}`] = { ...w, state };
  }
  const prefs = window.MorningLook.dump();
  if (prefs) out.prefs = prefs;
  const home = getHome();
  if (home) out.coords = home;
  return out;
}

function applyItems(items, how) {
  const incoming = Object.entries(items).filter(([k]) => k.startsWith('w:'));
  if (how === 'replace') board.widgets = [];
  if (how === 'below') {
    const rows = Math.max(0, ...incoming.map(([, w]) => (w?.y || 0) + (w?.h || 1)));
    for (const w of board.widgets) w.y += rows;
  }
  const redraw = new Set();
  for (const [key, value] of incoming) {
    const id = key.slice(2);
    const mine = find(id);
    if (!value) {
      board.widgets = board.widgets.filter((w) => w.id !== id);
    } else if (byType[value.type]) {
      const next = tidy({ ...value, id });
      if (mine) {
        // Same object, so a widget that is still loading something keeps working.
        const kept = Object.fromEntries((byType[mine.type].cache || []).filter((k) => k in mine.state).map((k) => [k, mine.state[k]]));
        delete mine.look;
        Object.assign(mine, next, { state: { ...next.state, ...kept } });
      } else {
        board.widgets.push(next);
      }
      redraw.add(id);
    }
  }
  if (how === 'replace' && !board.widgets.length) board.widgets = defaultBoard().widgets;
  // Two devices may each have put something in the same place.
  const placed = [];
  for (const w of [...board.widgets].sort((a, b) => byReadingOrder(a, b) || a.id.localeCompare(b.id))) {
    if (!Number.isInteger(w.x) || !Number.isInteger(w.y)) Object.assign(w, { x: 0, y: 0 });
    if (!fits(w, w.x, w.y, placed)) Object.assign(w, nearestFree(w, placed));
    placed.push(w);
  }
  if ('prefs' in items) window.MorningLook.restore(items.prefs);
  if (items.coords && hash(items.coords) !== hash(getHome())) setHome(items.coords);
  if (how) return render();
  for (const c of [...grid.querySelectorAll('.card')]) {
    if (find(c.dataset.id)) continue;
    cleanups.get(c.dataset.id)?.();
    cleanups.delete(c.dataset.id);
    c.remove();
  }
  for (const id of redraw) {
    const w = find(id);
    let card = cardFor(id);
    if (card) applyLook(w, card);
    else { card = buildCard(w); grid.append(card); }
    renderBody(w, card);
  }
  applyLayout();
}

// First sign-in on a device that already has a board of its own.
function askSyncChoice(kind) {
  const dialog = document.getElementById('sync-choice');
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const options = kind === 'merge' ? [
    ['below', 'Keep both', 'Your account’s board, with this device’s widgets added underneath.'],
    ['account', 'Use my account’s board', 'This device’s widgets and their entries are removed.'],
  ] : [
    ['upload', 'Copy this board', 'Everything on this device is saved to your account.'],
    ['fresh', 'Start with a new board', 'This device’s widgets and their entries are removed.'],
  ];
  return new Promise((resolve) => {
    const pick = (v) => { dialog.oncancel = null; dialog.close(); resolve(v); };
    dialog.oncancel = (e) => { e.preventDefault(); pick('out'); };
    dialog.replaceChildren(h('div', { class: 'dialog-inner' },
      h('header', { class: 'dialog-head' }, h('h2', { id: 'sync-choice-title' }, kind === 'merge' ? 'Two boards' : 'New account')),
      h('div', { class: 'dialog-scroll sync-options' },
        h('p', { class: 'muted' }, kind === 'merge' ? 'Your account already has a board, and this device has its own. What should happen?' : 'This device has a board from another account. What should this one start with?'),
        ...options.map(([v, label, about]) => h('button', { type: 'button', class: 'btn', onclick: () => pick(v) }, h('strong', {}, label), h('span', { class: 'muted' }, about))),
        h('button', { type: 'button', class: 'btn btn-small', onclick: () => pick('out') }, 'Not now, sign out'))));
    dialog.showModal();
  });
}

function showSyncStatus(state, message) {
  const el = document.getElementById('sync-status');
  el.closest('.account-in').dataset.state = state;
  if (state === 'synced') el.textContent = `Everything is saved to your account (${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}).`;
  if (state === 'error') el.textContent = `Couldn’t sync, will try again. (${message})`;
  if (state === 'syncing' && !el.textContent) el.textContent = 'Syncing…';
}

const titleOf = (widget) => widget.look?.name || byType[widget.type].title;

// A widget's own look (Look section of its settings): widget.look = { title: 'show' |
// 'hide', name, font, size, accent, tint, align, bare }. Anything missing follows the board.
function applyLook(widget, card) {
  const own = widget.look || {};
  const { stack, loadFonts, ink, face } = window.MorningLook;
  const set = (k, v) => (v ? card.style.setProperty(k, v) : card.style.removeProperty(k));
  const title = titleOf(widget);
  card.setAttribute('aria-label', title);
  card.querySelector('.card-title').textContent = title;
  card.dataset.title = own.title || 'board';
  card.dataset.align = own.align || '';
  card.toggleAttribute('data-bare', !!own.bare);
  card.toggleAttribute('data-own-font', !!own.font);
  if (own.font) loadFonts([own.font]);
  set('--font', own.font && stack(own.font));
  set('--font-title', own.font && stack(own.font));
  set('--face', own.font && String(face(own.font)));
  set('--zoom', own.size && own.size !== 100 && String(own.size / 100));
  set('--accent', own.accent);
  set('--accent-ink', own.accent && ink(own.accent));
  // A card colour brings its own readable text colour.
  const tint = !own.bare && own.tint;
  const text = tint && ink(tint);
  set('--surface', tint && `color-mix(in srgb, ${tint} 88%, transparent)`);
  set('--lg-tint', tint && `color-mix(in srgb, ${tint} 72%, transparent)`);
  set('--text', text);
  set('--muted', tint && `color-mix(in srgb, ${text} 78%, ${tint})`);
  set('--border', tint && `color-mix(in srgb, ${text} 18%, transparent)`);
  set('--surface-2', tint && `color-mix(in srgb, ${text} 10%, transparent)`);
  set('--field', tint && `color-mix(in srgb, ${text} 8%, transparent)`);
}

function buildCard(widget) {
  const def = byType[widget.type];
  const card = h('section', { class: 'card', dataset: { id: widget.id, type: widget.type } },
    h('header', { class: 'card-head' },
      h('h2', { class: 'card-title' }, def.title),
      h('div', { class: 'card-tools' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${def.title} settings and size`, onclick: () => openSettings(widget.id) }, icon('settings')),
        h('button', { type: 'button', class: 'icon-btn danger', 'aria-label': `Remove ${def.title}`, onclick: () => removeWidget(widget.id) }, icon('close')))),
    h('div', { class: 'card-body' }));
  applyLook(widget, card);
  fitResize.observe(card.querySelector('.card-body'));
  card.addEventListener('pointerdown', (e) => startDrag(e, widget.id));
  card.addEventListener('click', (e) => clickToEdit(e, widget.id));
  card.addEventListener('keydown', (e) => keyMove(e, widget.id));
  return card;
}

// Applies positions and sizes to the cards, keeps DOM order = reading order, saves.
function applyLayout() {
  const ordered = [...board.widgets].sort(byReadingOrder);
  for (const w of ordered) {
    const card = cardFor(w.id);
    if (!card) continue;
    const [cw, ch] = dims(w);
    card.style.setProperty('--x', w.x + 1);
    card.style.setProperty('--y', w.y + 1);
    card.style.setProperty('--w', cw);
    card.style.setProperty('--h', ch);
    card.style.setProperty('--tw', Math.min(cw, 2)); // tablet layout has 2 columns
    card.dataset.w = cw;
    card.dataset.h = ch;
    grid.append(card); // moves it to the end: ends up in reading order
  }
  emptyMsg.hidden = board.widgets.length > 0 || editing;
  drawGuides();
  persist();
}

// Animate cards from where they were to where the layout puts them.
function flip(mutate) {
  const cards = [...grid.querySelectorAll('.card')];
  const before = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
  mutate();
  for (const c of cards) {
    const b = before.get(c);
    const a = c.getBoundingClientRect();
    const dx = b.left - a.left, dy = b.top - a.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
}

function render() {
  for (const fn of cleanups.values()) fn();
  cleanups.clear();
  grid.replaceChildren(...board.widgets.map((w) => {
    const card = buildCard(w);
    renderBody(w, card);
    return card;
  }));
  applyLayout();
}

// The cells, shown while a widget is being moved (wide screens). Widgets can go anywhere, gaps
// included, so the cells fill the screen and leave two spare rows below the lowest widget.
function drawGuides() {
  grid.querySelectorAll('.guide').forEach((g) => g.remove());
  if (!editing || !wide.matches) return;
  const m = gridMetrics();
  const onScreen = Math.ceil((window.innerHeight - m.top + window.scrollY) / (m.rowH + m.gap));
  const rows = Math.max(onScreen, Math.max(0, ...board.widgets.map((w) => w.y + dims(w)[1])) + 2);
  const frag = document.createDocumentFragment();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < COLS; x++) {
      const g = h('div', { class: 'guide', 'aria-hidden': 'true' });
      g.style.gridArea = `${y + 1} / ${x + 1}`;
      frag.append(g);
    }
  }
  grid.prepend(frag);
}

// ---------- edit mode ----------

function setEditing(on) {
  if (editing === on) return;
  editing = on;
  document.body.classList.toggle('editing', on);
  editBar.hidden = !on;
  grid.querySelectorAll('.card').forEach((c) => {
    if (on) c.setAttribute('tabindex', '0');
    else c.removeAttribute('tabindex');
  });
  emptyMsg.hidden = board.widgets.length > 0 || on;
  drawGuides();
  if (on) {
    showToast('Click a widget to edit it, or drag it to move it.');
    document.getElementById('edit-done').focus({ preventScroll: true });
  } else {
    hideToast();
  }
}

document.getElementById('edit-done').addEventListener('click', () => setEditing(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && editing && !document.querySelector('dialog[open]')) setEditing(false);
});
wide.addEventListener?.('change', () => applyLayout());

// ---------- press and hold ----------

let hold = null;

function cancelHold() {
  if (!hold) return;
  clearTimeout(hold.showTimer);
  clearTimeout(hold.doneTimer);
  hold = null;
  document.body.classList.remove('holding');
  ring.classList.remove('filling', 'done');
  ring.hidden = true;
}

document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  if (document.querySelector('dialog[open]') || !(e.target instanceof Element)) return;
  if (e.target.closest('input, textarea, select, button:not([data-hold-ok]), a, label, [contenteditable], .edit-bar, .toast')) return;
  if (editing && e.target.closest('.card')) return; // that's a drag
  cancelHold();
  hold = { id: e.pointerId, x: e.clientX, y: e.clientY };
  document.body.classList.add('holding');
  hold.showTimer = setTimeout(() => {
    ring.style.left = `${hold.x}px`;
    ring.style.top = `${hold.y}px`;
    ring.hidden = false;
    ring.getBoundingClientRect(); // start the transition from empty
    ring.classList.add('filling');
  }, HOLD_DELAY);
  hold.doneTimer = setTimeout(() => {
    const was = hold;
    ring.classList.add('done');
    hold = null;
    document.body.classList.remove('holding');
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
    setTimeout(() => { if (!hold) { ring.hidden = true; ring.classList.remove('filling', 'done'); } }, 260);
    if (was) {
      swallowNextClick();
      setEditing(!editing);
    }
  }, HOLD_DELAY + HOLD_FILL);
});
document.addEventListener('pointermove', (e) => {
  if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) cancelHold();
});
['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, (e) => {
  if (hold && e.pointerId === hold.id) cancelHold();
}));
window.addEventListener('scroll', cancelHold, { passive: true });
window.addEventListener('blur', cancelHold);
document.addEventListener('contextmenu', (e) => { if (hold || editing) e.preventDefault(); });

// ---------- dragging (edit mode) ----------

let drag = null;
let dragged = false; // whether the last press on a widget moved it, so it wasn't a click
const DRAG_START = 6; // px
const dropMarker = h('div', { class: 'drop-marker', 'aria-hidden': 'true' });

function gridMetrics() {
  const r = grid.getBoundingClientRect();
  const cs = getComputedStyle(grid);
  const padL = parseFloat(cs.paddingLeft), padT = parseFloat(cs.paddingTop), padR = parseFloat(cs.paddingRight);
  const gap = parseFloat(cs.columnGap) || 0;
  const rowH = parseFloat(cs.gridAutoRows) || 190;
  const colW = (r.width - padL - padR - gap * (COLS - 1)) / COLS;
  return { left: r.left + padL, top: r.top + padT, colW, rowH, gap };
}

function startDrag(e, id) {
  if (!editing || e.button !== 0 || !e.isPrimary) return;
  if (e.target.closest('button, input, textarea, select, a')) return;
  const card = cardFor(id);
  const rect = card.getBoundingClientRect();
  e.preventDefault();
  dragged = false;
  card.setPointerCapture(e.pointerId);
  drag = { id, card, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, offX: e.clientX - rect.left, offY: e.clientY - rect.top, target: null };
  card.addEventListener('pointermove', onDragMove);
  card.addEventListener('pointerup', endDrag);
  card.addEventListener('pointercancel', endDrag);
}

function onDragMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
  if (!dragged && Math.hypot(dx, dy) < DRAG_START) return;
  dragged = true;
  drag.card.classList.add('dragging');
  drag.card.style.transform = `translate(${dx}px, ${dy}px)`;
  const w = find(drag.id);

  if (wide.matches) {
    // Snap the card's top-left corner to the nearest cell.
    const m = gridMetrics();
    const left = e.clientX - drag.offX, top = e.clientY - drag.offY;
    const x = Math.max(0, Math.min(COLS - dims(w)[0], Math.round((left - m.left) / (m.colW + m.gap))));
    const y = Math.max(0, Math.round((top - m.top) / (m.rowH + m.gap)));
    drag.target = { x, y };
    dropMarker.style.gridArea = `${y + 1} / ${x + 1} / span ${dims(w)[1]} / span ${dims(w)[0]}`;
    if (!dropMarker.isConnected) grid.prepend(dropMarker);
  } else {
    // Narrow screens: drop before or after the card under the pointer.
    drag.card.style.visibility = 'hidden';
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.card');
    drag.card.style.visibility = '';
    grid.querySelectorAll('.drop-before, .drop-after').forEach((c) => c.classList.remove('drop-before', 'drop-after'));
    if (under && under !== drag.card) {
      const r = under.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      under.classList.add(after ? 'drop-after' : 'drop-before');
      drag.target = { beside: under.dataset.id, after };
    } else {
      drag.target = null;
    }
  }
}

function endDrag(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const { card, id, target } = drag;
  card.removeEventListener('pointermove', onDragMove);
  card.removeEventListener('pointerup', endDrag);
  card.removeEventListener('pointercancel', endDrag);
  dropMarker.remove();
  grid.querySelectorAll('.drop-before, .drop-after').forEach((c) => c.classList.remove('drop-before', 'drop-after'));
  drag = null;
  if (!dragged) return;

  flip(() => {
    card.classList.remove('dragging');
    card.style.transform = '';
    const w = find(id);
    if (target && 'x' in target) {
      w.x = target.x;
      w.y = target.y;
      settle(w);
    } else if (target) {
      const order = [...board.widgets].sort(byReadingOrder).filter((o) => o !== w);
      const i = order.findIndex((o) => o.id === target.beside);
      order.splice(target.after ? i + 1 : i, 0, w);
      packAll(order);
    }
    applyLayout();
  });
}

// In edit mode a click anywhere on a widget opens its settings.
function clickToEdit(e, id) {
  if (!editing || dragged || e.target.closest('button')) return;
  openSettings(id);
}

function keyMove(e, id) {
  if (!editing || e.target !== e.currentTarget) return;
  if (e.key === 'Enter') { e.preventDefault(); openSettings(id); return; }
  const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!delta) return;
  e.preventDefault();
  const w = find(id);
  flip(() => {
    if (wide.matches) {
      w.x = Math.max(0, Math.min(COLS - dims(w)[0], w.x + delta[0]));
      w.y = Math.max(0, w.y + delta[1]);
      settle(w);
    } else {
      const order = [...board.widgets].sort(byReadingOrder);
      const i = order.indexOf(w);
      const j = Math.max(0, Math.min(order.length - 1, i + (delta[0] || delta[1])));
      order.splice(i, 1);
      order.splice(j, 0, w);
      packAll(order);
    }
    applyLayout();
  });
  cardFor(id).focus();
}

// ---------- actions ----------

function setSize(id, cw, ch) {
  const w = find(id);
  [cw, ch] = clampDims(cw, ch);
  if (w.w === cw && w.h === ch) return;
  flip(() => {
    w.w = cw;
    w.h = ch;
    settle(w);
    applyLayout();
  });
}

function addWidget(type, settings) {
  const w = makeWidget(type, settings);
  Object.assign(w, firstFree(w, board.widgets));
  board.widgets.push(w);
  const card = buildCard(w);
  if (editing) card.setAttribute('tabindex', '0');
  grid.append(card);
  renderBody(w, card);
  applyLayout();
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function removeWidget(id) {
  const index = board.widgets.findIndex((w) => w.id === id);
  const [widget] = board.widgets.splice(index, 1);
  cleanups.get(id)?.();
  cleanups.delete(id);
  flip(() => {
    cardFor(id)?.remove();
    applyLayout();
  });
  showToast(`Removed ${byType[widget.type].title}`, 'Undo', () => {
    board.widgets.push(widget);
    settle(widget);
    render();
    if (editing) grid.querySelectorAll('.card').forEach((c) => c.setAttribute('tabindex', '0'));
  });
}

// ---------- toast ----------

let toastTimer;
function showToast(message, actionLabel, action) {
  clearTimeout(toastTimer);
  toast.replaceChildren(
    h('span', {}, message),
    actionLabel ? h('button', { type: 'button', onclick: () => { hideToast(); action(); } }, actionLabel) : '');
  toast.hidden = false;
  toastTimer = setTimeout(hideToast, 6000);
}
function hideToast() {
  clearTimeout(toastTimer);
  toast.hidden = true;
}

// ---------- picker ----------

document.getElementById('add-widget').addEventListener('click', () => {
  pickerList.replaceChildren(...WIDGETS.map((def) =>
    h('li', {},
      h('button', { type: 'button', onclick: () => { picker.close(); if (def.setup) openSetup(def); else addWidget(def.type); } },
        h('span', { class: 'picker-icon' }, icon(def.type)),
        h('strong', {}, def.title),
        h('span', { class: 'picker-desc' }, def.description)))));
  picker.showModal();
});

// Widgets with a `setup` ask something first (news: which topics).
const setupDialog = document.getElementById('setup');
function openSetup(def) {
  const start = { ...def.defaults, ...def.setup.start };
  const field = (key) => fieldFor(def.fields.find((f) => f.key === key), start[key]);
  const msg = h('p', { class: 'setup-msg', role: 'alert' });
  const form = h('form', { class: 'dialog-inner', novalidate: '', onsubmit: (e) => {
    e.preventDefault();
    const settings = { ...start, ...readFields(def, form) };
    const wrong = def.setup.check?.(settings);
    if (wrong) { msg.textContent = wrong; return; }
    setupDialog.close();
    addWidget(def.type, settings);
  } },
  h('header', { class: 'dialog-head' }, h('h2', { id: 'setup-title' }, def.setup.title),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => setupDialog.close() }, '✕')),
  h('div', { class: 'dialog-scroll' }, h('p', { class: 'muted', style: 'margin:0 0 14px' }, def.setup.hint), def.setup.build(field), msg),
  h('footer', { class: 'dialog-foot' }, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Add widget')));
  form.addEventListener('change', () => { msg.textContent = ''; });
  setupDialog.replaceChildren(form);
  setupDialog.showModal();
}
setupDialog.addEventListener('click', (e) => { if (e.target === setupDialog) setupDialog.close(); });

// ---------- settings ----------

// The settings a form holds (only the fields it shows).
function readFields(def, form) {
  const data = new FormData(form);
  const out = {};
  for (const f of def.fields) {
    const name = `s_${f.key}`;
    if (!form.elements[name]) continue;
    out[f.key] = f.type === 'checkbox' ? data.has(name) : f.type === 'range' ? Number(data.get(name)) : String(data.get(name) ?? '').trim();
  }
  return out;
}

let editingId = null;

function fieldFor(f, value) {
  const name = `s_${f.key}`;
  if (f.type === 'checkbox') {
    return h('label', { class: 'field field-check' },
      h('input', { type: 'checkbox', name, checked: !!value }),
      h('span', {}, f.label));
  }
  if (f.type === 'range') {
    const out = h('output', {});
    const input = h('input', { type: 'range', name, min: String(f.min), max: String(f.max), step: String(f.step), 'aria-label': f.label });
    const label = () => { out.textContent = `${input.value}${f.unit ?? ''}`; };
    input.value = value;
    input.addEventListener('input', label);
    input.addEventListener('sync', label); // set from code
    label();
    return h('div', { class: 'tune' }, h('span', { class: 'tune-label' }, f.label, out), input);
  }
  if (f.type === 'color') {
    const input = h('input', { type: 'color', name, value });
    return h('label', { class: 'field field-color' }, h('span', {}, f.label), input);
  }
  const choices = typeof f.options === 'function' ? f.options() : f.options;
  let control;
  if (f.type === 'textarea') {
    control = h('textarea', { name, maxlength: 2000 });
    control.value = value ?? '';
  } else if (f.type === 'select') {
    control = h('select', { name }, ...choices.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
  } else {
    control = h('input', { type: f.type === 'date' ? 'date' : 'text', name, placeholder: f.placeholder || '', maxlength: 200 });
    control.value = value ?? '';
  }
  return h('label', { class: 'field' }, h('span', {}, f.label), control);
}

// Size: a 4×4 pad, always shown in its own box at the top of the widget's settings.
// The filled cells are the widget's current shape. The top-left cell is fixed; moving
// the pointer over the pad moves the bottom-right corner, and a click (or a tap / drag
// on touch screens) sets that rectangle as the widget's width × height in cells.
function sizeField(widget) {
  let [cw, ch] = dims(widget);
  const value = h('span', { class: 'size-value' });
  const inW = h('input', { type: 'hidden', name: 'size_w' });
  const inH = h('input', { type: 'hidden', name: 'size_h' });
  const cells = [];
  const pad = h('div', { class: 'size-pad', role: 'group', 'aria-label': 'Widget size: click a cell to make it the bottom-right corner' });
  for (let y = 1; y <= MAX_ROWS; y++) {
    for (let x = 1; x <= COLS; x++) {
      const cell = h('button', {
        type: 'button', class: 'size-cell', 'aria-label': `${x} wide by ${y} tall`,
        dataset: { x, y },
      });
      cells.push(cell);
      pad.append(cell);
    }
  }
  const show = (px, py) => {
    const previewing = px !== cw || py !== ch;
    pad.classList.toggle('previewing', previewing);
    for (const c of cells) {
      const cx = Number(c.dataset.x), cy = Number(c.dataset.y);
      c.classList.toggle('on', cx <= px && cy <= py);   // shape under the pointer
      c.classList.toggle('cur', cx <= cw && cy <= ch);  // current (saved) shape
      c.classList.toggle('corner', cx === px && cy === py);
      c.setAttribute('aria-pressed', String(cx === cw && cy === ch));
    }
    value.textContent = `${px} × ${py}`;
  };
  const commit = (px, py) => {
    [cw, ch] = clampDims(px, py);
    inW.value = cw;
    inH.value = ch;
    show(cw, ch);
  };
  const cellAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.size-cell');
  const at = (cell) => [Number(cell.dataset.x), Number(cell.dataset.y)];

  // Mouse: hover previews, click sets. Touch / pen: press and drag previews, lifting sets.
  let touching = false;
  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const cell = cellAt(e);
    if (!cell) return;
    e.preventDefault();
    touching = true;
    pad.setPointerCapture(e.pointerId);
    show(...at(cell));
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || touching) {
      const cell = cellAt(e);
      if (cell) show(...at(cell));
    }
  });
  pad.addEventListener('pointerup', (e) => {
    if (!touching) return;
    touching = false;
    const cell = cellAt(e);
    if (cell) commit(...at(cell));
    else show(cw, ch);
  });
  pad.addEventListener('pointercancel', () => { touching = false; show(cw, ch); });
  pad.addEventListener('pointerleave', () => { if (!touching) show(cw, ch); });
  // Mouse clicks and keyboard Enter / Space both arrive as click events.
  pad.addEventListener('click', (e) => {
    const cell = e.target.closest('.size-cell');
    if (cell) commit(...at(cell));
  });
  pad.addEventListener('focusin', (e) => {
    const cell = e.target.closest('.size-cell');
    if (cell && e.target.matches(':focus-visible')) show(...at(cell));
  });
  pad.addEventListener('focusout', (e) => { if (!pad.contains(e.relatedTarget)) show(cw, ch); });

  commit(cw, ch);
  return h('section', { class: 'size-box' },
    h('div', { class: 'size-head' },
      h('span', { class: 'size-title' }, 'Size'),
      value,
      h('span', { class: 'muted size-hint' }, 'columns × rows')),
    pad, inW, inH);
}

// Show / hide title and the widget's own look, the same for every widget.
function ownColor(name, label, value, fallback) {
  const on = h('input', { type: 'checkbox', name: `${name}_on`, checked: !!value });
  const color = h('input', { type: 'color', name, value: value || fallback, 'aria-label': `${label} color` });
  color.addEventListener('input', () => { on.checked = true; });
  return h('div', { class: 'own-color' }, h('label', { class: 'field-check' }, on, h('span', {}, label)), color);
}
const titlesShown = (widget) => (widget.look?.title ? widget.look.title === 'show' : window.MorningLook.current().titles);

function titleFields(widget) {
  const name = h('input', { type: 'text', name: 'l_name', maxlength: 60, placeholder: byType[widget.type].title });
  name.value = widget.look?.name || '';
  return [
    h('label', { class: 'switch-row' },
      h('span', {}, h('strong', {}, 'Show title'), h('span', { class: 'muted' }, 'Without it, the contents fill the whole widget.')),
      h('input', { type: 'checkbox', name: 'l_title', class: 'switch', role: 'switch', checked: titlesShown(widget) })),
    h('label', { class: 'field' }, h('span', {}, 'Title'), name),
  ];
}

function lookFields(widget) {
  const own = widget.look || {};
  const { FONTS, colors } = window.MorningLook;
  const now = colors();
  const size = own.size || 100;
  const out = h('output', {}, `${size}%`);
  const range = h('input', { type: 'range', name: 'l_size', min: '70', max: '160', step: '5', 'aria-label': 'Text size', oninput: () => { out.textContent = `${range.value}%`; } });
  range.value = size;
  const select = (key, label, options) => h('label', { class: 'field' }, h('span', {}, label),
    h('select', { name: key }, ...options.map(([v, l]) => h('option', { value: v, selected: v === (own[key.slice(2)] || '') }, l))));
  return h('details', { class: 'group' }, h('summary', {}, 'This widget’s look'),
    h('div', { class: 'group-body fields' },
      ...(byType[widget.type].ownText ? [] : [
        select('l_font', 'Font', [['', 'Same as the board'], ...Object.entries(FONTS).map(([id, f]) => [id, f[0]])]),
        select('l_align', 'Alignment', [['', 'Automatic'], ['left', 'Left'], ['center', 'Center']]),
        h('div', { class: 'tune' }, h('span', { class: 'tune-label' }, 'Size of contents', out), range),
        ownColor('l_accent', 'Own accent', own.accent, now.accent),
      ]),
      ownColor('l_tint', 'Own background color', own.tint, now.card),
      h('label', { class: 'field field-check' }, h('input', { type: 'checkbox', name: 'l_bare', checked: !!own.bare }), h('span', {}, 'No background, just the contents'))));
}

function readLook(widget, data) {
  const shown = data.has('l_title');
  const look = {
    title: shown === window.MorningLook.current().titles ? '' : shown ? 'show' : 'hide',
    name: String(data.get('l_name') || '').trim(),
    font: data.get('l_font'),
    align: data.get('l_align'),
    size: Number(data.get('l_size')) === 100 ? 0 : Number(data.get('l_size')),
    accent: data.has('l_accent_on') ? data.get('l_accent') : '',
    tint: data.has('l_tint_on') ? data.get('l_tint') : '',
    bare: data.has('l_bare'),
  };
  widget.look = Object.fromEntries(Object.entries(look).filter(([, v]) => v)); // only what differs
}

let editor = null; // a widget's own settings layout, while open
function stopEditor() {
  editor?.stop?.();
  editor = null;
}
settingsDialog.addEventListener('close', stopEditor);

function openSettings(id) {
  const widget = find(id);
  const def = byType[widget.type];
  editingId = id;
  stopEditor();
  const field = (key) => fieldFor(def.fields.find((f) => f.key === key), widget.settings[key]);
  editor = def.editor?.(field) || null;
  document.getElementById('settings-title').textContent = `${titleOf(widget)} settings`;
  settingsFields.replaceChildren(
    sizeField(widget), ...titleFields(widget), ...(editor ? [editor.el] : def.fields.map((f) => field(f.key))), lookFields(widget));
  settingsFields.scrollTop = 0;
  settingsDialog.showModal();
}

settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const widget = find(editingId);
  if (!widget) return settingsDialog.close();
  const data = new FormData(settingsForm);
  Object.assign(widget.settings, readFields(byType[widget.type], settingsForm));
  readLook(widget, data);
  applyLook(widget, cardFor(widget.id));
  setSize(widget.id, Number(data.get('size_w')), Number(data.get('size_h')));
  persist();
  renderBody(widget, cardFor(widget.id));
  settingsDialog.close();
});

// ---------- board settings ----------

const boardDialog = document.getElementById('board-settings');
document.getElementById('board-settings-btn').prepend(icon('settings'));
document.getElementById('board-settings-btn').addEventListener('click', () => {
  showCustomize(document.getElementById('customize'));
  accountMsg.textContent = '';
  drawAccount();
  boardDialog.showModal();
});

document.getElementById('save-theme').addEventListener('click', saveThemeAs);

// Supabase account (signs in with username or email + password; see cloud.js).
const accountForm = document.getElementById('account-form');
const accountIn = document.getElementById('account-in');
const accountMsg = document.getElementById('account-msg');
function drawAccount() {
  const user = cloud.user;
  accountForm.hidden = !!user;
  accountIn.hidden = !user;
  document.getElementById('account-email').textContent = user?.email || '';
}
accountForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mode = e.submitter?.value || 'signin';
  const data = new FormData(accountForm);
  const email = String(data.get('email') || '').trim();
  const password = String(data.get('password') || '');
  const buttons = accountForm.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  accountMsg.classList.remove('error');
  accountMsg.textContent = mode === 'signup' ? 'Creating your account…' : 'Signing in…';
  try {
    if (mode === 'signup' && !email.includes('@')) throw new Error('Type your full email address to create an account.');
    if (mode === 'signup' && await cloud.signUp(email, password)) {
      accountMsg.textContent = 'Check your email and click the confirmation link, then come back and sign in.';
    } else {
      if (mode === 'signin') await cloud.signIn(email, password);
      accountMsg.textContent = '';
      accountForm.reset();
      boardDialog.close();
      setEditing(false);
      showToast('Signed in. Your board now saves to your account.');
      sync.now();
    }
  } catch (err) {
    accountMsg.classList.add('error');
    accountMsg.textContent = err.message;
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
    drawAccount();
  }
});
document.getElementById('sign-out').addEventListener('click', () => {
  cloud.signOut();
  showToast('Signed out. Your board stays on this device.');
});
document.addEventListener('cloudchange', drawAccount);
boardDialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || e.target === boardDialog) boardDialog.close();
});

// ---------- popup panel (journal, drawing, ...) ----------

const panel = document.getElementById('panel');
const panelBody = document.getElementById('panel-body');
let panelState = null; // { id, cleanup }

function openPanel(id) {
  const widget = find(id);
  const def = byType[widget.type];
  if (!def.panel || editing) return;
  closePanel();
  document.getElementById('panel-title').textContent = widget.look?.name || def.panelTitle?.(widget) || def.title;
  panel.dataset.type = widget.type;
  panelBody.replaceChildren();
  const api = {
    setState(patch) {
      widget.state = { ...widget.state, ...patch };
      persist();
    },
    setTitle: (t) => { document.getElementById('panel-title').textContent = t; },
    close: () => panel.close(),
  };
  const cleanup = def.panel(panelBody, widget, api);
  panelState = { id, cleanup };
  panel.showModal();
}

function closePanel() {
  if (!panelState) return;
  const { id, cleanup } = panelState;
  panelState = null;
  try { cleanup?.(); } catch (err) { console.error(err); }
  panelBody.replaceChildren();
  const w = find(id);
  const card = w && cardFor(id);
  if (card) renderBody(w, card); // refresh the preview on the board
}

panel.addEventListener('close', closePanel);
// Close on a click outside the popup, but not when a drawing stroke merely ends out there.
let downOnBackdrop = false;
panel.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === panel; });
panel.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || (e.target === panel && downOnBackdrop)) panel.close();
});

// After a completed hold, the release would also count as a click; ignore that one click.
// The guard lasts until shortly after the pointer is released, however long that takes.
function swallowNextClick() {
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); remove(); };
  const release = () => setTimeout(remove, 50);
  const remove = () => {
    document.removeEventListener('click', stop, { capture: true });
    document.removeEventListener('pointerup', release, { capture: true });
  };
  document.addEventListener('click', stop, { capture: true });
  document.addEventListener('pointerup', release, { capture: true, once: true });
  setTimeout(remove, 10_000); // safety net
}

settingsDialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || e.target === settingsDialog) settingsDialog.close();
});
picker.addEventListener('click', (e) => {
  if (e.target === picker) picker.close();
});

// ---------- start ----------

render();
sync.now();
document.addEventListener('lookchange', () => sync.soon());
document.addEventListener('homechange', () => sync.soon());
const fromLink = linkMessage();
if (fromLink) showToast(fromLink);

try {
  if (!localStorage.getItem('morningboard:hint')) {
    localStorage.setItem('morningboard:hint', '1');
    setTimeout(() => showToast('Tip: press and hold anywhere to edit your board.'), 800);
  }
} catch { /* storage blocked: skip the tip */ }

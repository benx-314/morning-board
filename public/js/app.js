import { h, uid } from './dom.js';
import { loadBoard, saveBoard } from './store.js';
import { WIDGETS, byType } from './widgets/index.js';

// ---------- layout model ----------
// The board is a 4-column grid. Each widget has a cell position (x, y) and a size:
//   small = 1×1, medium = 2×1, large = 2×2 (columns × rows).
// On wide screens widgets sit exactly at their cells (gaps allowed). On narrower
// screens they flow in reading order (by y, then x).
const COLS = 4;
const SIZES = ['small', 'medium', 'large'];
const SIZE_LABELS = { small: 'S', medium: 'M', large: 'L' };
const SIZE_NAMES = { small: 'Small', medium: 'Medium', large: 'Large' };
const DIMS = { small: [1, 1], medium: [2, 1], large: [2, 2] };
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

const dims = (w) => DIMS[w.size];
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
  compactEmptyRows();
}

// Remove rows that are completely empty, so the board never has a blank band.
function compactEmptyRows() {
  const used = new Set();
  for (const w of board.widgets) for (let r = 0; r < dims(w)[1]; r++) used.add(w.y + r);
  const rows = [...used].sort((a, b) => a - b);
  const remap = new Map(rows.map((r, i) => [r, i]));
  for (const w of board.widgets) w.y = remap.get(w.y);
}

// ---------- board state ----------

function makeWidget(type) {
  const def = byType[type];
  return {
    id: uid(),
    type,
    size: def.defaultSize,
    x: 0,
    y: 0,
    settings: { ...def.defaults },
    state: def.initialState ? def.initialState() : {},
  };
}

function defaultBoard() {
  const widgets = ['greeting', 'todo', 'note', 'countdown'].map(makeWidget);
  packAll(widgets);
  return { version: 2, widgets };
}

let board = loadBoard() || defaultBoard();
board.widgets = board.widgets
  .filter((w) => byType[w.type])
  .map((w) => ({
    ...w,
    size: SIZES.includes(w.size) ? w.size : byType[w.type].defaultSize,
    settings: { ...byType[w.type].defaults, ...w.settings },
    state: w.state || (byType[w.type].initialState?.() ?? {}),
  }));
{
  // Older saves have no positions, or positions that no longer fit: re-pack in saved order.
  const valid = board.widgets.every((w, i) =>
    Number.isInteger(w.x) && Number.isInteger(w.y) && fits(w, w.x, w.y, board.widgets.slice(0, i)));
  if (!valid) packAll(board.widgets);
  board.version = 2;
}

let warnedFull = false;
const persist = () => {
  if (saveBoard(board) || warnedFull) return;
  warnedFull = true;
  showToast('Browser storage is full, so recent changes may not be saved.');
};
const find = (id) => board.widgets.find((w) => w.id === id);
const cardFor = (id) => grid.querySelector(`.card[data-id="${CSS.escape(id)}"]`);

// ---------- rendering ----------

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

function buildCard(widget) {
  const def = byType[widget.type];
  const sizeButtons = SIZES.map((s) =>
    h('button', {
      type: 'button', class: 'size-btn', dataset: { size: s },
      'aria-label': `${SIZE_NAMES[s]} size`, 'aria-pressed': String(s === widget.size),
      onclick: () => setSize(widget.id, s),
    }, SIZE_LABELS[s]));
  const card = h('section', { class: 'card', dataset: { id: widget.id, size: widget.size }, 'aria-label': def.title },
    h('header', { class: 'card-head' },
      h('h2', { class: 'card-title' }, def.title),
      h('div', { class: 'card-tools' },
        h('div', { class: 'size-group', role: 'group', 'aria-label': 'Size' }, ...sizeButtons),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${def.title} settings`, onclick: () => openSettings(widget.id) }, '⚙'),
        h('button', { type: 'button', class: 'icon-btn danger', 'aria-label': `Remove ${def.title}`, onclick: () => removeWidget(widget.id) }, '✕'))),
    h('div', { class: 'card-body' }));
  card.addEventListener('pointerdown', (e) => startDrag(e, widget.id));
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
    card.dataset.size = w.size;
    card.querySelectorAll('.size-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === w.size)));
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

// Dashed cells shown in edit mode (wide screens), one extra row to drop into.
function drawGuides() {
  grid.querySelectorAll('.guide').forEach((g) => g.remove());
  if (!editing || !wide.matches) return;
  const rows = Math.max(0, ...board.widgets.map((w) => w.y + dims(w)[1])) + 1;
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
    showToast('Drag widgets to move them. Arrow keys work too.');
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
  if (document.querySelector('dialog[open]')) return;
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
  card.setPointerCapture(e.pointerId);
  drag = { id, card, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, offX: e.clientX - rect.left, offY: e.clientY - rect.top, target: null };
  card.classList.add('dragging');
  card.addEventListener('pointermove', onDragMove);
  card.addEventListener('pointerup', endDrag);
  card.addEventListener('pointercancel', endDrag);
}

function onDragMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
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

function keyMove(e, id) {
  if (!editing || e.target !== e.currentTarget) return;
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

function setSize(id, size) {
  const w = find(id);
  if (w.size === size) return;
  flip(() => {
    w.size = size;
    settle(w);
    applyLayout();
  });
  renderBody(w, cardFor(id));
}

function addWidget(type) {
  const w = makeWidget(type);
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
    compactEmptyRows();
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
      h('button', { type: 'button', onclick: () => { picker.close(); addWidget(def.type); } },
        h('strong', {}, def.title),
        h('span', {}, def.description)))));
  picker.showModal();
});

// ---------- settings ----------

let editingId = null;

function fieldFor(f, value) {
  const name = `s_${f.key}`;
  if (f.type === 'checkbox') {
    return h('label', { class: 'field field-check' },
      h('input', { type: 'checkbox', name, checked: !!value }),
      h('span', {}, f.label));
  }
  let control;
  if (f.type === 'textarea') {
    control = h('textarea', { name, maxlength: 2000 });
    control.value = value ?? '';
  } else if (f.type === 'select') {
    control = h('select', { name }, ...f.options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
  } else {
    control = h('input', { type: f.type === 'date' ? 'date' : 'text', name, placeholder: f.placeholder || '', maxlength: 200 });
    control.value = value ?? '';
  }
  return h('label', { class: 'field' }, h('span', {}, f.label), control);
}

function openSettings(id) {
  const widget = find(id);
  const def = byType[widget.type];
  editingId = id;
  document.getElementById('settings-title').textContent = `${def.title} settings`;
  settingsFields.replaceChildren(...def.fields.map((f) => fieldFor(f, widget.settings[f.key])));
  settingsDialog.showModal();
}

settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const widget = find(editingId);
  if (!widget) return settingsDialog.close();
  const data = new FormData(settingsForm);
  for (const f of byType[widget.type].fields) {
    const name = `s_${f.key}`;
    widget.settings[f.key] = f.type === 'checkbox' ? data.has(name) : String(data.get(name) ?? '').trim();
  }
  persist();
  renderBody(widget, cardFor(widget.id));
  settingsDialog.close();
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
  document.getElementById('panel-title').textContent = def.panelTitle?.(widget) || def.title;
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

try {
  if (!localStorage.getItem('morningboard:hint')) {
    localStorage.setItem('morningboard:hint', '1');
    setTimeout(() => showToast('Tip: press and hold anywhere to edit your board.'), 800);
  }
} catch { /* storage blocked: skip the tip */ }

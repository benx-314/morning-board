import { h, uid } from './dom.js';
import { loadBoard, saveBoard } from './store.js';
import { WIDGETS, byType } from './widgets/index.js';

const SIZES = ['small', 'medium', 'large'];
const SIZE_LABELS = { small: 'Small', medium: 'Medium', large: 'Large' };

const grid = document.getElementById('grid');
const emptyMsg = document.getElementById('empty');
const picker = document.getElementById('picker');
const pickerList = document.getElementById('picker-list');
const settingsDialog = document.getElementById('settings');
const settingsForm = document.getElementById('settings-form');
const settingsFields = document.getElementById('settings-fields');
const toast = document.getElementById('toast');

const cleanups = new Map(); // widget id -> cleanup fn

function makeWidget(type) {
  const def = byType[type];
  return {
    id: uid(),
    type,
    size: def.defaultSize,
    settings: { ...def.defaults },
    state: def.initialState ? def.initialState() : {},
  };
}

function defaultBoard() {
  return { version: 1, widgets: ['greeting', 'todo', 'note', 'countdown'].map(makeWidget) };
}

let board = loadBoard() || defaultBoard();
// Drop widgets whose type no longer exists; fill in settings added since they were saved.
board.widgets = board.widgets
  .filter((w) => byType[w.type])
  .map((w) => ({
    ...w,
    size: SIZES.includes(w.size) ? w.size : byType[w.type].defaultSize,
    settings: { ...byType[w.type].defaults, ...w.settings },
    state: w.state || (byType[w.type].initialState?.() ?? {}),
  }));

const persist = () => saveBoard(board);
const find = (id) => board.widgets.find((w) => w.id === id);

// ---------- rendering ----------

function renderBody(widget, card) {
  cleanups.get(widget.id)?.();
  cleanups.delete(widget.id);
  const body = card.querySelector('.card-body');
  body.replaceChildren();
  const def = byType[widget.type];
  const api = {
    setState(patch) {
      widget.state = { ...widget.state, ...patch };
      persist();
    },
    openSettings: () => openSettings(widget.id),
  };
  try {
    const cleanup = def.render(body, widget, api);
    if (typeof cleanup === 'function') cleanups.set(widget.id, cleanup);
  } catch (err) {
    console.error(`Widget "${widget.type}" failed to render`, err);
    body.replaceChildren(h('p', { class: 'muted' }, 'This widget hit an error.'));
  }
}

function buildCard(widget) {
  const def = byType[widget.type];
  const menuBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${def.title} options`, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, '⋯');
  const card = h('section', { class: 'card', dataset: { id: widget.id, size: widget.size }, 'aria-label': def.title },
    h('header', { class: 'card-head' },
      h('button', { class: 'icon-btn drag-handle', type: 'button', 'aria-label': `Drag to move ${def.title}`, title: 'Drag to move' }, '⠿'),
      h('h2', { class: 'card-title' }, def.title),
      h('div', { class: 'card-menu' }, menuBtn)),
    h('div', { class: 'card-body' }));
  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu(widget.id, menuBtn);
  });
  return card;
}

function render() {
  for (const fn of cleanups.values()) fn();
  cleanups.clear();
  grid.replaceChildren(...board.widgets.map((w) => {
    const card = buildCard(w);
    renderBody(w, card);
    return card;
  }));
  emptyMsg.hidden = board.widgets.length > 0;
}

function cardFor(id) {
  return grid.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
}

// ---------- card menu ----------

let openMenu = null;

function closeMenu() {
  if (!openMenu) return;
  openMenu.menu.remove();
  openMenu.button.setAttribute('aria-expanded', 'false');
  openMenu = null;
}

function toggleMenu(id, button) {
  const wasOpen = openMenu?.id === id;
  closeMenu();
  if (wasOpen) return;
  const widget = find(id);
  const index = board.widgets.indexOf(widget);
  const item = (label, fn, cls) => h('button', { type: 'button', role: 'menuitem', class: cls || '', onclick: () => { closeMenu(); fn(); } }, label);
  const menu = h('div', { class: 'menu', role: 'menu' },
    item('Settings…', () => openSettings(id)),
    ...SIZES.filter((s) => s !== widget.size).map((s) => item(`Make ${SIZE_LABELS[s].toLowerCase()}`, () => setSize(id, s))),
    h('hr'),
    index > 0 ? item('Move earlier', () => move(id, -1)) : '',
    index < board.widgets.length - 1 ? item('Move later', () => move(id, 1)) : '',
    h('hr'),
    item('Remove', () => removeWidget(id), 'danger'));
  button.parentElement.append(menu);
  button.setAttribute('aria-expanded', 'true');
  openMenu = { id, menu, button };
  menu.querySelector('button')?.focus();
}

document.addEventListener('click', (e) => {
  if (openMenu && !openMenu.menu.contains(e.target)) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && openMenu) {
    const btn = openMenu.button;
    closeMenu();
    btn.focus();
  }
});

// ---------- actions ----------

function setSize(id, size) {
  const widget = find(id);
  widget.size = size;
  persist();
  const card = cardFor(id);
  card.dataset.size = size;
  renderBody(widget, card);
}

function move(id, delta) {
  const i = board.widgets.findIndex((w) => w.id === id);
  const j = i + delta;
  if (j < 0 || j >= board.widgets.length) return;
  const [w] = board.widgets.splice(i, 1);
  board.widgets.splice(j, 0, w);
  persist();
  const card = cardFor(id);
  if (delta < 0) card.previousElementSibling.before(card);
  else card.nextElementSibling.after(card);
  card.querySelector('.card-menu .icon-btn').focus();
}

function addWidget(type) {
  const widget = makeWidget(type);
  board.widgets.push(widget);
  persist();
  const card = buildCard(widget);
  grid.append(card);
  renderBody(widget, card);
  emptyMsg.hidden = true;
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function removeWidget(id) {
  const index = board.widgets.findIndex((w) => w.id === id);
  const [widget] = board.widgets.splice(index, 1);
  persist();
  cleanups.get(id)?.();
  cleanups.delete(id);
  cardFor(id)?.remove();
  emptyMsg.hidden = board.widgets.length > 0;
  showToast(`Removed ${byType[widget.type].title}`, 'Undo', () => {
    board.widgets.splice(Math.min(index, board.widgets.length), 0, widget);
    persist();
    render();
  });
}

// ---------- toast ----------

let toastTimer;
function showToast(message, actionLabel, action) {
  clearTimeout(toastTimer);
  toast.replaceChildren(
    h('span', {}, message),
    actionLabel ? h('button', { type: 'button', onclick: () => { toast.hidden = true; action(); } }, actionLabel) : '');
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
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
  settingsFields.replaceChildren(
    ...def.fields.map((f) => fieldFor(f, widget.settings[f.key])),
    h('fieldset', { class: 'field' },
      h('legend', {}, 'Size'),
      h('div', { class: 'segmented' },
        ...SIZES.map((s) => h('label', {},
          h('input', { type: 'radio', name: 'size', value: s, checked: s === widget.size }),
          SIZE_LABELS[s])))));
  settingsDialog.showModal();
}

settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const widget = find(editingId);
  if (!widget) return settingsDialog.close();
  const def = byType[widget.type];
  const data = new FormData(settingsForm);
  for (const f of def.fields) {
    const name = `s_${f.key}`;
    widget.settings[f.key] = f.type === 'checkbox' ? data.has(name) : String(data.get(name) ?? '').trim();
  }
  const size = data.get('size');
  if (SIZES.includes(size)) widget.size = size;
  persist();
  const card = cardFor(widget.id);
  card.dataset.size = widget.size;
  renderBody(widget, card);
  settingsDialog.close();
});

settingsDialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || e.target === settingsDialog) settingsDialog.close();
});
picker.addEventListener('click', (e) => {
  if (e.target === picker) picker.close();
});

// ---------- drag to reorder ----------

function enableDrag() {
  if (!window.Sortable) return; // CDN blocked: the menu's Move earlier / later still works.
  window.Sortable.create(grid, {
    handle: '.drag-handle',
    animation: 150,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    onEnd() {
      const order = [...grid.children].map((c) => c.dataset.id);
      board.widgets.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      persist();
    },
  });
}

render();
if (window.Sortable) enableDrag();
else window.addEventListener('load', enableDrag, { once: true });

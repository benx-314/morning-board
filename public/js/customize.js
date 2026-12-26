// Board settings: the theme gallery and every appearance control. All of it is applied
// and saved straight away through window.MorningLook (look.js), so the board behind the
// drawer shows each change as it is made.
import { h } from './dom.js';
import { QUICK, GROUPS as TEXT_GROUPS, STYLE, drawText } from './widgets/text.js';

const look = window.MorningLook;
const pct = (v) => `${v}%`;
const px = (v) => `${v} px`;
const COLOR_NAMES = { bg: 'Page', card: 'Widgets', text: 'Text', accent: 'Accent', second: 'Highlight', ok: 'Done', hazeA: 'Glow 1', hazeB: 'Glow 2' };
const fontOptions = () => Object.entries(look.FONTS).map(([id, f]) => [id, f[0]]);

const GROUPS = [
  ['Fonts and text', [
    { key: 'font', label: 'Text font', options: fontOptions },
    { key: 'title', label: 'Title and number font', options: fontOptions },
    { key: 'size', label: 'Text size', min: 80, max: 140, step: 1, show: pct },
    { key: 'weight', label: 'Big number weight', min: 300, max: 700, step: 100, show: String },
  ]],
  ['Text styles', 'text'],
  ['Colors', 'colors'],
  ['Widgets', [
    { key: 'radius', label: 'Corner roundness', min: 0, max: 40, step: 1, show: px },
    { key: 'opacity', label: 'Widget opacity', min: 0, max: 100, step: 1, show: pct },
    { key: 'blur', label: 'Blur behind widgets', min: 0, max: 40, step: 1, show: px },
    { key: 'border', label: 'Border', min: 0, max: 4, step: 0.5, show: px },
    { key: 'padX', label: 'Horizontal inner spacing', min: 0, max: 48, step: 1, show: px },
    { key: 'padY', label: 'Vertical inner spacing', min: 0, max: 48, step: 1, show: px },
  ]],
  ['Widget titles', [
    { key: 'titles', label: 'Show titles', toggle: true },
    { key: 'caps', label: 'Letter case', options: () => [['upper', 'UPPERCASE'], ['normal', 'As written'], ['lower', 'lowercase']] },
    { key: 'titleAlign', label: 'Alignment', options: () => [['left', 'Left'], ['center', 'Center']] },
    { key: 'spacing', label: 'Letter spacing', min: 0, max: 30, step: 1, show: pct },
  ]],
  ['Photos', [
    { key: 'photos', label: 'Photo colors', options: () => [['none', 'Original'], ['accent', 'Tint with accent'], ['second', 'Tint with highlight'], ['both', 'Tint with both']] },
  ]],
  ['Layout', [
    { key: 'gap', label: 'Space between widgets', min: 0, max: 40, step: 1, show: px },
    { key: 'row', label: 'Row height', min: 170, max: 280, step: 2, show: px },
    { key: 'marginX', label: 'Horizontal margin', min: 0, max: 400, step: 4, show: px },
    { key: 'marginY', label: 'Vertical margin', min: 0, max: 200, step: 4, show: px },
  ]],
  ['Background', [
    { key: 'scene', label: 'Scene', options: () => Object.entries(look.SCENES) },
    { key: 'sceneAmount', label: 'Scene amount', min: 0, max: 200, step: 5, show: pct },
    { key: 'dust', label: 'Glow strength', min: 0, max: 100, step: 5, show: pct },
    { key: 'motion', label: 'Moving background', toggle: true },
  ]],
];

const PRESETS = 'Preset themes', MINE = 'Customized themes';
let open = new Set();
let host;

function resetButton(isOwn, label, onclick) {
  const b = h('button', { type: 'button', class: 'mini-reset', 'aria-label': `Reset ${label} to the theme’s own`, title: 'Back to the theme’s own', onclick }, '↺');
  b.disabled = !isOwn;
  return b;
}

function control(c) {
  const value = look.current()[c.key];
  const reset = resetButton(look.isOwn(c.key), c.label, () => { look.set(c.key, undefined); draw(); });
  const change = (v) => { look.set(c.key, v); reset.disabled = false; };
  let input, out = '';
  if (c.toggle) {
    input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: !!value, 'aria-label': c.label, onchange: () => change(input.checked) });
  } else if (c.options) {
    input = h('select', { 'aria-label': c.label, onchange: () => change(input.value) }, ...c.options().map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  } else {
    out = h('output', {}, c.show(value));
    input = h('input', { type: 'range', min: String(c.min), max: String(c.max), step: String(c.step), 'aria-label': c.label });
    input.value = value;
    input.addEventListener('input', () => { out.textContent = c.show(Number(input.value)); change(Number(input.value)); });
  }
  return h('div', { class: `tune${c.toggle ? ' tune-toggle' : ''}` }, h('span', { class: 'tune-label' }, c.label, out), input, reset);
}

function colorControls() {
  const time = look.page() === 'light' ? 'day' : 'night';
  const now = { ...look.colors(), bg: look.pageColors().bg };
  const name = (key) => (key === 'bg' ? `Page (${time})` : COLOR_NAMES[key]);
  return [
    h('p', { class: 'muted tune-note' }, 'Colors you pick stay the same day and night. Only the page color changes, so it can be light by day and dark at night.'),
    h('div', { class: 'color-grid' }, ...look.COLORS.map((key) => {
      const reset = resetButton(look.isOwnColor(key), name(key), () => { look.setColor(key, undefined); draw(); });
      const input = h('input', { type: 'color', value: now[key] });
      input.addEventListener('input', () => { look.setColor(key, input.value); reset.disabled = false; });
      return h('div', { class: 'color-pick' }, h('label', {}, input, h('span', {}, name(key))), reset);
    })),
  ];
}

// ---------- text styles ----------
// The Personal message widget's effects, for each kind of text on the board (look.ROLES).
let role = 'titles';
let openText = new Set(['Letters']);
const NATURAL = { weight: 500, leading: 135, size: 100 }; // where the slider rests until it's used

function textControl(f, style) {
  const set = Object.hasOwn(style, f.key);
  const value = set ? style[f.key] : NATURAL[f.key] ?? STYLE[f.key];
  const put = (v) => {
    const next = { ...(look.current().text[role] || {}), [f.key]: v };
    if (f.key === 'color') next.themeColor = false; // picking a color means wanting it
    look.setText(role, next);
    reset.disabled = false;
  };
  const reset = resetButton(set, f.label, () => {
    const next = { ...(look.current().text[role] || {}) };
    delete next[f.key];
    look.setText(role, next);
    draw();
  });
  let input, out = '';
  if (f.type === 'checkbox') {
    input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: !!value, 'aria-label': f.label, onchange: () => { put(input.checked); draw(); } });
  } else if (f.type === 'color') {
    input = h('input', { type: 'color', value, 'aria-label': f.label });
    input.addEventListener('input', () => put(input.value));
    input.addEventListener('change', draw);
  } else if (f.type === 'select') {
    const options = typeof f.options === 'function' ? f.options() : f.options;
    input = h('select', { 'aria-label': f.label, onchange: () => { put(input.value); draw(); } }, ...options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  } else {
    const unit = f.unit ?? '';
    out = h('output', {}, set || !(f.key in NATURAL) || f.key === 'size' ? `${value}${unit}` : 'Auto');
    input = h('input', { type: 'range', min: String(f.min), max: String(f.max), step: String(f.step), 'aria-label': f.label });
    input.value = value;
    input.addEventListener('input', () => { out.textContent = `${input.value}${unit}`; put(Number(input.value)); });
  }
  return h('div', { class: `tune${f.type === 'checkbox' || f.type === 'color' ? ' tune-toggle' : ''}` }, h('span', { class: 'tune-label' }, f.label, out), input, reset);
}

const SIZE = { key: 'size', label: 'Size', type: 'range', min: 60, max: 180, step: 5, unit: '%' };
const PLACING = new Set(['size', 'align', 'valign', 'tilt']); // about the widget, not the letters

function textControls() {
  const all = look.current().text;
  const style = all[role] || {};
  const [label, sample] = look.ROLES[role];
  return [
    h('p', { class: 'muted tune-note' }, 'Pick a kind of text, then style it. It changes everywhere on the board.'),
    h('div', { class: 'roles', role: 'group', 'aria-label': 'Kind of text' }, ...Object.entries(look.ROLES).map(([id, [name]]) =>
      h('button', { type: 'button', class: 'role', 'aria-pressed': String(id === role), 'data-styled': all[id] ? '' : null, onclick: () => { role = id; draw(); } }, name))),
    h('div', { class: 'ts-preview', 'aria-hidden': 'true' }, h('div', {}, h('span', { class: 'ts-sample', dataset: { role }, style: 'display:block' }, sample))),
    h('div', { class: 'fx-tiles', role: 'group', 'aria-label': `Quick styles for ${label}` }, ...Object.entries(QUICK).map(([name, quick]) =>
      h('button', { type: 'button', class: 'fx-tile', onclick: () => {
        const { tilt, ...kept } = quick;
        look.setText(role, kept);
        draw();
      } }, h('span', { class: 'fx-sample', 'aria-hidden': 'true' }, drawText({ ...quick, text: 'Aa', tilt: 0, motion: 'none' })), h('span', {}, name)))),
    ...TEXT_GROUPS.map(([name, list]) => {
      const fields = list.filter((f) => !PLACING.has(f.key));
      const box = h('details', { class: 'group', open: openText.has(name) }, h('summary', {}, name),
        h('div', { class: 'group-body' }, ...(name === 'Letters' ? [SIZE, ...fields] : fields).map((f) => textControl(f, style))));
      box.addEventListener('toggle', () => (box.open ? openText.add(name) : openText.delete(name)));
      return box;
    }),
    h('div', { class: 'tune-foot' }, h('span', {}), h('button', { type: 'button', class: 'btn btn-small', disabled: !all[role], onclick: () => { look.setText(role, {}); draw(); } }, `Reset ${label.toLowerCase()}`)),
  ];
}

function segmented(label, name, options, value, onpick) {
  return h('fieldset', { class: 'field' }, h('legend', {}, label),
    h('div', { class: 'segmented' }, ...options.map(([v, l]) =>
      h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onpick(v) }), h('span', {}, l)))));
}

function themeArt(el, t) {
  const page = !t.mode || t.mode === 'auto' ? look.page() : t.mode;
  const mode = t.tone || page; // saved themes keep their colours; only the page follows the day
  const bg = t[page][0];
  const [, card, text, accent, second, , a, b] = t[mode];
  const vars = { bg, card, text, accent, second, a, b, r: `${Math.min(14, (t.radius ?? 16) / 2)}px`, f: look.stack(t.title || 'system') };
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(`--t-${k}`, v);
  return el;
}
const themeInside = (name, about) => [
  h('span', { class: 'theme-art', 'aria-hidden': 'true' }, h('span', { class: 'theme-mini' }, h('b', {}, 'Aa'), h('i'), h('i'))),
  h('strong', {}, name),
  h('span', { class: 'theme-about' }, about),
];
const basedOn = (t) => `Based on ${look.THEMES[t.base].name}`;

function themeCard(id, t, current) {
  return themeArt(h('button', { type: 'button', class: 'theme-card', 'aria-pressed': String(id === current), onclick: () => { look.setTheme(id); draw(); } },
    ...themeInside(t.name, t.about || basedOn(t))), t);
}

function savedThemes(current) {
  const list = Object.entries(look.saved());
  if (!list.length) return [h('p', { class: 'muted tune-note' }, 'Nothing here yet. Change anything below, then press “Save theme” to keep it here.')];
  return [h('div', { class: 'theme-grid', role: 'group', 'aria-label': MINE }, ...list.map(([id, t]) =>
    h('div', { class: 'theme-slot' }, themeCard(id, t, current),
      h('button', { type: 'button', class: 'theme-edit', 'aria-label': `Rename or delete ${t.name}`, title: 'Rename or delete', onclick: () => themeDialog(id) }, '✎'))))];
}

function group(name, ...children) {
  const box = h('details', { class: 'group', open: open.has(name) }, h('summary', {}, name), h('div', { class: 'group-body' }, ...children));
  box.addEventListener('toggle', () => (box.open ? open.add(name) : open.delete(name)));
  return box;
}

// The naming popup. Without an id it saves the look on screen; with one it renames or
// deletes that saved theme.
const nameDialog = document.getElementById('theme-save');
function themeDialog(id) {
  const now = look.current().id;
  const shown = id ? look.saved()[id] : look.snapshot();
  const canUpdate = !id && look.isSaved();
  const card = themeArt(h('div', { class: 'theme-card theme-preview' }, ...themeInside('', basedOn(shown))), shown);
  const label = card.querySelector('strong');
  const name = h('input', { type: 'text', name: 'name', maxlength: 40, required: true, autocomplete: 'off', placeholder: 'My theme' });
  name.value = id ? shown.name : canUpdate ? look.saved()[now].name : '';
  const showName = () => { label.textContent = name.value.trim() || 'My theme'; };
  name.addEventListener('input', () => { name.setCustomValidity(''); showName(); });
  showName();

  const done = () => { nameDialog.close(); draw(); };
  const read = () => {
    if (!name.value.trim()) name.setCustomValidity('Give the theme a name.');
    return name.reportValidity() ? name.value.trim() : '';
  };
  const unused = (want) => {
    const names = new Set(Object.values(look.saved()).map((t) => t.name));
    let out = want;
    for (let n = 2; names.has(out); n++) out = `${want} ${n}`;
    return out;
  };
  const saveNew = () => { const n = read(); if (n) { look.saveTheme(unused(n)); open.add(MINE); done(); } };
  const remove = h('button', { type: 'button', class: 'btn btn-danger', onclick: () => {
    if (remove.dataset.sure) { look.removeTheme(id); done(); return; }
    remove.dataset.sure = '1';
    remove.textContent = 'Delete for good?';
  } }, 'Delete');
  const main = id ? () => { const n = read(); if (n) { look.renameTheme(id, n); done(); } }
    : canUpdate ? () => { const n = read(); if (n) { look.saveTheme(n, now); open.add(MINE); done(); } }
      : saveNew;

  nameDialog.replaceChildren(h('form', { class: 'dialog-inner', novalidate: '', onsubmit: (e) => { e.preventDefault(); main(); } },
    h('header', { class: 'dialog-head' }, h('h2', { id: 'theme-save-title' }, id ? 'Edit theme' : 'Save theme'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => nameDialog.close() }, '✕')),
    h('div', { class: 'dialog-scroll theme-save-body' }, card, h('label', { class: 'field' }, h('span', {}, 'Name'), name)),
    h('footer', { class: 'dialog-foot' },
      id ? remove : null,
      canUpdate ? h('button', { type: 'button', class: 'btn', onclick: saveNew }, 'Save as new') : null,
      h('button', { type: 'submit', class: 'btn btn-primary' }, canUpdate ? 'Update theme' : 'Save'))));
  nameDialog.showModal();
  name.focus();
  name.select();
}
nameDialog.addEventListener('click', (e) => { if (e.target === nameDialog) nameDialog.close(); });

function draw() {
  const now = look.current();
  const scroller = host.closest('.dialog-scroll');
  const top = scroller.scrollTop;
  const focused = host.contains(document.activeElement) ? [...host.querySelectorAll('button, input, select, summary')].indexOf(document.activeElement) : -1;
  host.replaceChildren(
    group(PRESETS, h('div', { class: 'theme-grid', role: 'group', 'aria-label': PRESETS }, ...Object.entries(look.THEMES).map(([id, t]) => themeCard(id, t, now.id)))),
    group(MINE, ...savedThemes(now.id)),
    segmented('Light or dark', 'look-mode', [['auto', 'Follow the sun'], ['light', 'Light'], ['dark', 'Dark']], now.mode, (v) => { look.set('mode', v); draw(); }),
    segmented('Glass', 'look-glass', [['', 'Theme’s own'], ['frosted', 'Frosted'], ['liquid', 'Liquid'], ['solid', 'Solid']], look.glass(), (v) => { look.setGlass(v); draw(); }),
    ...GROUPS.map(([name, items]) => group(name, ...(items === 'colors' ? colorControls() : items === 'text' ? textControls() : items.map(control)))),
    h('div', { class: 'tune-foot' },
      h('span', { class: 'muted' }, 'Changes are kept separately for each theme.'),
      h('button', { type: 'button', class: 'btn btn-small', onclick: () => { look.reset(); draw(); } }, `Reset ${look.theme(now.id).name}`)));
  scroller.scrollTop = top;
  if (focused >= 0) host.querySelectorAll('button, input, select, summary')[focused]?.focus({ preventScroll: true });
}

export function showCustomize(el) {
  host = el;
  open = new Set([PRESETS]); // every time settings open
  if (look.isSaved()) open.add(MINE);
  look.loadFonts([...Object.values(look.THEMES), ...Object.values(look.saved())].map((t) => t.title || 'system')); // for the "Aa" previews
  draw();
}

export const saveThemeAs = () => themeDialog();

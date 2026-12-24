// Board settings: the theme gallery and every appearance control. All of it is applied
// and saved straight away through window.MorningLook (look.js), so the board behind the
// drawer shows each change as it is made.
import { h } from './dom.js';

const look = window.MorningLook;
const pct = (v) => `${v}%`;
const px = (v) => `${v} px`;
const COLOR_NAMES = { bg: 'Page', card: 'Cards', text: 'Text', accent: 'Accent', second: 'Highlight', ok: 'Done', hazeA: 'Glow 1', hazeB: 'Glow 2' };
const fontOptions = () => Object.entries(look.FONTS).map(([id, f]) => [id, f[0]]);

const GROUPS = [
  ['Fonts and text', [
    { key: 'font', label: 'Text font', options: fontOptions },
    { key: 'title', label: 'Title and number font', options: fontOptions },
    { key: 'size', label: 'Text size', min: 80, max: 140, step: 1, show: pct },
    { key: 'weight', label: 'Big number weight', min: 300, max: 700, step: 100, show: String },
  ]],
  ['Colors', 'colors'],
  ['Widget cards', [
    { key: 'radius', label: 'Corner roundness', min: 0, max: 40, step: 1, show: px },
    { key: 'opacity', label: 'Card opacity', min: 0, max: 100, step: 1, show: pct },
    { key: 'blur', label: 'Blur behind cards', min: 0, max: 40, step: 1, show: px },
    { key: 'border', label: 'Border', min: 0, max: 4, step: 0.5, show: px },
    { key: 'pad', label: 'Inner spacing', min: 8, max: 28, step: 1, show: px },
  ]],
  ['Widget titles', [
    { key: 'titles', label: 'Show titles', toggle: true },
    { key: 'caps', label: 'Letter case', options: () => [['upper', 'UPPERCASE'], ['normal', 'As written'], ['lower', 'lowercase']] },
    { key: 'titleAlign', label: 'Alignment', options: () => [['left', 'Left'], ['center', 'Center']] },
    { key: 'spacing', label: 'Letter spacing', min: 0, max: 30, step: 1, show: pct },
  ]],
  ['Layout', [
    { key: 'gap', label: 'Space between widgets', min: 0, max: 40, step: 1, show: px },
    { key: 'row', label: 'Row height', min: 170, max: 280, step: 2, show: px },
    { key: 'width', label: 'Board width', min: 900, max: 2400, step: 20, show: (v) => (v >= 2400 ? 'Full' : px(v)) },
  ]],
  ['Background', [
    { key: 'scene', label: 'Scene', options: () => Object.entries(look.SCENES) },
    { key: 'sceneAmount', label: 'Scene amount', min: 0, max: 200, step: 5, show: pct },
    { key: 'dust', label: 'Glow strength', min: 0, max: 100, step: 5, show: pct },
    { key: 'motion', label: 'Moving background', toggle: true },
  ]],
];

const open = new Set();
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
  const mode = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  const now = look.colors(mode);
  return [
    h('p', { class: 'muted tune-note' }, `These are the ${mode} colors. Switch Light / Dark above to change the others.`),
    h('div', { class: 'color-grid' }, ...look.COLORS.map((key) => {
      const reset = resetButton(look.isOwnColor(mode, key), COLOR_NAMES[key], () => { look.setColor(mode, key, undefined); draw(); });
      const input = h('input', { type: 'color', value: now[key] });
      input.addEventListener('input', () => { look.setColor(mode, key, input.value); reset.disabled = false; });
      return h('div', { class: 'color-pick' }, h('label', {}, input, h('span', {}, COLOR_NAMES[key])), reset);
    })),
  ];
}

function segmented(label, name, options, value, onpick) {
  return h('fieldset', { class: 'field' }, h('legend', {}, label),
    h('div', { class: 'segmented' }, ...options.map(([v, l]) =>
      h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onpick(v) }), h('span', {}, l)))));
}

function themeCard(id, t, current) {
  const mode = !t.mode || t.mode === 'auto' ? document.documentElement.dataset.theme : t.mode;
  const [bg, card, text, accent, second, , a, b] = t[mode] || t.dark;
  const el = h('button', { type: 'button', class: 'theme-card', 'aria-pressed': String(id === current), onclick: () => { look.setTheme(id); draw(); } },
    h('span', { class: 'theme-art', 'aria-hidden': 'true' },
      h('span', { class: 'theme-mini' }, h('b', {}, 'Aa'), h('i'), h('i'))),
    h('strong', {}, t.name),
    h('span', { class: 'theme-about' }, t.about));
  const vars = { bg, card, text, accent, second, a, b, r: `${Math.min(14, (t.radius ?? 16) / 2)}px`, f: look.stack(t.title || 'system') };
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(`--t-${k}`, v);
  return el;
}

function draw() {
  const now = look.current();
  const scroller = host.closest('.dialog-scroll');
  const top = scroller.scrollTop;
  const focused = host.contains(document.activeElement) ? [...host.querySelectorAll('button, input, select, summary')].indexOf(document.activeElement) : -1;
  host.replaceChildren(
    h('div', { class: 'theme-grid', role: 'group', 'aria-label': 'Themes' }, ...Object.entries(look.THEMES).map(([id, t]) => themeCard(id, t, now.id))),
    segmented('Light or dark', 'look-mode', [['auto', 'Follow the sun'], ['light', 'Light'], ['dark', 'Dark']], now.mode, (v) => { look.set('mode', v); draw(); }),
    segmented('Glass', 'look-glass', [['', 'Theme’s own'], ['frosted', 'Frosted'], ['liquid', 'Liquid'], ['solid', 'Solid']], look.glass(), (v) => { look.setGlass(v); draw(); }),
    ...GROUPS.map(([name, items]) => {
      const box = h('details', { class: 'group', open: open.has(name) }, h('summary', {}, name),
        h('div', { class: 'group-body' }, ...(items === 'colors' ? colorControls() : items.map(control))));
      box.addEventListener('toggle', () => (box.open ? open.add(name) : open.delete(name)));
      return box;
    }),
    h('div', { class: 'tune-foot' },
      h('span', { class: 'muted' }, 'Changes are kept separately for each theme.'),
      h('button', { type: 'button', class: 'btn btn-small', onclick: () => { look.reset(); draw(); } }, `Reset ${look.THEMES[now.id].name}`)));
  scroller.scrollTop = top;
  if (focused >= 0) host.querySelectorAll('button, input, select, summary')[focused]?.focus({ preventScroll: true });
}

export function showCustomize(el) {
  host = el;
  look.loadFonts(Object.values(look.THEMES).map((t) => t.title || 'system')); // for the "Aa" previews
  draw();
}

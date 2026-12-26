import { h } from '../dom.js';

// Decorative text. Every effect is a layer or a CSS variable, so they can be combined:
//   back  (shadow and glow)  <  b, a (color split)  <  line (outline)  <  main (the fill)
// All sizes are in em, so an effect keeps its proportions at every text size.
export const STYLE = {
  font: '', weight: 700, caps: 'normal', italic: false, tracking: 0, leading: 105, tilt: 0,
  fill: 'solid', themeColor: true, color: '#ffffff', color2: '#ff5d8f', angle: 90,
  outline: 0, outlineColor: '#000000',
  shadow: 'none', shadowColor: '#000000', shadowSize: 40, shadowAngle: 45,
  glow: 0, glowColor: '#54d6ff',
  split: 0, splitA: '#25f4ee', splitB: '#fe2c55', scan: false,
  motion: 'none',
};
const DEFAULTS = { text: 'Your text here', size: 100, align: 'center', valign: 'middle', ...STYLE };

// Quick styles: what differs from STYLE.
export const QUICK = {
  Plain: {},
  Glitch: { font: 'pixel', caps: 'upper', themeColor: false, color: '#ffffff', split: 45, scan: true, tracking: 4 },
  Neon: { font: 'quicksand', weight: 600, themeColor: false, color: '#fff0fb', glow: 75, glowColor: '#ff2fd0' },
  'Cut out': { font: 'outfit', weight: 700, fill: 'hollow', outline: 3 },
  'Neon tube': { font: 'outfit', fill: 'hollow', themeColor: false, color: '#54f0ff', outline: 3, glow: 60, glowColor: '#1fb6ff' },
  'Soft shadow': { shadow: 'soft', shadowSize: 45 },
  'Long shadow': { font: 'outfit', themeColor: false, color: '#ffffff', shadow: 'long', shadowColor: '#d6336c', shadowSize: 60 },
  Block: { font: 'slab', themeColor: false, color: '#ffd23f', shadow: 'block', shadowColor: '#c2410c', shadowSize: 45 },
  Sunset: { font: 'outfit', fill: 'gradient', themeColor: false, color: '#ffb347', color2: '#ff2f92' },
  Rainbow: { font: 'baloo', fill: 'rainbow' },
  Retro: { font: 'slab', fill: 'stripes', themeColor: false, color: '#ff8a3d', color2: '#ffd9a0', shadow: 'hard', shadowColor: '#7a2f12', shadowSize: 30 },
  Sticker: { font: 'baloo', themeColor: false, color: '#ff4f9a', outline: 9, outlineColor: '#ffffff', shadow: 'soft', shadowSize: 25, tilt: -5 },
};

const num = (v, min, max, or) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : or);
const hex = (v, or) => (/^#[0-9a-f]{6}$/i.test(v) ? v : or);

// Hollow letters: many fonts build a letter from overlapping pieces, and a plain text
// stroke draws the seams inside. So the outline is painted white with the letter in black on
// top, and this filter keeps only the white, in the wanted color. (Not other colors: on
// wide-gamut screens those are not pure.)
let filterCount = 0;
function hollowFilter(color) {
  const id = `fx-hollow-${filterCount++}`;
  const t = document.createElement('template');
  t.innerHTML = `<svg class="fx-svg" width="0" height="0" aria-hidden="true"><filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 1 -1" result="line"/><feFlood style="flood-color:${color}"/><feComposite in2="line" operator="in"/></filter></svg>`;
  return { id, svg: t.content.firstElementChild };
}

// Builds the styled text. Its padding (in em) is the room the effects need.
export function drawText(given) {
  const s = { ...DEFAULTS, ...given };
  const { FONTS, stack, loadFonts } = window.MorningLook;
  const text = String(s.text || '').trim() || 'Your text here';
  const hollow = s.fill === 'hollow';
  const line = num(s.outline, 0, 12, 0) / 100 || (hollow ? 0.025 : 0);
  const split = num(s.split, 0, 100, 0) / 100 * 0.14;
  const glow = num(s.glow, 0, 100, 0) / 100;
  const far = num(s.shadowSize, 0, 100, 40) / 100;
  const turn = num(s.shadowAngle, 0, 360, 45) * Math.PI / 180;
  const dx = Math.cos(turn), dy = Math.sin(turn);
  const color = s.themeColor ? 'var(--text)' : hex(s.color, '#ffffff');
  const shade = hex(s.shadowColor, '#000000');
  const lit = hex(s.glowColor, '#54d6ff');
  const at = (n, blur, c) => `${(dx * n).toFixed(3)}em ${(dy * n).toFixed(3)}em ${blur}em ${c}`;

  let reach = 0, blurry = 0; // how far the shadow goes, how soft it is
  const shadows = [];
  if (s.shadow === 'soft') { reach = 0.04 + 0.16 * far; blurry = 0.05 + 0.25 * far; shadows.push(at(reach, blurry, shade)); }
  if (s.shadow === 'hard') { reach = 0.02 + 0.16 * far; shadows.push(at(reach, 0, shade)); }
  if (s.shadow === 'long' || s.shadow === 'block') {
    reach = s.shadow === 'long' ? 0.1 + 0.6 * far : 0.03 + 0.2 * far;
    const steps = Math.ceil(reach / 0.012);
    for (let i = 1; i <= steps; i++) {
      const fade = s.shadow === 'long' ? `color-mix(in srgb, ${shade} ${Math.round(100 - 75 * (i / steps))}%, transparent)` : shade;
      shadows.push(at(reach * i / steps, 0, fade));
    }
  }
  const glows = glow ? [0.06, 0.18, 0.45].map((r) => `0 0 ${(r * (0.4 + glow)).toFixed(3)}em ${lit}`) : [];

  // Hollow letters are see-through, so their shadow has to follow the outline itself.
  const filters = hollow ? [
    ...(shadows.length ? [`drop-shadow(${s.shadow === 'soft' ? shadows[0] : at(Math.min(reach, 0.2), 0, shade)})`] : []),
    ...glows.slice(0, 2).map((g) => `drop-shadow(${g})`),
  ] : [];

  const svgs = [];
  const layer = (cls) => {
    const span = h('span', { class: `fx-layer ${cls}`, 'aria-hidden': cls === 'fx-main' ? null : 'true' }, text);
    if (hollow) {
      const f = hollowFilter({ 'fx-a': 'var(--fx-a)', 'fx-b': 'var(--fx-b)' }[cls] || 'var(--fx-color)');
      svgs.push(f.svg);
      span.style.filter = [`url(#${f.id})`, ...(cls === 'fx-main' ? filters : [])].join(' ');
    }
    return span;
  };
  const inner = h('span', { class: 'fx-in' },
    !hollow && (shadows.length || glows.length) ? layer('fx-back') : null,
    split ? layer('fx-b') : null,
    split ? layer('fx-a') : null,
    line && !hollow ? layer('fx-line') : null,
    layer('fx-main'));
  const el = h('p', { class: 'fx', dataset: { fill: s.fill, motion: s.motion, scan: s.scan ? '1' : '' } }, inner, ...svgs);
  const edge = Math.max(line, split, 0.25 * glow, blurry);
  const side = (d) => Math.max(edge, Math.max(0, d) * reach + blurry * 0.6).toFixed(3);
  const vars = {
    '--fx-color': color, '--fx-color2': hex(s.color2, '#ff5d8f'), '--fx-angle': `${num(s.angle, 0, 360, 90)}deg`,
    '--fx-line': `${line}em`, '--fx-line-color': hex(s.outlineColor, '#000000'),
    '--fx-shadow': [...glows, ...shadows].join(', ') || 'none',
    '--fx-split': `${split.toFixed(3)}em`, '--fx-a': hex(s.splitA, '#25f4ee'), '--fx-b': hex(s.splitB, '#fe2c55'),
    '--fx-tilt': `${num(s.tilt, -20, 20, 0)}deg`,
  };
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  const own = Object.hasOwn(FONTS, s.font) ? s.font : '';
  if (own) loadFonts([own]);
  Object.assign(el.style, {
    fontFamily: own ? stack(own) : 'var(--font-title)',
    fontWeight: String(num(s.weight, 300, 700, 700)),
    fontStyle: s.italic ? 'italic' : 'normal',
    textTransform: { upper: 'uppercase', lower: 'lowercase' }[s.caps] || 'none',
    letterSpacing: `${num(s.tracking, -10, 50, 0) / 100}em`,
    lineHeight: String(num(s.leading, 80, 200, 105) / 100),
    textAlign: ['left', 'right'].includes(s.align) ? s.align : 'center',
    padding: `${side(-dy)}em ${side(dx)}em ${side(dy)}em ${side(-dx)}em`,
  });
  return el;
}

// Largest size at which the (possibly tilted) text fits; `share` scales it down from there.
function fit(el, wide, high, share, tilt) {
  const a = Math.abs(tilt) * Math.PI / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  el.style.maxWidth = `${wide / (cos + 0.25 * sin)}px`;
  let lo = 6, hi = Math.min(400, high * 1.2);
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2;
    el.style.fontSize = `${mid}px`;
    const w = Math.max(el.offsetWidth, el.scrollWidth), t = el.offsetHeight;
    const inside = el.scrollWidth <= el.offsetWidth + 1;
    if (inside && w * cos + t * sin <= wide + 1 && w * sin + t * cos <= high + 1) lo = mid; else hi = mid;
  }
  el.style.fontSize = `${Math.max(6, lo * share)}px`;
}

function show(host, settings) {
  const el = drawText(settings);
  host.replaceChildren(el);
  const share = num(settings.size, 10, 100, 100) / 100;
  const size = () => {
    el.style.fontSize = '6px'; // on phones the card grows with its contents: measure it empty
    const cs = getComputedStyle(host);
    const wide = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const high = host.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (wide > 0 && high > 0) fit(el, wide, high, share, num(settings.tilt, -20, 20, 0));
  };
  size();
  return size;
}

const fonts = () => [['', 'Same as the board'], ...Object.entries(window.MorningLook.FONTS).map(([id, f]) => [id, f[0]])];
const range = (key, label, min, max, step, unit = '%') => ({ key, label, type: 'range', min, max, step, unit });
const color = (key, label) => ({ key, label, type: 'color' });
const select = (key, label, options) => ({ key, label, type: 'select', options });

export const GROUPS = [
  ['Letters', [
    select('font', 'Font', fonts), range('size', 'Size', 10, 100, 5), range('weight', 'Thickness', 300, 700, 100, ''),
    select('caps', 'Letter case', [['normal', 'As written'], ['upper', 'UPPERCASE'], ['lower', 'lowercase']]),
    range('tracking', 'Letter spacing', -10, 50, 1), range('leading', 'Line spacing', 80, 200, 5),
    select('align', 'Across', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]),
    select('valign', 'Up and down', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']]),
    range('tilt', 'Tilt', -20, 20, 1, '°'), { key: 'italic', label: 'Italic', type: 'checkbox' },
  ]],
  ['Fill and outline', [
    select('fill', 'Fill', [['solid', 'Solid'], ['hollow', 'Hollow (cut out)'], ['gradient', 'Gradient'], ['stripes', 'Stripes'], ['rainbow', 'Rainbow']]),
    { key: 'themeColor', label: 'Use the theme’s text color', type: 'checkbox' },
    color('color', 'Color'), color('color2', 'Second color (gradient, stripes)'), range('angle', 'Gradient direction', 0, 360, 15, '°'),
    range('outline', 'Outline', 0, 12, 0.5, ''), color('outlineColor', 'Outline color'),
  ]],
  ['Shadow', [
    select('shadow', 'Shadow', [['none', 'None'], ['soft', 'Soft'], ['hard', 'Hard'], ['long', 'Long'], ['block', '3D block']]),
    color('shadowColor', 'Color'), range('shadowSize', 'Length', 0, 100, 5), range('shadowAngle', 'Direction', 0, 360, 15, '°'),
  ]],
  ['Glow', [range('glow', 'Strength', 0, 100, 5), color('glowColor', 'Color')]],
  ['Color split', [
    range('split', 'Distance', 0, 100, 5), color('splitA', 'First color'), color('splitB', 'Second color'),
    { key: 'scan', label: 'Screen lines', type: 'checkbox' },
  ]],
  ['Movement', [
    select('motion', 'Movement', [['none', 'None'], ['glitch', 'Glitch'], ['flicker', 'Flicker'], ['pulse', 'Pulse'], ['float', 'Float'], ['hue', 'Changing colors']]),
  ]],
];

export default {
  type: 'text',
  title: 'Personal message',
  description: 'Your own words, big, with shadows, glow, cut-out letters and more.',
  defaultSize: 'medium',
  defaults: DEFAULTS,
  defaultLook: { title: 'hide', bare: true },
  ownText: true, // its settings already cover font, size and alignment
  fields: [{ key: 'text', label: 'Text', type: 'textarea' }, ...GROUPS.flatMap(([, list]) => list)],

  render(body, widget) {
    const s = { ...DEFAULTS, ...widget.settings };
    body.dataset.valign = s.valign;
    body.dataset.halign = s.align;
    const size = show(body, s);
    const watch = new ResizeObserver(size);
    watch.observe(body);
    document.addEventListener('lookchange', size);
    document.fonts?.addEventListener?.('loadingdone', size);
    return () => {
      watch.disconnect();
      document.removeEventListener('lookchange', size);
      document.fonts?.removeEventListener?.('loadingdone', size);
      delete body.dataset.valign;
      delete body.dataset.halign;
    };
  },

  // The settings popup: live preview, quick styles, then every control in groups.
  editor(field) {
    const preview = h('div', { class: 'fx-preview', 'aria-hidden': 'true' });
    const words = field('text');
    const groups = GROUPS.map(([name, list], i) => h('details', { class: 'group', open: i === 0 }, h('summary', {}, name),
      h('div', { class: 'group-body fields' }, ...list.map((f) => field(f.key)))));
    const box = h('div', { class: 'fx-editor' });
    const get = (key) => box.querySelector(`[name="s_${key}"]`);
    const read = () => Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, get(k).type === 'checkbox' ? get(k).checked : get(k).value]));
    const draw = () => show(preview, { ...read(), size: 100 });
    const pick = (style) => {
      for (const [k, v] of Object.entries({ ...STYLE, ...style })) {
        const el = get(k);
        if (el.type === 'checkbox') el.checked = v; else el.value = String(v);
        el.dispatchEvent(new Event('sync'));
      }
      draw();
    };
    const tiles = Object.entries(QUICK).map(([name, style]) => {
      const sample = drawText({ ...style, text: 'Aa', tilt: 0, motion: 'none' });
      return h('button', { type: 'button', class: 'fx-tile', onclick: () => pick(style) }, h('span', { class: 'fx-sample', 'aria-hidden': 'true' }, sample), h('span', {}, name));
    });
    box.append(preview, words, h('div', { class: 'field' }, h('span', {}, 'Quick styles'), h('div', { class: 'fx-tiles' }, ...tiles)), ...groups);
    box.addEventListener('input', (e) => {
      if (e.target === get('color')) get('themeColor').checked = false; // picking a color means wanting it
      draw();
    });
    const watch = new ResizeObserver(draw);
    watch.observe(preview);
    const done = () => draw();
    document.fonts?.addEventListener?.('loadingdone', done);
    return { el: box, stop: () => { watch.disconnect(); document.fonts?.removeEventListener?.('loadingdone', done); } };
  },
};

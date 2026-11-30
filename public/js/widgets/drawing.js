import { h } from '../dom.js';
import { dayKey, dayLabel, shiftDay, onNewDay } from '../days.js';

// One picture per day. Drawn on a fixed-size "paper" canvas, saved as a compressed
// image in widget.state.drawings[dayKey]. Only the most recent KEEP_DAYS are kept so
// browser storage doesn't fill up.
const W = 900, H = 600;
const PAPER = '#f7f5f0';
const KEEP_DAYS = 30;
const COLORS = [
  ['#1b1b1f', 'Ink'],
  ['#2f6ae0', 'Blue'],
  ['#f07a1d', 'Orange'],
  ['#d6345a', 'Red'],
  ['#3f9a2a', 'Green'],
  ['#f2c230', 'Yellow'],
  ['#8a5cf6', 'Purple'],
];
const SIZES = [['3', 'Fine'], ['8', 'Medium'], ['20', 'Thick']];

function encode(canvas) {
  // WebP is much smaller where supported; browsers that can't encode it fall back to PNG.
  return canvas.toDataURL('image/webp', 0.85);
}

export default {
  type: 'drawing',
  title: 'Drawing',
  description: 'Draw a picture for the day. Opens in a popup.',
  defaultSize: 'small',
  defaults: {},
  fields: [],
  initialState: () => ({ drawings: {} }),

  render(body, widget, api) {
    const draw = () => {
      const key = dayKey();
      const src = widget.state.drawings?.[key];
      body.replaceChildren(
        h('button', { type: 'button', class: 'card-open drawing-open', 'data-hold-ok': '', 'aria-label': src ? "Open today's drawing" : 'Draw a picture for today', onclick: () => api.openPanel() },
          src
            ? h('img', { class: 'drawing-thumb', src, alt: "Today's drawing", draggable: 'false' })
            : h('span', { class: 'open-empty' }, 'Draw a picture for today. Tap to start.')));
    };
    draw();
    return onNewDay(draw);
  },

  panelTitle: () => 'Drawing',

  panel(body, widget, api) {
    let key = dayKey();
    let color = COLORS[0][0];
    let size = 8;
    let erasing = false;
    let dirty = false;
    let saveTimer;
    const undo = [];

    const canvas = h('canvas', { class: 'draw-canvas', width: W, height: H, 'aria-label': 'Drawing canvas', role: 'img' });
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const label = h('span', { class: 'day-label' });
    const prev = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous day' }, '‹');
    const next = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next day' }, '›');
    const status = h('span', { class: 'muted' });

    // ---- tools ----
    const swatches = COLORS.map(([c, name]) => h('button', {
      type: 'button', class: 'swatch', style: `--c:${c}`, 'aria-label': name, 'aria-pressed': String(c === color),
      onclick: () => { color = c; erasing = false; syncTools(); },
    }));
    const sizeBtns = SIZES.map(([s, name]) => h('button', {
      type: 'button', class: 'brush', style: `--s:${Math.min(Number(s), 16)}px`, 'aria-label': `${name} brush`, 'aria-pressed': String(Number(s) === size),
      onclick: () => { size = Number(s); syncTools(); },
    }, h('span')));
    const eraser = h('button', { type: 'button', class: 'btn btn-small', 'aria-pressed': 'false', onclick: () => { erasing = !erasing; syncTools(); } }, 'Eraser');
    const undoBtn = h('button', { type: 'button', class: 'btn btn-small', onclick: () => doUndo() }, 'Undo');
    const clearBtn = h('button', { type: 'button', class: 'btn btn-small', onclick: () => { snapshot(); paper(); changed(); } }, 'Clear');

    function syncTools() {
      swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(!erasing && COLORS[i][0] === color)));
      sizeBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(Number(SIZES[i][0]) === size)));
      eraser.setAttribute('aria-pressed', String(erasing));
      undoBtn.disabled = undo.length === 0;
      canvas.classList.toggle('erasing', erasing);
    }

    function paper() {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function snapshot() {
      undo.push(ctx.getImageData(0, 0, W, H));
      if (undo.length > 25) undo.shift();
      syncTools();
    }

    function doUndo() {
      const img = undo.pop();
      if (!img) return;
      ctx.putImageData(img, 0, 0);
      changed();
      syncTools();
    }

    function changed() {
      dirty = true;
      status.textContent = 'Saving…';
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 500);
    }

    function save() {
      clearTimeout(saveTimer);
      if (!dirty) return;
      dirty = false;
      const drawings = { ...(widget.state.drawings || {}) };
      drawings[key] = encode(canvas);
      // Keep only the most recent days.
      const keys = Object.keys(drawings).sort().reverse();
      for (const k of keys.slice(KEEP_DAYS)) delete drawings[k];
      api.setState({ drawings });
      status.textContent = 'Saved';
    }

    function load(k) {
      save();
      key = k;
      undo.length = 0;
      label.textContent = dayLabel(key);
      next.disabled = key >= dayKey();
      paper();
      status.textContent = '';
      const src = widget.state.drawings?.[key];
      if (src) {
        const img = new Image();
        img.onload = () => { if (key === k) ctx.drawImage(img, 0, 0, W, H); };
        img.src = src;
      }
      syncTools();
    }

    // ---- drawing ----
    let stroke = null;
    const toCanvas = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
    };
    const strokeWidth = (e) => {
      const scale = W / canvas.getBoundingClientRect().width;
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? 0.4 + e.pressure * 1.2 : 1;
      return size * scale * pressure * (erasing ? 2.5 : 1);
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      snapshot();
      const p = toCanvas(e);
      stroke = { id: e.pointerId, last: p, mid: p };
      ctx.strokeStyle = erasing ? PAPER : color;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(p.x, p.y, strokeWidth(e) / 2, 0, Math.PI * 2);
      ctx.fill();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!stroke || e.pointerId !== stroke.id) return;
      const events = e.getCoalescedEvents?.() || [e];
      for (const ev of events) {
        const p = toCanvas(ev);
        const mid = { x: (stroke.last.x + p.x) / 2, y: (stroke.last.y + p.y) / 2 };
        ctx.lineWidth = strokeWidth(ev);
        ctx.beginPath();
        ctx.moveTo(stroke.mid.x, stroke.mid.y);
        ctx.quadraticCurveTo(stroke.last.x, stroke.last.y, mid.x, mid.y);
        ctx.stroke();
        stroke.last = p;
        stroke.mid = mid;
      }
    });
    const end = (e) => {
      if (!stroke || e.pointerId !== stroke.id) return;
      ctx.beginPath();
      ctx.moveTo(stroke.mid.x, stroke.mid.y);
      ctx.lineTo(stroke.last.x, stroke.last.y);
      ctx.stroke();
      stroke = null;
      changed();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
    };
    document.addEventListener('keydown', onKey);

    prev.addEventListener('click', () => load(shiftDay(key, -1)));
    next.addEventListener('click', () => load(shiftDay(key, 1)));

    body.append(
      h('div', { class: 'panel-toolbar' }, prev, label, next),
      h('div', { class: 'draw-wrap' }, canvas),
      h('div', { class: 'draw-tools' },
        h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colour' }, ...swatches),
        h('div', { class: 'brushes', role: 'group', 'aria-label': 'Brush size' }, ...sizeBtns),
        h('div', { class: 'draw-actions' }, eraser, undoBtn, clearBtn)),
      h('div', { class: 'panel-foot' }, status));

    load(key);
    return () => {
      document.removeEventListener('keydown', onKey);
      save();
    };
  },
};

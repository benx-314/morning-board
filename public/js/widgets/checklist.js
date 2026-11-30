import { h } from '../dom.js';
import { dayKey, onNewDay } from '../days.js';

// Recurring daily checklist. The list of items lives in settings (one per line); which
// ones are ticked is stored for today only, so everything unticks at midnight.
const parseItems = (text) => [...new Set(String(text || '').split('\n').map((s) => s.trim()).filter(Boolean))];

const CHEERS = [
  'Everything’s checked off. Nice work!',
  'All done for today. Well played.',
  'Every box ticked. Enjoy the rest of your day!',
  'That’s the whole list. Great job.',
];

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

export default {
  type: 'checklist',
  title: 'Daily checklist',
  description: 'Things to do every day. Resets at midnight.',
  defaultSize: 'small',
  defaults: { items: 'Drink a glass of water\nStretch for 5 minutes\nRead 10 pages\nGo outside' },
  fields: [{ key: 'items', label: 'Items (one per line)', type: 'textarea' }],
  initialState: () => ({ day: '', done: [] }),

  render(body, widget, api) {
    const banner = h('div', { class: 'check-banner', role: 'status', 'aria-live': 'polite' });
    const progress = h('div', { class: 'check-progress', 'aria-hidden': 'true' }, h('span'));
    const list = h('ul', { class: 'check-list' });
    body.append(banner, progress, list);

    const doneToday = () => (widget.state.day === dayKey() ? widget.state.done || [] : []);

    function draw(celebrate = false) {
      const items = parseItems(widget.settings.items);
      const done = doneToday().filter((t) => items.includes(t));
      const all = items.length > 0 && done.length === items.length;
      const pct = items.length ? (done.length / items.length) * 100 : 0;

      body.classList.toggle('all-done', all);
      progress.firstChild.style.width = `${pct}%`;
      banner.replaceChildren(all
        ? h('span', { class: 'cheer' }, h('span', { class: 'cheer-icon', 'aria-hidden': 'true' }, '✓'), CHEERS[Number(dayKey().slice(-2)) % CHEERS.length])
        : h('span', { class: 'muted' }, items.length ? `${done.length} of ${items.length} done today` : 'Add items in settings.'));

      list.replaceChildren(...items.map((text) => {
        const checked = done.includes(text);
        const box = h('input', { type: 'checkbox', checked });
        box.addEventListener('change', () => toggle(text, box.checked, box));
        return h('li', { class: checked ? 'checked' : '' },
          h('label', {}, box, h('span', { class: 'check-text' }, text)));
      }));

      if (celebrate && all) burst(body);
    }

    function toggle(text, on, box) {
      const items = parseItems(widget.settings.items);
      const wasAll = items.length > 0 && doneToday().filter((t) => items.includes(t)).length === items.length;
      const set = new Set(doneToday());
      if (on) set.add(text); else set.delete(text);
      api.setState({ day: dayKey(), done: [...set] });
      box.closest('li')?.classList.add(on ? 'just-checked' : 'just-unchecked');
      // Let the tick animation play before redrawing.
      setTimeout(() => draw(!wasAll), on ? 220 : 0);
    }

    draw();
    return onNewDay(() => draw());
  },
};

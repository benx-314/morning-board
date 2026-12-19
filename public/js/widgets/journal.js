import { h } from '../dom.js';
import { dayKey, dayLabel, shiftDay, onNewDay } from '../days.js';

// A gentle prompt per day, shown as the placeholder.
const PROMPTS = [
  'How did today go?',
  'What made you smile today?',
  'What did you learn today?',
  'What are you grateful for today?',
  'What was the best part of your day?',
  'What would you do differently tomorrow?',
  'What surprised you today?',
  'Who did you enjoy spending time with today?',
];
const promptFor = (key) => PROMPTS[Number(key.replaceAll('-', '')) % PROMPTS.length];
const words = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);

export default {
  type: 'journal',
  title: 'Journal',
  description: 'Write about your day. Opens in a popup.',
  defaultSize: 'medium',
  defaults: {},
  fields: [],
  initialState: () => ({ entries: {} }),

  render(body, widget, api) {
    const draw = () => {
      const key = dayKey();
      const text = widget.state.entries?.[key] || '';
      body.replaceChildren(
        h('button', { type: 'button', class: 'card-open', 'data-hold-ok': '', 'aria-label': 'Open journal', onclick: () => api.openPanel() },
          h('span', { class: 'open-eyebrow' }, dayLabel(key)),
          text
            ? h('span', { class: 'journal-preview', 'data-fit': '' }, text)
            : h('span', { class: 'open-empty' }, `${promptFor(key)} Tap to write.`)));
    };
    draw();
    return onNewDay(draw);
  },

  panelTitle: () => 'Journal',

  panel(body, widget, api) {
    let key = dayKey();
    let timer;
    const label = h('span', { class: 'day-label' });
    const prev = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous day' }, '‹');
    const next = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next day' }, '›');
    // autofocus: the popup focuses it the moment it opens.
    const area = h('textarea', { class: 'journal-area', 'aria-label': 'Journal entry', maxlength: 20000, autofocus: true });
    const status = h('span', { class: 'muted' });

    const save = () => {
      clearTimeout(timer);
      const entries = { ...(widget.state.entries || {}) };
      const text = area.value;
      if (text.trim()) entries[key] = text;
      else delete entries[key];
      api.setState({ entries });
      status.textContent = `${words(text)} word${words(text) === 1 ? '' : 's'} · saved`;
    };

    const show = (k) => {
      if (timer) save();
      key = k;
      label.textContent = dayLabel(key);
      area.value = widget.state.entries?.[key] || '';
      area.placeholder = promptFor(key);
      next.disabled = key >= dayKey();
      status.textContent = `${words(area.value)} word${words(area.value) === 1 ? '' : 's'}`;
    };

    prev.addEventListener('click', () => show(shiftDay(key, -1)));
    next.addEventListener('click', () => show(shiftDay(key, 1)));
    area.addEventListener('input', () => {
      clearTimeout(timer);
      status.textContent = `${words(area.value)} word${words(area.value) === 1 ? '' : 's'} · saving…`;
      timer = setTimeout(save, 400);
    });

    body.append(
      h('div', { class: 'panel-toolbar' }, prev, label, next),
      area,
      h('div', { class: 'panel-foot' }, status));
    show(key);
    return () => { if (timer) save(); };
  },
};

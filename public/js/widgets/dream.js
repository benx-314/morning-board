import { h } from '../dom.js';
import { dayKey, dayLabel, shiftDay, onNewDay } from '../days.js';

// Dream journal: one entry per morning, with a title, the dream itself and tags.
// Stored in widget.state.entries = { "2026-12-13": { title, text, tags: [] } }.
const TAGS = [['lucid', 'Lucid'], ['vivid', 'Vivid'], ['recurring', 'Recurring'], ['nightmare', 'Nightmare']];
const PROMPTS = [
  'What did you dream last night?',
  'Where were you in your dream?',
  'Who was in your dream?',
  'How did the dream make you feel?',
  'What do you remember first?',
];
const promptFor = (key) => PROMPTS[Number(key.replaceAll('-', '')) % PROMPTS.length];
const isEmpty = (e) => !e || (!e.title?.trim() && !e.text?.trim() && !e.tags?.length);

// Mornings in a row (ending today or yesterday) with a dream written down.
function streak(entries) {
  let key = dayKey();
  if (isEmpty(entries[key])) key = shiftDay(key, -1);
  let n = 0;
  while (!isEmpty(entries[key])) { n += 1; key = shiftDay(key, -1); }
  return n;
}

export default {
  type: 'dream',
  title: 'Dream journal',
  description: 'Write down last night’s dream before it fades. Opens in a popup.',
  defaultSize: 'medium',
  defaults: {},
  fields: [],
  initialState: () => ({ entries: {} }),

  render(body, widget, api) {
    const draw = () => {
      const key = dayKey();
      const entries = widget.state.entries || {};
      const entry = entries[key];
      const days = streak(entries);
      body.replaceChildren(
        h('button', { type: 'button', class: 'card-open', 'data-hold-ok': '', 'aria-label': 'Open dream journal', onclick: () => api.openPanel() },
          h('span', { class: 'open-eyebrow' }, `Last night${days > 1 ? ` · ${days} mornings in a row` : ''}`),
          isEmpty(entry)
            ? h('span', { class: 'open-empty' }, `${promptFor(key)} Tap to write it down.`)
            : [
                entry.title ? h('span', { class: 'dream-title' }, entry.title) : null,
                entry.text ? h('span', { class: 'journal-preview dream-preview', 'data-fit': '' }, entry.text) : null,
                entry.tags?.length
                  ? h('span', { class: 'dream-tags' }, entry.tags.map((t) => h('span', { class: 'dream-tag', dataset: { tag: t } }, TAGS.find(([id]) => id === t)?.[1] || t)))
                  : null,
              ]));
    };
    draw();
    return onNewDay(draw);
  },

  panelTitle: () => 'Dream journal',

  panel(body, widget, api) {
    let key = dayKey();
    let timer;
    const label = h('span', { class: 'day-label' });
    const prev = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous night' }, '‹');
    const next = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next night' }, '›');
    const title = h('input', { type: 'text', class: 'dream-title-input', placeholder: 'Give it a title', 'aria-label': 'Dream title', maxlength: 120 });
    const area = h('textarea', { class: 'journal-area dream-area', 'aria-label': 'Dream', maxlength: 20000, autofocus: true });
    const tagBtns = TAGS.map(([id, text]) =>
      h('button', { type: 'button', class: 'dream-chip', dataset: { tag: id }, 'aria-pressed': 'false' }, text));
    const status = h('span', { class: 'muted' });

    const current = () => ({
      title: title.value,
      text: area.value,
      tags: tagBtns.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.tag),
    });

    const save = () => {
      clearTimeout(timer);
      timer = null;
      const entries = { ...(widget.state.entries || {}) };
      const entry = current();
      if (isEmpty(entry)) delete entries[key];
      else entries[key] = entry;
      api.setState({ entries });
      status.textContent = 'Saved';
    };
    const saveSoon = () => {
      clearTimeout(timer);
      status.textContent = 'Saving…';
      timer = setTimeout(save, 400);
    };

    const show = (k) => {
      if (timer) save();
      key = k;
      // Each day's entry is the dream from the night before, written that morning.
      label.textContent = key === dayKey() ? 'Last night' : dayLabel(key);
      const entry = widget.state.entries?.[key] || {};
      title.value = entry.title || '';
      area.value = entry.text || '';
      area.placeholder = `${promptFor(key)} Write down anything you remember: places, people, feelings, colours.`;
      for (const b of tagBtns) b.setAttribute('aria-pressed', String(Boolean(entry.tags?.includes(b.dataset.tag))));
      next.disabled = key >= dayKey();
      status.textContent = '';
    };

    prev.addEventListener('click', () => show(shiftDay(key, -1)));
    next.addEventListener('click', () => show(shiftDay(key, 1)));
    title.addEventListener('input', saveSoon);
    area.addEventListener('input', saveSoon);
    for (const b of tagBtns) {
      b.addEventListener('click', () => {
        b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
        save();
      });
    }

    body.append(
      h('div', { class: 'panel-toolbar' }, prev, label, next),
      title,
      area,
      h('div', { class: 'dream-chips', role: 'group', 'aria-label': 'Tags' }, tagBtns),
      h('div', { class: 'panel-foot' }, status));
    show(key);
    return () => { if (timer) save(); };
  },
};

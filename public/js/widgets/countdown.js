import { h } from '../dom.js';

function daysUntil(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

export default {
  type: 'countdown',
  title: 'Countdown',
  description: 'Days until (or since) a date.',
  defaultSize: 'small',
  defaults: { label: '', date: '' },
  fields: [
    { key: 'label', label: 'What is it?', type: 'text', placeholder: 'e.g. Holiday' },
    { key: 'date', label: 'Date', type: 'date' },
  ],
  render(body, widget, api) {
    const { label, date } = widget.settings;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
      body.append(
        h('p', { class: 'muted' }, 'Pick a date to count down to.'),
        h('button', { class: 'btn btn-small', type: 'button', onclick: () => api.openSettings() }, 'Set date'));
      return;
    }
    const n = daysUntil(date);
    const name = label || 'the day';
    const text = n === 0 ? `${name} is today` : n > 0 ? `day${n === 1 ? '' : 's'} until ${name}` : `day${n === -1 ? '' : 's'} since ${name}`;
    body.append(
      n === 0 ? '' : h('div', { class: 'count-num' }, String(Math.abs(n))),
      h('div', { class: 'count-label' }, text));
  },
};

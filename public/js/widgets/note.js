import { h } from '../dom.js';

// The message grows with its card, but stays well below the largest size that would fit, so it
// has air around it. The text size settings scale it from there, up to what fits.
// (Phones: a fixed size, cards grow there.)
const CALM = 0.62;
function fitText(body, box, p) {
  const phone = window.matchMedia('(max-width: 600px)');
  const longest = Math.max(1, ...p.textContent.split(/\s+/).map((w) => w.length));
  const fit = () => {
    p.style.fontSize = '';
    if (phone.matches) return;
    const cs = getComputedStyle(body);
    const high = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const wide = body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (high <= 0 || wide <= 0) return;
    let lo = 13, hi = Math.max(lo, Math.min(76, wide / (longest * 0.62)));
    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2;
      p.style.fontSize = `${mid}px`;
      if (box.offsetHeight <= high) lo = mid; else hi = mid;
    }
    const read = (el, name) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 1;
    const scale = read(p, '--scale') * read(p, '--zoom') * read(p, '--message-size');
    p.style.fontSize = `${Math.min(lo, Math.max(13, Math.min(34, lo * CALM)) * scale)}px`;
  };
  const watch = new ResizeObserver(fit);
  watch.observe(body);
  document.addEventListener('lookchange', fit);
  document.fonts?.addEventListener?.('loadingdone', fit);
  fit();
  return () => {
    watch.disconnect();
    document.removeEventListener('lookchange', fit);
    document.fonts?.removeEventListener?.('loadingdone', fit);
  };
}

// Short public-domain quotes; one is picked per day.
const QUOTES = [
  ['The best time to plant a tree was 20 years ago. The second best time is now.', 'Proverb'],
  ['Well begun is half done.', 'Aristotle'],
  ['A journey of a thousand miles begins with a single step.', 'Lao Tzu'],
  ['Begin at once to live, and count each separate day as a separate life.', 'Seneca'],
  ['Write it on your heart that every day is the best day in the year.', 'Ralph Waldo Emerson'],
  ['It is not enough to be busy. The question is: what are we busy about?', 'Henry David Thoreau'],
  ['Waste no more time arguing what a good man should be. Be one.', 'Marcus Aurelius'],
  ['Do what you can, with what you have, where you are.', 'Theodore Roosevelt'],
  ['Nothing will work unless you do.', 'Maya Angelou'],
  ['Simplicity is the ultimate sophistication.', 'Proverb'],
];

function dayIndex() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}

export default {
  type: 'note',
  title: 'Daily message',
  description: 'A new message every day, your own words, or a sticky note.',
  defaultSize: 'small',
  defaults: { mode: 'quote', customQuote: '', customAuthor: '' },
  fields: [
    { key: 'mode', label: 'Show', type: 'select', options: [['quote', 'A new message every day'], ['custom', 'My own message'], ['note', 'Note (edit in place)']] },
    { key: 'customQuote', label: 'My message', type: 'textarea' },
    { key: 'customAuthor', label: 'Who said it (optional)', type: 'text' },
  ],
  initialState: () => ({ text: '' }),
  render(body, widget, api) {
    const { mode, customQuote, customAuthor } = widget.settings;

    if (mode === 'note') {
      const area = h('textarea', { class: 'note-area', placeholder: 'Type a note…', 'aria-label': 'Note', maxlength: 5000 });
      area.value = widget.state.text || '';
      let t;
      area.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => api.setState({ text: area.value }), 300);
      });
      area.addEventListener('blur', () => { clearTimeout(t); api.setState({ text: area.value }); });
      body.append(area);
      return () => clearTimeout(t);
    }

    const [text, by] = mode === 'custom' && customQuote
      ? [customQuote, customAuthor]
      : QUOTES[dayIndex() % QUOTES.length];
    const words = h('p', { class: 'daily-text' }, text);
    const box = h('blockquote', { class: 'daily' }, words, by ? h('p', { class: 'daily-by' }, by) : '');
    body.append(box);
    return fitText(body, box, words);
  },
};

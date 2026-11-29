import { h } from '../dom.js';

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
  title: 'Note or quote',
  description: 'A sticky note, or a quote that changes daily.',
  defaultSize: 'small',
  defaults: { mode: 'quote', customQuote: '', customAuthor: '' },
  fields: [
    { key: 'mode', label: 'Show', type: 'select', options: [['quote', 'Quote of the day'], ['custom', 'My own quote'], ['note', 'Note (edit in place)']] },
    { key: 'customQuote', label: 'My quote', type: 'textarea' },
    { key: 'customAuthor', label: 'Quote author', type: 'text' },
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
    body.append(
      h('blockquote', { style: 'margin:0' },
        h('p', { class: 'quote-text' }, `“${text}”`),
        by ? h('p', { class: 'quote-by' }, `— ${by}`) : ''));
  },
};

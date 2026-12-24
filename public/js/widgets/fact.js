import { h } from '../dom.js';
import { dayKey, onNewDay } from '../days.js';

// A general fact of the day through /api/fact (Wikipedia's "Did you know" archive), about
// anything or about a loose category typed on the card or in settings.
// state = { key, facts: [{ text, title, link }], i }
const IDEAS = ['Space', 'Weird animals', 'Ancient history', 'Food', 'The ocean', 'Music', 'Inventions', 'Movies', 'Volcanoes', 'Trains'];

export default {
  type: 'fact',
  cache: ['facts', 'key', 'i'],
  title: 'Fact of the day',
  description: 'Something new every day, about anything or a subject you type, however vague.',
  defaultSize: 'medium',
  defaults: { category: '' },
  fields: [{ key: 'category', label: 'Category (anything goes, e.g. space, weird animals). Blank: surprise me', type: 'text' }],
  initialState: () => ({ key: '', facts: [], i: 0 }),

  render(body, widget, api) {
    let alive = true;
    let editing = false;
    let problem = '';
    const category = () => (widget.settings.category || '').trim().slice(0, 60);
    const keyNow = () => `${dayKey()}|${category().toLowerCase()}`;

    const topic = () => {
      if (!editing) {
        return h('button', { type: 'button', class: 'fact-topic fact-pick', 'data-hold-ok': '', 'aria-label': `Category: ${category() || 'anything'}. Change`, onclick: () => { editing = true; draw(); body.querySelector('input')?.focus(); } },
          category() || 'Anything', h('span', { class: 'fact-change' }, 'Change'));
      }
      const input = h('input', { type: 'text', value: category(), placeholder: 'Any subject, or blank', 'aria-label': 'Fact category', maxlength: 60, list: `ideas-${widget.id}`, autocomplete: 'off' });
      return h('form', {
        class: 'fact-form',
        onsubmit: (e) => {
          e.preventDefault();
          editing = false;
          widget.settings.category = input.value.trim();
          api.setState({}); // saves the board, settings included
          load();
        },
        onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); editing = false; draw(); } },
      }, input, h('datalist', { id: `ideas-${widget.id}` }, IDEAS.map((v) => h('option', { value: v }))),
      h('button', { type: 'submit', class: 'btn btn-small' }, 'Set'));
    };

    const draw = () => {
      if (!alive) return;
      const facts = widget.state.key === keyNow() ? widget.state.facts : [];
      const f = facts[widget.state.i % (facts.length || 1)];
      body.replaceChildren(h('div', { class: 'fact' }, topic(),
        h('p', { class: `fact-text${f ? '' : ' muted'}`, 'data-fit': '' }, f ? f.text : problem || 'Looking for a good one…'),
        f ? h('div', { class: 'fact-foot' },
          h('a', { class: 'fact-source', href: f.link, target: '_blank', rel: 'noopener noreferrer' }, `Wikipedia: ${f.title}`),
          facts.length > 1 ? h('button', { type: 'button', class: 'btn btn-small', 'data-hold-ok': '', onclick: () => { api.setState({ i: (widget.state.i + 1) % facts.length }); draw(); } }, 'Another') : null) : null));
    };

    const load = async () => {
      problem = '';
      draw();
      const key = keyNow();
      if (widget.state.key === key && widget.state.facts.length) return;
      try {
        const res = await fetch(`/api/fact?${new URLSearchParams({ day: dayKey(), category: category().toLowerCase() })}`);
        const data = await res.json().catch(() => ({}));
        if (!alive || key !== keyNow()) return;
        if (Array.isArray(data.facts) && data.facts.length) api.setState({ key, facts: data.facts, i: 0 });
        else problem = data.error === 'nothing-found' ? `No facts found about “${category()}”. Try a broader word.` : "Couldn't load a fact. Try again later.";
      } catch { problem = "Couldn't load a fact. Try again later."; }
      draw();
    };
    load();
    const stop = onNewDay(load);
    return () => { alive = false; stop(); };
  },
};

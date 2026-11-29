import { h, uid } from '../dom.js';

export default {
  type: 'todo',
  title: 'To-do',
  description: 'A checklist for today.',
  defaultSize: 'small',
  defaults: { title: 'Today' },
  fields: [{ key: 'title', label: 'List name', type: 'text' }],
  initialState: () => ({ items: [] }),
  render(body, widget, api) {
    const input = h('input', { type: 'text', placeholder: 'Add a task…', 'aria-label': 'New task', maxlength: 200 });
    const form = h('form', { class: 'todo-form' }, input, h('button', { class: 'btn btn-small', type: 'submit' }, 'Add'));
    const list = h('ul', { class: 'todo-list' });
    const foot = h('div', { class: 'todo-foot' });
    body.append(h('p', { class: 'muted', style: 'margin:0 0 6px' }, widget.settings.title || 'Today'), form, list, foot);

    const items = () => widget.state.items || [];
    const update = (next) => { api.setState({ items: next }); draw(); };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      update([...items(), { id: uid(), text, done: false }]);
      input.value = '';
      input.focus();
    });

    function draw() {
      list.replaceChildren(
        ...items().map((item) =>
          h('li', { class: item.done ? 'done' : '' },
            h('label', {},
              h('input', {
                type: 'checkbox',
                checked: item.done,
                onchange: (e) => update(items().map((i) => (i.id === item.id ? { ...i, done: e.target.checked } : i))),
              }),
              h('span', {}, item.text)),
            h('button', {
              class: 'icon-btn', type: 'button', 'aria-label': `Delete “${item.text}”`,
              onclick: () => update(items().filter((i) => i.id !== item.id)),
            }, '✕'))));

      const done = items().filter((i) => i.done).length;
      foot.replaceChildren(
        h('span', { class: 'muted' }, items().length ? `${done} of ${items().length} done` : 'Nothing yet'),
        done ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => update(items().filter((i) => !i.done)) }, 'Clear done') : '');
    }
    draw();
  },
};

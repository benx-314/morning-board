import { h, uid } from '../dom.js';
import { dayKey, parseDay, onNewDay } from '../days.js';

// Long-term goals, each with a deadline. The bar shows how much of the time between
// setting the goal and its deadline has passed. The card adapts to its size (CSS):
// a single cell shows the nearest goal large; bigger cards list them all.
// state.goals = [{ id, text, start: 'YYYY-MM-DD', deadline: 'YYYY-MM-DD', done }]

const DAY = 86_400_000;
const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);
const validDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fmtDay = (key) => parseDay(key).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

function progress(goal, today = dayKey()) {
  const total = Math.max(1, daysBetween(goal.start, goal.deadline));
  const used = daysBetween(goal.start, today);
  return Math.min(1, Math.max(0, used / total));
}

function left(goal, today = dayKey()) {
  const n = daysBetween(today, goal.deadline);
  if (goal.done) return { num: '✓', unit: 'done', text: 'Done' };
  if (n === 0) return { num: '0', unit: 'days', text: 'Due today' };
  if (n < 0) return { num: String(-n), unit: -n === 1 ? 'day over' : 'days over', text: `${-n} day${n === -1 ? '' : 's'} over` };
  if (n > 365 * 2) {
    const years = Math.round(n / 36.5) / 10;
    return { num: String(years), unit: 'years', text: `${years} years left` };
  }
  return { num: String(n), unit: n === 1 ? 'day left' : 'days left', text: `${n} day${n === 1 ? '' : 's'} left` };
}

// ok → most time still ahead; soon → last quarter of the time; over → past the deadline.
function urgency(goal, today = dayKey()) {
  if (goal.done) return 'done';
  if (today > goal.deadline) return 'over';
  return progress(goal, today) >= 0.75 ? 'soon' : 'ok';
}

const sorted = (goals) => [...goals].sort((a, b) => (a.done - b.done) || a.deadline.localeCompare(b.deadline));

function bar(goal, today) {
  const p = goal.done ? 1 : progress(goal, today);
  return h('div', {
    class: 'goal-bar', role: 'progressbar', 'aria-label': 'Time used before the deadline',
    'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p * 100)),
    style: `--p:${p}`,
  }, h('span', {}));
}

export default {
  type: 'goal',
  title: 'Goals',
  description: 'Long-term goals with deadlines and a countdown bar.',
  defaultSize: 'medium',
  defaults: {},
  fields: [],
  initialState: () => ({ goals: [] }),

  render(body, widget, api) {
    const draw = () => {
      const today = dayKey();
      const goals = sorted(widget.state.goals || []);
      const open = (label, ...kids) => h('button', {
        type: 'button', class: 'card-open goals', 'data-hold-ok': '', 'aria-label': label, onclick: () => api.openPanel(),
      }, ...kids);

      if (!goals.length) {
        body.replaceChildren(open('Add a goal', h('span', { class: 'open-empty' }, 'Add a long-term goal and a deadline. Tap to start.')));
        return;
      }
      const pending = goals.filter((g) => !g.done).length;
      body.replaceChildren(open(`Goals: ${pending} in progress. Open to edit`,
        h('ol', { class: 'goal-list' }, goals.map((g) => {
          const l = left(g, today);
          return h('li', { class: 'goal', dataset: { state: urgency(g, today) } },
            h('div', { class: 'goal-top' },
              h('span', { class: 'goal-text' }, g.text),
              h('span', { class: 'goal-left' }, h('b', {}, l.num), ' ', h('span', { class: 'goal-unit' }, l.unit))),
            bar(g, today),
            h('span', { class: 'goal-meta' }, g.done ? `Done · goal was ${fmtDay(g.deadline)}` : `By ${fmtDay(g.deadline)} · ${Math.round(progress(g, today) * 100)}% of the time gone`));
        })),
        goals.length > 1 ? h('span', { class: 'goal-more' }, `+${goals.length - 1} more`) : null));
    };
    draw();
    return onNewDay(draw);
  },

  panelTitle: () => 'Goals',

  panel(body, widget, api) {
    const goals = () => widget.state.goals || [];
    const save = (next) => { api.setState({ goals: next }); draw(); };
    const patch = (id, change) => save(goals().map((g) => (g.id === id ? { ...g, ...change } : g)));

    const text = h('input', { type: 'text', placeholder: 'A long-term goal, e.g. Run a sub-3 marathon', 'aria-label': 'New goal', maxlength: 200, required: true, autofocus: true });
    const date = h('input', { type: 'date', 'aria-label': 'Deadline', required: true, min: dayKey() });
    const msg = h('span', { class: 'muted goal-msg' });
    const form = h('form', { class: 'goal-add' }, text, date, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Add goal'));
    const list = h('ul', { class: 'goal-edit-list' });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = text.value.trim();
      if (!t || !validDay(date.value)) return;
      if (date.value <= dayKey()) { msg.textContent = 'Pick a deadline after today.'; return; }
      msg.textContent = '';
      save([...goals(), { id: uid(), text: t, start: dayKey(), deadline: date.value, done: false }]);
      text.value = '';
      date.value = '';
      text.focus();
    });

    function draw() {
      const today = dayKey();
      const all = sorted(goals());
      list.replaceChildren(...(all.length ? all.map((g) => {
        const name = h('input', { type: 'text', class: 'goal-name', value: g.text, 'aria-label': 'Goal', maxlength: 200 });
        name.addEventListener('change', () => { const t = name.value.trim(); if (t) patch(g.id, { text: t }); else name.value = g.text; });
        const due = h('input', { type: 'date', value: g.deadline, 'aria-label': `Deadline for ${g.text}` });
        due.addEventListener('change', () => { if (validDay(due.value)) patch(g.id, { deadline: due.value, start: due.value < g.start ? due.value : g.start }); else due.value = g.deadline; });
        return h('li', { class: 'goal-edit', dataset: { state: urgency(g, today) } },
          h('div', { class: 'goal-edit-row' },
            h('input', { type: 'checkbox', class: 'goal-done', checked: !!g.done, 'aria-label': `Mark “${g.text}” done`, onchange: (e) => patch(g.id, { done: e.target.checked }) }),
            name,
            due,
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete “${g.text}”`, onclick: () => save(goals().filter((x) => x.id !== g.id)) }, '✕')),
          bar(g, today),
          h('span', { class: 'goal-meta' }, `${left(g, today).text} · set ${fmtDay(g.start)}`));
      }) : [h('li', { class: 'muted' }, 'No goals yet.')]));
    }

    body.append(form, msg, list);
    draw();
  },
};

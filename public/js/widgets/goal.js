import { h, uid } from '../dom.js';
import { dayKey, parseDay, onNewDay } from '../days.js';

// A set of long-term goals that share one deadline. For goals due on another date,
// add another Goals widget. The bar shows how much of the time between setting the
// deadline and the deadline itself has passed. The card adapts to its size (CSS):
// a single cell shows the countdown large; bigger cards also list the goals.
// state = { start: 'YYYY-MM-DD', deadline: 'YYYY-MM-DD', goals: [{ id, text, done }] }

const DAY = 86_400_000;
const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);
const validDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fmtDay = (key) => parseDay(key).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

// Older saves kept a deadline on each goal: use the nearest open one still ahead,
// else the latest one.
function normalize(state = {}) {
  const goals = (state.goals || []).map(({ id, text, done }) => ({ id: id || uid(), text, done: !!done }));
  if (validDay(state.deadline)) return { start: validDay(state.start) ? state.start : dayKey(), deadline: state.deadline, goals };
  const old = (state.goals || []).filter((g) => validDay(g.deadline));
  if (!old.length) return { start: null, deadline: null, goals };
  const ahead = old.filter((g) => !g.done && g.deadline >= dayKey()).map((g) => g.deadline).sort();
  const pick = ahead[0] || old.map((g) => g.deadline).sort().at(-1);
  const starts = old.map((g) => g.start).filter(validDay).sort();
  return { start: starts[0] || dayKey(), deadline: pick, goals };
}

function progress(s, today = dayKey()) {
  const total = Math.max(1, daysBetween(s.start, s.deadline));
  return Math.min(1, Math.max(0, daysBetween(s.start, today) / total));
}

function left(s, allDone, today = dayKey()) {
  const n = daysBetween(today, s.deadline);
  if (allDone) return { num: '✓', unit: 'all done', text: 'All done' };
  if (n === 0) return { num: '0', unit: 'days · due today', text: 'Due today' };
  if (n < 0) return { num: String(-n), unit: -n === 1 ? 'day over' : 'days over', text: `${-n} day${n === -1 ? '' : 's'} over` };
  if (n > 365 * 2) {
    const years = Math.round(n / 36.5) / 10;
    return { num: String(years), unit: 'years left', text: `${years} years left` };
  }
  return { num: String(n), unit: n === 1 ? 'day left' : 'days left', text: `${n} day${n === 1 ? '' : 's'} left` };
}

// ok → most time still ahead; soon → last quarter of the time; over → past the deadline.
function urgency(s, allDone, today = dayKey()) {
  if (allDone) return 'done';
  if (today > s.deadline) return 'over';
  return progress(s, today) >= 0.75 ? 'soon' : 'ok';
}

const sorted = (goals) => [...goals].sort((a, b) => a.done - b.done);

function bar(s, allDone, today) {
  const p = allDone ? 1 : progress(s, today);
  return h('div', {
    class: 'goal-bar', role: 'progressbar', 'aria-label': 'Time used before the deadline',
    'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p * 100)),
    style: `--p:${p}`,
  }, h('span', {}));
}

export default {
  type: 'goal',
  title: 'Goals',
  description: 'Long-term goals for one deadline, with a countdown bar. Add another for another date.',
  defaultSize: 'medium',
  defaults: {},
  fields: [],
  initialState: () => ({ start: null, deadline: null, goals: [] }),

  render(body, widget, api) {
    const draw = () => {
      const today = dayKey();
      const s = normalize(widget.state);
      const goals = sorted(s.goals);
      const open = (label, ...kids) => h('button', {
        type: 'button', class: 'card-open goals', 'data-hold-ok': '', 'aria-label': label, onclick: () => api.openPanel(),
      }, ...kids);

      if (!s.deadline) {
        body.replaceChildren(open('Set a deadline and add goals',
          h('span', { class: 'open-empty' }, 'Pick a deadline and add the goals you want done by then. Tap to start.')));
        return;
      }
      const done = goals.filter((g) => g.done).length;
      const allDone = goals.length > 0 && done === goals.length;
      const l = left(s, allDone, today);
      const tally = goals.length ? `${done} of ${goals.length} done` : 'No goals yet';
      body.replaceChildren(open(`Goals by ${fmtDay(s.deadline)}: ${l.text}, ${tally}. Open to edit`,
        h('div', { class: 'goal-head', dataset: { state: urgency(s, allDone, today) } },
          h('div', { class: 'goal-top' },
            h('span', { class: 'goal-when' }, `By ${fmtDay(s.deadline)}`),
            h('span', { class: 'goal-left' }, h('b', {}, l.num), ' ', h('span', { class: 'goal-unit' }, l.unit))),
          bar(s, allDone, today),
          h('span', { class: 'goal-meta' }, allDone ? tally : `${tally} · ${Math.round(progress(s, today) * 100)}% of the time gone`)),
        goals.length
          ? h('ul', { class: 'goal-list' }, goals.map((g) => h('li', { class: 'goal', dataset: { done: g.done ? '1' : '0' } },
            h('span', { class: 'goal-mark', 'aria-hidden': 'true' }, g.done ? '✓' : ''),
            h('span', { class: 'goal-text' }, g.text))))
          : h('span', { class: 'open-empty' }, 'Tap to add goals.'),
        h('span', { class: 'goal-tally' }, tally)));
    };
    draw();
    return onNewDay(draw);
  },

  panelTitle: () => 'Goals',

  panel(body, widget, api) {
    const state = () => normalize(widget.state);
    const save = (change) => { api.setState({ ...state(), ...change }); draw(); };
    const goals = () => state().goals;
    const patch = (id, change) => save({ goals: goals().map((g) => (g.id === id ? { ...g, ...change } : g)) });

    const due = h('input', { type: 'date', 'aria-label': 'Deadline for these goals', required: true });
    const dueMsg = h('span', { class: 'muted goal-msg' });
    due.addEventListener('change', () => {
      const s = state();
      if (!validDay(due.value)) { due.value = s.deadline || ''; return; }
      if (!s.deadline) {
        if (due.value <= dayKey()) { dueMsg.textContent = 'Pick a deadline after today.'; due.value = ''; return; }
        dueMsg.textContent = '';
        save({ deadline: due.value, start: dayKey() });
        text.focus();
        return;
      }
      dueMsg.textContent = '';
      save({ deadline: due.value, start: due.value < s.start ? due.value : s.start });
    });
    const head = h('div', { class: 'goal-due' },
      h('label', { class: 'goal-due-label' }, 'Deadline ', due),
      h('span', { class: 'muted goal-due-note' }, 'For goals due on another date, add another Goals widget.'));

    const text = h('input', { type: 'text', placeholder: 'A goal, e.g. Run a sub-3 marathon', 'aria-label': 'New goal', maxlength: 200, required: true });
    const msg = h('span', { class: 'muted goal-msg' });
    const form = h('form', { class: 'goal-add' }, text, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Add goal'));
    const status = h('div', { class: 'goal-status' });
    const list = h('ul', { class: 'goal-edit-list' });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = text.value.trim();
      if (!t) return;
      if (!state().deadline) { msg.textContent = 'Pick the deadline first.'; due.focus(); return; }
      msg.textContent = '';
      save({ goals: [...goals(), { id: uid(), text: t, done: false }] });
      text.value = '';
      text.focus();
    });

    function draw() {
      const today = dayKey();
      const s = state();
      due.value = s.deadline || '';
      due.min = s.deadline ? '' : dayKey();
      const all = sorted(s.goals);
      const allDone = all.length > 0 && all.every((g) => g.done);
      status.replaceChildren(...(s.deadline ? [
        h('div', { class: 'goal-head', dataset: { state: urgency(s, allDone, today) } },
          bar(s, allDone, today),
          h('span', { class: 'goal-meta' }, `${left(s, allDone, today).text} · set ${fmtDay(s.start)}`)),
      ] : []));
      list.replaceChildren(...(all.length ? all.map((g) => {
        const name = h('input', { type: 'text', class: 'goal-name', value: g.text, 'aria-label': 'Goal', maxlength: 200 });
        name.addEventListener('change', () => { const t = name.value.trim(); if (t) patch(g.id, { text: t }); else name.value = g.text; });
        return h('li', { class: 'goal-edit', dataset: { done: g.done ? '1' : '0' } },
          h('div', { class: 'goal-edit-row' },
            h('input', { type: 'checkbox', class: 'goal-done', checked: !!g.done, 'aria-label': `Mark “${g.text}” done`, onchange: (e) => patch(g.id, { done: e.target.checked }) }),
            name,
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete “${g.text}”`, onclick: () => save({ goals: goals().filter((x) => x.id !== g.id) }) }, '✕')));
      }) : [h('li', { class: 'muted' }, s.deadline ? 'No goals yet.' : 'Pick a deadline, then add goals.')]));
    }

    body.append(head, dueMsg, status, form, msg, list);
    draw();
    (state().deadline ? text : due).focus();
  },
};

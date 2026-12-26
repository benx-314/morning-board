// Widget registry. Each widget module exports a definition:
// {
//   type, title, description,
//   defaultSize: 'small' | 'medium' | 'large',  // starting size (1×1, 2×1, 2×2); users pick any w × h later
//   defaults: { ...settings },
//   fields: [{ key, label, type: 'text'|'textarea'|'select'|'date'|'checkbox'|'color'|'range', options? }],
//   cache?: ['key', …],                      // state that is only downloaded data: not synced to the account
//   defaultLook?: { title, bare, … },        // starting widget.look
//   setup?: { title, hint, start, build(field), check(settings) }  // popup before it's added
//   editor?(field) -> { el, stop }           // own settings layout; field(key) builds one of `fields`
//   initialState?: () => ({ ... }),
//   render(body, widget, api) -> optional cleanup function
//   panel?(body, widget, api) -> optional cleanup; opened with api.openPanel() as a
//     centred popup over the blurred board (journal, drawing)
// }
// api.setState(patch) merges into widget.state and saves.
import greeting from './greeting.js';
import todo from './todo.js';
import note from './note.js';
import countdown from './countdown.js';
import journal from './journal.js';
import drawing from './drawing.js';
import checklist from './checklist.js';
import dream from './dream.js';
import runnews from './runnews.js';
import runfact from './runfact.js';
import goal from './goal.js';
import weather from './weather.js';
import news from './news.js';
import fact from './fact.js';
import text from './text.js';

export const WIDGETS = [
  greeting, weather, news, fact, checklist, todo, goal, countdown,
  journal, dream, drawing, note, text, runnews, runfact,
];

export const byType = Object.fromEntries(WIDGETS.map((w) => [w.type, w]));

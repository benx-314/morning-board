// Widget registry. Each widget module exports a definition:
// {
//   type, title, description,
//   defaultSize: 'small' | 'medium' | 'large',
//   defaults: { ...settings },
//   fields: [{ key, label, type: 'text'|'textarea'|'select'|'date'|'checkbox', options? }],
//   initialState?: () => ({ ... }),
//   render(body, widget, api) -> optional cleanup function
// }
// api.setState(patch) merges into widget.state and saves.
import greeting from './greeting.js';
import todo from './todo.js';
import note from './note.js';
import countdown from './countdown.js';

export const WIDGETS = [greeting, todo, note, countdown];

export const byType = Object.fromEntries(WIDGETS.map((w) => [w.type, w]));

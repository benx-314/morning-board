import { h } from '../dom.js';

function partOfDay(hour) {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default {
  type: 'greeting',
  title: 'Greeting',
  description: 'Date, time and a greeting.',
  defaultSize: 'medium',
  defaults: { name: '', hour12: true },
  fields: [
    { key: 'name', label: 'Your name', type: 'text', placeholder: 'Optional' },
    { key: 'hour12', label: '12-hour clock', type: 'checkbox' },
  ],
  render(body, widget) {
    const line = h('p', { class: 'greet-line' });
    const time = h('div', { class: 'greet-time' });
    const date = h('div', { class: 'greet-date' });
    body.append(line, time, date);

    const tick = () => {
      const now = new Date();
      const { name, hour12 } = widget.settings;
      line.textContent = partOfDay(now.getHours()) + (name ? `, ${name}` : '');
      time.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !!hour12 });
      date.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    };
    tick();
    const timer = setInterval(tick, 10_000);
    return () => clearInterval(timer);
  },
};

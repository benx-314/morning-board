import { h } from '../dom.js';

// Running news from RSS feeds, fetched through /api/running-news (see api/running-news.js).
// The last result is kept in widget.state so the card paints instantly on load.
const SOURCES = [
  ['letsrun', 'LetsRun (pro racing)'],
  ['canrun', 'Canadian Running'],
  ['irunfar', 'iRunFar (trail & ultra)'],
  ['rw', "Runner's World (training & gear)"],
];
const FRESH_MS = 15 * 60_000;

function ago(iso) {
  if (!iso) return '';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 60) return `${Math.max(mins, 1)}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

const chosen = (settings) => SOURCES.map(([id]) => id).filter((id) => settings[`src_${id}`]);

export default {
  type: 'runnews',
  title: 'Running news',
  description: 'Latest headlines from running and racing sites.',
  defaultSize: 'medium',
  defaults: { src_letsrun: true, src_canrun: true, src_irunfar: true, src_rw: false, count: '8' },
  fields: [
    ...SOURCES.map(([id, label]) => ({ key: `src_${id}`, label, type: 'checkbox' })),
    { key: 'count', label: 'Headlines to show', type: 'select', options: [['5', '5'], ['8', '8'], ['12', '12'], ['20', '20']] },
  ],
  initialState: () => ({ items: [], key: '', at: 0 }),

  render(body, widget, api) {
    const ids = chosen(widget.settings);
    const key = ids.join(',');
    const list = h('ul', { class: 'news-list' });
    const status = h('p', { class: 'muted news-status' });
    body.append(list, status);
    let alive = true;

    const draw = (items) => {
      list.replaceChildren(...items.slice(0, Number(widget.settings.count) || 8).map((item) =>
        h('li', {},
          h('a', { href: item.link, target: '_blank', rel: 'noopener noreferrer' }, item.title),
          h('span', { class: 'news-meta' }, [item.source, ago(item.date)].filter(Boolean).join(' · ')))));
    };

    if (!ids.length) {
      status.textContent = 'Pick at least one source in settings.';
      return;
    }
    const cached = widget.state.key === key ? widget.state.items || [] : [];
    draw(cached);
    if (cached.length && Date.now() - widget.state.at < FRESH_MS) return;
    if (!cached.length) status.textContent = 'Loading headlines…';

    fetch(`/api/running-news?sources=${encodeURIComponent(key)}`)
      .then(async (res) => {
        if (res.status === 404) throw new Error('no-api');
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(data.items)) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
      })
      .then((data) => {
        if (!alive) return;
        api.setState({ items: data.items, key, at: Date.now() });
        draw(data.items);
        status.textContent = data.failed?.length ? `Couldn't reach ${data.failed.join(', ')}.` : '';
      })
      .catch((err) => {
        if (!alive) return;
        if (cached.length) status.textContent = 'Showing saved headlines (offline).';
        else status.textContent = err.message === 'no-api'
          ? 'Running news needs the /api server (it works on the live site).'
          : "Couldn't load running news. Try again later.";
      });
    return () => { alive = false; };
  },
};

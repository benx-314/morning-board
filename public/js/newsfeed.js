import { h } from './dom.js';

// The headline list shared by the news widgets. Fetches a list from one of our /api news
// functions, keeps the last result in widget.state (so the card paints instantly) and
// refreshes it while the board is open.
const FRESH_MS = 15 * 60_000;

function ago(iso) {
  if (!iso) return '';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 60) return `${Math.max(mins, 1)}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

// url() → the /api address to load, or null with a reason shown to the visitor.
export function newsFeed(body, widget, api, { url, what, nothing }) {
  const list = h('ul', { class: 'news-list' });
  const status = h('p', { class: 'muted news-status' });
  body.append(list, status);
  let alive = true;

  const draw = (items) => {
    const topics = new Set(items.map((i) => i.topic).filter(Boolean));
    list.replaceChildren(...items.slice(0, Number(widget.settings.count) || 8).map((item) => h('li', {},
      h('a', { href: item.link, target: '_blank', rel: 'noopener noreferrer' }, item.title),
      item.summary ? h('p', { class: 'news-summary' }, item.summary) : null,
      h('span', { class: 'news-meta' }, [topics.size > 1 && item.topic, item.source, ago(item.date)].filter(Boolean).join(' · ')))));
  };

  const refresh = async () => {
    const address = url();
    if (!address) { list.replaceChildren(); status.textContent = nothing; return; }
    const cached = widget.state.key === address ? widget.state.items || [] : [];
    draw(cached);
    if (cached.length && Date.now() - widget.state.at < FRESH_MS) return;
    status.textContent = cached.length ? '' : 'Loading headlines…';
    try {
      const res = await fetch(address);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.items)) throw new Error(`HTTP ${res.status}`);
      if (!alive || url() !== address) return;
      api.setState({ items: data.items, key: address, at: Date.now() });
      draw(data.items);
      status.textContent = data.failed?.length ? `Couldn't reach ${data.failed.join(', ')}.` : '';
    } catch {
      if (alive) status.textContent = cached.length ? 'Showing saved headlines (offline).' : `Couldn't load ${what}. Try again later.`;
    }
  };
  const tick = () => { if (!document.hidden && Date.now() - widget.state.at >= FRESH_MS) refresh(); };
  refresh();
  const timer = setInterval(tick, 5 * 60_000);
  document.addEventListener('visibilitychange', tick);
  return {
    refresh: () => { if (alive) refresh(); },
    stop: () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', tick); },
  };
}

export const COUNT_FIELD = { key: 'count', label: 'Headlines to show', type: 'select', options: [['5', '5'], ['8', '8'], ['12', '12'], ['20', '20']] };

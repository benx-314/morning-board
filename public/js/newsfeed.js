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

const MOST = 12;

// Photos come straight from the news site. One that can't load is simply left out.
function photo(item) {
  const box = h('figure', { class: 'news-photo', 'aria-hidden': 'true' });
  const img = h('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => { item.image = ''; box.remove(); });
  img.src = item.image;
  box.append(img);
  return box;
}

// url() → the /api address to load, or null with a reason shown to the visitor.
export function newsFeed(body, widget, api, { url, what, nothing }) {
  const list = h('ul', { class: 'news-list' });
  const status = h('p', { class: 'muted news-status' });
  body.append(list, status);
  let alive = true, rows = [];

  const draw = (items) => {
    const topics = new Set(items.map((i) => i.topic).filter(Boolean));
    rows = items.slice(0, Number(widget.settings.shown) || MOST).map((item) => h('li', {},
      widget.settings.photos !== false && item.image ? photo(item) : null,
      h('div', { class: 'news-words' },
        h('a', { href: item.link, target: '_blank', rel: 'noopener noreferrer' }, item.title),
        item.summary ? h('p', { class: 'news-summary' }, item.summary) : null,
        h('span', { class: 'news-meta' }, [topics.size > 1 && item.topic, item.source, ago(item.date)].filter(Boolean).join(' · ')))));
    fit();
  };

  // "As many as fit": whole headlines only, never a cut-off one (phones: the card grows, so 5).
  const phone = window.matchMedia('(max-width: 600px)');
  function fit() {
    if (Number(widget.settings.shown)) { list.replaceChildren(...rows); return; }
    if (phone.matches) { list.replaceChildren(...rows.slice(0, 5)); return; }
    list.replaceChildren(...rows);
    if (!body.clientHeight) return;
    const room = body.getBoundingClientRect().bottom - parseFloat(getComputedStyle(body).paddingBottom) - (status.textContent ? status.offsetHeight + 8 : 0);
    let keep = rows.findIndex((li) => li.getBoundingClientRect().bottom > room + 1);
    if (keep < 0) return;
    // A row is as tall as its tallest headline, so drop the whole row.
    const top = rows[keep].getBoundingClientRect().top;
    keep = Math.max(1, rows.findIndex((li) => li.getBoundingClientRect().top >= top - 1));
    list.replaceChildren(...rows.slice(0, keep));
  }
  let wide = 0, high = 0;
  const watch = new ResizeObserver(() => {
    if (body.clientWidth === wide && body.clientHeight === high) return;
    wide = body.clientWidth; high = body.clientHeight;
    fit();
  });
  watch.observe(body);
  document.addEventListener('lookchange', fit);
  document.fonts?.addEventListener?.('loadingdone', fit);

  const refresh = async () => {
    const address = url();
    if (!address) { list.replaceChildren(); status.textContent = nothing; return; }
    const key = `photos:${address}`; // saved lists from before photos are fetched again
    const cached = widget.state.key === key ? widget.state.items || [] : [];
    draw(cached);
    if (cached.length && Date.now() - widget.state.at < FRESH_MS) return;
    status.textContent = cached.length ? '' : 'Loading headlines…';
    try {
      const res = await fetch(address);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.items)) throw new Error(`HTTP ${res.status}`);
      if (!alive || url() !== address) return;
      api.setState({ items: data.items, key, at: Date.now() });
      status.textContent = data.failed?.length ? `Couldn't reach ${data.failed.join(', ')}.` : '';
      draw(data.items);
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
    stop: () => {
      alive = false;
      watch.disconnect();
      document.removeEventListener('lookchange', fit);
      document.fonts?.removeEventListener?.('loadingdone', fit);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    },
  };
}

export const LIST_FIELDS = [
  { key: 'shown', label: 'Headlines to show', type: 'select', options: [['auto', 'As many as fit'], ['3', '3'], ['5', '5'], ['8', '8'], ['12', '12']] },
  { key: 'photos', label: 'Show photos', type: 'checkbox' },
];
export const LIST_DEFAULTS = { shown: 'auto', photos: true };

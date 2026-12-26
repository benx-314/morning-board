// Fetches RSS feeds in parallel and merges them, for the news functions in api/.
import { parseFeed } from '../public/js/rss.js';
import { getText } from './http.js';
import { addPhotos } from './photos.js';

const MAX_AGE = 4 * 86_400_000;
const norm = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// feeds: [{ name, url, topic?, limit?, google? }]
// Items are dealt out in rounds (every feed's newest, then every feed's second newest, …)
// so one busy feed can't fill the whole list.
export async function mergeFeeds(feeds, max) {
  const results = await Promise.allSettled(feeds.map(async (feed) => {
    const items = parseFeed(await getText(feed.url, { accept: 'application/rss+xml, application/xml, text/xml' }), feed.limit || 12)
      .map((item) => (feed.google ? fromGoogle(item) : { ...item, source: feed.name }))
      .map((item) => ({ ...item, topic: feed.topic }));
    const recent = items.filter((i) => !i.date || Date.now() - Date.parse(i.date) < MAX_AGE);
    return (recent.length ? recent : items).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }));
  const lists = results.map((r) => (r.status === 'fulfilled' ? r.value : []));
  const failed = [...new Set(feeds.filter((_, i) => results[i].status === 'rejected').map((f) => f.name))];

  const seen = new Set();
  const items = [];
  for (let round = 0; items.length < max && lists.some((l) => l.length > round); round++) {
    const picks = lists.map((l) => l[round]).filter(Boolean).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    for (const item of mixTopics(picks)) {
      if (seen.has(item.link) || seen.has(norm(item.title))) continue;
      seen.add(item.link).add(norm(item.title));
      items.push(item);
    }
  }
  return { items: await addPhotos(items.slice(0, max), feeds.filter((f) => !f.google)), failed };
}

// Within a round, topics take turns too, so the first few headlines cover all of them.
function mixTopics(picks) {
  const turns = new Map();
  return picks.map((item) => {
    const turn = turns.get(item.topic) || 0;
    turns.set(item.topic, turn + 1);
    return { item, turn };
  }).sort((a, b) => a.turn - b.turn).map((p) => p.item);
}

// Google News titles end in " - Publisher", and its summaries only repeat the title.
function fromGoogle({ summary, ...item }) {
  const cut = item.title.lastIndexOf(' - ');
  return cut > 0
    ? { ...item, title: item.title.slice(0, cut), source: item.title.slice(cut + 3) }
    : { ...item, source: 'Google News' };
}

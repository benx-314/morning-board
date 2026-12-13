// GET /api/running-news?sources=letsrun,canrun,irunfar
// Fetches running news RSS feeds on the server (browsers can't read them directly
// because of CORS), merges them newest first and returns a small JSON list.
// No API key needed. Vercel's CDN caches the response for 15 minutes.
import { parseFeed } from '../public/js/rss.js';

export const SOURCES = {
  letsrun: { name: 'LetsRun', url: 'https://www.letsrun.com/feed/' },
  canrun: { name: 'Canadian Running', url: 'https://runningmagazine.ca/feed/' },
  irunfar: { name: 'iRunFar', url: 'https://www.irunfar.com/feed' },
  rw: { name: "Runner's World", url: 'https://www.runnersworld.com/rss/all.xml/' },
};
const DEFAULT = ['letsrun', 'canrun', 'irunfar'];
const MAX_ITEMS = 30;

async function fetchSource(id) {
  const { name, url } = SOURCES[id];
  const res = await fetch(url, {
    headers: { 'User-Agent': 'MorningBoard/1.0 (+news widget)', Accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return parseFeed(await res.text(), 15).map((item) => ({ ...item, source: name }));
}

export default async function handler(req, res) {
  const asked = String(req.query?.sources || '').split(',').filter((id) => id in SOURCES);
  const ids = asked.length ? [...new Set(asked)] : DEFAULT;

  const results = await Promise.allSettled(ids.map(fetchSource));
  const items = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  const failed = ids.filter((_, i) => results[i].status === 'rejected').map((id) => SOURCES[id].name);
  items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  if (!items.length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'No running news feeds could be reached.', failed });
  }
  res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
  return res.status(200).json({ items: items.slice(0, MAX_ITEMS), failed, fetchedAt: new Date().toISOString() });
}

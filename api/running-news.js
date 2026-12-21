// GET /api/running-news?sources=letsrun,canrun,irunfar
// Fetches running news RSS feeds on the server (browsers can't read them directly
// because of CORS), merges them and returns a small JSON list.
// No API key needed. Vercel's CDN caches the response for 15 minutes.
import { mergeFeeds } from '../lib/feeds.js';
import { sendCached, sendUncached } from '../lib/http.js';

const SOURCES = {
  letsrun: { name: 'LetsRun', url: 'https://www.letsrun.com/feed/' },
  canrun: { name: 'Canadian Running', url: 'https://runningmagazine.ca/feed/' },
  irunfar: { name: 'iRunFar', url: 'https://www.irunfar.com/feed' },
  rw: { name: "Runner's World", url: 'https://www.runnersworld.com/rss/all.xml/' },
};
const DEFAULT = ['letsrun', 'canrun', 'irunfar'];

export default async function handler(req, res) {
  const asked = String(req.query?.sources || '').split(',').filter((id) => Object.hasOwn(SOURCES, id));
  const ids = asked.length ? [...new Set(asked)] : DEFAULT;
  const { items, failed } = await mergeFeeds(ids.map((id) => SOURCES[id]), 30);
  if (!items.length) return sendUncached(res, 502, { error: 'No running news feeds could be reached.', failed });
  return sendCached(res, { items, failed, fetchedAt: new Date().toISOString() }, 900, 3600);
}

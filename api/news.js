// GET /api/news?topics=top,world,local,sports&sports=soccer,running&place=Portland, Maine&q=marathon
// General news from public RSS feeds, merged. Local news (place) and followed keywords (q)
// come from Google News' RSS search. No API keys. Cached for 10 minutes.
import { mergeFeeds } from '../lib/feeds.js';
import { sendCached, sendUncached } from '../lib/http.js';

const bbc = (path) => ({ name: 'BBC', url: `https://feeds.bbci.co.uk/${path}rss.xml` });
const npr = (id) => ({ name: 'NPR', url: `https://feeds.npr.org/${id}/rss.xml` });
const guardian = (path) => ({ name: 'The Guardian', url: `https://www.theguardian.com/${path}/rss` });

const TOPICS = {
  top: ['Top stories', [bbc('news/'), npr(1001), { name: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/headlines' }]],
  world: ['World', [bbc('news/world/'), guardian('world'), { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' }]],
  us: ['US', [npr(1003), guardian('us-news'), bbc('news/world/us_and_canada/')]],
  politics: ['Politics', [npr(1014), guardian('us-news/us-politics'), { name: 'PBS NewsHour', url: 'https://www.pbs.org/newshour/feeds/rss/politics' }]],
  business: ['Business', [bbc('news/business/'), npr(1006), guardian('uk/business')]],
  tech: ['Technology', [{ name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' }, bbc('news/technology/'), guardian('uk/technology')]],
  science: ['Science', [bbc('news/science_and_environment/'), npr(1007), guardian('science')]],
  health: ['Health', [npr(1128), bbc('news/health/')]],
  sports: ['Sports', [{ name: 'ESPN', url: 'https://www.espn.com/espn/rss/news' }, bbc('sport/')]],
  culture: ['Culture', [npr(1008), bbc('news/entertainment_and_arts/'), guardian('uk/culture')]],
};

const espn = (id) => ({ name: 'ESPN', url: `https://www.espn.com/espn/rss/${id}/news` });
// Picked sports replace the general sports feeds.
const SPORTS = {
  football: ['NFL', [espn('nfl'), guardian('sport/nfl')]],
  college: ['College football', [espn('ncf')]],
  soccer: ['Soccer', [espn('soccer'), bbc('sport/football/'), guardian('football')]],
  running: ['Running', [{ name: 'Canadian Running', url: 'https://runningmagazine.ca/feed/' }, { name: 'LetsRun', url: 'https://www.letsrun.com/feed/' }, { name: 'iRunFar', url: 'https://www.irunfar.com/feed' }]],
  basketball: ['Basketball', [espn('nba'), guardian('sport/nba')]],
  baseball: ['Baseball', [espn('mlb'), guardian('sport/mlb')]],
  hockey: ['Hockey', [espn('nhl')]],
  tennis: ['Tennis', [espn('tennis'), bbc('sport/tennis/'), guardian('sport/tennis')]],
  golf: ['Golf', [espn('golf'), bbc('sport/golf/'), guardian('sport/golf')]],
  f1: ['Formula 1', [bbc('sport/formula1/'), guardian('sport/formulaone')]],
  cycling: ['Cycling', [bbc('sport/cycling/'), guardian('sport/cycling')]],
  boxing: ['Boxing and MMA', [espn('boxing'), espn('mma'), guardian('sport/boxing')]],
  cricket: ['Cricket', [bbc('sport/cricket/'), guardian('sport/cricket')]],
  rugby: ['Rugby', [bbc('sport/rugby-union/'), guardian('sport/rugby-union')]],
};

const google = (query, topic) => ({
  name: topic, topic, google: true, limit: 15,
  url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:3d`)}&hl=en-US&gl=US&ceid=US:en`,
});
const clean = (s) => String(s || '').replace(/["\s]+/g, ' ').trim().slice(0, 80);

export default async function handler(req, res) {
  const asked = [...new Set(String(req.query?.topics || '').split(','))];
  const place = clean(req.query?.place);
  const words = clean(req.query?.q).split(',').map((w) => w.trim()).filter(Boolean).slice(0, 4);

  const sports = [...new Set(String(req.query?.sports || '').split(','))].filter((id) => Object.hasOwn(SPORTS, id));
  const chosen = [
    ...asked.filter((id) => Object.hasOwn(TOPICS, id) && !(id === 'sports' && sports.length)).map((id) => TOPICS[id]),
    ...(asked.includes('sports') ? sports.map((id) => SPORTS[id]) : []),
  ];
  const feeds = chosen.flatMap(([topic, list]) => list.map((f) => ({ ...f, topic })));
  if (asked.includes('local') && place) feeds.push(google(place.split(',').map((p) => `"${p.trim()}"`).join(' '), 'Local'));
  for (const w of words) feeds.push(google(`"${w}"`, w));
  if (!feeds.length) return sendUncached(res, 400, { error: 'Pick at least one topic.' });

  const { items, failed } = await mergeFeeds(feeds, 40);
  if (!items.length) return sendUncached(res, 502, { error: 'No news feeds could be reached.', failed });
  return sendCached(res, { items, failed, fetchedAt: new Date().toISOString() }, 600, 1800);
}

// Photos for headlines: asks the news sites for small versions, and looks up the photo on the
// article's own page (og:image) when the feed doesn't carry one.
import { decode } from '../public/js/rss.js';
import { getText } from './http.js';

const LOOK_UP = 14; // pages read per request, at most

// The feeds' own image servers can resize; the originals are often several megabytes.
function small(url) {
  if (/^https:\/\/ichef\.bbci\.co\.uk\//.test(url)) return url.replace(/\/(standard|ws)\/\d+\//, '/$1/480/');
  if (/^https:\/\/npr\.brightspotcdn\.com\/dims3\//.test(url)) return url.replace(/\/resize\/\d+x\d+!?\//, '/resize/480/');
  if (/^https:\/\/a\d?\.espncdn\.com\/combiner\/i\?img=/.test(url)) return `${url.replace(/&(?:w|h)=\d+/g, '')}&w=480&h=270`;
  if (/^https:\/\/www\.aljazeera\.com\/wp-content\//.test(url)) return `${url.split('?')[0]}?resize=480%2C320&quality=80`;
  return url;
}

const REFUSES = new Set(['letsrun.com']); // article pages answer 403 to programs, so don't ask
const site = (url) => { try { return new URL(url).hostname.split('.').slice(-2).join('.'); } catch { return ''; } };

async function fromPage(link) {
  const html = await getText(link, { accept: 'text/html', timeout: 2500 });
  const tag = html.match(/<meta\b[^>]*\bproperty=["']og:image["'][^>]*>/i)?.[0] || '';
  const url = decode(tag.match(/\bcontent=["']([^"']+)/i)?.[1] || '').replace(/^http:/i, 'https:');
  return /^https:\/\//.test(url) && !/logo|default|placeholder/i.test(url) ? url : '';
}

// Only pages on the feeds' own sites are read, so a feed can't point this server elsewhere.
export async function addPhotos(items, feeds) {
  const known = new Set(feeds.map((f) => site(f.url)));
  const missing = items.filter((i) => !i.image && i.link.startsWith('https:') && known.has(site(i.link)) && !REFUSES.has(site(i.link))).slice(0, LOOK_UP);
  await Promise.allSettled(missing.map(async (item) => { item.image = await fromPage(item.link); }));
  return items.map((i) => ({ ...i, image: i.image ? small(i.image) : '' }));
}

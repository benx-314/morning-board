// Small RSS 2.0 / Atom parser with no DOM, so the same code runs in the browser and in
// the Vercel functions in api/. It only pulls out what the widgets show: title, link,
// date, photo and a short plain-text summary.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };

export function decode(text = '') {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '') // titles sometimes carry markup; keep plain text only
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
      }
      return NAMED[code.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
};

// Only http(s) links are kept, so a feed can't smuggle in a javascript: URL.
const safeLink = (url) => (/^https?:\/\//i.test(url) ? url : '');

// Descriptions are often escaped HTML, so what decode() returns can still hold tags.
function summarize(text) {
  const clean = decode(text).replace(/\s*(Continue reading|Read more|The post )[\s\S]*$/i, '');
  return clean.length > 220 ? `${clean.slice(0, 220).replace(/\s+\S*$/, '')}…` : clean;
}

// The item's photo: the smallest one that is still sharp in a widget, else the largest.
function photoOf(block) {
  const found = [];
  for (const [el] of block.matchAll(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/gi)) {
    const url = el.match(/\burl=["']([^"']+)/i)?.[1];
    if (!url || /\b(?:type|medium)=["'](?:video|audio)/i.test(el) || /\.(?:mp4|mp3|m3u8)(?:\?|$)/i.test(url)) continue;
    found.push({ url: decode(url), width: Number(el.match(/\bwidth=["'](\d+)/i)?.[1]) || 0 });
  }
  if (!found.length) {
    const img = block.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').match(/<img\b[^>]*?\bsrc=["']([^"']+)/i)?.[1];
    if (img) found.push({ url: decode(img), width: 0 });
  }
  found.sort((a, b) => a.width - b.width);
  return safeLink((found.find((f) => f.width >= 300) || found.at(-1))?.url || '').replace(/^http:/i, 'https:');
}

export function parseFeed(xml, limit = 20) {
  const items = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const block of blocks.slice(0, limit)) {
    const title = tag(block, 'title');
    let link = tag(block, 'link');
    if (!link) link = block.match(/<link[^>]*href="([^"]+)"/i)?.[1] || '';
    const when = Date.parse(tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated') || tag(block, 'dc:date'));
    link = safeLink(decode(link));
    if (title && link) items.push({ title, link, date: Number.isFinite(when) ? new Date(when).toISOString() : null, summary: summarize(tag(block, 'description') || tag(block, 'summary')), image: photoOf(block) });
  }
  return items;
}

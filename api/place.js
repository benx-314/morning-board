// GET /api/place?q=Portland, ME  -> matching towns (Open-Meteo geocoding, no key)
// GET /api/place                 -> a rough guess from the visitor's connection, using the
//                                   location headers Vercel adds. Never cached or stored.
import { getJson, sendCached, sendUncached } from '../lib/http.js';

const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

function guess(headers) {
  const lat = parseFloat(headers['x-vercel-ip-latitude']);
  const lon = parseFloat(headers['x-vercel-ip-longitude']);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let name = '';
  try { name = decodeURIComponent(headers['x-vercel-ip-city'] || ''); } catch { /* badly encoded: leave blank */ }
  const country = headers['x-vercel-ip-country'] || '';
  const code = headers['x-vercel-ip-country-region'] || '';
  return { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, name, region: (country === 'US' && STATES[code]) || country, country };
}

export default async function handler(req, res) {
  const q = String(req.query?.q || '').trim().slice(0, 80);
  if (!q) return sendUncached(res, 200, { place: guess(req.headers || {}) });

  // "Portland, ME" → look up "Portland", then put matches for "ME" / "Maine" first.
  // "Portland ME" also works.
  let [name, ...rest] = q.split(',').map((s) => s.trim()).filter(Boolean);
  const tail = name?.match(/^(.+)\s([A-Za-z]{2})$/);
  if (!rest.length && tail && STATES[tail[2].toUpperCase()]) { name = tail[1]; rest = [tail[2]]; }
  if (!name || name.length < 2) return sendUncached(res, 200, { places: [] });
  const hints = rest.map((r) => (STATES[r.toUpperCase()] || r).toLowerCase());

  try {
    const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=${hints.length ? 50 : 6}&language=en&format=json`);
    const score = (r) => hints.filter((hint) => [r.admin1, r.admin2, r.country, r.country_code].some((v) => v?.toLowerCase().startsWith(hint))).length;
    const found = (data.results || []).map((r) => ({ r, s: score(r) })).sort((a, b) => b.s - a.s);
    const best = found.some((f) => f.s) ? found.filter((f) => f.s) : found;
    const places = best.slice(0, 6).map(({ r }) => ({
      lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100,
      name: r.name, region: [r.admin1, r.country_code === 'US' ? '' : r.country].filter((v) => v && v !== r.name).join(', '), country: r.country_code || '',
    }));
    return sendCached(res, { places }, 86400, 604800);
  } catch {
    return sendUncached(res, 502, { error: 'Place search could not be reached.' });
  }
}

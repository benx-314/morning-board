// Small fetch helpers shared by the functions in api/.
const UA = 'MorningBoard/1.0 (+dashboard widget)';

async function get(url, { timeout = 7000, accept = '*/*' } = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res;
}
export const getJson = async (url, opts) => (await get(url, { accept: 'application/json', ...opts })).json();
export const getText = async (url, opts) => (await get(url, opts)).text();

// Sends JSON that Vercel's CDN may cache for `fresh` seconds (and serve stale while refreshing).
export function sendCached(res, body, fresh, stale) {
  res.setHeader('Cache-Control', `s-maxage=${fresh}, stale-while-revalidate=${stale}`);
  return res.status(200).json(body);
}
export function sendUncached(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

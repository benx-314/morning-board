// The board's home location, shared by the weather and news widgets and by theme.js
// (sunrise / sunset). Kept only in this browser.
// { lat, lon, name, region, country, approx } — approx: guessed from the connection.
const KEY = 'morningboard:coords';

export function getHome() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null;
  } catch { return null; }
}

export function setHome(place) {
  try { localStorage.setItem(KEY, JSON.stringify(place)); } catch { /* storage blocked */ }
  window.MorningTheme?.apply();
  document.dispatchEvent(new CustomEvent('homechange', { detail: place }));
}

// Falls back to a rough guess from the visitor's connection (asked for once per visit).
let guessing = null;
export async function findHome() {
  if (getHome()) return getHome();
  guessing ||= fetch('/api/place').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const { place } = await guessing;
  if (!getHome() && place) setHome({ ...place, approx: true });
  return getHome();
}

export async function searchPlaces(q) {
  const res = await fetch(`/api/place?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error('Place search is not available right now.');
  return (await res.json()).places || [];
}

// Asks the browser for the exact location. Rounded to about 1 km before it goes anywhere.
export function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser can't share your location. Search for your town instead."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: Math.round(coords.latitude * 100) / 100, lon: Math.round(coords.longitude * 100) / 100, name: '', region: '', country: '' }),
      (err) => reject(new Error(err.code === 1 ? 'Location is blocked for this site. Search for your town instead.' : "Couldn't get your location. Search for your town instead.")),
      { timeout: 10_000, maximumAge: 600_000 });
  });
}

export const placeLabel = (p) => [p?.name || 'Your location', p?.name && p.region].filter(Boolean).join(', ');

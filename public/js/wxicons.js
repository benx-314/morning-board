// Weather conditions (WMO codes, as Open-Meteo sends them) and their small icons.
const CODES = {
  0: ['Clear', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'part'], 3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'],
  51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'sleet'], 57: ['Freezing drizzle', 'sleet'],
  61: ['Light rain', 'drizzle'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'sleet'], 67: ['Heavy freezing rain', 'sleet'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Light showers', 'drizzle'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'],
  85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm with hail', 'storm'], 99: ['Severe thunderstorm with hail', 'storm'],
};
export const condition = (code) => CODES[code]?.[0] || 'Unknown';
export const isSnow = (code) => [71, 73, 75, 77, 85, 86].includes(code);

const SUN = '<g class="wx-sun"><circle cx="12" cy="12" r="4.4"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M5.4 18.6l1.5-1.5M17.1 6.9l1.5-1.5"/></g>';
const MOON = '<path class="wx-moon" d="M19.6 14.4A8 8 0 0 1 9.6 4.4a8 8 0 1 0 10 10z"/>';
const CLOUD = 'M7.2 18.5h9.6a3.9 3.9 0 0 0 .7-7.74 5.6 5.6 0 0 0-10.8-1.1A4.45 4.45 0 0 0 7.2 18.5z';
const cloud = (dy = 0) => `<path class="wx-cloud" d="${CLOUD}" transform="translate(0 ${dy})"/>`;
const drops = (d) => `<path class="wx-drop" d="${d}"/>`;
const flake = (x, y) => `<circle class="wx-flake" cx="${x}" cy="${y}" r="1.15"/>`;
const small = (inner) => `<g transform="translate(7.6 -1.6) scale(.68)">${inner}</g>`;

const DRAW = {
  sun: (day) => (day ? SUN : MOON),
  part: (day) => small(day ? SUN : MOON) + cloud(1),
  cloud: () => cloud(-1),
  fog: () => cloud(-4) + '<path class="wx-line" d="M5 17.6h14M7.5 20.8h9"/>',
  drizzle: () => cloud(-4) + drops('M9.5 17.4l-.9 2.4M14.5 17.4l-.9 2.4'),
  rain: () => cloud(-4) + drops('M8 17.2l-1.5 4M12.2 17.2l-1.5 4M16.4 17.2l-1.5 4'),
  snow: () => cloud(-4) + flake(8, 18) + flake(12, 20.6) + flake(16, 18),
  sleet: () => cloud(-4) + drops('M8.6 17.2l-1.3 3.6M16.4 17.2l-1.3 3.6') + flake(12.1, 19.4),
  storm: () => cloud(-4) + '<path class="wx-bolt" d="M12.8 13.4l-3.2 4.6h2.6l-1 4 3.8-5.2h-2.7z"/>',
};

// Fixed markup only: nothing from the network goes into it.
export function wxIcon(code, isDay = true) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="wx-icon" viewBox="0 0 24 24" aria-hidden="true">${(DRAW[CODES[code]?.[1]] || DRAW.cloud)(!!isDay)}</svg>`;
  return t.content.firstChild;
}

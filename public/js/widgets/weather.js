import { h } from '../dom.js';
import { getHome, setHome, findHome, searchPlaces, locate, placeLabel } from '../place.js';
import { condition, isSnow, wxIcon } from '../wxicons.js';

// Detailed local weather through /api/weather (Open-Meteo, plus US National Weather
// Service alerts). The card shows more the bigger it is; clicking opens everything.
// state = { place, home, key, at, data }
//   place: this widget's own location, or null to follow the board's home location
//   home:  true when this widget is the one that sets the home location

const FRESH_MS = 10 * 60_000;
const keyOf = (p) => `${p.lat},${p.lon}`;
const placeOf = (widget) => widget.state.place || getHome();

// ---------- units and formatting (the API is metric) ----------

function imperial(widget) {
  const u = widget.settings.units;
  if (u !== 'auto') return u === 'us';
  const region = (navigator.language || '').split('-')[1];
  return region ? ['US', 'LR', 'MM'].includes(region.toUpperCase()) : placeOf(widget)?.country === 'US';
}
function units(us) {
  const round = (n, d = 0) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString([], { maximumFractionDigits: d });
  const none = (fn) => (v) => (v == null ? '–' : fn(v));
  return {
    deg: none((c) => `${Math.round(us ? c * 1.8 + 32 : c)}°`.replace('-0°', '0°')),
    diff: (c) => Math.round(us ? c * 1.8 : c),
    speed: none((k) => (us ? `${round(k * 0.6214)} mph` : `${round(k)} km/h`)),
    rain: none((mm) => (us ? `${round(mm / 25.4, 2)} in` : `${round(mm, 1)} mm`)),
    far: none((m) => (us ? `${round(Math.min(m / 1609, 10), m < 4800 ? 1 : 0)}${m >= 16090 ? '+' : ''} mi` : `${round(Math.min(m / 1000, 16), m < 5000 ? 1 : 0)}${m >= 16000 ? '+' : ''} km`)),
    press: none((hpa) => (us ? `${(hpa * 0.02953).toFixed(2)} inHg` : `${round(hpa)} hPa`)),
  };
}
// Times come as the place's own wall-clock time without an offset, so reading them as
// local time and printing them as local time shows the right hour everywhere.
const hourOf = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric' });
const timeOf = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '–');
const dayOf = (t, i) => (i === 0 ? 'Today' : new Date(`${t}T12:00`).toLocaleDateString([], { weekday: 'short' }));
const compass = (d) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16];
const uvWord = (v) => (v < 3 ? 'low' : v < 6 ? 'moderate' : v < 8 ? 'high' : v < 11 ? 'very high' : 'extreme');
const aqiWord = (v) => (v <= 50 ? 'good' : v <= 100 ? 'moderate' : v <= 150 ? 'poor for some' : v <= 200 ? 'unhealthy' : v <= 300 ? 'very unhealthy' : 'hazardous');

// One or two plain sentences: what's coming, and how tomorrow compares.
function outlook(d, u) {
  const out = [];
  const wetNow = d.now.precipitation > 0;
  const noun = (code) => (isSnow(code) ? 'Snow' : 'Rain');
  const change = d.soon.find((s) => (s.precipitation > 0) !== wetNow);
  const next = d.hours.slice(1, 25).find((x) => x.precipitation_probability >= 40 && x.precipitation > 0);
  if (wetNow) {
    out.push(change ? `${noun(d.now.weather_code)} easing around ${timeOf(change.time)}.` : `${noun(d.now.weather_code)} for the next few hours.`);
  } else if (change) {
    out.push(`${noun(next?.weather_code ?? d.hours[0]?.weather_code)} starting around ${timeOf(change.time)}.`);
  } else if (next) {
    const tomorrow = next.time.slice(0, 10) !== d.now.time.slice(0, 10);
    out.push(`${noun(next.weather_code)} likely around ${hourOf(next.time)}${tomorrow ? ' tomorrow' : ''} (${next.precipitation_probability}%).`);
  } else out.push('No rain or snow expected in the next 24 hours.');
  if (d.now.wind_gusts_10m >= 50) out.push(`Gusts up to ${u.speed(d.now.wind_gusts_10m)}.`);
  const [a, b] = d.days;
  if (a && b) {
    const by = u.diff(b.temperature_2m_max - a.temperature_2m_max);
    out.push(Math.abs(by) < 3 ? 'Tomorrow will feel much the same.' : `Tomorrow is ${Math.abs(by)}° ${by > 0 ? 'warmer' : 'cooler'}.`);
  }
  return out.join(' ');
}

// ---------- pieces ----------

const nowBlock = (d, u, place) => h('div', { class: 'wx-now' },
  wxIcon(d.now.weather_code, d.now.is_day),
  h('span', { class: 'wx-temp' }, u.deg(d.now.temperature_2m)),
  h('div', { class: 'wx-now-text' },
    h('span', { class: 'wx-place' }, placeLabel(place).split(',')[0]),
    h('span', { class: 'wx-cond' }, condition(d.now.weather_code)),
    h('span', { class: 'wx-sub' }, `Feels ${u.deg(d.now.apparent_temperature)} · H ${u.deg(d.days[0]?.temperature_2m_max)} L ${u.deg(d.days[0]?.temperature_2m_min)}`)));

const hourStrip = (d, u) => h('ol', { class: 'wx-hours' }, d.hours.slice(0, 24).map((x, i) => h('li', {},
  h('span', { class: 'wx-dim' }, i === 0 ? 'Now' : hourOf(x.time)),
  i === 0 ? wxIcon(d.now.weather_code, d.now.is_day) : wxIcon(x.weather_code, x.is_day),
  h('b', {}, u.deg((i === 0 ? d.now : x).temperature_2m)),
  h('span', { class: 'wx-pop' }, x.precipitation_probability >= 10 ? `${x.precipitation_probability}%` : ' '))));

function stats(d, u) {
  const n = d.now, t = d.days[0] || {};
  const uv = d.hours[0]?.uv_index ?? 0;
  const ahead = d.hours.slice(0, 12);
  const list = [
    ['Wind', `${u.speed(n.wind_speed_10m)} ${compass(n.wind_direction_10m)}`, `gusts ${u.speed(n.wind_gusts_10m)}`],
    ['Humidity', `${n.relative_humidity_2m}%`, `dew point ${u.deg(n.dew_point_2m)}`],
    [ahead.some((x) => isSnow(x.weather_code)) ? 'Snow, next 12 h' : 'Rain, next 12 h', `${Math.max(0, ...ahead.map((x) => x.precipitation_probability ?? 0))}%`, u.rain(ahead.reduce((sum, x) => sum + (x.precipitation || 0), 0))],
    ['UV index', `${Math.round(uv)} ${uvWord(uv)}`, `peak ${Math.round(t.uv_index_max ?? 0)} today`],
    ['Sunrise', timeOf(t.sunrise), `sunset ${timeOf(t.sunset)}`],
    d.aqi != null && ['Air quality', String(Math.round(d.aqi)), aqiWord(d.aqi)],
    ['Visibility', u.far(n.visibility), `cloud ${n.cloud_cover}%`],
    ['Pressure', u.press(n.pressure_msl), n.pressure_msl >= 1020 ? 'high' : n.pressure_msl <= 1005 ? 'low' : 'normal'],
  ].filter(Boolean);
  return h('dl', { class: 'wx-stats' }, list.map(([k, v, more]) => h('div', {}, h('dt', {}, k), h('dd', {}, h('b', {}, v), h('span', { class: 'wx-dim' }, more)))));
}

function dayList(d, u) {
  const lo = Math.min(...d.days.map((x) => x.temperature_2m_min));
  const span = Math.max(1, Math.max(...d.days.map((x) => x.temperature_2m_max)) - lo);
  return h('ol', { class: 'wx-days' }, d.days.map((x, i) => h('li', { title: condition(x.weather_code) },
    h('span', { class: 'wx-day' }, dayOf(x.time, i)),
    wxIcon(x.weather_code, true),
    h('span', { class: 'wx-pop' }, x.precipitation_probability_max >= 10 ? `${x.precipitation_probability_max}%` : ''),
    h('span', { class: 'wx-dim' }, u.deg(x.temperature_2m_min)),
    h('span', { class: 'wx-range', 'aria-hidden': 'true', style: `--a:${(x.temperature_2m_min - lo) / span};--b:${(x.temperature_2m_max - lo) / span}` }, h('i', {})),
    h('b', {}, u.deg(x.temperature_2m_max)))));
}

const until = (iso, timeZone) => new Date(iso).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone });
const active = (d) => d.alerts.filter((a) => !a.end || Date.parse(a.end) > Date.now());

// ---------- loading ----------

const requests = new Map(); // key -> promise
async function load(widget, api) {
  const place = placeOf(widget);
  const key = keyOf(place);
  if (widget.state.key === key && Date.now() - widget.state.at < FRESH_MS) return;
  // Several weather cards for one place share a request.
  if (!requests.has(key)) {
    requests.set(key, fetch(`/api/weather?lat=${place.lat}&lon=${place.lon}`)
      .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
      .finally(() => requests.delete(key)));
  }
  const data = await requests.get(key);
  if (keyOf(placeOf(widget)) !== key) return; // the location changed meanwhile
  api.setState({ data, key, at: Date.now() });
  // A location from the browser has no name yet; US ones come back with the nearest town.
  if (!place.name && data.place) {
    const named = { ...place, ...data.place, country: 'US' };
    if (widget.state.place) api.setState({ place: named });
    if (getHome() && keyOf(getHome()) === key) setHome(named);
  }
}
const ready = (widget) => {
  const place = placeOf(widget);
  return place && widget.state.data && widget.state.key === keyOf(place) ? widget.state.data : null;
};

function choose(widget, api, place) {
  const home = getHome();
  const setsHome = !home || home.approx || widget.state.home;
  api.setState({ place, home: setsHome });
  if (setsHome) setHome(place);
}

export default {
  type: 'weather',
  cache: ['data', 'key', 'at'],
  title: 'Weather',
  description: 'Local conditions, hour by hour and 8 days ahead, with rain timing, air quality and alerts.',
  defaultSize: 'large',
  defaults: { units: 'auto' },
  fields: [{ key: 'units', label: 'Units', type: 'select', options: [['auto', 'Automatic'], ['us', '°F, mph, inches'], ['metric', '°C, km/h, mm']] }],
  initialState: () => ({ place: null, home: false, key: '', at: 0, data: null }),

  render(body, widget, api) {
    let alive = true;
    let failed = false;

    const draw = () => {
      if (!alive) return;
      const place = placeOf(widget);
      const d = ready(widget);
      if (!place) {
        const msg = h('span', { class: 'open-empty' }, 'Where should the forecast be for?');
        body.replaceChildren(h('div', { class: 'wx-setup' }, msg,
          h('div', { class: 'wx-setup-actions' },
            h('button', {
              type: 'button', class: 'btn btn-small btn-primary',
              onclick: async () => {
                msg.textContent = 'Finding you…';
                try { choose(widget, api, await locate()); } catch (err) { msg.textContent = err.message; }
              },
            }, 'Use my location'),
            h('button', { type: 'button', class: 'btn btn-small', onclick: () => api.openPanel() }, 'Search'))));
        return;
      }
      if (!d) {
        body.replaceChildren(h('p', { class: 'muted' }, failed ? "Couldn't load the weather. It will try again shortly." : `Loading weather for ${placeLabel(place)}…`));
        return;
      }
      const u = units(imperial(widget));
      const alerts = active(d);
      body.replaceChildren(h('button', {
        type: 'button', class: 'card-open wx', 'data-hold-ok': '', onclick: () => api.openPanel(),
        'aria-label': `Weather in ${placeLabel(place)}: ${u.deg(d.now.temperature_2m)}, ${condition(d.now.weather_code)}${alerts.length ? `, alert: ${alerts[0].event}` : ''}. Open the full forecast`,
      },
      h('div', { class: 'wx-main' },
        nowBlock(d, u, place),
        alerts.length ? h('span', { class: 'wx-alert' }, `${alerts[0].event}${alerts.length > 1 ? ` +${alerts.length - 1}` : ''}`) : null,
        h('p', { class: 'wx-outlook' }, outlook(d, u)),
        hourStrip(d, u),
        stats(d, u)),
      dayList(d, u)));
    };

    const refresh = async () => {
      if (!alive) return;
      if (!placeOf(widget)) await findHome();
      if (!alive) return;
      draw();
      if (!placeOf(widget)) return;
      try { await load(widget, api); failed = false; } catch { failed = true; }
      draw();
    };
    const tick = () => { if (!document.hidden && placeOf(widget) && (failed || Date.now() - widget.state.at >= FRESH_MS)) refresh(); };
    refresh();
    const timer = setInterval(tick, 60_000);
    document.addEventListener('homechange', refresh);
    document.addEventListener('visibilitychange', tick);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('homechange', refresh);
      document.removeEventListener('visibilitychange', tick);
    };
  },

  panelTitle: () => 'Weather',

  panel(body, widget, api) {
    let alive = true;
    const msg = h('p', { class: 'muted wx-msg', role: 'status' });
    const input = h('input', { type: 'search', placeholder: 'Town or postcode, e.g. Portland, ME', 'aria-label': 'Search for a place', maxlength: 80, autocomplete: 'off' });
    const results = h('ul', { class: 'wx-results' });
    const view = h('div', { class: 'wx-full' });

    const pick = async (place) => {
      results.replaceChildren();
      input.value = '';
      msg.textContent = '';
      choose(widget, api, place);
      await show();
    };
    const form = h('form', { class: 'wx-search' }, input,
      h('button', { type: 'submit', class: 'btn' }, 'Search'),
      h('button', {
        type: 'button', class: 'btn',
        onclick: async () => {
          msg.textContent = 'Finding you…';
          try { await pick(await locate()); } catch (err) { if (alive) msg.textContent = err.message; }
        },
      }, 'Use my location'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      msg.textContent = 'Searching…';
      try {
        const places = await searchPlaces(q);
        msg.textContent = places.length ? '' : `Nothing found for “${q}”.`;
        results.replaceChildren(...places.map((p) => h('li', {}, h('button', { type: 'button', onclick: () => pick(p) }, h('b', {}, p.name), ' ', h('span', { class: 'muted' }, p.region)))));
      } catch (err) { msg.textContent = err.message; }
    });

    const draw = () => {
      const place = placeOf(widget);
      const d = ready(widget);
      if (!place || !d) return view.replaceChildren(place ? h('p', { class: 'muted' }, 'Loading…') : '');
      const u = units(imperial(widget));
      view.replaceChildren(
        h('h3', { class: 'wx-where' }, placeLabel(place), place.approx ? h('span', { class: 'muted' }, ' · approximate, search to set it exactly') : null),
        nowBlock(d, u, place),
        h('p', { class: 'wx-outlook' }, outlook(d, u)),
        ...active(d).map((a) => h('details', { class: 'wx-warning' },
          h('summary', {}, h('b', {}, a.event), a.end ? ` until ${until(a.end, d.timezone)}` : ''),
          h('p', {}, a.text), a.advice ? h('p', {}, a.advice) : null)),
        h('h4', {}, 'Next 24 hours'), hourStrip(d, u),
        h('h4', {}, 'Right now'), stats(d, u),
        h('h4', {}, 'Next 8 days'), dayList(d, u),
        h('p', { class: 'muted wx-credit' }, 'Forecast: ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener noreferrer' }, 'Open-Meteo.com'),
          ` · Alerts: US National Weather Service · Updated ${new Date(widget.state.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`));
    };
    const show = async () => {
      if (!alive) return;
      draw();
      if (!placeOf(widget)) return;
      try { await load(widget, api); } catch { if (alive && !ready(widget)) return view.replaceChildren(h('p', { class: 'muted' }, "Couldn't load the weather. Try again in a minute.")); }
      if (alive) draw();
    };
    body.append(form, msg, results, view);
    show();
    return () => { alive = false; };
  },
};

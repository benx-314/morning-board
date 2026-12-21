// GET /api/weather?lat=43.66&lon=-70.26
// Current conditions, 36 hours and 8 days from Open-Meteo, air quality, and official
// alerts from the US National Weather Service (US locations only). No API keys.
// Values are metric; the widget converts them. Cached for 10 minutes per place.
import { getJson, sendCached, sendUncached } from '../lib/http.js';

const CURRENT = 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,visibility';
const HOURLY = 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day,uv_index';
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max';
const SEVERITY = ['Extreme', 'Severe', 'Moderate', 'Minor'];

// The arrays-per-field shape Open-Meteo returns, turned into one object per hour / day.
const rows = (block) => (block?.time || []).map((time, i) =>
  Object.fromEntries(Object.keys(block).map((k) => [k, k === 'time' ? time : block[k][i]])));

// Rough box around the US and its territories, to skip pointless NWS requests elsewhere.
const maybeUS = (lat, lon) => (lat > 17 && lat < 72 && lon > -180 && lon < -64) || (lat > 13 && lat < 21 && lon > 144 && lon < 147);

async function nws(lat, lon) {
  if (!maybeUS(lat, lon)) return { alerts: [], place: null };
  const [alerts, point] = await Promise.allSettled([
    getJson(`https://api.weather.gov/alerts/active?point=${lat},${lon}`),
    getJson(`https://api.weather.gov/points/${lat},${lon}`),
  ]);
  const near = point.value?.properties?.relativeLocation?.properties;
  return {
    place: near?.city ? { name: near.city, region: near.state || '' } : null,
    alerts: (alerts.value?.features || [])
      .map(({ properties: p }) => ({
        event: p.event, severity: p.severity, start: p.onset || p.effective, end: p.ends || p.expires,
        area: p.areaDesc, text: p.description || '', advice: p.instruction || '',
      }))
      .sort((a, b) => (SEVERITY.indexOf(a.severity) + 1 || 9) - (SEVERITY.indexOf(b.severity) + 1 || 9))
      .slice(0, 5),
  };
}

export default async function handler(req, res) {
  const { lat: qLat, lon: qLon } = req.query || {};
  const lat = Math.round(parseFloat(qLat) * 100) / 100;
  const lon = Math.round(parseFloat(qLon) * 100) / 100;
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return sendUncached(res, 400, { error: 'A valid lat and lon are needed.' });

  const at = `latitude=${lat}&longitude=${lon}&timezone=auto`;
  const [fc, air, us] = await Promise.allSettled([
    getJson(`https://api.open-meteo.com/v1/forecast?${at}&current=${CURRENT}&hourly=${HOURLY}&daily=${DAILY}&minutely_15=precipitation&forecast_hours=36&forecast_days=8&forecast_minutely_15=12`),
    getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${at}&current=us_aqi`),
    nws(lat, lon),
  ]);
  if (fc.status === 'rejected' || !fc.value.current) return sendUncached(res, 502, { error: 'The weather service could not be reached.' });
  const f = fc.value;
  return sendCached(res, {
    timezone: f.timezone,
    now: f.current,
    soon: rows(f.minutely_15),
    hours: rows(f.hourly),
    days: rows(f.daily),
    aqi: air.value?.current?.us_aqi ?? null,
    alerts: us.value?.alerts || [],
    place: us.value?.place || null,
  }, 600, 600);
}

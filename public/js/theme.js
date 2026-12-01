// Picks the theme from the sun: light (white) between sunrise and sunset, dark (black)
// otherwise. Loaded as a blocking script in <head> so the first paint uses the right theme.
//
// Location: if a widget has saved coordinates in localStorage under
// "morningboard:coords" ({ lat, lon }), those are used. Otherwise the longitude is
// estimated from the time zone's standard offset and the latitude is a typical one for
// the hemisphere, which puts sunrise / sunset within roughly half an hour.
//
// For testing, ?theme=light or ?theme=dark in the URL forces one.
(function () {
  var root = document.documentElement;
  var RAD = Math.PI / 180;

  var SOUTHERN = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate)|^America\/(Argentina|Sao_Paulo|Santiago|Montevideo|Asuncion|Lima|La_Paz)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane)|^Indian\/(Mauritius|Reunion)/;

  function location() {
    try {
      var saved = JSON.parse(localStorage.getItem('morningboard:coords') || 'null');
      if (saved && isFinite(saved.lat) && isFinite(saved.lon)) return saved;
    } catch (e) { /* ignore */ }
    var year = new Date().getFullYear();
    // Standard (non-daylight-saving) offset is the larger of January and July.
    var std = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
    var zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* ignore */ }
    return { lat: SOUTHERN.test(zone) ? -34 : 40, lon: -std / 4 };
  }

  // NOAA approximation. Returns sunrise / sunset as Date objects for the local date of `now`,
  // or null for polar day / night.
  function sunTimes(now, lat, lon) {
    var start = new Date(now.getFullYear(), 0, 0);
    var day = Math.floor((now - start) / 86400000);
    var g = (2 * Math.PI / 365) * (day - 1);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
      - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
      - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
      - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var cosH = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl)) - Math.tan(lat * RAD) * Math.tan(decl);
    if (cosH > 1) return { polar: 'night' };
    if (cosH < -1) return { polar: 'day' };
    var ha = Math.acos(cosH) / RAD;
    var utcMidnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      rise: new Date(utcMidnight + (720 - 4 * (lon + ha) - eq) * 60000),
      set: new Date(utcMidnight + (720 - 4 * (lon - ha) - eq) * 60000),
    };
  }

  function pick() {
    try {
      var forced = new URLSearchParams(window.location.search).get('theme');
      if (forced === 'light' || forced === 'dark') return forced;
    } catch (e) { /* ignore */ }
    var now = new Date();
    var loc = location();
    var sun = sunTimes(now, loc.lat, loc.lon);
    if (sun.polar) return sun.polar === 'day' ? 'light' : 'dark';
    return now >= sun.rise && now < sun.set ? 'light' : 'dark';
  }

  function apply() {
    var theme = pick();
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000');
    document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  }

  // Widget glass style from board settings, applied before first paint.
  try {
    var prefs = JSON.parse(localStorage.getItem('morningboard:prefs') || '{}');
    root.dataset.glass = prefs && prefs.glass === 'liquid' ? 'liquid' : 'frosted';
  } catch (e) { root.dataset.glass = 'frosted'; }

  window.MorningTheme = { apply: apply, sunTimes: sunTimes, location: location };
  apply();
  setInterval(apply, 60 * 1000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) apply();
  });
})();

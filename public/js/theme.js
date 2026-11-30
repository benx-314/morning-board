// Picks the theme from the time of day: light (white) from 07:00 to 18:59, dark (black)
// otherwise. Loaded as a blocking script in <head> so the first paint uses the right theme.
// For testing, ?theme=light or ?theme=dark in the URL forces one.
(function () {
  var root = document.documentElement;
  var LIGHT_FROM = 7;
  var DARK_FROM = 19;

  function pick() {
    try {
      var forced = new URLSearchParams(location.search).get('theme');
      if (forced === 'light' || forced === 'dark') return forced;
    } catch (e) { /* ignore */ }
    var h = new Date().getHours();
    return h >= LIGHT_FROM && h < DARK_FROM ? 'light' : 'dark';
  }

  function apply() {
    var theme = pick();
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000');
    document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  }

  apply();
  setInterval(apply, 60 * 1000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) apply();
  });
})();

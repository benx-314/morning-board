// The board's look: themes, fonts and every appearance choice in Board settings.
// Loaded as a blocking script before theme.js, so the first paint already has it.
//
// localStorage["morningboard:prefs"] = {
//   theme: 'space',                // which theme
//   glass: 'frosted' | 'liquid' | 'solid',  // missing = the theme's own
//   saved: { my_ab12: { name, base: 'space', …every setting, dark: […], light: […] } },
//                                  // "Customized themes": the visitor's own, same shape as THEMES
//   custom: { space: { font, radius, …, colors: { dark: { accent }, light: {} } } }
// }
// Changes are kept per theme, so switching themes never loses them.
//
// Day and night: data-page on <html> is the time of day (theme.js), data-theme is which of
// the theme's two colour lists is in use. For an untouched preset they are the same. A
// saved theme, or a preset with changed colours, has a `tone` ('dark' | 'light'): that list
// is used day and night, and only the page colour follows data-page.
(function () {
  var root = document.documentElement;
  var KEY = 'morningboard:prefs';
  var SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  // id: [label, CSS fallback, Google Fonts request ('' = already on the device)]
  var FONTS = {
    system: ['System', SYSTEM, ''],
    inter: ['Inter', 'sans-serif', 'Inter:wght@300;400;500;600;700'],
    grotesk: ['Space Grotesk', 'sans-serif', 'Space Grotesk:wght@300;400;500;600;700'],
    outfit: ['Outfit', 'sans-serif', 'Outfit:wght@300;400;500;600;700'],
    nunito: ['Nunito', 'sans-serif', 'Nunito:wght@300;400;500;600;700'],
    quicksand: ['Quicksand', 'sans-serif', 'Quicksand:wght@300;400;500;600;700'],
    rubik: ['Rubik', 'sans-serif', 'Rubik:wght@300;400;500;600;700'],
    josefin: ['Josefin Sans', 'sans-serif', 'Josefin Sans:wght@300;400;500;600;700'],
    baloo: ['Baloo 2', 'sans-serif', 'Baloo 2:wght@400;500;600;700'],
    rajdhani: ['Rajdhani', 'sans-serif', 'Rajdhani:wght@300;400;500;600;700'],
    orbitron: ['Orbitron', 'sans-serif', 'Orbitron:wght@400;500;600;700'],
    lora: ['Lora', 'serif', 'Lora:wght@400;500;600;700'],
    bitter: ['Bitter', 'serif', 'Bitter:wght@300;400;500;600;700'],
    fraunces: ['Fraunces', 'serif', 'Fraunces:wght@300;400;500;600;700'],
    playfair: ['Playfair Display', 'serif', 'Playfair Display:wght@400;500;600;700'],
    cinzel: ['Cinzel', 'serif', 'Cinzel:wght@400;500;600;700'],
    slab: ['Alfa Slab One', 'serif', 'Alfa Slab One'],
    caveat: ['Caveat', 'cursive', 'Caveat:wght@400;500;600;700'],
    mono: ['JetBrains Mono', 'monospace', 'JetBrains Mono:wght@300;400;500;600;700'],
    pixel: ['VT323', 'monospace', 'VT323'],
  };

  // Colours, in order: page, card, text, accent, highlight, done, glow 1, glow 2.
  var COLORS = ['bg', 'card', 'text', 'accent', 'second', 'ok', 'hazeA', 'hazeB'];
  var BASE = {
    mode: 'auto', glass: 'frosted', font: 'system', title: 'system', scene: 'none', sceneAmount: 100, dust: 100, motion: true,
    size: 100, radius: 16, gap: 16, pad: 16, row: 190, marginX: 80, marginY: 24, opacity: 52, blur: 18, border: 1,
    caps: 'upper', titleAlign: 'left', titles: true, spacing: 6, weight: 300,
  };
  var THEMES = {
    classic: { name: 'Classic', about: 'Blue and orange dust, day and night',
      dark: ['#000000', '#0c0e14', '#eef0f5', '#5b9bff', '#ff7a1a', '#7fc95a', '#3d7bff', '#ff7a1a'],
      light: ['#ffffff', '#ffffff', '#11141a', '#2563eb', '#c2500a', '#3f9a2a', '#3d7bff', '#ff7a1a'] },
    space: { name: 'Space', about: 'Stars, nebulas and shooting stars', mode: 'dark', font: 'grotesk', title: 'orbitron', scene: 'stars', dust: 70, radius: 20, gap: 18, opacity: 46, spacing: 14, weight: 400,
      dark: ['#05040f', '#120f2b', '#ecebff', '#9d8bff', '#54d6ff', '#6fe3b0', '#5a2fd6', '#c03fa8'],
      light: ['#eeedfb', '#ffffff', '#1b1740', '#5a3fd6', '#0b6f95', '#1f8a5b', '#a593ff', '#f5a3dc'] },
    forest: { name: 'Forest', about: 'Mossy greens, drifting leaves', mode: 'auto', font: 'nunito', title: 'lora', scene: 'leaves', dust: 60, radius: 22, gap: 20, pad: 18, row: 196, caps: 'normal', spacing: 0, weight: 400,
      dark: ['#07120b', '#12221a', '#edf4ea', '#8fd18a', '#e0b45c', '#8fd18a', '#1f7a45', '#6b7a1f'],
      light: ['#f1f5ea', '#ffffff', '#1d2b1f', '#2f7440', '#8a5a12', '#3a8a46', '#8fcf8a', '#e3cf7a'] },
    wild: { name: 'Wild', about: 'Savanna heat with a big-cat print', mode: 'light', font: 'bitter', title: 'slab', scene: 'spots', dust: 55, radius: 10, gap: 14, opacity: 68, border: 2, caps: 'normal', spacing: 1, weight: 400,
      dark: ['#1a0f07', '#2b1a0e', '#fdf0dd', '#f2a03d', '#ff7147', '#b5cc5a', '#b8560f', '#7a2f12'],
      light: ['#f7e6c4', '#fff8ea', '#33200f', '#a8480c', '#96350f', '#5c7a14', '#f0a040', '#d9682a'] },
    ocean: { name: 'Ocean', about: 'Deep teal water and rising bubbles', mode: 'auto', font: 'quicksand', title: 'quicksand', scene: 'bubbles', dust: 80, radius: 30, gap: 18, pad: 20, caps: 'normal', spacing: 0, weight: 500,
      dark: ['#01131c', '#06293a', '#e6f8fb', '#4fd6e0', '#ffb385', '#6fe0b0', '#0587a8', '#0a3fae'],
      light: ['#e8f7fa', '#ffffff', '#0b2f3d', '#08718a', '#a8481c', '#138060', '#5fd0e0', '#7fa8ff'] },
    summit: { name: 'Summit', about: 'Trail-map contours and granite', mode: 'light', font: 'rubik', title: 'rubik', scene: 'contours', dust: 35, radius: 8, gap: 12, opacity: 72, spacing: 10, weight: 500,
      dark: ['#101416', '#1b2225', '#eef1ee', '#ff9553', '#8fc3b0', '#9ac96a', '#4a6a72', '#8a5a3a'],
      light: ['#eceee6', '#ffffff', '#20282a', '#b04a12', '#2f6f5c', '#4f7f22', '#a9c3b8', '#e6b48c'] },
    aurora: { name: 'Aurora', about: 'Northern lights over the snow line', mode: 'dark', font: 'outfit', title: 'outfit', scene: 'aurora', dust: 30, radius: 26, gap: 20, opacity: 38, blur: 26, caps: 'normal', spacing: 1, weight: 300,
      dark: ['#030a14', '#0b1a28', '#e9fbf6', '#5ff0b8', '#c79bff', '#5ff0b8', '#12c98a', '#7a3fe0'],
      light: ['#eef8f7', '#ffffff', '#10302f', '#0a7a5c', '#7540c0', '#0a7a5c', '#7fe6c4', '#c9a8ff'] },
    winter: { name: 'Winter', about: 'Falling snow and pale blue light', mode: 'auto', font: 'nunito', title: 'josefin', scene: 'snow', dust: 45, radius: 24, gap: 18, spacing: 8, weight: 300,
      dark: ['#0a1220', '#16233a', '#f0f6ff', '#a4d0ff', '#ff9a9a', '#93dcb0', '#3a6fb8', '#7f9fd0'],
      light: ['#dfeaf6', '#ffffff', '#16283f', '#2766a8', '#b03a4a', '#2c7d4f', '#8fbdf0', '#b9c8ee'] },
    rain: { name: 'Rainy day', about: 'Grey skies, soft type, cosy window', mode: 'dark', font: 'lora', title: 'caveat', scene: 'rain', dust: 50, radius: 14, gap: 16, pad: 18, caps: 'normal', spacing: 0, weight: 500,
      dark: ['#12161b', '#1e252d', '#e8edf1', '#8fbad6', '#e8b27a', '#92c4a0', '#3f5a70', '#5a5a78'],
      light: ['#dde3e8', '#f8fafb', '#232d36', '#2f6485', '#8f5316', '#3a7650', '#93adc0', '#b4b0c8'] },
    neon: { name: 'Neon', about: 'Synthwave grid, glowing edges', mode: 'dark', font: 'rajdhani', title: 'orbitron', scene: 'grid', dust: 45, radius: 4, gap: 16, size: 108, opacity: 58, border: 1.5, spacing: 16, weight: 500,
      dark: ['#0a0216', '#170a2c', '#fbeaff', '#ff4fd8', '#33e6ff', '#7dff9b', '#ff2fb0', '#2f5fff'],
      light: ['#fdeefb', '#ffffff', '#2d0f3f', '#b3128f', '#07708a', '#1a7f3c', '#ff9fe6', '#9fd4ff'] },
    terminal: { name: 'Terminal', about: 'Green on black, monospaced and tight', mode: 'dark', glass: 'solid', font: 'mono', title: 'mono', scene: 'none', dust: 0, radius: 0, gap: 8, pad: 14, size: 95, opacity: 96, blur: 0, caps: 'lower', spacing: 0, weight: 400,
      dark: ['#020603', '#040c06', '#b8f5c0', '#4dff7c', '#ffc94d', '#4dff7c', '#0b6b28', '#0b6b28'],
      light: ['#eef4ea', '#fbfdf9', '#12301a', '#14702f', '#825600', '#14702f', '#b5dcb8', '#b5dcb8'] },
    arcade: { name: 'Arcade', about: 'Chunky pixels and drifting blocks', mode: 'dark', glass: 'solid', font: 'pixel', title: 'pixel', scene: 'pixels', dust: 0, radius: 0, gap: 18, size: 122, opacity: 94, blur: 0, border: 3, spacing: 4, weight: 400,
      dark: ['#14122b', '#211d45', '#fff6d6', '#ffd23f', '#ff5d8f', '#5fe07a', '#3fa7ff', '#ff5d8f'],
      light: ['#bfe3ff', '#fffbe8', '#2a2350', '#a3301c', '#7a3fb0', '#1d7a35', '#ffd23f', '#ff8fb0'] },
    paper: { name: 'Paper', about: 'A quiet printed page', mode: 'light', glass: 'solid', font: 'fraunces', title: 'playfair', scene: 'none', dust: 0, radius: 2, gap: 22, pad: 20, row: 198, opacity: 100, blur: 0, caps: 'normal', titleAlign: 'center', spacing: 0, weight: 400,
      dark: ['#1b1813', '#242019', '#f2eadb', '#e2a878', '#d98a6a', '#a8bf7a', '#4a3a28', '#4a3a28'],
      light: ['#f4eee1', '#fffdf6', '#2a241b', '#8f3a1e', '#8f3a1e', '#56702a', '#e8dcc0', '#e8dcc0'] },
    candy: { name: 'Candy', about: 'Round, bouncy pastels', mode: 'light', font: 'baloo', title: 'baloo', scene: 'bubbles', dust: 100, radius: 36, gap: 20, pad: 22, opacity: 66, border: 2, caps: 'normal', spacing: 0, weight: 600,
      dark: ['#241226', '#3a1f3d', '#fff0f8', '#ff9ad0', '#ffd27a', '#8fe8b8', '#d0459a', '#5a5ae0'],
      light: ['#fff0f7', '#ffffff', '#43203c', '#b8246f', '#8a4fc0', '#1d8055', '#ff9fd0', '#9fc4ff'] },
    minimal: { name: 'Minimal', about: 'Black, white and nothing else', mode: 'auto', glass: 'solid', font: 'inter', title: 'inter', scene: 'none', dust: 0, radius: 6, gap: 10, opacity: 100, blur: 0, caps: 'normal', spacing: 0, weight: 300,
      dark: ['#000000', '#0d0d0d', '#fafafa', '#fafafa', '#c8c8c8', '#fafafa', '#222222', '#222222'],
      light: ['#ffffff', '#ffffff', '#0a0a0a', '#0a0a0a', '#4a4a4a', '#0a0a0a', '#dddddd', '#dddddd'] },
  };
  var SCENES = { none: 'None', stars: 'Stars', leaves: 'Leaves', fireflies: 'Fireflies', bubbles: 'Bubbles', snow: 'Snow', rain: 'Rain', aurora: 'Aurora', contours: 'Map contours', spots: 'Animal print', grid: 'Neon grid', pixels: 'Pixels' };

  // Big numbers are sized for average-width digits; these fonts are wider or narrower.
  var FACE = { orbitron: 0.68, slab: 0.8, cinzel: 0.86, mono: 0.84, playfair: 0.92, grotesk: 0.92, rajdhani: 1.12, pixel: 1.2, caveat: 1.15, baloo: 0.95 };

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function load() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* storage blocked */ }
    if (!p.theme && p.glass === 'frosted') delete p.glass; // older saves stored the default
    return clean(p);
  }
  // Also used on what comes from the account, so a damaged save can't break the page.
  function clean(p) {
    var id, t, c, ok = {};
    var colorsOk = function (l) { return Array.isArray(l) && l.length === COLORS.length && l.every(function (x) { return /^#[0-9a-f]{6}$/i.test(x); }); };
    for (id in p.saved || {}) {
      t = p.saved[id];
      if (/^my_\w+$/.test(id) && t && typeof t === 'object' && colorsOk(t.dark) && colorsOk(t.light)) {
        if (!has(THEMES, t.base)) t.base = 'classic';
        if (!isMode(t.tone)) t.tone = madeIn(t);
        ok[id] = t;
      }
    }
    p.saved = ok;
    if (!has(THEMES, p.theme) && !has(ok, p.theme)) p.theme = 'classic';
    if (!p.custom || typeof p.custom !== 'object') p.custom = {};
    for (id in p.custom) {
      c = p.custom[id];
      // "Board width" became a side margin.
      if (c && isFinite(c.width)) { c.marginX = c.width >= 2400 ? 0 : Math.max(0, Math.min(400, Math.round((window.innerWidth - c.width) / 2))); delete c.width; }
      if (c && c.colors && !isMode(c.tone)) {
        var d = ownCount(c, 'dark'), l = ownCount(c, 'light');
        if (d || l) c.tone = l > d ? 'light' : 'dark';
      }
    }
    return p;
  }
  function isMode(m) { return m === 'dark' || m === 'light'; }
  function ownCount(c, mode) { return Object.keys((c.colors || {})[mode] || {}).filter(function (k) { return k !== 'bg'; }).length; }
  // Older saved themes didn't note which list was on screen: it's the one that was changed.
  function madeIn(t) {
    var changes = function (m) { return t[m].filter(function (x, i) { return x.toLowerCase() !== THEMES[t.base][m][i].toLowerCase(); }).length; };
    var d = changes('dark'), l = changes('light');
    return l !== d ? (l > d ? 'light' : 'dark') : isMode(t.mode) ? t.mode : 'dark';
  }
  var prefs = load();
  function theme(id) { return has(prefs.saved, id) ? prefs.saved[id] : THEMES[id]; }
  function isSaved() { return has(prefs.saved, prefs.theme); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* applies for this visit */ }
  }
  var mine = function () { return prefs.custom[prefs.theme] || {}; };

  // The theme with the visitor's changes on top.
  function current() {
    var out = {}, k, c = mine(), t = theme(prefs.theme);
    for (k in BASE) out[k] = has(c, k) ? c[k] : has(t, k) ? t[k] : BASE[k];
    if (prefs.glass && !isSaved()) out.glass = prefs.glass;
    out.id = prefs.theme;
    return out;
  }
  function page() { return root.dataset.page === 'light' ? 'light' : 'dark'; }
  // The list the colours come from: fixed once they are the visitor's own.
  function tone() { return (isSaved() ? prefs.saved[prefs.theme].tone : mine().tone) || page(); }
  // What sits straight on the page: its colour, and text that reads on it.
  function pageColors() {
    var c = listed(page());
    return { bg: c.bg, text: contrast(c.text, c.bg) >= 4.5 ? c.text : ink(c.bg) };
  }
  function colors() { return listed(tone()); }
  function listed(mode) {
    var out = {}, own = (mine().colors || {})[mode] || {};
    COLORS.forEach(function (k, i) { out[k] = own[k] || theme(prefs.theme)[mode][i]; });
    return out;
  }

  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16); }); }
  function light(hex) {
    var v = rgb(hex).map(function (n) {
      var x = n / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(a, b) { var x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // a over b, a being pct% opaque
  function blend(a, pct, b) {
    var y = rgb(b);
    return '#' + rgb(a).map(function (v, i) { return Math.round(v * pct / 100 + y[i] * (1 - pct / 100)).toString(16).padStart(2, '0'); }).join('');
  }
  // Black or white, whichever reads better on the colour.
  function ink(hex) { return light(hex) > 0.18 ? '#04060a' : '#ffffff'; }
  // Night colours on a day page (or the reverse): see-through widgets would turn grey, so
  // they become just solid enough for the quieter text to stay readable.
  function solidity(c, pageBg, from) {
    var quiet = blend(c.text, 68, c.bg), goal = Math.min(4.5, contrast(quiet, c.card) * 0.85);
    for (var o = from; o < 100; o += 2) if (contrast(quiet, blend(c.card, o, pageBg)) >= goal) return o;
    return 100;
  }
  var mix = function (a, pct, b) { return 'color-mix(in srgb, ' + a + ' ' + pct + '%, ' + b + ')'; };

  var asked = {};
  function loadFonts(ids) {
    ids.forEach(function (id) {
      if (!has(FONTS, id) || !FONTS[id][2] || asked[id]) return;
      asked[id] = true;
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(FONTS[id][2]).replace(/%20/g, '+').replace(/%3A/g, ':').replace(/%40/g, '@') + '&display=swap';
      document.head.append(link);
    });
  }
  function stack(id) {
    var f = has(FONTS, id) ? FONTS[id] : FONTS.system;
    return f[2] ? '"' + f[0] + '", ' + f[1] : f[1];
  }

  function apply() {
    var mode = tone(), under = pageColors(), crossed = mode !== page();
    root.dataset.theme = mode;
    root.toggleAttribute('data-crossed', crossed);
    var s = current(), c = listed(mode), dark = mode === 'dark', own = mine();
    var ownColors = (own.colors || {})[mode] || {};
    root.dataset.look = isSaved() ? prefs.saved[s.id].base : s.id; // the CSS touches of the theme it came from
    root.dataset.glass = s.glass;
    root.dataset.motion = s.motion ? 'on' : 'off';
    root.dataset.titles = s.titles ? 'on' : 'off';
    // Liquid glass looks best rounder; sharp-cornered themes and own choices are kept.
    var radius = s.glass === 'liquid' && !has(own, 'radius') && s.radius >= 12 ? Math.max(24, s.radius) : s.radius;
    var glassTint = has(own, 'opacity') || ownColors.card;
    var opacity = crossed ? solidity(c, under.bg, s.opacity) : s.opacity;
    var vars = {
      '--page': under.bg, '--page-text': under.text, '--page-muted': mix(under.text, 68, under.bg), '--dialog-tint': crossed ? '88%' : '',
      '--bg': c.bg, '--text': c.text, '--muted': mix(c.text, 68, c.bg), '--accent': c.accent, '--accent-ink': ink(c.accent),
      '--orange': c.second, '--blue': c.accent, '--ok': c.ok, '--haze-a': c.hazeA, '--haze-b': c.hazeB,
      '--surface': mix(c.card, s.glass === 'solid' ? Math.max(opacity, 90) : opacity, 'transparent'),
      '--surface-2': mix(mix(c.card, dark ? 88 : 97, c.text), 70, 'transparent'),
      '--menu': mix(c.card, 97, 'transparent'),
      '--field': dark ? mix(c.bg, 40, 'transparent') : mix(c.card, 75, 'transparent'),
      '--border': mix(c.text, 12, 'transparent'),
      '--lg-tint': crossed ? mix(c.card, opacity, 'transparent') : glassTint ? mix(c.card, Math.round(s.opacity * 0.6), 'transparent') : '',
      '--font': stack(s.font), '--font-title': stack(s.title), '--num-weight': s.weight, '--face': FACE[s.title] || 1,
      '--scale': s.size / 100, '--radius': radius + 'px', '--gap': s.gap + 'px', '--pad': s.pad + 'px',
      '--row': Math.round(s.row * Math.max(1, s.size / 100)) + 'px', '--margin-x': s.marginX + 'px', '--margin-y': s.marginY + 'px',
      '--blur': s.blur ? 'blur(' + s.blur + 'px) saturate(150%)' : 'none', '--card-border': s.border + 'px',
      '--title-case': { upper: 'uppercase', lower: 'lowercase', normal: 'none' }[s.caps], '--title-spacing': s.spacing / 100 + 'em',
      '--title-align': s.titleAlign, '--dust': s.dust / 100,
    };
    for (var k in vars) { if (vars[k] === '') root.style.removeProperty(k); else root.style.setProperty(k, vars[k]); }
    loadFonts([s.font, s.title]);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', under.bg);
    document.dispatchEvent(new CustomEvent('lookchange'));
  }

  function changed() { save(); if (window.MorningTheme) window.MorningTheme.apply(); apply(); }

  // The current look as a theme of its own (for "Save theme").
  function snapshot(name) {
    var s = current(), out = { name: name || '', base: isSaved() ? prefs.saved[prefs.theme].base : prefs.theme }, k;
    for (k in BASE) out[k] = s[k];
    out.tone = tone(); // the colours on screen are the ones to keep
    ['dark', 'light'].forEach(function (m) { var c = listed(m); out[m] = COLORS.map(function (k) { return c[k]; }); });
    return out;
  }

  window.MorningLook = {
    saved: function () { return prefs.saved; },
    isSaved: isSaved,
    theme: theme,
    snapshot: snapshot,
    // Saves the current look under a name and switches to it. The theme it was made from
    // goes back to its own look, because the changes now live in the saved one.
    saveTheme: function (name, id) {
      var t = snapshot(name);
      id = id || 'my_' + Date.now().toString(36);
      delete prefs.custom[prefs.theme];
      delete prefs.custom[id];
      prefs.saved[id] = t;
      prefs.theme = id;
      changed();
      return id;
    },
    renameTheme: function (id, name) { if (has(prefs.saved, id)) { prefs.saved[id].name = name; changed(); } },
    removeTheme: function (id) {
      if (!has(prefs.saved, id)) return;
      if (prefs.theme === id) prefs.theme = prefs.saved[id].base;
      delete prefs.saved[id];
      delete prefs.custom[id];
      changed();
    },
    // The saved choices, for syncing. null while nothing was ever changed.
    dump: function () {
      var any = prefs.theme !== 'classic' || prefs.glass || Object.keys(prefs.saved).length || Object.keys(prefs.custom).length;
      return any ? JSON.parse(JSON.stringify(prefs)) : null;
    },
    restore: function (p) { prefs = clean(p && typeof p === 'object' ? p : {}); changed(); },
    THEMES: THEMES, FONTS: FONTS, SCENES: SCENES, BASE: BASE, COLORS: COLORS,
    current: current, colors: colors, pageColors: pageColors, tone: tone, page: page, apply: apply, stack: stack, face: function (id) { return FACE[id] || 1; }, loadFonts: loadFonts, ink: ink,
    mode: function () { return current().mode; },
    glass: function () { return (isSaved() ? mine().glass : prefs.glass) || ''; },
    setTheme: function (id) { if (theme(id)) { prefs.theme = id; changed(); } },
    setGlass: function (g) {
      if (isSaved()) return this.set('glass', g || undefined); // a saved theme includes its glass
      if (g) prefs.glass = g; else delete prefs.glass;
      changed();
    },
    // value undefined = back to the theme's own
    set: function (key, value) {
      var c = prefs.custom[prefs.theme] = mine();
      if (value === undefined) delete c[key]; else c[key] = value;
      changed();
    },
    // The page colour is per time of day; the others belong to the list in use.
    setColor: function (key, value) {
      var c = prefs.custom[prefs.theme] = mine(), mode = key === 'bg' ? page() : tone();
      c.colors = c.colors || {};
      c.colors[mode] = c.colors[mode] || {};
      if (value === undefined) delete c.colors[mode][key]; else c.colors[mode][key] = value;
      if (ownCount(c, mode)) c.tone = mode; else if (key !== 'bg') delete c.tone;
      changed();
    },
    isOwn: function (key) { return has(mine(), key); },
    isOwnColor: function (key) { return !!((mine().colors || {})[key === 'bg' ? page() : tone()] || {})[key]; },
    reset: function () { delete prefs.custom[prefs.theme]; if (!isSaved()) delete prefs.glass; changed(); },
  };
})();

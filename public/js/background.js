// Flowing two-colour dust on a canvas behind the board.
//
// - Particles follow a slowly changing curl-noise flow field, so they drift in
//   swirls without bunching up or spreading out.
// - They are born where a low-frequency "density" noise is high, which groups them
//   into clouds; a second noise field decides whether a cloud is blue or orange.
// - Moving the pointer pushes velocity into a coarse grid that slowly decays;
//   particles ease toward that velocity, so the dust stirs like water.
// - Each grain is drawn as a short streak along its velocity; a second, quarter-size
//   canvas draws the same grains as soft dots. A single CSS blur filter covers the
//   whole background, so only soft moving light is visible, never individual specks.
// - With prefers-reduced-motion the field is drawn once and left still.

const canvas = document.getElementById('dust');
const glowCanvas = document.getElementById('dust-glow');
const ctx = canvas?.getContext('2d');
const gctx = glowCanvas?.getContext('2d');

if (ctx && gctx) start();

function start() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- value noise (3D, smooth) ----------
  const perm = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (x, y, z) => perm[perm[perm[x & 255] + (y & 255)] + (z & 255)] / 255;

  function noise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const x0 = lerp(hash(xi, yi, zi), hash(xi + 1, yi, zi), u);
    const x1 = lerp(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u);
    const x2 = lerp(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u);
    const x3 = lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u);
    return lerp(lerp(x0, x1, v), lerp(x2, x3, v), w);
  }
  // Two octaves of potential for the flow field.
  const potential = (x, y, t) => noise(x, y, t) + 0.5 * noise(x * 2.1 + 17, y * 2.1 + 31, t * 1.6);

  // ---------- tuning ----------
  const CELL = 24;              // flow / stir grid cell size, CSS px
  const FLOW_SCALE = 1 / 260;   // size of the swirls
  const FLOW_SPEED = 0.45;      // drift speed, px per frame at 60fps
  const TIME_SPEED = 0.00004;   // how fast the field changes (per ms)
  const CLOUD_SCALE = 1 / 520;  // size of the clouds
  const COLOR_SCALE = 1 / 900;  // size of blue vs orange regions
  const STIR_RADIUS = 110;      // px around the pointer
  const STIR_STRENGTH = 0.18;
  const STIR_DECAY = 0.955;     // per frame
  const STIR_MAX = 9;
  const EASE = 0.06;            // how quickly particles follow the field (lower = more inertia)
  const STREAK = 5;             // streak length, in frames of motion
  const GLOW_SCALE = 0.25;      // glow canvas resolution

  // [grain dim, grain bright, glow] per colour, made from the look's two glow colours.
  const look = window.MorningLook;
  function palette() {
    const { hazeA, hazeB } = look.colors(theme);
    const toward = theme === 'dark' ? 255 : 0, by = theme === 'dark' ? 0.6 : 0.2;
    const [dim, bright, glow] = theme === 'dark' ? [0.6, 0.95, 0.3] : [0.47, 0.82, 0.23];
    return [hazeA, hazeB].map((hex) => {
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const strong = rgb.map((v) => Math.round(v + (toward - v) * by));
      return [`rgba(${rgb},${dim})`, `rgba(${strong},${bright})`, `rgba(${rgb},${glow})`];
    });
  }

  // ---------- state ----------
  let W = 0, H = 0, dpr = 1;
  let cols = 0, rows = 0;
  let flowX, flowY, stirX, stirY;
  let n = 0;
  let px, py, vx, vy, life, color, big;
  let t = Math.random() * 1000;
  let last = performance.now();
  let frame = 0;
  let running = false;
  let theme = document.documentElement.dataset.theme || 'dark';
  let pal = palette();

  function resize() {
    dpr = 1; // the whole background is blurred, so extra resolution would be wasted
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    glowCanvas.width = Math.ceil(W * GLOW_SCALE);
    glowCanvas.height = Math.ceil(H * GLOW_SCALE);
    gctx.setTransform(GLOW_SCALE, 0, 0, GLOW_SCALE, 0, 0);

    cols = Math.ceil(W / CELL) + 1;
    rows = Math.ceil(H / CELL) + 1;
    flowX = new Float32Array(cols * rows);
    flowY = new Float32Array(cols * rows);
    stirX = new Float32Array(cols * rows);
    stirY = new Float32Array(cols * rows);

    const target = Math.max(700, Math.min(5000, Math.round((W * H) / 420)));
    if (target !== n) {
      n = target;
      px = new Float32Array(n); py = new Float32Array(n);
      vx = new Float32Array(n); vy = new Float32Array(n);
      life = new Float32Array(n);
      color = new Uint8Array(n); big = new Uint8Array(n);
      for (let i = 0; i < n; i++) spawn(i, true);
    }
    updateFlow();
  }

  // Born inside clouds: rejection-sample against the density noise.
  function spawn(i, anyAge) {
    let x = 0, y = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = Math.random() * W;
      y = Math.random() * H;
      const d = noise(x * CLOUD_SCALE, y * CLOUD_SCALE, t * 0.4 + 40);
      const keep = Math.min(1, Math.max(0, (d - 0.38) / 0.3)) ** 2;
      if (Math.random() < keep * 0.95 + 0.03) break;
    }
    px[i] = x; py[i] = y;
    vx[i] = 0; vy[i] = 0;
    life[i] = (anyAge ? Math.random() : 1) * (400 + Math.random() * 700);
    color[i] = noise(x * COLOR_SCALE + 90, y * COLOR_SCALE, t * 0.2) < 0.5 ? 0 : 1;
    big[i] = Math.random() < 0.18 ? 1 : 0;
  }

  // Curl of the potential: divergence-free flow.
  function updateFlow() {
    const e = 0.35;
    for (let r = 0; r < rows; r++) {
      const y = r * CELL * FLOW_SCALE;
      for (let c = 0; c < cols; c++) {
        const x = c * CELL * FLOW_SCALE;
        const k = r * cols + c;
        const dpdy = (potential(x, y + e, t) - potential(x, y - e, t)) / (2 * e);
        const dpdx = (potential(x + e, y, t) - potential(x - e, y, t)) / (2 * e);
        flowX[k] = dpdy * FLOW_SPEED * 2.2;
        flowY[k] = -dpdx * FLOW_SPEED * 2.2;
      }
    }
  }

  function step(dt) {
    const f = Math.min(dt / 16.67, 3);
    t += dt * TIME_SPEED;
    if ((frame++ & 1) === 0) updateFlow();

    const decay = Math.pow(STIR_DECAY, f);
    for (let k = 0; k < stirX.length; k++) { stirX[k] *= decay; stirY[k] *= decay; }

    const ease = 1 - Math.pow(1 - EASE, f);
    for (let i = 0; i < n; i++) {
      const c = Math.min(cols - 1, Math.max(0, (px[i] / CELL) | 0));
      const r = Math.min(rows - 1, Math.max(0, (py[i] / CELL) | 0));
      const k = r * cols + c;
      vx[i] += (flowX[k] + stirX[k] - vx[i]) * ease;
      vy[i] += (flowY[k] + stirY[k] - vy[i]) * ease;
      px[i] += vx[i] * f;
      py[i] += vy[i] * f;
      life[i] -= f;
      if (life[i] <= 0 || px[i] < -20 || py[i] < -20 || px[i] > W + 20 || py[i] > H + 20) spawn(i, false);
    }
  }

  function draw() {
    const additive = theme === 'dark' ? 'lighter' : 'source-over';

    // Glow: soft dots on the small canvas; CSS scales it up and blurs it.
    gctx.clearRect(0, 0, W, H);
    gctx.globalCompositeOperation = additive;
    for (let col = 0; col < 2; col++) {
      gctx.fillStyle = pal[col][2];
      for (let i = 0; i < n; i++) {
        if (color[i] === col) gctx.fillRect(px[i] - 14, py[i] - 14, 28, 28);
      }
    }

    // Grains: short streaks along each grain's motion.
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = additive;
    ctx.lineCap = 'round';
    for (let col = 0; col < 2; col++) {
      for (let b = 0; b < 2; b++) {
        ctx.strokeStyle = pal[col][b];
        ctx.lineWidth = b ? 5 : 3;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (color[i] !== col || big[i] !== b) continue;
          ctx.moveTo(px[i] - vx[i] * STREAK, py[i] - vy[i] * STREAK);
          ctx.lineTo(px[i] + 0.4, py[i] + 0.4);
        }
        ctx.stroke();
      }
    }
  }

  function loop(now) {
    if (!running) return;
    const dt = now - last;
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function play() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  // Still image for reduced motion: let the dust settle into streaks, then stop.
  function still() {
    running = false;
    for (let i = 0; i < 90; i++) step(16.67);
    draw();
  }

  function mode() {
    const { dust, motion } = look.current();
    if (!dust) running = false;            // nothing to see: don't spend battery on it
    else if (reduceMotion.matches || !motion) still();
    else play();
  }

  // ---------- pointer stirring ----------
  let lastX = null, lastY = null;
  function stir(e) {
    if (reduceMotion.matches) return;
    const x = e.clientX, y = e.clientY;
    if (lastX === null) { lastX = x; lastY = y; return; }
    const dx = x - lastX, dy = y - lastY;
    lastX = x; lastY = y;
    if (Math.abs(dx) + Math.abs(dy) > 200) return; // jump, not a stroke
    const c0 = Math.max(0, Math.floor((x - STIR_RADIUS) / CELL));
    const c1 = Math.min(cols - 1, Math.ceil((x + STIR_RADIUS) / CELL));
    const r0 = Math.max(0, Math.floor((y - STIR_RADIUS) / CELL));
    const r1 = Math.min(rows - 1, Math.ceil((y + STIR_RADIUS) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const d = Math.hypot(c * CELL - x, r * CELL - y);
        if (d > STIR_RADIUS) continue;
        const w = (1 - d / STIR_RADIUS) ** 2 * STIR_STRENGTH;
        const k = r * cols + c;
        stirX[k] = Math.max(-STIR_MAX, Math.min(STIR_MAX, stirX[k] + dx * w));
        stirY[k] = Math.max(-STIR_MAX, Math.min(STIR_MAX, stirY[k] + dy * w));
      }
    }
  }
  window.addEventListener('pointermove', stir, { passive: true });
  window.addEventListener('pointerleave', () => { lastX = lastY = null; });
  window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') lastX = lastY = null; });

  // ---------- lifecycle ----------
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); mode(); }, 150);
  });
  document.addEventListener('themechange', (e) => {
    theme = e.detail;
    pal = palette();
    if (!running) draw();
  });
  let motionKey = '';
  document.addEventListener('lookchange', () => {
    theme = document.documentElement.dataset.theme || 'dark';
    pal = palette();
    const { dust, motion } = look.current();
    const key = `${!!dust}${motion}`;
    if (key !== motionKey) { motionKey = key; mode(); } else if (!running) draw();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) running = false;
    else mode();
  });
  reduceMotion.addEventListener?.('change', mode);

  resize();
  mode();
}

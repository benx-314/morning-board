// The drawn background behind the board (stars, leaves, snow, contours, …), picked by the
// theme or in Board settings. Sits above the blurred dust and below the widgets.
// Moving scenes run at about 30 fps, stop while the tab is hidden, and are drawn once and
// left still with prefers-reduced-motion or when background motion is off.
const canvas = document.getElementById('scene');
const ctx = canvas?.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;

let W = 0, H = 0, col = {}, dark = true, bits = [], scene = '', amount = 1, clock = 0, raf = 0, last = 0;

const fill = (perPixels, max, make) => Array.from({ length: Math.min(max, Math.round((W * H) / perPixels * amount)) }, make);
// Smooth noise from a few waves: enough for hills and curtains.
const wave = (x, y, t = 0) => Math.sin(x * 1.1 + t) * 0.5 + Math.sin(y * 1.3 - x * 0.6 + t * 0.7) * 0.5 + Math.sin((x + y) * 0.7 + 2) * 0.6 + Math.sin(x * 2.3 - y * 1.9 + 4) * 0.25;

// Each scene: still (drawn once) or moving; make() builds its parts, draw(dt) paints a frame.
const SCENES = {
  stars: {
    make: () => fill(2600, 900, () => ({ x: rand(0, W), y: rand(0, H), r: Math.random() ** 3 * 1.7 + 0.4, p: rand(0, TAU), s: rand(0.4, 1.6), c: Math.random() < 0.8 ? col.text : pick([col.accent, col.second]) })),
    draw(dt) {
      for (const b of bits) {
        ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(b.p + clock * b.s));
        ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
        b.x -= dt * b.r * 1.4;
        if (b.x < -2) b.x = W + 2;
      }
      const s = SCENES.stars;
      if (dt && !s.shot && Math.random() < dt / 9) s.shot = { x: rand(0.2, 1) * W, y: rand(0, 0.4) * H, a: 1 };
      if (s.shot) {
        const m = s.shot, g = ctx.createLinearGradient(m.x, m.y, m.x + 130, m.y - 60);
        g.addColorStop(0, rgba(col.text, 0.9 * m.a)); g.addColorStop(1, rgba(col.text, 0));
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + 130, m.y - 60); ctx.stroke();
        m.x -= dt * 700; m.y += dt * 320; m.a -= dt * 1.1;
        if (m.a <= 0) s.shot = null;
      }
    },
  },
  leaves: {
    make: () => fill(42000, 46, () => ({ x: rand(0, W), y: rand(0, H), r: rand(7, 17), a: rand(0, TAU), v: rand(12, 34), p: rand(0, TAU), c: pick([col.accent, col.second, col.hazeA, col.hazeB]) })),
    draw(dt) {
      for (const b of bits) {
        b.p += dt; b.y += dt * b.v; b.x += dt * Math.sin(b.p * 0.8) * 26; b.a += dt * 0.5 * Math.sin(b.p);
        if (b.y > H + 20) { b.y = -20; b.x = rand(0, W); }
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(b.p * 0.6)));
        ctx.globalAlpha = 0.5; ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.moveTo(-b.r, 0); ctx.quadraticCurveTo(0, -b.r * 0.85, b.r, 0); ctx.quadraticCurveTo(0, b.r * 0.85, -b.r, 0); ctx.fill();
        ctx.globalAlpha = 0.35; ctx.strokeStyle = col.bg; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-b.r * 1.2, 0); ctx.lineTo(b.r * 0.8, 0); ctx.stroke();
        ctx.restore();
      }
    },
  },
  fireflies: {
    make: () => fill(26000, 70, () => ({ x: rand(0, W), y: rand(0, H), p: rand(0, TAU), a: rand(0, TAU), r: rand(10, 24) })),
    draw(dt) {
      for (const b of bits) {
        b.p += dt * 1.2; b.a += dt * rand(-1.5, 1.5);
        b.x = (b.x + Math.cos(b.a) * dt * 16 + W) % W; b.y = (b.y + Math.sin(b.a) * dt * 16 + H) % H;
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r), glow = Math.max(0, Math.sin(b.p));
        g.addColorStop(0, rgba(col.second, 0.9)); g.addColorStop(0.2, rgba(col.second, 0.45)); g.addColorStop(1, rgba(col.second, 0));
        ctx.globalAlpha = 0.15 + 0.85 * glow; ctx.fillStyle = g; ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
    },
  },
  bubbles: {
    make: () => fill(24000, 70, () => ({ x: rand(0, W), y: rand(0, H), r: Math.random() ** 2 * 26 + 4, p: rand(0, TAU), c: pick([col.accent, col.hazeA, col.hazeB]) })),
    draw(dt) {
      for (const b of bits) {
        b.p += dt; b.y -= dt * (10 + 300 / (b.r + 8)); b.x += Math.sin(b.p) * dt * 12;
        if (b.y < -40) { b.y = H + 40; b.x = rand(0, W); }
        ctx.globalAlpha = 0.45; ctx.strokeStyle = b.c; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 0.12; ctx.fillStyle = b.c; ctx.fill();
        ctx.globalAlpha = 0.7; ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.7, 3.6, 4.5); ctx.stroke();
      }
    },
  },
  snow: {
    make: () => fill(5200, 420, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 3.8), p: rand(0, TAU) })),
    draw(dt) {
      ctx.fillStyle = '#fff';
      if (!dark) { ctx.shadowColor = rgba(col.accent, 0.45); ctx.shadowBlur = 4; }
      for (const b of bits) {
        b.p += dt; b.y += dt * (14 + b.r * 11); b.x += Math.sin(b.p) * dt * 14;
        if (b.y > H + 5) { b.y = -5; b.x = rand(0, W); }
        ctx.globalAlpha = 0.35 + b.r * 0.14;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      }
      ctx.shadowBlur = 0;
    },
  },
  rain: {
    make: () => fill(6500, 320, () => ({ x: rand(0, W * 1.1), y: rand(0, H), l: rand(12, 30), v: rand(520, 900) })),
    draw(dt) {
      ctx.strokeStyle = col.accent; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.34;
      ctx.beginPath();
      for (const b of bits) {
        b.y += dt * b.v; b.x -= dt * b.v * 0.12;
        if (b.y > H + 30) { b.y = -30; b.x = rand(0, W * 1.1); }
        ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.l * 0.12, b.y - b.l);
      }
      ctx.stroke();
    },
  },
  aurora: {
    soft: true, // drawn small and scaled up: it's all blur, and far cheaper
    make: () => [[col.hazeA, 0.16, 0], [col.hazeB, 0.26, 2.2], [col.accent, 0.08, 4.1]],
    draw() {
      const step = 10;
      for (const [c, top, seed] of bits) {
        for (let x = 0; x < W; x += step) {
          const u = (x / W) * 5;
          const y = H * (top + 0.1 * Math.sin(u + clock * 0.12 + seed) + 0.05 * Math.sin(u * 2.3 - clock * 0.17 + seed));
          const h = H * (0.32 + 0.1 * Math.sin(u * 1.7 + seed + clock * 0.1));
          const g = ctx.createLinearGradient(0, y, 0, y + h);
          g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.25, rgba(c, 0.5)); g.addColorStop(1, rgba(c, 0));
          ctx.globalAlpha = Math.min(1, amount) * (dark ? 0.85 : 0.6) * (0.45 + 0.4 * Math.sin(u * 3.1 + clock * 0.35 + seed) ** 2);
          ctx.fillStyle = g; ctx.fillRect(x, y, step, h);
        }
      }
    },
  },
  grid: {
    make: () => [0],
    draw() {
      const top = H * 0.52, n = 16;
      const g = ctx.createLinearGradient(0, top, 0, H);
      g.addColorStop(0, rgba(col.accent, 0.05)); g.addColorStop(1, rgba(col.accent, Math.min(1, 0.6 * amount)));
      ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const y = top + (H - top) * (((i + (clock * 0.35) % 1) / n) ** 2.4); ctx.moveTo(0, y); ctx.lineTo(W, y); }
      for (let i = -24; i <= 24; i++) { ctx.moveTo(W / 2 + i * W * 0.018, top); ctx.lineTo(W / 2 + i * W * 0.13, H); }
      ctx.stroke();
      const sun = ctx.createLinearGradient(0, top - H * 0.36, 0, top);
      sun.addColorStop(0, rgba(col.second, 0.42)); sun.addColorStop(1, rgba(col.accent, 0.5));
      ctx.fillStyle = sun;
      const R = Math.min(W, H) * 0.2;
      ctx.save(); ctx.beginPath();
      for (let y = 0, band = R * 0.5; y < R * 1.5; band *= 0.75, y += band + R * 0.05) ctx.rect(0, top - R * 1.5 + y, W, Math.max(2, band * 0.86));
      ctx.clip(); ctx.beginPath(); ctx.arc(W / 2, top - R * 0.5, R, 0, TAU); ctx.fill(); ctx.restore();
    },
  },
  pixels: {
    make: () => fill(20000, 90, () => ({ x: rand(0, W), y: rand(0, H), s: pick([6, 6, 12, 18]), v: rand(8, 26), c: pick([col.accent, col.second, col.hazeA, col.ok]) })),
    draw(dt) {
      for (const b of bits) {
        b.y -= dt * b.v;
        if (b.y < -20) { b.y = H + 20; b.x = rand(0, W); }
        ctx.globalAlpha = 0.42; ctx.fillStyle = b.c;
        ctx.fillRect(Math.round(b.x / 6) * 6, Math.round(b.y / 6) * 6, b.s, b.s);
      }
    },
  },
  contours: {
    still: true, make: () => [],
    draw() {
      // Marching squares over a smooth height field.
      const cell = 12, sx = 1 / 210, levels = Math.round(16 * amount) || 1;
      const nx = Math.ceil(W / cell) + 1, ny = Math.ceil(H / cell) + 1;
      const f = Array.from({ length: ny }, (_, j) => Float32Array.from({ length: nx }, (_, i) => wave(i * cell * sx, j * cell * sx, 1)));
      for (let k = 0; k < levels; k++) {
        const v = -1.6 + (3.2 * k) / levels, cut = (a, b) => (v - a) / (b - a);
        ctx.strokeStyle = k % 5 ? col.second : col.accent; ctx.globalAlpha = k % 5 ? 0.28 : 0.42; ctx.lineWidth = k % 5 ? 1 : 1.8;
        ctx.beginPath();
        for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
          const a = f[j][i], b = f[j][i + 1], c = f[j + 1][i + 1], d = f[j + 1][i], p = [];
          if ((a < v) !== (b < v)) p.push([i + cut(a, b), j]);
          if ((b < v) !== (c < v)) p.push([i + 1, j + cut(b, c)]);
          if ((d < v) !== (c < v)) p.push([i + cut(d, c), j + 1]);
          if ((a < v) !== (d < v)) p.push([i, j + cut(a, d)]);
          for (let q = 0; q + 1 < p.length; q += 2) { ctx.moveTo(p[q][0] * cell, p[q][1] * cell); ctx.lineTo(p[q + 1][0] * cell, p[q + 1][1] * cell); }
        }
        ctx.stroke();
      }
    },
  },
  spots: {
    still: true, make: () => [],
    draw() {
      // Rosettes: a soft centre with a broken, uneven ring, on a jittered grid.
      const size = 74 / Math.sqrt(Math.max(0.3, amount));
      for (let row = -1; row * size * 0.86 < H + size; row++) for (let i = -1; i * size < W + size; i++) {
        const x = (i + (row % 2 ? 0.5 : 0)) * size + rand(-9, 9), y = row * size * 0.86 + rand(-9, 9), r = size * rand(0.24, 0.34), tilt = rand(0, TAU);
        ctx.globalAlpha = 0.16; ctx.fillStyle = col.accent;
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 0.62, tilt, 0, TAU); ctx.fill();
        ctx.globalAlpha = dark ? 0.34 : 0.3; ctx.strokeStyle = dark ? col.hazeA : col.text; ctx.lineCap = 'round';
        for (let k = 0, at = rand(0, TAU), n = 3 + ((Math.random() * 2) | 0); k < n; k++) {
          ctx.lineWidth = rand(6, 11);
          ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, tilt, at, at + (TAU / n) * rand(0.45, 0.68)); ctx.stroke();
          at += TAU / n;
        }
      }
    },
  },
};

function paint(dt) {
  ctx.clearRect(0, 0, W, H);
  SCENES[scene]?.draw(dt);
  ctx.globalAlpha = 1;
}
function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - last < 30) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now; clock += dt;
  paint(dt);
}
function restart() {
  cancelAnimationFrame(raf); raf = 0;
  const look = window.MorningLook.current();
  scene = look.scene in SCENES ? look.scene : '';
  amount = look.sceneAmount / 100;
  dark = document.documentElement.dataset.page !== 'light';
  col = { ...window.MorningLook.colors(), ...window.MorningLook.pageColors() };
  canvas.hidden = !scene || !amount;
  if (canvas.hidden) return;
  const dpr = SCENES[scene].soft ? 0.4 : Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  SCENES.stars.shot = null;
  bits = SCENES[scene].make();
  paint(0);
  if (SCENES[scene].still || calm.matches || !look.motion || document.hidden) return;
  last = performance.now();
  raf = requestAnimationFrame(loop);
}

if (ctx && window.MorningLook) {
  let timer;
  let key = '';
  document.addEventListener('lookchange', () => {
    const { scene: s, sceneAmount, motion } = window.MorningLook.current();
    const theme = document.documentElement.dataset.page;
    const next = JSON.stringify([s, sceneAmount, motion, theme, window.MorningLook.colors(), window.MorningLook.pageColors()]);
    if (next !== key) { key = next; later(); } // other changes don't redraw it
  });
  const later = () => { clearTimeout(timer); timer = setTimeout(restart, 80); };
  restart();
  window.addEventListener('resize', later);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else later(); });
  calm.addEventListener?.('change', later);
}

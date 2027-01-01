// Particules d'ambiance + courbes de niveau animées.
import { prefs, themeOf, css } from './themes.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* Bruit de valeur déterministe. */
export function noise2(seed) {
  const hash = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
export const seedOf = (str) => { let n = 7; for (const c of str) n = (Math.imul(n, 31) + c.charCodeAt(0)) | 0; return n; };

/** Dessine un relief en courbes de niveau. Retourne une fonction d'arrêt. */
export function topo(canvas, seed, { live = false, step = 13, levels = 11, scale = 260 } = {}) {
  const n = noise2(seedOf(String(seed)));
  const ctx = canvas.getContext('2d');
  const mouse = { x: -999, y: -999, k: 0, on: 0 };
  let raf = 0, last = 0, t = 0;
  function draw() {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (!w || !hh) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    const cols = Math.ceil(w / step) + 1, rows = Math.ceil(hh / step) + 1;
    const f = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * step, y = j * step;
      let v = n(x / scale + t, y / scale) * 0.66 + n(x / scale * 2.3 + 40, y / scale * 2.3 - t) * 0.34;
      if (mouse.k > 0.01) v += mouse.k * 0.34 * Math.exp(-((x - mouse.x) ** 2 + (y - mouse.y) ** 2) / 26000);
      f[j * cols + i] = v;
    }
    const line = css('--accent2'), hot = css('--accent');
    for (let l = 0; l < levels; l++) {
      const q = 0.2 + (l / levels) * 0.78;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], d = f[(j + 1) * cols + i];
        const k = (a > q) | (b > q) << 1 | (c > q) << 2 | (d > q) << 3;
        if (!k || k === 15) continue;
        const x = i * step, y = j * step;
        const T = [x + step * (q - a) / (b - a), y], R = [x + step, y + step * (q - b) / (c - b)], B = [x + step * (q - d) / (c - d), y + step], L = [x, y + step * (q - a) / (d - a)];
        const seg = (p, r) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(r[0], r[1]); };
        if (k === 1 || k === 14) seg(L, T); else if (k === 2 || k === 13) seg(T, R); else if (k === 4 || k === 11) seg(R, B);
        else if (k === 8 || k === 7) seg(B, L); else if (k === 3 || k === 12) seg(L, R); else if (k === 6 || k === 9) seg(T, B);
        else { seg(L, T); seg(R, B); }
      }
      const top = l >= levels * 0.68;
      ctx.strokeStyle = top ? hot : line;
      ctx.globalAlpha = top ? 0.95 : 0.25 + 0.4 * (l / levels);
      ctx.lineWidth = l % 4 === 0 ? 1.8 : 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 45) return;
    last = now;
    t += 0.0011;
    mouse.k += (mouse.on - mouse.k) * 0.09;
    draw();
  }
  const move = (e) => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = e.clientY < r.bottom ? 1 : 0; };
  const ro = new ResizeObserver(draw);
  ro.observe(canvas);
  addEventListener('nv-theme', draw);
  const moving = live && !calm.matches;
  if (moving) { raf = requestAnimationFrame(loop); addEventListener('pointermove', move); }
  return () => { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('nv-theme', draw); removeEventListener('pointermove', move); };
}

const R = Math.random;
const KINDS = {
  bubbles: { n: 46, make: (w, h) => ({ x: R() * w, y: R() * h, r: 1 + R() * 4, v: 0.15 + R() * 0.45, p: R() * 6 }),
    step: (p, t) => { p.y -= p.v; p.x += Math.sin(t / 900 + p.p) * 0.25; }, draw: (c, p) => { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); p.r > 2.4 ? c.stroke() : c.fill(); } },
  embers: { n: 60, hot: 1, make: (w, h) => ({ x: R() * w, y: R() * h, r: 0.7 + R() * 1.9, v: 0.3 + R() * 1.1, p: R() * 6 }),
    step: (p, t) => { p.y -= p.v; p.x += Math.sin(t / 500 + p.p) * 0.6; }, draw: (c, p, t) => { c.globalAlpha *= 0.45 + 0.55 * Math.sin(t / 240 + p.p) ** 2; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } },
  rain: { n: 90, make: (w, h) => ({ x: R() * w * 1.2, y: R() * h, r: 8 + R() * 16, v: 7 + R() * 8, p: 0 }),
    step: (p) => { p.y += p.v; p.x -= p.v * 0.22; }, draw: (c, p) => { c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.r * 0.22, p.y - p.r); c.stroke(); } },
  dust: { n: 50, make: (w, h) => ({ x: R() * w, y: R() * h, r: 0.5 + R() * 1.6, v: 0.05 + R() * 0.15, p: R() * 6 }),
    step: (p, t) => { p.y += Math.sin(t / 1900 + p.p) * 0.18; p.x += p.v; }, draw: (c, p) => { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } },
  spores: { n: 44, make: (w, h) => ({ x: R() * w, y: R() * h, r: 1 + R() * 2.2, v: 0.1 + R() * 0.3, p: R() * 6 }),
    step: (p, t) => { p.y -= p.v * 0.6; p.x += Math.cos(t / 1200 + p.p) * 0.4; }, draw: (c, p) => { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.globalAlpha *= 0.3; c.beginPath(); c.arc(p.x, p.y, p.r * 2.6, 0, 7); c.fill(); } },
  snow: { n: 80, make: (w, h) => ({ x: R() * w, y: R() * h, r: 1 + R() * 2.4, v: 0.3 + R() * 0.8, p: R() * 6 }),
    step: (p, t) => { p.y += p.v; p.x += Math.sin(t / 1100 + p.p) * 0.4; }, draw: (c, p) => { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } },
  petals: { n: 30, hot: 1, make: (w, h) => ({ x: R() * w, y: R() * h, r: 3 + R() * 4, v: 0.35 + R() * 0.6, p: R() * 6 }),
    step: (p, t) => { p.y += p.v; p.x += Math.sin(t / 900 + p.p) * 0.9; }, draw: (c, p, t) => { c.beginPath(); c.ellipse(p.x, p.y, p.r, p.r * (0.25 + 0.3 * Math.abs(Math.sin(t / 700 + p.p))), t / 1500 + p.p, 0, 7); c.fill(); } },
};
export function startAmbient(canvas) {
  const ctx = canvas.getContext('2d');
  let ps = [], kind, col, raf = 0, last = 0, w, hh, dpr;
  const setup = () => {
    cancelAnimationFrame(raf);
    dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; hh = innerHeight;
    canvas.width = w * dpr; canvas.height = hh * dpr;
    kind = KINDS[themeOf().fx];
    col = css(kind.hot ? '--accent' : '--accent2');
    const n = calm.matches ? 0 : Math.round(kind.n * [0, 0.5, 1.7][prefs.fx]);
    ps = Array.from({ length: n }, () => kind.make(w, hh));
    if (n && !document.hidden) raf = requestAnimationFrame(loop);
  };
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    if (t - last < 30) return;
    last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    ctx.fillStyle = ctx.strokeStyle = col;
    for (const p of ps) {
      kind.step(p, t);
      if (p.y < -30) p.y = hh + 20; else if (p.y > hh + 30) p.y = -20;
      if (p.x < -30) p.x = w + 20; else if (p.x > w * 1.2 + 30) p.x = -20;
      ctx.globalAlpha = 0.42;
      kind.draw(ctx, p, t);
    }
  };
  addEventListener('resize', setup);
  addEventListener('nv-theme', setup);
  document.addEventListener('visibilitychange', setup);
  calm.addEventListener('change', setup);
  setup();
}

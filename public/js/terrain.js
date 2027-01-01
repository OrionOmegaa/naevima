// Transforme les coups de pinceau en côtes naturelles : masque, flou, bruit, puis tracé vectoriel.
import { noise2 } from './ambient.js';

export const CELL = 4;
export function tracePts(ctx, pts) {
  ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 2) return ctx.lineTo(pts[0] + 0.1, pts[1]);
  for (let i = 2; i < pts.length - 2; i += 2) ctx.quadraticCurveTo(pts[i], pts[i + 1], (pts[i] + pts[i + 2]) / 2, (pts[i + 1] + pts[i + 3]) / 2);
  ctx.lineTo(pts.at(-2), pts.at(-1));
}
function shape(ctx, a) {
  ctx.beginPath();
  if (a.shape === 'poly') {
    ctx.moveTo(a.pts[0], a.pts[1]);
    for (let i = 2; i < a.pts.length; i += 2) ctx.lineTo(a.pts[i], a.pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  } else { ctx.lineWidth = a.size; ctx.lineCap = ctx.lineJoin = 'round'; tracePts(ctx, a.pts); ctx.stroke(); }
}
function blur(f, W, H, r) {
  const t = new Float32Array(f.length), n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let sum = 0;
    for (let x = -r; x < W; x++) { if (x + r < W) sum += f[y * W + x + r]; if (x - r - 1 >= 0) sum -= f[y * W + x - r - 1]; if (x >= 0) t[y * W + x] = sum / n; }
  }
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y < H; y++) { if (y + r < H) sum += t[(y + r) * W + x]; if (y - r - 1 >= 0) sum -= t[(y - r - 1) * W + x]; if (y >= 0) f[y * W + x] = sum / n; }
  }
}
/** Lignes de niveau fermées (marching squares) sous forme de Path2D. */
export function contour(f, W, H, q) {
  const next = new Int32Array(W * H * 2).fill(-1);
  const px = new Float32Array(W * H * 2), py = new Float32Array(W * H * 2);
  const val = (x, y) => (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1 ? Math.min(f[y * W + x], q - 0.5) : f[y * W + x]);
  const hE = (x, y, a, b) => { const i = (y * W + x) * 2; px[i] = x + (q - a) / (b - a); py[i] = y; return i; };
  const vE = (x, y, a, b) => { const i = (y * W + x) * 2 + 1; px[i] = x; py[i] = y + (q - a) / (b - a); return i; };
  const starts = [];
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = val(x, y), b = val(x + 1, y), c = val(x + 1, y + 1), d = val(x, y + 1);
    const k = (a > q) | (b > q) << 1 | (c > q) << 2 | (d > q) << 3;
    if (!k || k === 15) continue;
    const T = () => hE(x, y, a, b), B = () => hE(x, y + 1, d, c), L = () => vE(x, y, a, d), R = () => vE(x + 1, y, b, c);
    const seg = (s, e) => { next[s] = e; starts.push(s); };
    switch (k) { // l'intérieur reste toujours du même côté
      case 1: seg(T(), L()); break; case 2: seg(R(), T()); break; case 3: seg(R(), L()); break;
      case 4: seg(B(), R()); break; case 5: seg(T(), L()); seg(B(), R()); break; case 6: seg(B(), T()); break; case 7: seg(B(), L()); break;
      case 8: seg(L(), B()); break; case 9: seg(T(), B()); break; case 10: seg(R(), T()); seg(L(), B()); break; case 11: seg(R(), B()); break;
      case 12: seg(L(), R()); break; case 13: seg(T(), R()); break; default: seg(L(), T());
    }
  }
  const path = new Path2D();
  for (const s0 of starts) {
    if (next[s0] < 0) continue;
    const loop = [];
    for (let i = s0; i >= 0 && next[i] >= 0;) { const n = next[i]; next[i] = -1; loop.push(px[i] * CELL, py[i] * CELL); i = n; }
    const n = loop.length;
    if (n < 6) continue;
    path.moveTo((loop[n - 2] + loop[0]) / 2, (loop[n - 1] + loop[1]) / 2);
    for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; path.quadraticCurveTo(loop[i], loop[i + 1], (loop[i] + loop[j]) / 2, (loop[i + 1] + loop[j + 1]) / 2); }
    path.closePath();
  }
  return path;
}
export class Terrain {
  constructor(w, h, seed) {
    this.W = Math.ceil(w / CELL) + 1; this.H = Math.ceil(h / CELL) + 1;
    this.c = new OffscreenCanvas(this.W, this.H);
    this.ctx = this.c.getContext('2d', { willReadFrequently: true });
    const n = noise2(seed), N = (this.noise = new Float32Array(this.W * this.H));
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) N[y * this.W + x] = n(x / 17, y / 17) * 0.5 + n(x / 6 + 90, y / 6) * 0.32 + n(x / 2.4, y / 2.4 + 50) * 0.18 - 0.5;
  }
  /** rough : 0 = bords nets (bâtiments), 1 = côtes très découpées. */
  build(areas, rough, rings) {
    const { ctx, W, H } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(1 / CELL, 0, 0, 1 / CELL, 0, 0);
    ctx.fillStyle = ctx.strokeStyle = '#000';
    for (const a of areas) { ctx.globalCompositeOperation = a.mode === 'sub' ? 'destination-out' : 'source-over'; shape(ctx, a); }
    ctx.globalCompositeOperation = 'source-over';
    const px = ctx.getImageData(0, 0, W, H).data, f = (this.f = new Float32Array(W * H));
    for (let i = 0; i < f.length; i++) f[i] = px[i * 4 + 3] / 255;
    if (rough > 0) {
      const r = Math.max(1, Math.round(rough * 5));
      blur(f, W, H, r); blur(f, W, H, r);
      const amp = 1.15 * Math.min(1, 0.35 + rough * 0.65);
      for (let i = 0; i < f.length; i++) if (f[i] > 0.01 && f[i] < 0.99) f[i] += this.noise[i] * amp * Math.min(1, 4 * f[i] * (1 - f[i]) + 0.1);
    }
    this.land = contour(f, W, H, 0.5);
    this.rings = [];
    if (rings?.length) {
      // Distance à la côte, en unités de carte.
      const d = new Float32Array(W * H), D = CELL, G = CELL * 1.414;
      for (let i = 0; i < d.length; i++) d[i] = f[i] > 0.5 ? 0 : 1e6;
      for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; d[i] = Math.min(d[i], d[i - 1] + D, d[i - W] + D, d[i - W - 1] + G, d[i - W + 1] + G); }
      for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; d[i] = Math.min(d[i], d[i + 1] + D, d[i + W] + D, d[i + W + 1] + G, d[i + W - 1] + G); }
      for (let i = 0; i < d.length; i++) d[i] = -d[i];
      this.rings = rings.map((r) => contour(d, W, H, -r));
    }
    return this;
  }
  isLand(x, y) { return this.f?.[Math.round(y / CELL) * this.W + Math.round(x / CELL)] > 0.5; }
}

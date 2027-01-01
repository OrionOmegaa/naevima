// Génère un monde complet fait d'éléments ordinaires, donc entièrement modifiables ensuite.
const inside = (p, x, y) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
};
const A = ['Ar', 'Vel', 'Os', 'Ny', 'Kor', 'Thal', 'Ise', 'Mor', 'Bra', 'Ul', 'Sae', 'Dun', 'Fe', 'Lor', 'Ky'], B = ['ma', 'ri', 'do', 'ven', 'sha', 'le', 'gar', 'mi', 'no', 'ral'], C = ['th', 'ne', 'ris', 'um', 'a', 'el', 'dor', 'ys', 'on', 'ia'];
export function generate({ w, h, kind = 'one', names = true, namer }) {
  const R = Math.random, rr = (a, b) => a + R() * (b - a), one = (a) => a[Math.floor(R() * a.length)];
  const out = [];
  let o = Date.now();
  const put = (k, d) => out.push({ kind: k, o: o++, ...d });
  const used = new Set();
  const name = () => { let n, i = 0; do { n = namer?.() || one(A) + (R() < 0.45 ? one(B) : '') + one(C); } while (used.has(n) && i++ < 20); used.add(n); return n[0].toUpperCase() + n.slice(1); };
  const u = Math.min(w, h) / 1500;
  const blob = (cx, cy, rx, ry, rugged = 1) => {
    const hs = [[2, 0.17], [3, 0.16], [4, 0.08], [5, 0.09], [7, 0.07], [11, 0.045], [17, 0.025]].map(([n, a]) => [n, a * rugged * rr(0.5, 1.1), R() * 6.28]);
    const p = [];
    for (let i = 0; i < 120; i++) { const t = (i / 120) * 6.2832, r = hs.reduce((s, [n, a, f]) => s + a * Math.sin(n * t + f), 1); p.push(Math.round(Math.min(w - 50, Math.max(50, cx + Math.cos(t) * rx * r))), Math.round(Math.min(h - 50, Math.max(50, cy + Math.sin(t) * ry * r)))); }
    return p;
  };
  const defs = { one: [[0.5, 0.5, 0.33, 0.33]], two: [[0.27, 0.46, 0.19, 0.33], [0.73, 0.54, 0.18, 0.31]], isles: [[0.2, 0.3, 0.12, 0.18], [0.5, 0.24, 0.12, 0.14], [0.79, 0.34, 0.13, 0.2], [0.33, 0.72, 0.15, 0.17], [0.68, 0.76, 0.14, 0.14]] }[kind];
  const masses = defs.map(([x, y, a, b]) => ({ x: w * (x + rr(-0.02, 0.02)), y: h * (y + rr(-0.02, 0.02)), rx: w * a, ry: h * b }));
  const taken = [], towns = [];
  const free = (x, y, d) => taken.every((t) => Math.hypot(t[0] - x, t[1] - y) > Math.max(d, t[2] || 0));
  for (const m of masses) { m.p = blob(m.x, m.y, m.rx, m.ry); put('area', { mode: 'add', shape: 'poly', pts: m.p }); }
  for (let i = 0; i < 12; i++) {
    const m = one(masses), t = R() * 6.28, d = rr(1.2, 1.5), x = m.x + Math.cos(t) * m.rx * d, y = m.y + Math.sin(t) * m.ry * d, r = rr(18, 52) * u;
    if (x > 90 && y > 90 && x < w - 90 && y < h - 90) put('area', { mode: 'add', shape: 'poly', pts: blob(x, y, r * rr(0.8, 1.6), r, 1.2) });
  }
  const spot = (m, k = 0.9, tries = 40) => { for (let i = 0; i < tries; i++) { const t = R() * 6.28, d = Math.sqrt(R()), x = m.x + Math.cos(t) * m.rx * d, y = m.y + Math.sin(t) * m.ry * d; if (inside(m.p, m.x + (x - m.x) / k, m.y + (y - m.y) / k)) return [x, y]; } return null; };
  for (const m of masses) {
    const big = Math.min(1, (m.rx * m.ry) / (w * h * 0.09));
    // Climats : neige au nord, désert au sud, plaines et roche entre les deux.
    for (let i = 0; i < 34 * big + 8; i++) {
      const s = spot(m, 1);
      if (!s) continue;
      const lat = s[1] / h;
      put('paint', { biome: lat < 0.3 ? 'snow' : lat > 0.68 ? 'desert' : 'plain', shape: 'brush', size: Math.round(rr(150, 260) * u), pts: [s[0], s[1], s[0] + rr(-120, 120) * u, s[1] + rr(-50, 50) * u].map(Math.round) });
    }
    // Chaîne de montagnes.
    const a = R() * 6.28, bend = rr(-0.5, 0.5), peaks = [];
    for (let t = -0.72; t <= 0.72; t += (54 * u) / Math.max(m.rx, m.ry)) {
      const x = m.x + (Math.cos(a) * t - Math.sin(a) * bend * (1 - t * t)) * m.rx, y = m.y + (Math.sin(a) * t + Math.cos(a) * bend * (1 - t * t)) * m.ry;
      for (let k = 0; k < 1 + 2 * big; k++) { const px = x + rr(-34, 34) * u, py = y + rr(-46, 46) * u; if (inside(m.p, m.x + (px - m.x) * 1.16, m.y + (py - m.y) * 1.16)) { peaks.push([px, py]); taken.push([px, py, 52 * u]); } }
    }
    if (peaks.length) put('paint', { biome: 'rock', shape: 'brush', size: Math.round(120 * u), pts: peaks.filter((_, i) => i % 3 === 0).flat().map(Math.round) });
    const volcano = R() < 0.5 ? Math.floor(R() * peaks.length) : -1;
    peaks.forEach(([x, y], i) => put('stamp', { s: i === volcano ? 'volcano' : R() < 0.16 ? 'hill' : 'mountain', x: Math.round(x), y: Math.round(y), size: Math.round(rr(52, 88) * u), flip: R() < 0.5 }));
    // Rivières, des sommets vers la mer.
    for (let i = 0; i < 1 + 3 * big && peaks.length; i++) {
      let [x, y] = one(peaks);
      const d = Math.atan2(y - m.y || 1, x - m.x || 1) + rr(-0.7, 0.7), f = R() * 6, pts = [];
      for (let k = 0; k < 140; k++) { pts.push(Math.round(x), Math.round(y)); if (!inside(m.p, x, y)) break; const t = d + Math.sin(k * 0.5 + f) * 0.75; x += Math.cos(t) * 24 * u; y += Math.sin(t) * 24 * u; }
      if (pts.length > 10) put('line', { type: 'river', size: Math.round(rr(5, 9) * u * 10) / 10, pts });
    }
    // Forêts.
    for (let i = 0; i < 2 + 6 * big; i++) {
      const c = spot(m, 0.8);
      if (!c) continue;
      const lat = c[1] / h, sp = lat < 0.36 ? 'pine' : lat > 0.7 ? 'palm' : R() < 0.4 ? 'pine' : 'tree';
      put('paint', { biome: lat > 0.7 ? 'jungle' : 'forest', shape: 'brush', size: Math.round(150 * u), pts: c.map(Math.round) });
      for (let k = 0; k < (sp === 'palm' ? 8 : 20); k++) { const t = R() * 6.28, q = Math.sqrt(R()) * 84 * u, x = c[0] + Math.cos(t) * q * 1.4, y = c[1] + Math.sin(t) * q; if (inside(m.p, x, y) && free(x, y, 24 * u)) { taken.push([x, y]); put('stamp', { s: sp, x: Math.round(x), y: Math.round(y), size: Math.round(rr(30, 40) * u), flip: R() < 0.5 }); } }
    }
    // Lieux habités.
    if (names) for (const k of [-1, 0, 1]) taken.push([m.x + k * 110 * u, m.y - m.ry * 0.3, 95 * u]);
    const mine = [];
    for (let i = 0; i < 60 && mine.length < 2 + 5 * big; i++) {
      const c = spot(m, 0.9);
      if (!c || !free(c[0], c[1], 34 * u) || towns.some((t) => Math.hypot(t[0] - c[0], t[1] - c[1]) < 170 * u)) continue;
      const s = !mine.length ? 'city' : one(['village', 'village', 'castle', 'tower', 'temple', 'ruin']);
      mine.push(c); towns.push(c); taken.push([...c, 50 * u]);
      put('stamp', { s, x: Math.round(c[0]), y: Math.round(c[1]), size: Math.round((s === 'city' ? 78 : 54) * u), flip: false });
      if (names) put('label', { t: name(), x: Math.round(c[0]), y: Math.round(c[1] + (s === 'city' ? 54 : 42) * u), size: Math.round((s === 'city' ? 34 : 27) * u), style: 'city', rot: 0, arc: 0 });
    }
    for (let i = 1; i < mine.length; i++) {
      const q = mine[i], p = mine.slice(0, i).sort((x, y) => Math.hypot(x[0] - q[0], x[1] - q[1]) - Math.hypot(y[0] - q[0], y[1] - q[1]))[0], pts = [];
      const off = rr(-0.16, 0.16);
      for (let t = 0; t <= 1.001; t += 0.1) pts.push(Math.round(p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) * off * Math.sin(t * 3.14)), Math.round(p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) * off * Math.sin(t * 3.14)));
      if (pts.every((_, k) => k % 2 || inside(m.p, pts[k], pts[k + 1]))) put('line', { type: 'road', size: Math.round(4 * u * 10) / 10, pts });
    }
    if (names) put('label', { t: name(), x: Math.round(m.x), y: Math.round(m.y - m.ry * 0.3), size: Math.round((54 + 60 * big) * u), style: 'region', rot: 0, arc: Math.round(rr(-25, 25)) });
  }
  const sea = (pad) => { for (let i = 0; i < 200; i++) { const x = rr(pad, w - pad), y = rr(pad, h - pad); if (masses.every((m) => Math.hypot((x - m.x) / (m.rx * 1.42), (y - m.y) / (m.ry * 1.42)) > 1) && free(x, y, 200 * u)) { taken.push([x, y, 200 * u]); return [Math.round(x), Math.round(y)]; } } return null; };
  put('stamp', { s: 'compass', x: Math.round(w - 150 * u), y: Math.round(h - 150 * u), size: Math.round(170 * u), flip: false });
  taken.push([w - 150 * u, h - 150 * u, 260 * u]);
  for (const st of ['ship', 'serpent']) { const p = sea(130 * u); if (p) put('stamp', { s: st, x: p[0], y: p[1], size: Math.round(84 * u), flip: R() < 0.5 }); }
  if (names) for (let i = 0; i < 2; i++) { const p = sea(200 * u); if (p) put('label', { t: `Mer de ${name()}`, x: p[0], y: p[1], size: Math.round(38 * u), style: 'sea', rot: 0, arc: Math.round(rr(-30, 30)) }); }
  return out;
}

import { h, fill, btn, field, input, select, range, dialog, confirmBox, toast, attempt, typing, pickImage, download, newId, clamp, debounce } from './ui.js';
import { api, upload, fileUrl } from './api.js';
import { Viewport } from './viewport.js';
import { Terrain, tracePts } from './terrain.js';
import { STAMPS, drawStamp } from './stamps.js';
import { generate } from './mapgen.js';
import { seedOf } from './ambient.js';
import { makeWords, soundsOf, metaOf } from './grammar.js';

export const STYLES = {
  velin: { name: 'Parchemin', sea: '#cdb98a', land: '#efe1bc', ink: '#3a2817', paper: '#f6ebcd', shade: '#c9b488', water: '#6f8a86', road: '#8d2a1c', ring: 'line', grain: 0.5, biome: 0.55, blend: 'multiply', leaf: ['#d5d3a0', '#a9ab77'] },
  atlas: { name: 'Atlas', sea: '#2b7391', land: '#e9dfb2', ink: '#213230', paper: '#f4edd0', shade: '#b9b08a', water: '#2f86a8', road: '#9c4226', ring: 'fill', steps: ['#3a87a3', '#55a0b5', '#82bfc8'], grain: 0.25, biome: 0.85, blend: 'source-over', leaf: ['#8db566', '#5d8c4b'] },
  nuit: { name: 'Nuit', sea: '#0c1a26', land: '#2a3f4a', ink: '#e7efe6', paper: '#35505c', shade: '#1c2d36', water: '#5fd0c0', road: '#ff9c7d', ring: 'line', grain: 0.3, biome: 0.4, blend: 'source-over', leaf: ['#3f7468', '#28534d'] },
  plan: { name: 'Plan bleu', sea: '#123f74', land: '#1d5896', ink: '#eef5ff', paper: '#2a69aa', shade: '#174a80', water: '#a9d3ff', road: '#ffd977', ring: '', grain: 0.15, biome: 0.3, blend: 'source-over' },
  donjon: { name: 'Donjon', sea: '#2c2824', land: '#e5dac0', ink: '#1d1712', paper: '#f5eddb', shade: '#b8aa8b', water: '#4c7f93', road: '#8d2a1c', ring: '', grain: 0.5, biome: 0.6, blend: 'multiply', thick: 7 },
};
const BIOMES = { plain: ['Plaine', '#a9bd62'], forest: ['Forêt', '#6d9a52'], jungle: ['Jungle', '#35805a'], desert: ['Désert', '#e5bb66'], snow: ['Neige', '#f7fbff'], rock: ['Roche', '#a08f7a'], swamp: ['Marais', '#74825a'], ash: ['Cendres', '#5f5250'], magic: ['Magie', '#a273cf'], blood: ['Terre rouge', '#b5533c'] };
const LINES = { river: 'Rivière', road: 'Route', border: 'Frontière', wall: 'Mur' };
const PINS = ['#c8371e', '#d98a16', '#2e7d4f', '#1f6fae', '#7a3f9d', '#2b2b2b'];
const KINDS = {
  world: { name: 'Monde', text: 'Continents, océans et royaumes', meta: { w: 2400, h: 1500, style: 'atlas', rough: 0.6, unit: 'km', per100: 200, grid: '', gridSize: 50 } },
  region: { name: 'Région', text: 'Une vallée, une île, un pays', meta: { w: 2000, h: 1400, style: 'velin', rough: 0.45, unit: 'km', per100: 20, grid: '', gridSize: 50 }, full: true },
  town: { name: 'Ville ou village', text: 'Quartiers, rues et remparts', meta: { w: 1800, h: 1300, style: 'velin', rough: 0.15, unit: 'm', per100: 50, grid: '', gridSize: 50 }, full: true },
  dungeon: { name: 'Bâtiment ou donjon', text: 'Salles et couloirs sur une grille', meta: { w: 1600, h: 1200, style: 'donjon', rough: 0, unit: 'm', per100: 3, grid: 'square', gridSize: 50 } },
};
const TOOLS = [['select', 'Sélectionner et déplacer', 'hand', 'v'], ['land', 'Terre et mer', 'brush', 't'], ['paint', 'Climats et couleurs', 'palette', 'c'], ['line', 'Rivières, routes, murs', 'river', 'r'], ['stamp', 'Symboles', 'mountain', 's'], ['label', 'Noms', 'text', 'n'], ['pin', 'Repères avec notes', 'pin', 'p'], ['erase', 'Gomme à symboles et tracés', 'eraser', 'g'], ['measure', 'Mesurer une distance', 'ruler', 'm']];

const tint = (() => {
  // Grain de papier, calculé une seule fois.
  const c = document.createElement('canvas');
  c.width = c.height = 220;
  const x = c.getContext('2d'), d = x.createImageData(220, 220);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random(); d.data[i + 3] = v < 0.5 ? 0 : (v - 0.5) * 50; }
  x.putImageData(d, 0, 0);
  x.strokeStyle = 'rgba(0,0,0,.05)';
  for (let i = 0; i < 70; i++) { const a = Math.random() * 220, b = Math.random() * 220; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.random() * 16 - 8, b + Math.random() * 10 - 5); x.stroke(); }
  return c;
})();

export function mount(root, doc, ctx) {
  const ac = new AbortController();
  const meta = (k) => doc.meta[k] ?? KINDS.world.meta[k];
  const S = () => STYLES[meta('style')] || STYLES.atlas;
  const opt = { tool: 'select', landMode: 'add', landShape: 'brush', landSize: 130, biome: 'forest', paintShape: 'brush', paintSize: 160, line: 'river', lineSize: 7, stamp: 'mountain', stampSize: 76, label: 'region', labelSize: 70, eraseSize: 90 };
  if (meta('grid')) opt.landShape = 'rect';
  let sel = null, act = null, hover = null, live = null, dirty = true, raf = 0, terrain, ground, bg = null, measured = null, space = false;
  const gone = new Set();
  const canvas = h('canvas', { tabIndex: 0, 'aria-label': 'Carte' });
  const g = canvas.getContext('2d');
  const view = h('div', { class: 'atlas-view' }, canvas);
  const props = h('aside', { class: 'props', 'aria-label': 'Réglages de l’outil' });
  const toolbar = h('div', { class: 'tools v', role: 'toolbar', 'aria-label': 'Outils' });
  const zoomv = h('span', { class: 'zoomv' });
  const hint = h('p', { class: 'hint' });
  const vp = new Viewport(canvas, () => { zoomv.textContent = `${Math.round(vp.k * 100)} %`; paint(); }, { min: 0.1, max: 6 });
  vp.onpinch = () => { act = live = null; gone.clear(); relief(); };
  const fit = () => vp.fit(0, 0, meta('w'), meta('h'), 66, 3);
  fill(view, canvas, toolbar, hint, h('div', { class: 'tools br' }, btn('Dézoomer', () => vp.zoomBy(0.8), { class: 'quiet', bare: true, icon: 'dash' }), zoomv, btn('Zoomer', () => vp.zoomBy(1.25), { class: 'quiet', icon: 'plus', bare: true }), btn('Tout voir', fit, { class: 'quiet', icon: 'fit', bare: true })));
  fill(root, h('div', { class: 'atlas' }, view, props));

  /* ---------- Données triées ---------- */
  let L = {};
  const byO = (a, b) => a.o - b.o;
  function sort() {
    L = { area: [], paint: [], line: [], stamp: [], label: [], pin: [] };
    for (const i of doc.items.values()) L[i.kind]?.push(i);
    for (const k of ['area', 'paint', 'line']) L[k].sort(byO);
    L.stamp.sort((a, b) => a.y - b.y);
  }
  function relief() {
    const w = meta('w'), hh = meta('h');
    if (!terrain || terrain.key !== `${w}x${hh}`) { terrain = new Terrain(w, hh, seedOf(doc.id)); terrain.key = `${w}x${hh}`; }
    const st = S();
    terrain.build(live?.kind === 'area' ? [...L.area, live] : L.area, meta('rough'), st.ring === 'fill' ? [70, 42, 18] : st.ring === 'line' ? [12, 27, 48] : []);
    paint();
  }
  function climates() {
    const w = meta('w') / 2, hh = meta('h') / 2;
    ground ||= document.createElement('canvas');
    ground.width = w; ground.height = hh;
    const c = ground.getContext('2d');
    c.scale(0.5, 0.5);
    for (const p of live?.kind === 'paint' ? [...L.paint, live] : L.paint) daub(c, p);
    paint();
  }
  const daubs = new Map();
  function dab(color) {
    let d = daubs.get(color);
    if (d) return d;
    d = document.createElement('canvas');
    d.width = d.height = 64;
    const c = d.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color); gr.addColorStop(0.45, `${color}d0`); gr.addColorStop(1, `${color}00`);
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    daubs.set(color, d);
    return d;
  }
  function daub(c, p) {
    const img = dab(BIOMES[p.biome]?.[1] || '#000000');
    c.globalCompositeOperation = p.biome === 'none' ? 'destination-out' : 'source-over';
    const at = (x, y, r, i) => { const j = Math.sin(i * 12.9898 + x) * 0.5, q = r * (1 + j * 0.3); c.drawImage(img, x - q + j * r * 0.3, y - q + Math.cos(i * 7.1 + y) * r * 0.16, q * 2, q * 2); };
    if (p.shape === 'poly') {
      c.fillStyle = BIOMES[p.biome]?.[1] || '#000';
      c.save(); c.filter = 'blur(7px)'; c.beginPath();
      for (let i = 0; i < p.pts.length; i += 2) c.lineTo(p.pts[i], p.pts[i + 1]);
      c.fill(); c.restore();
      return;
    }
    const r = p.size * 0.62, step = Math.max(4, r * 0.4);
    at(p.pts[0], p.pts[1], r, 0);
    for (let i = 2, n = 1; i < p.pts.length; i += 2) {
      const x0 = p.pts[i - 2], y0 = p.pts[i - 1], dx = p.pts[i] - x0, dy = p.pts[i + 1] - y0, d = Math.hypot(dx, dy);
      for (let t = step; t <= d; t += step) at(x0 + (dx * t) / d, y0 + (dy * t) / d, r, n++);
    }
  }

  /* ---------- Dessin ---------- */
  const paint = () => { dirty = true; raf ||= requestAnimationFrame(() => { raf = 0; if (dirty) frame(); }); };
  function frame() {
    dirty = false;
    const dpr = Math.min(2, devicePixelRatio || 1), w = view.clientWidth, hh = view.clientHeight;
    if (!w || !terrain?.land) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(dpr * vp.k, 0, 0, dpr * vp.k, dpr * vp.x, dpr * vp.y);
    scene(g);
    overlay(g);
  }
  function scene(c) {
    const st = S(), w = meta('w'), hh = meta('h'), T = terrain;
    c.save();
    c.beginPath(); c.rect(0, 0, w, hh); c.clip();
    c.fillStyle = st.sea; c.fillRect(0, 0, w, hh);
    c.lineJoin = c.lineCap = 'round';
    if (st.ring === 'fill') T.rings.forEach((r, i) => { c.fillStyle = st.steps[i]; c.fill(r); });
    if (st.ring === 'line') T.rings.forEach((r, i) => { c.globalAlpha = 0.5 - i * 0.14; c.strokeStyle = st.ink; c.lineWidth = 1.6 - i * 0.3; c.stroke(r); });
    c.globalAlpha = 1;
    if (bg) { c.globalAlpha = meta('bgAlpha') ?? 1; c.drawImage(bg, 0, 0, w, hh); c.globalAlpha = 1; }
    if (!bg || L.area.length || live?.kind === 'area') {
      c.save(); c.translate(3, 5); c.fillStyle = '#0003'; c.fill(T.land); c.restore();
      c.fillStyle = st.land; c.fill(T.land);
    }
    if (ground && (L.paint.length || live?.kind === 'paint')) {
      c.save();
      if (!bg) c.clip(T.land);
      c.globalAlpha = st.biome; c.globalCompositeOperation = st.blend;
      c.drawImage(ground, 0, 0, w, hh);
      c.restore();
    }
    c.save(); c.globalAlpha = st.grain; c.globalCompositeOperation = 'multiply'; c.fillStyle = c.createPattern(tint, 'repeat'); c.fillRect(0, 0, w, hh); c.restore();
    grid(c, st, w, hh);
    for (const l of L.line) if (l.type === 'river' && !gone.has(l.id)) line(c, l, st);
    c.strokeStyle = st.ink; c.lineWidth = st.thick || 2.6; c.stroke(T.land);
    for (const l of L.line) if (l.type !== 'river' && !gone.has(l.id)) line(c, l, st);
    if (live?.kind === 'line') line(c, live, st);
    const mv = act?.type === 'move' && act.now;
    const cur = (i) => (mv && i.id === sel ? { ...i, ...mv } : i);
    for (const i of L.stamp) if (!gone.has(i.id)) { const s = cur(i); drawStamp(c, s.s, s.x, s.y, s.size, st, s.flip, s.rot); }
    if (live?.kind === 'stamps') for (const s of live.list) drawStamp(c, s.s, s.x, s.y, s.size, st, s.flip);
    for (const i of L.label) if (!gone.has(i.id)) label(c, cur(i), st);
    for (const i of L.pin) if (!gone.has(i.id)) pin(c, cur(i));
    const v = c.createRadialGradient(w / 2, hh / 2, hh * 0.45, w / 2, hh / 2, Math.hypot(w, hh) * 0.56);
    v.addColorStop(0, 'rgba(20,10,0,0)'); v.addColorStop(1, 'rgba(20,10,0,.26)');
    c.fillStyle = v; c.fillRect(0, 0, w, hh);
    c.strokeStyle = st.ink; c.lineWidth = 10; c.strokeRect(0, 0, w, hh);
    c.lineWidth = 1.5; c.strokeRect(12, 12, w - 24, hh - 24);
    c.restore();
  }
  function grid(c, st, w, hh) {
    const t = meta('grid'), z = meta('gridSize');
    if (!t) return;
    c.save();
    if (meta('style') === 'donjon') c.clip(terrain.land);
    c.beginPath();
    if (t === 'square') { for (let x = z; x < w; x += z) { c.moveTo(x, 0); c.lineTo(x, hh); } for (let y = z; y < hh; y += z) { c.moveTo(0, y); c.lineTo(w, y); } } else {
      const r = z / Math.sqrt(3);
      for (let j = 0, y = 0; y < hh + r; y += r * 1.5, j++) for (let x = j % 2 ? z / 2 : 0; x < w + z; x += z) { c.moveTo(x, y - r); c.lineTo(x + z / 2, y - r / 2); c.lineTo(x + z / 2, y + r / 2); c.lineTo(x, y + r); }
    }
    c.strokeStyle = st.ink; c.globalAlpha = 0.24; c.lineWidth = 1.1; c.stroke();
    c.restore();
  }
  function line(c, l, st) {
    const p = l.pts, draw = (color, width, dash) => { c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.beginPath(); tracePts(c, p); c.stroke(); c.setLineDash([]); };
    if (l.type === 'road') { draw(st.land, l.size * 2); draw(st.road, l.size * 0.8, [l.size * 2.6, l.size * 2.2]); } else if (l.type === 'border') { c.globalAlpha = 0.25; draw(st.road, l.size * 2.4); c.globalAlpha = 1; draw(st.road, l.size * 0.6, [l.size * 3, l.size * 1.6, 0.1, l.size * 1.6]); } else if (l.type === 'wall') { draw(st.ink, l.size * 1.7); draw(st.paper, l.size * 0.7); } else {
      // La rivière s'élargit en descendant vers la mer.
      c.strokeStyle = st.water;
      const n = p.length / 2;
      for (let i = 0; i < n - 1; i++) {
        c.lineWidth = l.size * (0.3 + (0.9 * i) / n);
        const a = Math.max(0, i - 1);
        c.beginPath(); c.moveTo((p[a * 2] + p[i * 2]) / 2, (p[a * 2 + 1] + p[i * 2 + 1]) / 2);
        c.quadraticCurveTo(p[i * 2], p[i * 2 + 1], (p[i * 2] + p[i * 2 + 2]) / 2, (p[i * 2 + 1] + p[i * 2 + 3]) / 2);
        if (i === n - 2) c.lineTo(p[i * 2 + 2], p[i * 2 + 3]);
        c.stroke();
      }
    }
  }
  const FONT = { region: (z) => `600 ${z}px "Grenze Gotisch", serif`, city: (z) => `700 ${z}px "Alegreya", serif`, sea: (z) => `italic 500 ${z}px "Alegreya", serif` };
  function label(c, l, st) {
    c.save();
    c.translate(l.x, l.y);
    c.rotate(((l.rot || 0) * Math.PI) / 180);
    c.font = FONT[l.style]?.(l.size) || FONT.city(l.size);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const sea = l.style === 'sea';
    c.lineWidth = l.size * 0.2;
    c.strokeStyle = sea ? st.sea : st.land;
    c.fillStyle = sea ? (['velin', 'donjon'].includes(meta('style')) ? (meta('style') === 'velin' ? st.ink : st.land) : '#eef7f5') : st.ink;
    const gap = l.size * (l.style === 'region' ? 0.09 : sea ? 0.14 : 0), chars = [...l.t], ws = chars.map((ch) => c.measureText(ch).width + gap), total = ws.reduce((a, b) => a + b, 0);
    l.w = total;
    if (!l.arc && !gap) { c.globalAlpha = 0.75; c.strokeText(l.t, 0, 0); c.globalAlpha = 1; c.fillText(l.t, 0, 0); } else {
      const ang = ((l.arc || 0) / 100) * Math.PI, r = ang ? total / ang : 0;
      for (const pass of [0, 1]) {
        let x = -total / 2;
        chars.forEach((ch, i) => {
          const m = x + ws[i] / 2;
          x += ws[i];
          c.save();
          if (r) { const a = m / r; c.translate(Math.sin(a) * r, (1 - Math.cos(a)) * r); c.rotate(a); } else c.translate(m, 0);
          if (pass) c.fillText(ch, 0, 0); else { c.globalAlpha = 0.75; c.strokeText(ch, 0, 0); }
          c.restore();
        });
      }
    }
    c.restore();
  }
  function pin(c, p) {
    c.save();
    c.translate(p.x, p.y);
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-8, -16, -18, -22, -18, -36); c.arc(0, -36, 18, Math.PI, 0); c.bezierCurveTo(18, -22, 8, -16, 0, 0);
    c.fillStyle = p.c || PINS[0]; c.strokeStyle = '#fff'; c.lineWidth = 3; c.fill(); c.stroke();
    c.beginPath(); c.arc(0, -36, 6.5, 0, 7); c.fillStyle = '#fff'; c.fill();
    if (p.doc) { c.beginPath(); c.arc(0, -36, 11, 0, 7); c.lineWidth = 2; c.stroke(); }
    if (p.t) { c.font = '700 20px "Alegreya Sans", sans-serif'; c.textAlign = 'center'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#1b1512'; c.strokeText(p.t, 0, 18); c.fillText(p.t, 0, 18); }
    c.restore();
  }
  function overlay(c) {
    const col = getComputedStyle(canvas).getPropertyValue('--accent'), px = 1 / vp.k;
    c.strokeStyle = col; c.lineWidth = 2 * px; c.setLineDash([]);
    const s0 = sel && doc.get(sel);
    if (s0) {
      const s = act?.type === 'move' && act.now ? { ...s0, ...act.now } : s0;
      if (s.kind === 'line') { c.globalAlpha = 0.55; c.lineWidth = (s.size || 5) * 2 + 6 * px; c.beginPath(); tracePts(c, s.pts); c.stroke(); c.globalAlpha = 1; } else {
        const b = box(s);
        c.save(); c.translate(s.x, s.y); c.rotate(((s.rot || 0) * Math.PI) / 180); c.strokeRect(b.x - 5 * px, b.y - 5 * px, b.w + 10 * px, b.h + 10 * px); c.restore();
      }
    }
    if (live?.preview) {
      c.beginPath();
      if (live.preview === 'rect') c.rect(live.r.x, live.r.y, live.r.w, live.r.h); else { const p = live.pts; c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); }
      c.fillStyle = `${col}44`; c.fill(); c.setLineDash([8 * px, 6 * px]); c.stroke(); c.setLineDash([]);
    }
    const brush = opt.tool === 'land' && opt.landShape === 'brush' ? opt.landSize : opt.tool === 'paint' && opt.paintShape === 'brush' ? opt.paintSize : opt.tool === 'erase' ? opt.eraseSize : 0;
    if (hover && brush && !space) { c.beginPath(); c.arc(hover.x, hover.y, brush / 2, 0, 7); c.strokeStyle = '#fff'; c.lineWidth = 3 * px; c.stroke(); c.strokeStyle = '#000'; c.lineWidth = 1.2 * px; c.stroke(); }
    if (hover && opt.tool === 'stamp' && !act) { c.globalAlpha = 0.6; drawStamp(c, opt.stamp, hover.x, hover.y, opt.stampSize, S()); c.globalAlpha = 1; }
    if (measured) {
      const { a, b } = measured, d = Math.hypot(a.x - b.x, a.y - b.y), val = (d / 100) * meta('per100');
      c.lineWidth = 7 * px; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.lineWidth = 3 * px; c.strokeStyle = '#1b1512'; c.stroke();
      c.font = `700 ${20 * px}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.lineWidth = 6 * px; c.lineJoin = 'round'; c.strokeStyle = '#1b1512'; c.fillStyle = '#fff';
      const t = `${val.toLocaleString('fr', { maximumFractionDigits: val < 10 ? 1 : 0 })} ${meta('unit')}`;
      c.strokeText(t, (a.x + b.x) / 2, (a.y + b.y) / 2 - 14 * px); c.fillText(t, (a.x + b.x) / 2, (a.y + b.y) / 2 - 14 * px);
    }
  }
  const box = (s) => (s.kind === 'pin' ? { x: -20, y: -56, w: 40, h: 78 } : s.kind === 'label' ? { x: -(s.w || 60) / 2, y: -s.size * 0.6, w: s.w || 60, h: s.size * 1.2 } : { x: -s.size / 2, y: -s.size / 2, w: s.size, h: s.size });
  const nearLine = (l, p, d) => {
    for (let i = 0; i < l.pts.length - 2; i += 2) {
      const [x, y, X, Y] = l.pts.slice(i, i + 4), n = (X - x) ** 2 + (Y - y) ** 2 || 1, t = clamp(((p.x - x) * (X - x) + (p.y - y) * (Y - y)) / n, 0, 1);
      if (Math.hypot(p.x - x - t * (X - x), p.y - y - t * (Y - y)) < d) return true;
    }
    return false;
  };
  function hitTest(p) {
    for (const k of ['pin', 'label', 'stamp']) for (const s of [...L[k]].reverse()) {
      const a = (-(s.rot || 0) * Math.PI) / 180, dx = p.x - s.x, dy = p.y - s.y, x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a), b = box(s);
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return s;
    }
    return [...L.line].reverse().find((l) => nearLine(l, p, l.size + 7 / vp.k));
  }

  /* ---------- Panneau de réglages ---------- */
  const seg = (items, value, on) => h('div', { class: 'seg' }, items.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(k === value), onclick: () => { on(k); panel(); paint(); } }, n)));
  const SHAPES = [['brush', 'Pinceau'], ['rect', 'Rectangle'], ['poly', 'Contour']];
  const sizeR = (key, label, min, max) => range(label, opt[key], min, max, 1, (v) => { opt[key] = v; paint(); });
  const preview = (id) => { const c = h('canvas', { width: 96, height: 96 }); drawStamp(c.getContext('2d'), id, 48, 48, 88, STYLES.velin); return c; };
  const previews = Object.fromEntries(Object.keys(STAMPS).map((k) => [k, preview(k)]));
  const panels = {
    land: () => [h('h2', null, 'Terre et mer'), seg([['add', meta('style') === 'donjon' ? 'Sol' : 'Terre'], ['sub', meta('style') === 'donjon' ? 'Roche' : 'Mer, lac']], opt.landMode, (v) => { opt.landMode = v; }), seg(SHAPES, opt.landShape, (v) => { opt.landShape = v; }), opt.landShape === 'brush' && sizeR('landSize', 'Taille du pinceau', 10, 400),
      range('Découpe des bords', meta('rough'), 0, 1, 0.05, null, (v) => doc.setMeta('rough', v), (v) => `${Math.round(v * 100)} %`), h('p', { class: 'mute' }, 'La côte se découpe toute seule pendant que tu peins.')],
    paint: () => [h('h2', null, 'Climats et couleurs'), h('div', { class: 'biomes' }, [...Object.entries(BIOMES), ['none', ['Effacer', 'transparent']]].map(([k, [n, c]]) => h('button', { type: 'button', 'aria-pressed': String(opt.biome === k), onclick: () => { opt.biome = k; panel(); } }, h('i', { style: { '--c': c } }), n))), seg([SHAPES[0], SHAPES[2]], opt.paintShape, (v) => { opt.paintShape = v; }), opt.paintShape === 'brush' && sizeR('paintSize', 'Taille du pinceau', 20, 500)],
    line: () => [h('h2', null, 'Tracés'), seg(Object.entries(LINES).slice(0, 2), opt.line, (v) => { opt.line = v; }), seg(Object.entries(LINES).slice(2), opt.line, (v) => { opt.line = v; }), sizeR('lineSize', 'Épaisseur', 1, 24), opt.line === 'river' && h('p', { class: 'mute' }, 'Trace de la source vers la mer : la rivière s’élargit en chemin.')],
    stamp: () => [h('h2', null, STAMPS[opt.stamp][0]), h('div', { class: 'stamps' }, Object.keys(STAMPS).map((k) => h('button', { type: 'button', title: STAMPS[k][0], 'aria-label': STAMPS[k][0], 'aria-pressed': String(opt.stamp === k), onclick: () => { opt.stamp = k; panel(); } }, previews[k]))), sizeR('stampSize', 'Taille', 14, 320), h('p', { class: 'mute' }, 'Clique pour en poser un, glisse pour en semer toute une rangée.')],
    label: () => [h('h2', null, 'Noms'), seg([['region', 'Région'], ['city', 'Lieu'], ['sea', 'Mer']], opt.label, (v) => { opt.label = v; opt.labelSize = { region: 70, city: 28, sea: 40 }[v]; }), sizeR('labelSize', 'Taille', 10, 260), h('p', { class: 'mute' }, 'Clique sur la carte à l’endroit du nom.')],
    pin: () => [h('h2', null, 'Repères'), h('p', { class: 'mute' }, 'Clique sur la carte pour poser un repère. Il peut contenir une histoire et ouvrir une autre carte : idéal pour entrer dans une ville.')],
    erase: () => [h('h2', null, 'Gomme'), sizeR('eraseSize', 'Taille', 10, 400), h('p', { class: 'mute' }, 'Efface symboles, noms, repères et tracés. Pour enlever de la terre, prends « Terre et mer », puis « Mer ».')],
    measure: () => [h('h2', null, 'Mesurer'), h('p', { class: 'mute' }, `Glisse entre deux points. Ici, 100 points de carte font ${meta('per100')} ${meta('unit')}.`), scaleFields()],
    select: () => [h('h2', null, 'La carte'),
      field('Style', select(Object.entries(STYLES).map(([k, v]) => [k, v.name]), meta('style'), (v) => doc.setMeta('style', v))),
      field('Grille', select([['', 'Aucune'], ['square', 'Carrés'], ['hex', 'Hexagones']], meta('grid'), (v) => doc.setMeta('grid', v))),
      meta('grid') && range('Taille des cases', meta('gridSize'), 20, 200, 10, null, (v) => doc.setMeta('gridSize', v)),
      scaleFields(),
      btn('Générer un monde', genDialog, { icon: 'dice' }),
      btn(doc.meta.bg ? 'Changer l’image de fond' : 'Mettre une image en fond', attempt(async () => { const f = await pickImage(); if (f) await setBg(f); }), { icon: 'image' }),
      doc.meta.bg && [range('Opacité de l’image', meta('bgAlpha') ?? 1, 0.1, 1, 0.05, null, (v) => doc.setMeta('bgAlpha', v), (v) => `${Math.round(v * 100)} %`), btn('Retirer l’image', () => doc.setMeta('bg', null), { class: 'quiet' })],
      btn('Exporter en PNG', exportPng, { icon: 'down' })],
  };
  const scaleFields = () => h('div', { class: 'two' }, field('100 points =', input({ type: 'number', min: 0.01, step: 'any', value: meta('per100'), onchange: (e) => +e.target.value > 0 && doc.setMeta('per100', +e.target.value) })), field('Unité', input({ value: meta('unit'), maxLength: 12, onchange: (e) => doc.setMeta('unit', e.target.value.trim() || 'km') })));
  function inspector(s) {
    const up = (k) => (v) => doc.patch(s.id, { [k]: v });
    const text = (k, label) => field(label, input({ value: s[k] || '', maxLength: 120, onchange: (e) => up(k)(e.target.value) }));
    const rows = {
      stamp: () => [field('Symbole', select(Object.entries(STAMPS).map(([k, v]) => [k, v[0]]), s.s, up('s'))), range('Taille', s.size, 10, 600, 1, null, up('size')), range('Rotation', s.rot || 0, -180, 180, 5, null, up('rot'), (v) => `${v}°`), btn('Retourner', () => doc.patch(s.id, { flip: !doc.get(s.id).flip }), { icon: 'flip' })],
      label: () => [text('t', 'Texte'), field('Style', select([['region', 'Région'], ['city', 'Lieu'], ['sea', 'Mer']], s.style, up('style'))), range('Taille', s.size, 8, 300, 1, null, up('size')), range('Rotation', s.rot || 0, -90, 90, 1, null, up('rot'), (v) => `${v}°`), range('Courbure', s.arc || 0, -100, 100, 5, null, up('arc'))],
      pin: () => [text('t', 'Nom'), field('Notes', h('textarea', { rows: 7, value: s.note || '', maxLength: 20000, onchange: (e) => up('note')(e.target.value) })), h('div', { class: 'row' }, PINS.map((c) => h('button', { type: 'button', class: 'sw', style: { '--c': c }, 'aria-label': `Couleur ${c}`, 'aria-pressed': String((s.c || PINS[0]) === c), onclick: () => up('c')(c) }))),
        field('Ouvre ce document', select([['', 'Aucun'], ...ctx.docs().map((d) => [d.id, d.title])], s.doc || '', up('doc'))), s.doc && ctx.docs().some((d) => d.id === s.doc) && btn('Y aller', () => ctx.open(s.doc), { icon: 'portal', class: 'main' })],
      line: () => [field('Type', select(Object.entries(LINES), s.type, up('type'))), range('Épaisseur', s.size, 1, 30, 1, null, up('size'))],
    }[s.kind]();
    return [h('h2', null, { stamp: 'Symbole', label: 'Nom', pin: 'Repère', line: 'Tracé' }[s.kind]), rows, btn('Supprimer', () => { doc.del(s.id); }, { icon: 'trash', class: 'quiet' })];
  }
  function panel() {
    fill(toolbar, TOOLS.map(([k, n, i, key]) => btn(`${n} (${key.toUpperCase()})`, () => setTool(k), { icon: i, bare: true, class: 'quiet', on: opt.tool === k })));
    const s = sel && doc.get(sel);
    fill(props, s ? inspector(s) : panels[opt.tool]());
    canvas.style.cursor = { select: 'grab', stamp: 'none', label: 'text', land: 'crosshair', paint: 'crosshair' }[opt.tool] || 'crosshair';
    hint.textContent = opt.tool === 'select' ? '' : 'Espace + glisser pour te déplacer, molette pour zoomer.';
  }
  function setTool(t) { opt.tool = t; sel = null; measured = null; panel(); paint(); }

  async function setBg(file) { doc.setMeta('bg', await upload(ctx.pid, file)); }
  let bgId = null;
  function loadBg() {
    const id = doc.meta.bg || null;
    if (id === bgId) return;
    bgId = id; bg = null;
    if (!id) return paint();
    const im = new Image();
    im.onload = () => { if (bgId === id) { bg = im; paint(); } };
    im.onerror = () => toast('L’image de fond est introuvable.', true);
    im.src = fileUrl(id);
  }
  function genDialog() {
    dialog('Générer un monde', (close) => {
      const kind = select([['one', 'Un grand continent'], ['two', 'Deux continents'], ['isles', 'Un archipel']], 'one');
      const names = select([['basic', 'Noms inventés'], ...ctx.docs('lang').map((l) => [l.id, `Noms en ${l.title}`]), ['', 'Sans noms']], 'basic');
      return h('form', { onsubmit: attempt(async (e) => {
        e.preventDefault();
        if (doc.items.size && !(await confirmBox('Remplacer la carte ?', 'Tout ce qui est dessiné ici sera remplacé. Ctrl+Z permet de revenir en arrière.', 'Remplacer'))) return;
        let namer;
        if (names.value && names.value !== 'basic') {
          const l = await api('GET', `/docs/${names.value}`);
          const letters = l.items.filter((i) => i.kind === 'letter').map((i) => ({ ...i.data, id: i.id })).sort(byO);
          const pool = makeWords(soundsOf(l.meta, letters), 60, metaOf(l.meta, 'rules'));
          namer = () => pool.pop();
        }
        const items = generate({ w: meta('w'), h: meta('h'), kind: kind.value, names: !!names.value, namer });
        doc.tx(() => {
          for (const id of [...doc.items.keys()]) doc.del(id);
          if (!doc.meta.style) for (const [k, v] of Object.entries(KINDS.world.meta)) doc.setMeta(k, v);
          for (const i of items) doc.put(i);
        });
        close(); setTool('select'); fit();
      }) }, field('Forme', kind), field('Noms des lieux', names, 'Avec une de vos langues, les noms suivent ses sonorités.'), h('p', { class: 'mute' }, 'Tout reste modifiable ensuite : côtes, montagnes, villes et noms.'), h('footer', null, btn('Générer', null, { type: 'submit', class: 'main', icon: 'dice' })));
    });
  }
  function startDialog() {
    dialog('Que veux-tu dessiner ?', (close) => h('div', { class: 'stack' },
      Object.values(KINDS).map((K) => h('button', { type: 'button', class: 'doc', style: { minHeight: '0', gap: '2px', textAlign: 'left', cursor: 'pointer' }, onclick: () => {
        doc.tx(() => {
          for (const [k, v] of Object.entries(K.meta)) doc.setMeta(k, v);
          if (K.full) { const { w, h: hh } = K.meta; doc.put({ kind: 'area', mode: 'add', shape: 'poly', pts: [-60, -60, w + 60, -60, w + 60, hh + 60, -60, hh + 60], o: Date.now() }); }
        });
        opt.landShape = K.meta.grid ? 'rect' : 'brush'; opt.stampSize = K.meta.grid ? 50 : 76;
        close(); setTool('land'); fit();
      } }, h('strong', null, K.name), h('small', null, K.text))),
      btn('Laisser Naevima générer un monde', () => { close(); genDialog(); }, { icon: 'dice', class: 'main' })));
  }
  async function exportPng() {
    await document.fonts.ready;
    const k = 1.6, c = h('canvas', { width: meta('w') * k, height: meta('h') * k }), x = c.getContext('2d');
    x.scale(k, k);
    scene(x);
    c.toBlob((b) => (b ? download(`${ctx.title()}.png`, b) : toast('L’export a échoué.', true)), 'image/png');
  }

  /* ---------- Souris et tactile ---------- */
  const R = (p) => [Math.round(p.x), Math.round(p.y)];
  const liveRelief = () => { if (!liveRelief.f) liveRelief.f = requestAnimationFrame(() => { liveRelief.f = 0; if (!ac.signal.aborted) { live?.kind === 'paint' ? climates() : relief(); } }); };
  const snap = (v) => (meta('grid') === 'square' ? Math.round(v / meta('gridSize')) * meta('gridSize') : Math.round(v));
  function sow(p) {
    const last = live.list.at(-1), z = opt.stampSize, gap = z * 0.62;
    if (last && Math.hypot(last.ox - p.x, last.oy - p.y) < gap) return;
    const j = last ? z * 0.28 : 0, r = () => Math.random() - 0.5;
    live.list.push({ s: opt.stamp, x: Math.round(p.x + r() * j), y: Math.round(p.y + r() * j), size: Math.round(z * (last ? 1 + r() * 0.3 : 1)), flip: !!last && r() > 0, ox: p.x, oy: p.y });
  }
  function rub(p) {
    const r = opt.eraseSize / 2;
    for (const k of ['stamp', 'label', 'pin']) for (const s of L[k]) if (Math.hypot(s.x - p.x, s.y - (k === 'pin' ? 30 : 0) - p.y) < r + (s.size || 20) * 0.25) gone.add(s.id);
    for (const l of L.line) if (nearLine(l, p, r)) gone.add(l.id);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (vp.pinch) return;
    document.activeElement?.blur?.();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    const p = vp.world(e), t = opt.tool;
    hover = p;
    if (e.button !== 0 || space) { act = { type: 'pan', sx: e.clientX - vp.x, sy: e.clientY - vp.y }; return; }
    if (t === 'select') {
      const s = hitTest(p);
      if (sel !== (s?.id || null)) { sel = s?.id || null; panel(); }
      act = s ? { type: 'move', p, s } : { type: 'pan', sx: e.clientX - vp.x, sy: e.clientY - vp.y };
      paint();
      return;
    }
    act = { type: t, p };
    if (t === 'land' || t === 'paint') {
      const shape = t === 'land' ? opt.landShape : opt.paintShape;
      const base = t === 'land' ? { mode: opt.landMode } : { biome: opt.biome };
      act.base = { ...base, shape: shape === 'brush' ? 'brush' : 'poly' };
      if (shape === 'brush') { live = { kind: t === 'land' ? 'area' : 'paint', ...act.base, size: t === 'land' ? opt.landSize : opt.paintSize, pts: R(p) }; liveRelief(); } else live = { preview: shape, pts: R(p), r: { x: snap(p.x), y: snap(p.y), w: 0, h: 0 } };
    } else if (t === 'line') live = { kind: 'line', type: opt.line, size: opt.lineSize, pts: R(p) };
    else if (t === 'stamp') { live = { kind: 'stamps', list: [] }; sow(p); } else if (t === 'erase') rub(p);
    else if (t === 'measure') measured = { a: p, b: p };
    paint();
  }, { signal: ac.signal });
  canvas.addEventListener('pointermove', (e) => {
    const p = vp.world(e);
    hover = p;
    if (!act || vp.pinch) { if (!['select', 'pin', 'label', 'line', 'measure'].includes(opt.tool)) paint(); return; }
    if (act.type === 'pan') { vp.x = e.clientX - act.sx; vp.y = e.clientY - act.sy; vp.onchange(); return; }
    if (act.type === 'move') {
      const dx = Math.round(p.x - act.p.x), dy = Math.round(p.y - act.p.y), s = act.s;
      if (!act.now && Math.hypot(dx, dy) * vp.k < 4) return;
      act.now = s.kind === 'line' ? { pts: s.pts.map((v, i) => v + (i % 2 ? dy : dx)) } : { x: s.x + dx, y: s.y + dy };
    } else if (act.type === 'measure') measured.b = p;
    else if (act.type === 'erase') rub(p);
    else if (live?.kind === 'stamps') sow(p);
    else if (live?.preview === 'rect') { const a = act.p, x0 = snap(a.x), y0 = snap(a.y), x1 = snap(p.x), y1 = snap(p.y); live.r = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }; } else if (live?.pts) {
      const n = live.pts, min = live.kind === 'line' ? 11 / Math.max(vp.k, 0.5) : Math.max(5, (live.size || 30) * 0.09);
      if (Math.hypot(n.at(-2) - p.x, n.at(-1) - p.y) < min) return;
      n.push(...R(p));
      if (live.kind === 'area' || live.kind === 'paint') liveRelief();
    }
    paint();
  }, { signal: ac.signal });
  canvas.addEventListener('pointerup', (e) => {
    const a = act, l = live;
    act = live = null;
    if (!a) return;
    const o = Date.now();
    if (a.type === 'move' && a.now) { doc.patch(a.s.id, a.now); } else if (a.type === 'erase') { const ids = [...gone]; gone.clear(); if (ids.length) doc.tx(() => ids.forEach((i) => doc.del(i))); } else if (l?.kind === 'area' || l?.kind === 'paint') doc.put({ ...l, o });
    else if (l?.preview === 'rect') { const { x, y, w, h: hh } = l.r; if (w > 3 && hh > 3) doc.put({ kind: 'area', ...a.base, pts: [x, y, x + w, y, x + w, y + hh, x, y + hh], o }); } else if (l?.preview) { if (l.pts.length >= 6) doc.put({ kind: a.type === 'land' ? 'area' : 'paint', ...a.base, pts: l.pts, o }); } else if (l?.kind === 'line') { if (l.pts.length >= 4) doc.put({ ...l, o }); } else if (l?.kind === 'stamps') doc.tx(() => l.list.forEach(({ ox, oy, ...s }, i) => doc.put({ kind: 'stamp', ...s, o: o + i })));
    else if (a.type === 'label' || a.type === 'pin') {
      const id = newId(), p = vp.world(e), [x, y] = R(p);
      doc.put(a.type === 'label' ? { id, kind: 'label', t: 'Sans nom', x, y, size: opt.labelSize, style: opt.label, rot: 0, arc: 0, o } : { id, kind: 'pin', t: '', note: '', x, y, c: PINS[0], o });
      opt.tool = 'select'; sel = id; panel();
      const i = props.querySelector('input');
      i.focus(); i.select();
    }
    paint();
  }, { signal: ac.signal });
  canvas.addEventListener('pointercancel', () => { act = live = null; gone.clear(); relief(); climates(); }, { signal: ac.signal });
  canvas.addEventListener('pointerleave', () => { hover = null; paint(); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('dblclick', () => { const s = opt.tool === 'select' && sel && doc.get(sel); if (s?.kind === 'pin' && s.doc && ctx.docs().some((d) => d.id === s.doc)) ctx.open(s.doc); });
  view.addEventListener('dragover', (e) => e.preventDefault());
  view.addEventListener('drop', attempt(async (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) await setBg(f); }));
  addEventListener('keydown', (e) => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); space = true; canvas.style.cursor = 'grab'; return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); doc.del(sel); return; }
    if (e.key === 'Escape') { sel = measured = null; panel(); paint(); return; }
    const t = TOOLS.find((x) => x[3] === e.key.toLowerCase());
    if (t) setTool(t[0]);
  }, { signal: ac.signal });
  addEventListener('keyup', (e) => { if (e.key === ' ' && space) { space = false; panel(); } }, { signal: ac.signal });

  /* ---------- Changements ---------- */
  const later = debounce(() => { if (ac.signal.aborted) return; if (props.contains(document.activeElement) && document.activeElement.matches('input:not([type=range]),textarea')) return later(); panel(); }, 60);
  function onchange({ detail: { ids } }) {
    // Seul ce qui a pu changer est recalculé : le relief est l'étape la plus coûteuse.
    const before = [L.area, L.paint].map((x) => x?.map((i) => i.id).join());
    sort();
    if (sel && !doc.get(sel)) sel = null;
    const has = (k) => !ids || ids.some((i) => i.startsWith('meta:') || doc.get(i)?.kind === k);
    if (has('area') || before[0] !== L.area.map((i) => i.id).join()) relief();
    if (has('paint') || before[1] !== L.paint.map((i) => i.id).join()) climates();
    loadBg(); later(); paint();
  }
  doc.addEventListener('change', onchange);
  const ro = new ResizeObserver(() => { if (!mount.fitted) { mount.fitted = true; fit(); } paint(); });
  mount.fitted = false;
  sort(); relief(); climates(); loadBg(); panel();
  ro.observe(view);
  document.fonts.ready.then(paint);
  Promise.all(['600 40px "Grenze Gotisch"', '700 20px "Alegreya"', 'italic 500 20px "Alegreya"', '700 20px "Alegreya Sans"'].map((f) => document.fonts.load(f))).then(paint, () => {});
  if (!doc.meta.style && !doc.items.size) startDialog();
  return { destroy() { document.activeElement?.blur?.(); ac.abort(); ro.disconnect(); cancelAnimationFrame(raf); raf = 1; doc.removeEventListener('change', onchange); } };
}

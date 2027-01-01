import { clamp } from './ui.js';

/** Zoom et déplacement partagés par la carte mentale et l'éditeur de cartes. */
export class Viewport {
  constructor(el, onchange, { min = 0.1, max = 4 } = {}) {
    Object.assign(this, { el, onchange, min, max, x: 0, y: 0, k: 1, touches: new Map() });
    el.addEventListener('wheel', (e) => {
      if (e.target.closest('[contenteditable=plaintext-only]')) return;
      e.preventDefault();
      const [px, py] = this.local(e);
      // Pavé tactile : deux doigts déplacent ; molette ou pincement : zoom.
      if (!e.ctrlKey && (e.deltaX !== 0 || (e.deltaMode === 0 && Math.abs(e.deltaY) < 30))) { this.x -= e.deltaX; this.y -= e.deltaY; this.onchange(); } else this.zoomAt(px, py, Math.exp(-e.deltaY * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? 0.012 : 0.0016)));
    }, { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.touches.set(e.pointerId, this.local(e));
      if (this.touches.size === 2) { this.pinch = this.#span(); this.onpinch?.(); }
    }, true);
    el.addEventListener('pointermove', (e) => {
      if (!this.touches.has(e.pointerId)) return;
      this.touches.set(e.pointerId, this.local(e));
      if (!this.pinch || this.touches.size < 2) return;
      const s = this.#span();
      this.x += s.x - this.pinch.x; this.y += s.y - this.pinch.y;
      this.zoomAt(s.x, s.y, s.d / this.pinch.d);
      this.pinch = s;
      e.stopPropagation();
    }, true);
    const up = (e) => { this.touches.delete(e.pointerId); if (this.touches.size < 2) this.pinch = null; };
    el.addEventListener('pointerup', up, true);
    el.addEventListener('pointercancel', up, true);
  }
  #span() {
    const [a, b] = [...this.touches.values()];
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 };
  }
  local(e) { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  world(e) { const [x, y] = this.local(e); return { x: (x - this.x) / this.k, y: (y - this.y) / this.k }; }
  center() { return { x: (this.el.clientWidth / 2 - this.x) / this.k, y: (this.el.clientHeight / 2 - this.y) / this.k }; }
  zoomAt(px, py, f) {
    const k = clamp(this.k * f, this.min, this.max);
    this.x = px - ((px - this.x) * k) / this.k;
    this.y = py - ((py - this.y) * k) / this.k;
    this.k = k;
    this.onchange();
  }
  zoomBy(f) { this.zoomAt(this.el.clientWidth / 2, this.el.clientHeight / 2, f); }
  fit(x, y, w, h, pad = 70, cap = 1.2) {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    this.k = clamp(Math.min((W - pad * 2) / w, (H - pad * 2) / h), this.min, Math.min(cap, this.max));
    this.x = W / 2 - (x + w / 2) * this.k;
    this.y = H / 2 - (y + h / 2) * this.k;
    this.onchange();
  }
}

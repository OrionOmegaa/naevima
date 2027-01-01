import { h, s, fill, btn, icon, newId, toast, attempt, typing, pickImage, popmenu, ask, select, clamp } from './ui.js';
import { upload, fileUrl } from './api.js';
import { Viewport } from './viewport.js';

const COLORS = ['', '#f6c667', '#f2937a', '#e88fb1', '#b9a3ec', '#8ec5e8', '#86d0ae', '#c5d977'];
const PLAIN = new Set(['note', 'title', 'image', 'frame', 'portal']);

export function mount(root, doc, ctx) {
  const ac = new AbortController();
  const sel = new Set();
  const els = new Map();
  let editing = null;
  const plane = h('div', { class: 'plane' });
  const svg = s('svg', { class: 'links' });
  plane.append(svg);
  const board = h('div', { class: 'board', tabIndex: 0, 'aria-label': 'Carte mentale' }, plane);
  const empty = h('div', { class: 'hollow' }, h('strong', null, 'Tout commence ici'), h('p', null, 'Double-clique n’importe où pour écrire une idée, ou colle une image directement.'));
  const zoomv = h('span', { class: 'zoomv' });
  const bar = h('div', { class: 'tools top', hidden: true });
  const find = h('input', { type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher dans la carte mentale' });
  const vp = new Viewport(board, () => {
    plane.style.transform = `translate(${vp.x}px,${vp.y}px) scale(${vp.k})`;
    const g = 28 * vp.k * (vp.k < 0.5 ? 4 : 1);
    board.style.backgroundSize = `${g}px ${g}px`;
    board.style.backgroundPosition = `${vp.x}px ${vp.y}px`;
    zoomv.textContent = `${Math.round(vp.k * 100)} %`;
    try { sessionStorage.setItem(`vp-${doc.id}`, JSON.stringify([vp.x, vp.y, vp.k])); } catch { /* stockage indisponible */ }
  }, { min: 0.08, max: 3 });
  const fit = () => {
    const ns = nodes();
    if (!ns.length) { vp.x = board.clientWidth / 2; vp.y = board.clientHeight / 2; vp.k = 1; return vp.onchange(); }
    const b = bounds(ns);
    vp.fit(b.x, b.y, b.w, b.h);
  };
  fill(root, board, empty,
    h('div', { class: 'tools v', role: 'toolbar', 'aria-label': 'Ajouter' },
      btn('Idée', () => addAt('note'), { icon: 'note', bare: true, class: 'quiet' }),
      btn('Grand titre', () => addAt('title'), { icon: 'title', bare: true, class: 'quiet' }),
      btn('Image', attempt(async () => { const f = await pickImage(); if (f) await addImage(f, vp.center()); }), { icon: 'image', bare: true, class: 'quiet' }),
      btn('Zone pour regrouper', () => addAt('frame'), { icon: 'frame', bare: true, class: 'quiet' }),
      btn('Lien vers une langue ou une carte', (e) => pickPortal(e.currentTarget), { icon: 'portal', bare: true, class: 'quiet' })),
    bar, h('div', { class: 'finder' }, find),
    h('p', { class: 'hint' }, 'Glisse le fond pour te déplacer. Maj + glisser pour sélectionner. Tire un rond pour relier.'),
    h('div', { class: 'tools br' },
      btn('Dézoomer', () => vp.zoomBy(0.8), { class: 'quiet', title: 'Dézoomer' }), zoomv, btn('Zoomer', () => vp.zoomBy(1.25), { class: 'quiet', icon: 'plus', bare: true }),
      btn('Tout voir', fit, { class: 'quiet', icon: 'fit', bare: true })));
  const minus = root.querySelector('.tools.br .btn');
  minus.setAttribute('aria-label', 'Dézoomer');
  minus.querySelector('span').textContent = '−';

  const nodes = () => doc.all().filter((i) => PLAIN.has(i.kind));
  const size = (n) => { const e = els.get(n.id); return { x: n.x, y: n.y, w: e?.offsetWidth || n.w || 220, h: e?.offsetHeight || n.h || 80 }; };
  const bounds = (ns) => {
    const b = ns.map(size);
    const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y));
    return { x, y, w: Math.max(...b.map((r) => r.x + r.w)) - x, h: Math.max(...b.map((r) => r.y + r.h)) - y };
  };
  const topZ = () => nodes().reduce((m, n) => Math.max(m, n.z || 0), 0) + 1;

  /* ---------- Affichage ---------- */
  function drawNode(n) {
    let el = els.get(n.id);
    if (editing?.id === n.id) { place(el, n); return; }
    if (!el) {
      el = h('div', { data: { id: n.id } });
      els.set(n.id, el);
      plane.append(el);
      ro.observe(el);
    }
    el.className = `node ${{ note: 'note', title: 'heading', image: 'pic', frame: 'zone', portal: 'gateway' }[n.kind]}${n.kind === 'note' && n.c ? ' tint' : ''}`;
    n.c ? el.style.setProperty('--k', n.c) : el.style.removeProperty('--k');
    const part = (cls, text, ph) => h('div', { class: cls, data: { f: cls, ph } }, text || '');
    const kids = {
      note: () => [part('t', n.t, 'Titre'), part('b', n.b, 'Texte')],
      title: () => part('t', n.t, 'Titre'),
      frame: () => part('t', n.t, 'Nom de la zone'),
      image: () => [h('img', { src: fileUrl(n.file), alt: n.t || 'Image', draggable: false, style: { height: `${n.h}px` } }), part('t', n.t, 'Légende')],
      portal: () => { const d = ctx.docs().find((x) => x.id === n.doc); return [icon(d ? ctx.typeIcon(d.type) : 'close'), h('strong', null, d?.title || 'Document introuvable'), d && btn('Ouvrir', () => ctx.open(n.doc), { class: 'quiet' })]; },
    }[n.kind]();
    fill(el, kids, n.kind !== 'frame' && ['n', 'e', 's', 'w'].map((d) => h('span', { class: `dot ${d}` })), h('span', { class: 'grip' }));
    place(el, n);
  }
  function place(el, n) {
    el.style.left = `${n.x}px`; el.style.top = `${n.y}px`;
    el.style.width = n.kind === 'title' ? 'max-content' : `${n.w || 230}px`;
    el.style.height = n.kind === 'frame' ? `${n.h}px` : '';
    el.style.fontSize = n.kind === 'title' ? `${n.s || 56}px` : '';
    el.style.zIndex = n.kind === 'frame' ? 0 : 1000 + (n.z || 1);
  }
  const edge = (a, b) => {
    const dx = b.x + b.w / 2 - a.x - a.w / 2, dy = b.y + b.h / 2 - a.y - a.h / 2;
    return Math.abs(dx) - (a.w + b.w) / 2 > Math.abs(dy) - (a.h + b.h) / 2
      ? { x: dx > 0 ? a.x + a.w : a.x, y: a.y + a.h / 2, nx: Math.sign(dx), ny: 0 } : { x: a.x + a.w / 2, y: dy > 0 ? a.y + a.h : a.y, nx: 0, ny: Math.sign(dy) || 1 };
  };
  function curve(a, b) {
    const p = edge(a, b), q = edge(b, a);
    const d = clamp(Math.hypot(q.x - p.x, q.y - p.y) * 0.42, 20, 180);
    const c1 = [p.x + p.nx * d, p.y + p.ny * d], c2 = [q.x + q.nx * d, q.y + q.ny * d];
    return { d: `M${p.x} ${p.y}C${c1} ${c2} ${q.x} ${q.y}`, p, q, mx: (p.x + 3 * c1[0] + 3 * c2[0] + q.x) / 8, my: (p.y + 3 * c1[1] + 3 * c2[1] + q.y) / 8 };
  }
  const head = (q) => `M${q.x} ${q.y}L${q.x + q.nx * 15 + q.ny * 7.5} ${q.y + q.ny * 15 + q.nx * 7.5}L${q.x + q.nx * 15 - q.ny * 7.5} ${q.y + q.ny * 15 - q.nx * 7.5}Z`;
  let pending = 0;
  const drawLinks = () => { pending ||= requestAnimationFrame(() => {
    pending = 0;
    svg.replaceChildren(...doc.all('link').flatMap((l) => {
      const A = doc.get(l.a), B = doc.get(l.b);
      if (!A || !B) return [];
      const c = curve(size(live(A)), size(live(B)));
      return s('g', { 'data-id': l.id, class: sel.has(l.id) ? 'on' : '', style: l.c ? `--k:${l.c}` : null },
        s('path', { class: 'hit', d: c.d }), s('path', { class: 'ln', d: c.d, 'stroke-dasharray': l.dash ? '9 8' : null }),
        (l.dir ?? 1) > 0 && s('path', { class: 'hd', d: head(c.q) }), l.dir === 2 && s('path', { class: 'hd', d: head(c.p) }),
        l.t && s('text', { x: c.mx, y: c.my + 5 }, l.t));
    }));
    if (temp) svg.append(s('path', { class: 'ln', d: temp, style: 'stroke:var(--accent)' }));
  }); };
  const moved = new Map();
  let temp = null;
  const live = (n) => (moved.has(n.id) ? { ...n, ...moved.get(n.id) } : n);
  const ro = new ResizeObserver(drawLinks);
  function draw(ids) {
    for (const id of ids || [...els.keys(), ...doc.items.keys()]) {
      const n = doc.get(id);
      if (n && PLAIN.has(n.kind)) drawNode(n);
      else if (!n && els.has(id)) { ro.unobserve(els.get(id)); els.get(id).remove(); els.delete(id); if (editing?.id === id) editing = null; }
      if (!n) sel.delete(id);
    }
    empty.hidden = nodes().length > 0;
    mark();
  }
  function mark() {
    for (const [id, el] of els) { el.classList.toggle('on', sel.has(id)); el.classList.toggle('solo', sel.size === 1 && sel.has(id)); }
    drawLinks();
    drawBar();
  }
  const pick = (ids, keep) => { if (!keep) sel.clear(); for (const i of ids) sel.add(i); mark(); };
  function drawBar() {
    const items = [...sel].map((i) => doc.get(i)).filter(Boolean);
    bar.hidden = !items.length || !!editing;
    if (bar.hidden) return;
    const links = items.filter((i) => i.kind === 'link'), one = items.length === 1 && items[0];
    const each = (ch) => doc.tx(() => items.forEach((i) => doc.patch(i.id, ch)));
    fill(bar,
      items.some((i) => !['image', 'portal'].includes(i.kind)) && COLORS.map((c) => h('button', { type: 'button', class: 'sw', style: { '--c': c || 'var(--raise)' }, 'aria-label': c ? `Couleur ${c}` : 'Sans couleur', 'aria-pressed': String(items.every((i) => (i.c || '') === c)), onclick: () => each({ c }) })),
      h('hr'),
      one && one.kind !== 'link' && one.kind !== 'portal' && btn('Écrire', () => edit(one.id), { icon: 'edit', bare: true, class: 'quiet' }),
      one?.kind === 'title' && [btn('Plus petit', () => doc.patch(one.id, { s: Math.max(20, (one.s || 56) / 1.25) }), { class: 'quiet', title: 'Plus petit' }), btn('Plus grand', () => doc.patch(one.id, { s: Math.min(320, (one.s || 56) * 1.25) }), { class: 'quiet' })],
      links.length === items.length && [
        one && btn('Texte du lien', attempt(async () => { const v = await ask('Texte du lien', [{ name: 't', label: 'Ce que ce lien veut dire', value: one.t || '', optional: true, placeholder: 'Ex. : est l’ennemi de' }], 'Enregistrer'); if (v) doc.patch(one.id, v); }), { icon: 'edit', bare: true, class: 'quiet' }),
        btn('Pointillés', () => each({ dash: !items[0].dash }), { icon: 'dash', bare: true, class: 'quiet', on: !!items[0].dash }),
        select([['1', 'Flèche simple'], ['2', 'Double flèche'], ['0', 'Sans flèche']], String(items[0].dir ?? 1), (v) => each({ dir: +v }), { 'aria-label': 'Flèches', style: { width: '145px' } })],
      !links.length && [
        btn('Dupliquer (Ctrl+D)', duplicate, { icon: 'copy', bare: true, class: 'quiet' }),
        btn('Mettre devant', () => each({ z: topZ() }), { icon: 'front', bare: true, class: 'quiet' }),
        btn('Mettre derrière', () => each({ z: Math.min(0, ...nodes().map((n) => n.z || 0)) - 1 }), { icon: 'back', bare: true, class: 'quiet' })],
      btn('Supprimer (Suppr)', remove, { icon: 'trash', bare: true, class: 'quiet' }));
  }

  /* ---------- Actions ---------- */
  function add(kind, x, y, extra = {}) {
    const base = { note: { w: 230 }, title: { s: 56 }, frame: { w: 480, h: 320 }, portal: { w: 290 } }[kind] || {};
    return doc.put({ id: newId(), kind, x: Math.round(x), y: Math.round(y), z: topZ(), ...base, ...extra });
  }
  function addAt(kind, at = vp.center()) {
    const w = { note: 115, title: 60, frame: 240 }[kind] || 0;
    const id = add(kind, at.x - w, at.y - (kind === 'frame' ? 160 : 30));
    pick([id]);
    edit(id);
  }
  function pickPortal(anchor) {
    const list = ctx.docs();
    if (!list.length) return toast('Crée d’abord une langue, une carte ou une autre carte mentale.');
    popmenu(anchor, list.map((d) => ({ label: d.title, icon: ctx.typeIcon(d.type), run: () => { const c = vp.center(); pick([add('portal', c.x - 145, c.y - 30, { doc: d.id })]); } })));
  }
  async function addImage(file, at) {
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.type)) throw new Error('Cette image doit être en PNG, JPEG, GIF ou WebP.');
    const bmp = await createImageBitmap(file).catch(() => { throw new Error('Cette image est illisible.'); });
    const k = Math.min(1, 380 / bmp.width, 420 / bmp.height);
    const w = Math.round(bmp.width * k), hh = Math.round(bmp.height * k);
    bmp.close();
    const id = await upload(ctx.pid, file);
    if (ac.signal.aborted) return;
    pick([add('image', at.x - w / 2, at.y - hh / 2, { file: id, w, h: hh })]);
  }
  function remove() {
    doc.tx(() => {
      for (const l of doc.all('link')) if (sel.has(l.a) || sel.has(l.b)) doc.del(l.id);
      for (const id of [...sel]) doc.del(id);
    });
  }
  function duplicate() {
    const map = new Map();
    doc.tx(() => {
      for (const id of sel) { const n = doc.get(id); if (n && PLAIN.has(n.kind)) map.set(id, doc.put({ ...n, id: newId(), x: n.x + 36, y: n.y + 36, z: topZ() })); }
      for (const l of doc.all('link')) if (map.has(l.a) && map.has(l.b)) doc.put({ ...l, id: newId(), a: map.get(l.a), b: map.get(l.b) });
    });
    if (map.size) pick(map.values());
  }
  function child() {
    const n = doc.get([...sel][0]);
    if (!n || !PLAIN.has(n.kind) || n.kind === 'frame') return;
    const r = size(n);
    const kids = doc.all('link').filter((l) => l.a === n.id).length;
    let id;
    doc.tx(() => {
      id = add('note', r.x + r.w + 110, r.y + kids * 110, { c: n.kind === 'note' ? n.c : '' });
      doc.put({ kind: 'link', a: n.id, b: id });
    });
    pick([id]);
    edit(id);
  }
  function edit(id, which = 't') {
    stopEdit();
    const n = doc.get(id), el = els.get(id);
    if (!n || n.kind === 'portal' || !el) return;
    const parts = [...el.querySelectorAll('[data-f]')];
    editing = { id, parts };
    for (const p of parts) {
      p.contentEditable = 'plaintext-only';
      p.onkeydown = (e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || n.kind !== 'note'))) { e.preventDefault(); stopEdit(); board.focus(); } else if (e.key === 'Enter' && p.dataset.f === 't') { e.preventDefault(); parts[1]?.focus(); }
        e.stopPropagation();
      };
      p.onblur = () => setTimeout(() => { if (editing?.id === id && !parts.includes(document.activeElement)) stopEdit(); });
    }
    const f = parts.find((p) => p.dataset.f === which) || parts[0];
    f.focus();
    getSelection().selectAllChildren(f);
    if (f.textContent) getSelection().collapseToEnd();
    drawBar();
  }
  function stopEdit() {
    if (!editing) return;
    const { id, parts } = editing;
    editing = null;
    const n = doc.get(id);
    if (!n) return;
    const ch = Object.fromEntries(parts.map((p) => [p.dataset.f, p.innerText.replace(/\n$/, '')]));
    const same = Object.entries(ch).every(([k, v]) => (n[k] || '') === v);
    if (same) { drawNode(n); mark(); } else doc.patch(id, ch);
  }

  /* ---------- Souris et tactile ---------- */
  let act = null;
  vp.onpinch = () => { cancelAct(); };
  function cancelAct() { if (act?.box) act.box.remove(); act = null; temp = null; moved.clear(); board.classList.remove('pan'); draw(); }
  board.addEventListener('pointerdown', (e) => {
    if (e.target.closest('[contenteditable=plaintext-only],.btn') || vp.pinch) return;
    stopEdit();
    if (e.button === 2) return;
    board.focus({ preventScroll: true });
    board.setPointerCapture(e.pointerId);
    const p = vp.world(e), nodeEl = e.target.closest('.node'), id = nodeEl?.dataset.id || e.target.closest('g[data-id]')?.dataset.id;
    if (e.button === 1 || !id) {
      if (e.shiftKey && e.button === 0) { act = { type: 'box', p, box: h('div', { class: 'marquee' }), keep: new Set(sel) }; plane.append(act.box); } else { act = { type: 'pan', sx: e.clientX - vp.x, sy: e.clientY - vp.y }; board.classList.add('pan'); if (e.button === 0) pick([]); }
      return;
    }
    if (e.target.classList.contains('dot')) { act = { type: 'link', from: id }; return; }
    if (e.target.classList.contains('grip')) { act = { type: 'size', id, p, n: doc.get(id) }; return; }
    if (e.shiftKey) { sel.has(id) ? sel.delete(id) : sel.add(id); mark(); return; }
    if (!sel.has(id)) pick([id]);
    if (!nodeEl) return;
    const group = new Set([...sel].filter((i) => els.has(i)));
    for (const i of [...group]) {
      const f = doc.get(i);
      if (f.kind === 'frame') for (const n of nodes()) { const r = size(n); if (n.id !== i && r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.w && r.y + r.h <= f.y + f.h) group.add(n.id); }
    }
    act = { type: 'move', p, group: [...group].map((i) => doc.get(i)) };
  }, { signal: ac.signal });
  board.addEventListener('pointermove', (e) => {
    if (!act || vp.pinch) return;
    const p = vp.world(e);
    if (act.type === 'pan') { vp.x = e.clientX - act.sx; vp.y = e.clientY - act.sy; vp.onchange(); } else if (act.type === 'move') {
      const dx = p.x - act.p.x, dy = p.y - act.p.y;
      if (!act.go && Math.hypot(dx, dy) * vp.k < 4) return;
      act.go = true;
      for (const n of act.group) { const m = { x: Math.round(n.x + dx), y: Math.round(n.y + dy) }; moved.set(n.id, m); place(els.get(n.id), { ...n, ...m }); }
      drawLinks();
    } else if (act.type === 'size') {
      const n = act.n, dx = p.x - act.p.x, dy = p.y - act.p.y;
      let m;
      if (n.kind === 'title') m = { s: clamp((n.s || 56) * (1 + dx / 220), 18, 320) };
      else if (n.kind === 'image') { const w = clamp(n.w + dx, 60, 2400); m = { w: Math.round(w), h: Math.round((n.h * w) / n.w) }; } else m = { w: Math.round(clamp((n.w || 230) + dx, 120, 4000)), ...(n.kind === 'frame' ? { h: Math.round(clamp(n.h + dy, 90, 4000)) } : {}) };
      moved.set(n.id, m);
      const el = els.get(n.id);
      place(el, { ...n, ...m });
      if (m.h && n.kind === 'image') el.querySelector('img').style.height = `${m.h}px`;
      drawLinks();
    } else if (act.type === 'link') {
      temp = curve(size(doc.get(act.from)), { x: p.x, y: p.y, w: 1, h: 1 }).d;
      act.p = p;
      drawLinks();
    } else if (act.type === 'box') {
      const x = Math.min(p.x, act.p.x), y = Math.min(p.y, act.p.y), w = Math.abs(p.x - act.p.x), hh = Math.abs(p.y - act.p.y);
      Object.assign(act.box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px` });
      pick([...act.keep, ...nodes().filter((n) => { const r = size(n); return r.x < x + w && r.x + r.w > x && r.y < y + hh && r.y + r.h > y && !(n.kind === 'frame' && (r.x < x || r.y < y)); }).map((n) => n.id)]);
    }
  }, { signal: ac.signal });
  const end = (e) => {
    const a = act;
    if (!a) return;
    act = null;
    board.classList.remove('pan');
    a.box?.remove();
    if (moved.size) { const m = [...moved]; moved.clear(); doc.tx(() => m.forEach(([id, ch]) => doc.patch(id, ch))); }
    if (a.type === 'link') {
      temp = null;
      const to = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest?.('.node')).find((x) => x && !x.classList.contains('zone'))?.dataset.id;
      if (to && to !== a.from) {
        if (!doc.all('link').some((l) => l.a === a.from && l.b === to)) pick([doc.put({ kind: 'link', a: a.from, b: to })]);
      } else if (!to && a.p) {
        let id;
        doc.tx(() => { id = add('note', a.p.x - 115, a.p.y - 20); doc.put({ kind: 'link', a: a.from, b: id }); });
        pick([id]);
        edit(id);
      }
      drawLinks();
    }
  };
  board.addEventListener('pointerup', end, { signal: ac.signal });
  board.addEventListener('pointercancel', cancelAct, { signal: ac.signal });
  board.addEventListener('dblclick', (e) => {
    // La capture du pointeur redirige l'événement vers le fond : on cherche l'élément réel.
    const t = document.elementFromPoint(e.clientX, e.clientY);
    if (t?.closest('.btn,[contenteditable=plaintext-only]')) return;
    const el = t?.closest('.node'), id = el?.dataset.id;
    if (id) { const n = doc.get(id); n.kind === 'portal' ? ctx.open(n.doc) : edit(id, t.closest('[data-f]')?.dataset.f || (n.kind === 'note' && n.t ? 'b' : 't')); } else if (!t?.closest('g[data-id]')) addAt('note', vp.world(e));
  }, { signal: ac.signal });
  board.addEventListener('dragover', (e) => e.preventDefault());
  board.addEventListener('drop', attempt(async (e) => {
    e.preventDefault();
    const p = vp.world(e);
    for (const [i, f] of [...e.dataTransfer.files].entries()) await addImage(f, { x: p.x + i * 40, y: p.y + i * 40 });
  }));
  addEventListener('paste', attempt(async (e) => {
    if (typing(e)) return;
    const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
    const c = vp.center();
    if (f) { e.preventDefault(); return addImage(f, c); }
    const t = e.clipboardData.getData('text/plain').trim();
    if (!t) return;
    const [first, ...rest] = t.split('\n');
    const short = first.length <= 80;
    pick([add('note', c.x - 115, c.y - 30, { t: short ? first : '', b: short ? rest.join('\n').trim() : t })]);
  }), { signal: ac.signal });
  addEventListener('keydown', (e) => {
    if (typing(e) || document.querySelector('.popmenu') || e.altKey) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (k === 'delete' || k === 'backspace') { if (sel.size) { e.preventDefault(); remove(); } } else if (mod && k === 'd') { e.preventDefault(); duplicate(); } else if (mod && k === 'a') { e.preventDefault(); pick(nodes().map((n) => n.id)); } else if (k === 'escape') pick([]);
    else if (k === 'tab' && sel.size === 1 && board.contains(document.activeElement)) { e.preventDefault(); child(); } else if (k === 'enter' && sel.size === 1 && board.contains(document.activeElement)) { e.preventDefault(); edit([...sel][0]); } else if (k.startsWith('arrow') && sel.size && document.activeElement === board) {
      e.preventDefault();
      const d = e.shiftKey ? 20 : 4, dx = { arrowleft: -d, arrowright: d }[k] || 0, dy = { arrowup: -d, arrowdown: d }[k] || 0;
      doc.tx(() => { for (const id of sel) { const n = doc.get(id); if (PLAIN.has(n.kind)) doc.patch(id, { x: n.x + dx, y: n.y + dy }); } });
    }
  }, { signal: ac.signal });
  let hit = 0;
  const norm = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  find.addEventListener('input', () => { hit = 0; });
  find.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !find.value.trim()) return;
    const q = norm(find.value.trim());
    const r = nodes().filter((n) => norm(`${n.t || ''} ${n.b || ''}`).includes(q));
    if (!r.length) return toast('Rien trouvé dans cette carte mentale.');
    const n = r[hit++ % r.length], b = size(n);
    pick([n.id]);
    vp.fit(b.x, b.y, b.w, b.h, 200, 1);
  });

  const onchange = (e) => draw(e.detail.ids?.filter((i) => !i.startsWith('meta:')));
  doc.addEventListener('change', onchange);
  draw();
  let keep;
  try { keep = JSON.parse(sessionStorage.getItem(`vp-${doc.id}`)); } catch { /* rien à restaurer */ }
  if (keep) { [vp.x, vp.y, vp.k] = keep; vp.onchange(); } else requestAnimationFrame(fit);
  return { destroy() { stopEdit(); ac.abort(); ro.disconnect(); doc.removeEventListener('change', onchange); cancelAnimationFrame(pending); } };
}

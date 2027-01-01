// Petites briques d'interface partagées.
const SVGNS = 'http://www.w3.org/2000/svg';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && !['list', 'form', 'role'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c);
}
export function fill(el, ...kids) { el.replaceChildren(); add(el, kids); return el; }
export function s(tag, props, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  add(el, kids);
  return el;
}

const ICONS = {
  board: 'M4 5h6v5H4zM14 14h6v5h-6zM14 4h6v4h-6zM10 7.500h4M7 10v6.500h7',
  lang: 'M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9M8.500 8h5M19.500 7v13',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  copy: 'M8 8h11v12H8zM5 16V4h11', undo: 'M9 6L4 11l5 5M4 11h10a6 6 0 0 1 0 9h-3', redo: 'M15 6l5 5-5 5M20 11H10a6 6 0 0 0 0 9h3',
  note: 'M5 4h14v11l-5 5H5zM19 15h-5v5M8 8.500h8M8 12h5', title: 'M5 7V5h14v2M12 5v14M9 19h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9.500h.01', frame: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',
  portal: 'M14 4h6v6M20 4l-9 9M10 5H5v14h14v-5', fit: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M9 12h6M12 9v6',
  front: 'M4 4h10v10H4zM17 9h3v11H9v-3', back: 'M10 10h10v10H10zM7 14H4V4h10v3',
  link: 'M5 19L19 5M12 5h7v7', dash: 'M3 12h4M10 12h4M17 12h4', menu: 'M4 7h16M4 12h16M4 17h16',
  palette: 'M12 3a9 9 0 1 0 0 18c2 0 2-1.500 1.300-2.500-.8-1.300 0-2.500 1.700-2.500h2a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.500 12h.01M9.500 8h.01M14.500 8h.01M17 11h.01',
  users: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 4.500a3.500 3.500 0 0 1 0 6M17.500 14.500c2.300.7 3.500 2.500 3.500 5.500',
  home: 'M4 11l8-7 8 7v9h-6v-6h-4v6H4z', out: 'M14 4h6v16h-6M4 12h11M11 8l4 4-4 4', edit: 'M4 20l1-5L16 4l4 4L9 19z',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20', down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  hand: 'M5 3l14 8-6 2-3 6z', brush: 'M14 4l6 6-8 7-5-5zM7 12c-3 1-2 5-4 7 3 1 8 1 9-2', eraser: 'M9 19l-5-5L14 4l6 6-9 9zM8 20h12M9 9l6 6',
  lasso: 'M5 15c-3-4 0-10 7-10s10 5 7 9-10 5-14 1zM6 15c-1 2 0 4 2 5', rect: 'M4 6h16v12H4z',
  forest: 'M9 4l5 8h-3l3 5H4l3-5H4zM9 17v4M17 9l3.500 6h-2l2 4h-5M17.500 19v2', river: 'M6 3c6 4-2 7 4 10s2 5 6 8M12 3c5 4-1 7 4 10s2 4 4 6',
  mountain: 'M3 19l6-12 4 7 2-3 6 8zM7.500 10.500l1.500 1.500 1.500-1.500', text: 'M5 19L11 5h2l6 14M7.500 14h9', pin: 'M12 21c-5-6-7-8-7-11.500a7 7 0 0 1 14 0C19 13 17 15 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  ruler: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01M15 9h.01M9 15h.01', gear: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 18.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  flip: 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', key: 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h9M18 12v4M15 12v3',
};
export const icon = (name) => s('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, s('path', { d: ICONS[name] || '' }));

export function btn(label, onclick, o = {}) {
  return h('button', {
    type: o.type || 'button', class: `btn ${o.class || ''}`, onclick, disabled: o.disabled,
    title: o.title || (o.bare ? label : null), 'aria-label': o.bare ? label : null,
    'aria-pressed': o.on == null ? null : String(o.on),
  }, o.icon && icon(o.icon), !o.bare && h('span', null, label));
}
let uid = 0;
export function field(label, input, hint) {
  input.id ||= `f${++uid}`;
  return h('div', { class: 'field' }, h('label', { htmlFor: input.id }, label), input, hint && h('small', null, hint));
}
export const input = (o = {}) => h('input', { type: 'text', autocomplete: 'off', ...o });
export function select(options, value, onchange, o = {}) {
  const el = h('select', { ...o, onchange: () => onchange?.(el.value) },
    options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  return el;
}
export function range(label, value, min, max, step, oninput, onchange, fmt = (v) => v) {
  const out = h('output', null, fmt(value));
  const el = h('input', { type: 'range', min, max, step, oninput: () => { out.textContent = fmt(+el.value); oninput?.(+el.value); }, onchange: () => onchange?.(+el.value) });
  el.value = value;
  const f = field(label, el);
  f.firstChild.append(out);
  f.classList.add('range');
  return f;
}

export function toast(msg, bad) {
  const t = h('div', { class: `toast${bad ? ' bad' : ''}` }, msg);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.classList.add('bye'), bad ? 5200 : 3200);
  setTimeout(() => t.remove(), bad ? 5600 : 3600);
}
/** Lance une action et affiche l'erreur s'il y en a une. */
export const attempt = (fn) => async (...a) => {
  try { return await fn(...a); } catch (e) { toast(e.message, true); }
};

export function dialog(title, build, o = {}) {
  const d = h('dialog', { class: `dialog ${o.class || ''}` });
  const close = () => d.close();
  fill(d, h('header', null, h('h2', null, title), btn('Fermer', close, { icon: 'close', bare: true, class: 'quiet' })), build(close, d));
  d.addEventListener('close', () => { d.remove(); o.onclose?.(); });
  d.addEventListener('pointerdown', (e) => { if (e.target === d) close(); });
  document.getElementById('layer').append(d);
  d.showModal();
  return d;
}
/** Petit formulaire : résout avec les valeurs, ou null si fermé. */
export function ask(title, fields, action) {
  return new Promise((done) => {
    let out = null;
    dialog(title, (close) => {
      const els = fields.map((f) => {
        const el = f.options ? select(f.options, f.value)
          : f.long ? h('textarea', { rows: 3, value: f.value || '', maxLength: f.max || 2000, placeholder: f.placeholder || '' })
            : input({ value: f.value || '', maxLength: f.max || 80, required: !f.optional, placeholder: f.placeholder || '', type: f.type || 'text' });
        return [f, el];
      });
      return h('form', { onsubmit: (e) => { e.preventDefault(); out = Object.fromEntries(els.map(([f, el]) => [f.name, el.value.trim()])); close(); } },
        els.map(([f, el]) => field(f.label, el, f.hint)),
        h('footer', null, btn('Annuler', close, { class: 'quiet' }), btn(action, null, { type: 'submit', class: 'main' })));
    }, { onclose: () => done(out) });
  });
}
export function confirmBox(title, msg, action) {
  return new Promise((done) => {
    let ok = false;
    dialog(title, (close) => h('div', null, h('p', null, msg),
      h('footer', null, btn('Annuler', close, { class: 'quiet' }), btn(action, () => { ok = true; close(); }, { class: 'danger' }))),
    { onclose: () => done(ok) });
  });
}
export function popmenu(anchor, items) {
  document.querySelector('.popmenu')?.remove();
  const r = anchor.getBoundingClientRect();
  const m = h('div', { class: 'popmenu', role: 'menu' }, items.filter(Boolean).map((i) =>
    h('button', { type: 'button', role: 'menuitem', class: i.danger ? 'danger' : '', onclick: () => { m.remove(); i.run(); } }, i.icon && icon(i.icon), i.label)));
  document.getElementById('layer').append(m);
  m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8))}px`;
  m.style.top = `${r.bottom + 4 + m.offsetHeight > innerHeight ? Math.max(8, r.top - m.offsetHeight - 4) : r.bottom + 4}px`;
  const off = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); removeEventListener('keydown', off, true); anchor.focus?.(); } };
  addEventListener('pointerdown', off, true);
  addEventListener('keydown', off, true);
  m.querySelector('button')?.focus();
}
export const avatar = (u, on) => h('span', { class: `avatar${on ? ' on' : ''}`, style: { '--c': u.color }, title: u.name + (on ? ' (en ligne)' : '') }, [...u.name][0].toUpperCase());

export const newId = () => crypto.getRandomValues(new Uint32Array(3)).reduce((a, n) => a + n.toString(36).padStart(7, '0'), '').slice(0, 16);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const typing = (e) => !!e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false]),dialog');
const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
export function ago(t) {
  const d = (t - Date.now()) / 1000;
  for (const [u, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(d) >= n) return rtf.format(Math.round(d / n), u);
  return 'à l’instant';
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
export function download(name, blob) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const pickImage = () => pickFile('image/png,image/jpeg,image/webp,image/gif');
export function pickFile(accept) {
  return new Promise((done) => {
    const i = h('input', { type: 'file', accept });
    i.onchange = () => done(i.files[0] || null);
    i.addEventListener('cancel', () => done(null));
    i.click();
  });
}

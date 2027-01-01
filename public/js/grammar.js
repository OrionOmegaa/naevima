// Le moteur des langues : formes, tri, traduction, invention de mots. Aucune dépendance au navigateur.
export const DEFAULTS = {
  persons: [['p1', 'je'], ['p2', 'tu'], ['p3', 'il, elle'], ['p4', 'nous'], ['p5', 'vous'], ['p6', 'ils, elles']].map(([id, n]) => ({ id, n })),
  tenses: [['t1', 'Présent'], ['t2', 'Passé'], ['t3', 'Futur']].map(([id, n]) => ({ id, n })),
  numbers: [['n1', 'Singulier'], ['n2', 'Pluriel']].map(([id, n]) => ({ id, n })),
  cases: [['c1', 'Forme simple']].map(([id, n]) => ({ id, n })),
  rules: [],
  gen: { c: 'p t k m n l r s v', v: 'a e i o u', pat: 'CV CVC V', min: 2, max: 3 },
};
export const AXES = { verb: { cols: 'tenses', rows: 'persons' }, noun: { cols: 'numbers', rows: 'cases' }, adj: { cols: 'numbers', rows: 'cases' } };
export const metaOf = (meta, key) => meta[key] ?? DEFAULTS[key];
export const fold = (t) => (t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function soundRules(word, rules) {
  for (const r of rules) {
    if (!r.from) continue;
    const start = r.from.startsWith('^'), end = r.from.length > 1 && r.from.endsWith('$');
    const core = r.from.slice(start ? 1 : 0, end ? -1 : undefined);
    if (core) word = word.replace(new RegExp((start ? '^' : '') + esc(core) + (end ? '$' : ''), 'gu'), () => r.to || '');
  }
  return word;
}
/** Le modèle choisi, sinon celui dont la terminaison colle le mieux. */
export function modelFor(word, models) {
  const fit = models.filter((m) => m.cls === word.pos);
  return fit.find((m) => m.id === word.model)
    || fit.filter((m) => word.w.endsWith(m.ending || '')).sort((a, b) => (b.ending || '').length - (a.ending || '').length)[0] || null;
}
export const stemOf = (w, ending) => (ending && w.endsWith(ending) ? w.slice(0, -ending.length) : w);
/** ~ = radical, * = mot entier. */
export function formOf(word, model, key, rules = []) {
  if (word.irr?.[key]) return { f: word.irr[key], odd: true };
  const pat = model?.forms?.[key];
  if (!pat) return null;
  const stem = stemOf(word.w, model.ending);
  return { f: soundRules(pat.replace(/[~*]/g, (c) => (c === '~' ? stem : word.w)), rules), stem };
}
export function tokenize(text, letters) {
  const sorted = letters.filter((l) => l.l).sort((a, b) => b.l.length - a.l.length);
  const out = [];
  const low = text.toLowerCase();
  for (let i = 0; i < text.length;) {
    const hit = sorted.find((l) => low.startsWith(l.l.toLowerCase(), i));
    const ch = hit ? text.slice(i, i + hit.l.length) : String.fromCodePoint(text.codePointAt(i));
    out.push({ ch, letter: hit || null });
    i += ch.length;
  }
  return out;
}
export function sorter(letters) {
  if (!letters.length) return (a, b) => a.w.localeCompare(b.w, 'fr');
  const order = new Map(letters.map((l, i) => [l.id, i]));
  const memo = new Map();
  const key = (w) => { if (!memo.has(w)) memo.set(w, tokenize(w, letters).map((t) => (t.letter ? order.get(t.letter.id) : 1000 + t.ch.codePointAt(0)))); return memo.get(w); };
  return (a, b) => {
    const x = key(a.w), y = key(b.w);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
    return x.length - y.length;
  };
}
const ARTICLE = /^(?:l['’]|(?:le|la|les|un|une|des|du|de)\s+)/i;
export const senses = (tr) => (tr || '').split(/[,;/]/).map((t) => t.trim()).filter(Boolean);
export const splitWords = (t) => t.match(/[\p{L}\p{M}\p{N}-]+['’]?|[^\s\p{L}\p{M}\p{N}]/gu) || [];

/** Mot à mot du français vers la langue. */
export function toLang(text, words) {
  const index = new Map();
  for (const w of words) for (const t of senses(w.tr)) for (const k of [fold(t), fold(t.replace(ARTICLE, ''))]) if (k && !index.has(k)) index.set(k, w);
  const parts = splitWords(text);
  const out = [];
  for (let i = 0; i < parts.length;) {
    let n = Math.min(4, parts.length - i), hit;
    for (; n > 0; n--) {
      const k = fold(parts.slice(i, i + n).join(' ').replace(/(['’]) /g, '$1'));
      hit = index.get(k) || (k.length > 3 && /[sx]$/.test(k) && index.get(k.slice(0, -1)));
      if (hit) break;
    }
    if (hit) { out.push({ src: parts.slice(i, i + n).join(' '), out: hit.w, word: hit }); i += n; } else { out.push({ src: parts[i], out: parts[i], punct: !/[\p{L}\p{N}]/u.test(parts[i]), word: null }); i++; }
  }
  return out;
}
/** Toutes les formes connues, pour reconnaître un mot conjugué ou décliné. */
export function formIndex(words, models, meta) {
  const index = new Map();
  const put = (f, v) => { const k = f.toLowerCase(); if (!index.has(k)) index.set(k, []); index.get(k).push(v); };
  for (const w of words) put(w.w, { word: w, how: '' });
  for (const w of words) {
    const ax = AXES[w.pos];
    if (!ax) continue;
    const model = modelFor(w, models);
    for (const c of metaOf(meta, ax.cols)) for (const r of metaOf(meta, ax.rows)) {
      const f = formOf(w, model, `${c.id}|${r.id}`, metaOf(meta, 'rules'));
      if (f && f.f.toLowerCase() !== w.w.toLowerCase()) put(f.f, { word: w, how: `${c.n}, ${r.n}`.toLowerCase() });
    }
  }
  return index;
}
export function fromLang(text, index) {
  return splitWords(text).map((p) => {
    const hits = index.get(p.toLowerCase());
    return { src: p, out: hits ? senses(hits[0].word.tr)[0] || '?' : p, how: hits?.[0].how || '', word: hits?.[0].word || null, punct: !/[\p{L}\p{N}]/u.test(p) };
  });
}
/** Réglages de sonorité : ceux saisis, sinon l'alphabet de la langue. */
export function soundsOf(meta, letters) {
  const g = { ...DEFAULTS.gen, ...(meta.gen || {}) };
  if (!meta.gen) {
    const of = (t) => letters.filter((l) => l.type === t && l.l).map((l) => l.l).join(' ');
    if (of('c') && of('v')) { g.c = of('c'); g.v = of('v'); }
  }
  return g;
}
export function makeWords(g, n, rules = [], taken = new Set(), rnd = Math.random) {
  const list = (t) => t.split(/[\s,]+/).filter(Boolean);
  const C = list(g.c), V = list(g.v), P = list(g.pat);
  if (!C.length || !V.length || !P.length) return [];
  const one = (a) => a[Math.floor(rnd() * a.length)];
  const min = Math.max(1, Math.min(g.min, g.max)), max = Math.max(g.min, g.max, 1);
  const out = new Set();
  for (let i = 0; i < n * 20 && out.size < n; i++) {
    let w = '';
    for (let k = min + Math.floor(rnd() * (max - min + 1)); k > 0; k--) w += one(P).replace(/[CV]/g, (x) => one(x === 'C' ? C : V));
    w = soundRules(w, rules);
    if (w && !taken.has(w.toLowerCase())) out.add(w);
  }
  return [...out];
}

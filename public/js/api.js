import { newId } from './ui.js';

export const CLIENT = newId();
export class ApiError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
export async function api(method, path, body, o = {}) {
  let r;
  try {
    r = await fetch(`/api${path}`, {
      method, keepalive: o.keepalive,
      headers: { 'X-Naevima': '1', ...(body && !(body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}) },
      body: body instanceof Blob ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Le serveur ne répond pas. Vérifie ta connexion.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && path !== '/login') dispatchEvent(new Event('nv-signedout'));
    throw new ApiError(r.status, data.error || 'Une erreur est survenue.');
  }
  return data;
}
export const upload = async (pid, file) => (await api('POST', `/projects/${pid}/files`, file)).id;
export const fileUrl = (id) => `/api/files/${id}`;

/* ---------- Document synchronisé ----------
   Un document = des réglages (meta) + des éléments indépendants. Chaque changement est envoyé
   élément par élément : deux personnes peuvent donc travailler en même temps. */
export class Doc extends EventTarget {
  static async open(id) {
    const d = new Doc();
    d.id = id;
    d.load(await api('GET', `/docs/${id}`));
    return d;
  }
  constructor() {
    super();
    this.items = new Map();
    this.meta = {};
    this.queue = new Map();
    this.sending = new Map();
    this.past = [];
    this.future = [];
    this.group = null;
    this.status = 'saved';
  }
  load({ doc, meta, items }) {
    this.info = doc;
    this.meta = meta;
    this.items = new Map(items.map((i) => [i.id, { ...i.data, id: i.id, kind: i.kind }]));
    // Ce qui n'est pas encore parti reste prioritaire.
    for (const q of [this.sending, this.queue]) for (const o of q.values()) this.#local(o);
  }
  async reload() {
    this.load(await api('GET', `/docs/${this.id}`));
    this.#emit(null, true);
  }
  all(kind) { return [...this.items.values()].filter((i) => !kind || i.kind === kind); }
  get(id) { return this.items.get(id); }

  /** Regroupe plusieurs changements en un seul « annuler ». */
  tx(fn) {
    if (this.group) return fn();
    this.group = [];
    try { return fn(); } finally {
      const g = this.group;
      this.group = null;
      if (g.length) { this.past.push(g); if (this.past.length > 200) this.past.shift(); this.future = []; this.#emit(g.map((x) => x.id)); }
    }
  }
  put(item) {
    return this.tx(() => {
      item.id ||= newId();
      this.#record(item.id, structuredClone(item));
      return item.id;
    });
  }
  patch(id, changes) { const i = this.items.get(id); if (i) this.put({ ...i, ...changes }); }
  del(id) { if (this.items.has(id)) this.tx(() => this.#record(id, null)); }
  setMeta(key, value) { this.tx(() => this.#record(`meta:${key}`, structuredClone(value))); }

  #read(id) { return id.startsWith('meta:') ? this.meta[id.slice(5)] : this.items.get(id) ?? null; }
  #record(id, after) {
    this.group.push({ id, before: this.#read(id), after });
    this.#apply(id, after);
  }
  #apply(id, v) {
    let op;
    if (id.startsWith('meta:')) op = { op: 'meta', key: id.slice(5), value: v ?? null };
    else if (v) { const { id: _, kind, ...data } = v; op = { op: 'put', id, kind, data }; } else op = { op: 'del', id };
    this.#local(op);
    this.queue.set(id, op);
    this.#setStatus('saving');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 350);
  }
  #local(o) {
    if (o.op === 'meta') this.meta[o.key] = o.value;
    else if (o.op === 'put') this.items.set(o.id, { ...o.data, id: o.id, kind: o.kind });
    else this.items.delete(o.id);
  }
  undo() { this.#travel(this.past, this.future, 'before'); }
  redo() { this.#travel(this.future, this.past, 'after'); }
  #travel(from, to, side) {
    const g = from.pop();
    if (!g) return;
    for (const c of side === 'before' ? [...g].reverse() : g) this.#apply(c.id, c[side]);
    to.push(g);
    this.#emit(g.map((x) => x.id), true);
  }
  remote(ops) {
    const ids = [];
    for (const o of ops) {
      const id = o.op === 'meta' ? `meta:${o.key}` : o.id;
      if (this.queue.has(id) || this.sending.has(id)) continue;
      this.#local(o);
      ids.push(id);
    }
    if (ids.length) this.#emit(ids, true);
  }
  #emit(ids, outside = false) { this.dispatchEvent(new CustomEvent('change', { detail: { ids, outside } })); }
  #setStatus(v) { if (this.status !== v) { this.status = v; this.dispatchEvent(new Event('status')); } }
  get dirty() { return this.queue.size + this.sending.size > 0; }

  async flush(keepalive) {
    clearTimeout(this.timer);
    if (this.sending.size) return this.inflight;
    if (!this.queue.size) return;
    this.sending = this.queue;
    this.queue = new Map();
    const ops = [...this.sending.values()];
    this.inflight = (async () => {
      try {
        await api('POST', `/docs/${this.id}/ops`, { client: CLIENT, ops }, { keepalive });
        this.sending = new Map();
        this.wait = 0;
      } catch (e) {
        const again = this.sending;
        this.sending = new Map();
        if (e.status === 0 || e.status >= 500 || e.status === 401) {
          for (const [k, v] of this.queue) again.set(k, v);
          this.queue = again;
          this.#setStatus('offline');
          this.wait = Math.min(20000, (this.wait || 1000) * 2);
          this.timer = setTimeout(() => this.flush(), this.wait);
          return;
        }
        this.dispatchEvent(new CustomEvent('refused', { detail: e.message }));
        await this.reload().catch(() => {});
      }
      if (this.queue.size) this.timer = setTimeout(() => this.flush(), 100);
      else this.#setStatus('saved');
    })();
    return this.inflight;
  }
}

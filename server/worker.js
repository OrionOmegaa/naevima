// Naevima sur Cloudflare : un seul « Durable Object » garde la base, les images et le direct.
import { DurableObject } from 'cloudflare:workers';
import { createApp } from './app.js';
import { SCHEMA } from './schema.js';

const PART = 1.5e6; // une ligne de la base ne peut pas dépasser quelques Mo

export class Naevima extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`${SCHEMA} CREATE TABLE IF NOT EXISTS parts (id TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, n)) WITHOUT ROWID;`);
    const all = (q, ...a) => sql.exec(q, ...a).toArray();
    const tx = (fn) => ctx.storage.transactionSync(fn);
    this.app = createApp({
      store: { all, get: (q, ...a) => all(q, ...a)[0], run: (q, ...a) => { sql.exec(q, ...a); }, tx },
      files: {
        put: (id, buf) => tx(() => {
          for (let i = 0; i * PART < buf.length; i++) sql.exec('INSERT INTO parts VALUES (?,?,?)', id, i, Uint8Array.from(buf.subarray(i * PART, (i + 1) * PART)).buffer);
        }),
        get: (id) => {
          const parts = all('SELECT data FROM parts WHERE id=? ORDER BY n', id);
          return parts.length ? new Blob(parts.map((p) => p.data)) : null;
        },
      },
      signupCode: env.SIGNUP_CODE, reset: env.RESET_CODE, online: true, stretched: true,
      // L'offre gratuite s'arrête à 1 Go par base : on garde de la marge pour les textes.
      totalBytes: Number(env.TOTAL_MB || 800) * 1e6, pingMs: Number(env.PING_MS || 25e3),
    });
  }
  fetch(req) { return this.app.handle(req, req.headers.get('CF-Connecting-IP') || 'local'); }
}

export default {
  async fetch(req, env) {
    if ((env.SIGNUP_CODE || '').length < 12) {
      return Response.json({ error: 'Le site n’est pas encore configuré : il manque SIGNUP_CODE (12 caractères minimum).' }, { status: 503 });
    }
    const res = await env.NAEVIMA.getByName('naevima', { locationHint: 'weur' }).fetch(req);
    const out = new Response(res.body, res);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    out.headers.set('Strict-Transport-Security', 'max-age=31536000');
    out.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    return out;
  },
};

import { createServer } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, normalize, extname, sep } from 'node:path';
import { all, db, get, run, tx, UPLOADS } from './db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 4870);
const HOST = process.env.HOST || '127.0.0.1';
const SIGNUP_CODE = process.env.SIGNUP_CODE || '';
/** En ligne (PUBLIC_MODE=1) : HTTPS et code d'inscription obligatoires. */
const ONLINE = process.env.PUBLIC_MODE === '1';
const HOPS = Number(process.env.PROXY_HOPS ?? (ONLINE ? 1 : 0));
if (ONLINE && SIGNUP_CODE.length < 12) {
  console.error('PUBLIC_MODE=1 exige un SIGNUP_CODE d’au moins 12 caractères : sans lui, n’importe qui pourrait créer un compte.');
  process.exit(1);
}
const app = createApp({
  store: { get, all, run, tx }, signupCode: SIGNUP_CODE, online: ONLINE,
  files: { put: (id, buf) => writeFile(join(UPLOADS, id), buf), get: (id) => readFile(join(UPLOADS, id)).catch(() => null) },
  projectBytes: Number(process.env.PROJECT_MB || 500) * 1e6, pingMs: Number(process.env.PING_MS || 25e3),
});

/** Adresse du visiteur. Derrière un hébergeur, seule la dernière adresse ajoutée par lui est fiable. */
function ipOf(req) {
  const list = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
  return (HOPS && list.at(-HOPS)) || req.socket.remoteAddress;
}

/* ---------- Fichiers du site ---------- */
const PUBLIC = join(import.meta.dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
// Les en-têtes de protection sont écrits une seule fois, dans public/_headers, que Cloudflare lit aussi.
const HEADERS = readFileSync(join(PUBLIC, '_headers'), 'utf8').split('\n').filter((l) => /^\s+\S/.test(l))
  .map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
  .filter(([k]) => ONLINE || k !== 'Strict-Transport-Security');
function serveStatic(req, res, path) {
  let rel;
  try { rel = decodeURIComponent(path); } catch { rel = '/404'; }
  const file = normalize(join(PUBLIC, rel === '/' ? 'index.html' : rel));
  let st;
  try { st = file.startsWith(PUBLIC + sep) && statSync(file); } catch { /* absent */ }
  if (!st || !st.isFile() || !MIME[extname(file)]) { res.writeHead(404); return res.end('Introuvable'); }
  const tag = `"${st.mtimeMs.toString(36)}-${st.size}"`;
  res.setHeader('ETag', tag);
  res.setHeader('Cache-Control', 'no-cache');
  if (req.headers['if-none-match'] === tag) { res.writeHead(304); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)], 'Content-Length': st.size });
  createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
  res.on('error', () => {}); // visiteur parti en cours de route
  for (const [k, v] of HEADERS) res.setHeader(k, v);
  const refuse = (status, msg) => { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg); };
  try {
    if (req.url === '/healthz') { res.writeHead(200); return res.end('ok'); }
    if (ONLINE && req.headers['x-forwarded-proto'] === 'http') {
      if (!/^[\w.-]+(:\d+)?$/.test(req.headers.host || '')) return refuse(400, 'Adresse invalide.');
      if (req.method !== 'GET') return refuse(403, 'Connexion non sécurisée refusée.');
      res.writeHead(301, { Location: `https://${req.headers.host}/` });
      return res.end();
    }
    const url = URL.parse(req.url, 'http://x');
    if (!url) return refuse(400, 'Adresse invalide.');
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const answer = await app.handle(new Request(url, {
      method: req.method, headers: Object.entries(req.headers).filter(([k]) => ['cookie', 'x-naevima'].includes(k)),
      ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
    }), ipOf(req));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    await pipeline(Readable.fromWeb(answer.body), res);
  } catch (e) {
    if (res.destroyed || e.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    if (res.headersSent) return res.destroy();
    refuse(400, 'Requête illisible.');
  }
});
server.listen(PORT, HOST, () => console.log(`Naevima est ouvert sur http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Le port ${PORT} est déjà pris : Naevima tourne sûrement déjà, ouvre http://localhost:${PORT}.` : e);
  process.exit(1);
});
// Arrêt propre quand l'hébergeur redémarre le site.
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => {
  app.close();
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(0), 5000).unref();
});

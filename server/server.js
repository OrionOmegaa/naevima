import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { join, normalize, extname, sep } from 'node:path';
import { all, db, get, run, tx, UPLOADS } from './db.js';
import * as auth from './auth.js';

const PORT = Number(process.env.PORT || 4870);
const HOST = process.env.HOST || '127.0.0.1';
const SIGNUP_CODE = process.env.SIGNUP_CODE || '';
const QUOTA = Number(process.env.PROJECT_MB || 500) * 1e6;
if (auth.ONLINE && SIGNUP_CODE.length < 12) {
  console.error('PUBLIC_MODE=1 exige un SIGNUP_CODE d’au moins 12 caractères : sans lui, n’importe qui pourrait créer un compte.');
  process.exit(1);
}
const PUBLIC = join(import.meta.dirname, '..', 'public');
const COLORS = ['#e4572e', '#2e9e8f', '#c9982a', '#7a6ff0', '#d64577', '#4b93d1', '#6aa84f', '#b06ab3'];

class Fail extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
const need = (cond, status, msg) => { if (!cond) throw new Fail(status, msg); };
const text = (v, max, label, min = 1) => {
  const s = typeof v === 'string' ? v.trim() : '';
  need(s.length >= min, 400, `${label} : il manque du texte.`);
  need(s.length <= max, 400, `${label} : ${max} caractères maximum.`);
  return s;
};
const inviteCode = () => {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return [...randomBytes(10)].map((b) => abc[b % abc.length]).join('');
};

async function readBody(req, max) {
  const parts = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    need(n <= max, 413, 'C’est trop lourd.');
    parts.push(c);
  }
  return Buffer.concat(parts);
}
async function readJson(req, max = 64e3) {
  let v;
  try { v = JSON.parse((await readBody(req, max)).toString('utf8') || '{}'); } catch (e) {
    if (e instanceof Fail) throw e;
    throw new Fail(400, 'Requête illisible.');
  }
  need(v && typeof v === 'object' && !Array.isArray(v), 400, 'Requête illisible.');
  return v;
}

/* ---------- Temps réel (Server-Sent Events) ---------- */
const rooms = new Map(); // projectId -> Set<{res,user,client,doc}>
function broadcast(pid, msg, exceptClient) {
  const line = `data: ${JSON.stringify(msg)}\n\n`;
  for (const c of rooms.get(pid) || []) if (c.client !== exceptClient && !c.res.writableEnded) c.res.write(line);
}
function presence(pid) {
  const list = [...(rooms.get(pid) || [])].map((c) => ({ user: c.user.id, client: c.client, doc: c.doc }));
  broadcast(pid, { type: 'presence', list });
}
function kick(pid, uid) {
  for (const c of rooms.get(pid) || []) if (!uid || c.user.id === uid) { rooms.get(pid).delete(c); c.res.end(); }
}
// À chaque battement, on revérifie que la session est valide et que la personne est encore membre.
setInterval(() => {
  for (const [pid, r] of rooms) for (const c of r) {
    const ok = auth.userOf(c.req) && get('SELECT 1 FROM members WHERE project_id=? AND user_id=?', pid, c.user.id);
    if (ok) c.res.write(': ping\n\n'); else { r.delete(c); c.res.end(); }
  }
}, Number(process.env.PING_MS || 25e3)).unref();

/* ---------- Accès ---------- */
const publicUser = (u) => ({ id: u.id, name: u.name, color: u.color });
const me = (u) => ({ ...publicUser(u), prefs: JSON.parse(u.prefs) });
function projectFor(user, pid) {
  const p = get(
    'SELECT p.* FROM projects p JOIN members m ON m.project_id=p.id WHERE p.id=? AND m.user_id=? AND p.deleted IS NULL',
    pid, user.id);
  need(p, 404, 'Projet introuvable.');
  return p;
}
function docFor(user, id) {
  const d = get('SELECT * FROM docs WHERE id=?', id);
  need(d, 404, 'Document introuvable.');
  projectFor(user, d.project_id);
  return d;
}
const docRow = (d) => ({
  id: d.id, type: d.type, title: d.title, created: d.created, updated: d.updated, by: d.updated_by, deleted: d.deleted, n: d.n,
});
const docsOf = (pid) => all(
  'SELECT d.*, (SELECT count(*) FROM items i WHERE i.doc_id=d.id) n FROM docs d WHERE project_id=? ORDER BY created', pid).map(docRow);

function applyOps(doc, ops) {
  need(Array.isArray(ops) && ops.length <= 5000, 400, 'Modifications invalides.');
  const meta = JSON.parse(doc.meta);
  let metaChanged = false;
  for (const o of ops) {
    if (o?.op === 'meta') {
      need(typeof o.key === 'string' && /^[a-z]\w{0,30}$/i.test(o.key), 400, 'Réglage invalide.');
      meta[o.key] = o.value ?? null;
      metaChanged = true;
      continue;
    }
    need(typeof o?.id === 'string' && /^[\w-]{1,40}$/.test(o.id), 400, 'Élément invalide.');
    if (o.op === 'put') {
      need(typeof o.kind === 'string' && o.kind.length < 20 && o.data && typeof o.data === 'object', 400, 'Élément invalide.');
      const data = JSON.stringify(o.data);
      need(data.length <= 6e5, 413, 'Cet élément est trop gros.');
      run('INSERT INTO items VALUES (?,?,?,?) ON CONFLICT(doc_id,id) DO UPDATE SET kind=excluded.kind, data=excluded.data',
        doc.id, o.id, o.kind, data);
    } else if (o.op === 'del') run('DELETE FROM items WHERE doc_id=? AND id=?', doc.id, o.id);
    else need(false, 400, 'Modification inconnue.');
  }
  need(get('SELECT count(*) n FROM items WHERE doc_id=?', doc.id).n <= 30000, 413, 'Ce document a atteint sa limite de 30 000 éléments.');
  if (metaChanged) {
    const m = JSON.stringify(meta);
    need(m.length <= 1e6, 413, 'Les réglages sont trop gros.');
    run('UPDATE docs SET meta=? WHERE id=?', m, doc.id);
  }
}

function sniff(b) {
  if (b.length < 12) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/* ---------- Routes ---------- */
const routes = [];
const route = (method, path, fn, open = false) =>
  routes.push({ method, re: new RegExp(`^/api${path.replace(/:\w+/g, '([\\w-]+)')}$`), fn, open });

route('GET', '/me', ({ user }) => ({ user: user ? me(user) : null, signupCode: !!SIGNUP_CODE }), true);

route('POST', '/signup', async ({ req, res }) => {
  const b = await readJson(req);
  need(auth.throttle(`s:${auth.ipOf(req)}`, 10), 429, 'Trop d’essais. Réessaie dans quelques minutes.');
  if (SIGNUP_CODE) need(auth.sameText(b.code, SIGNUP_CODE), 403, 'Le code d’inscription n’est pas le bon.');
  const name = text(b.name, 30, 'Pseudo', 2);
  const pw = typeof b.password === 'string' ? b.password : '';
  const weak = auth.weakPassword(pw, name);
  need(!weak, 400, weak);
  const pass = await auth.hashPassword(pw);
  const key = name.toLowerCase();
  need(!get('SELECT 1 FROM users WHERE name_key=?', key), 409, 'Ce pseudo est déjà pris.');
  const id = randomUUID();
  const color = COLORS[get('SELECT count(*) n FROM users').n % COLORS.length];
  run('INSERT INTO users VALUES (?,?,?,?,?,?,?)', id, name, key, pass, color, '{}', Date.now());
  res.setHeader('Set-Cookie', auth.cookie(auth.openSession(id)));
  return { user: me(get('SELECT * FROM users WHERE id=?', id)) };
}, true);

route('POST', '/login', async ({ req, res }) => {
  const b = await readJson(req);
  const key = String(b.name || '').trim().toLowerCase();
  const pw = String(b.password || '').slice(0, 200);
  const ip = auth.ipOf(req), slot = `l:${ip}:${key.slice(0, 30)}`;
  need(auth.throttle(slot) && auth.throttle(`i:${ip}`, 60) && auth.throttle(`a:${key.slice(0, 30)}`, 100), 429, 'Trop d’essais. Réessaie dans quelques minutes.');
  const u = get('SELECT * FROM users WHERE name_key=?', key);
  const ok = u ? await auth.checkPassword(pw, u.pass) : (await auth.checkNothing(pw), false);
  need(ok, 401, 'Pseudo ou mot de passe incorrect.');
  auth.unthrottle(slot);
  res.setHeader('Set-Cookie', auth.cookie(auth.openSession(u.id)));
  return { user: me(u) };
}, true);

route('POST', '/logout', ({ req, res }) => {
  auth.closeSession(auth.readToken(req));
  res.setHeader('Set-Cookie', auth.cookie(''));
  return {};
});

route('PATCH', '/me', async ({ req, user }) => {
  const b = await readJson(req);
  if (b.prefs && typeof b.prefs === 'object') {
    const p = JSON.stringify({ ...JSON.parse(user.prefs), ...b.prefs });
    need(p.length < 5000, 400, 'Préférences trop longues.');
    run('UPDATE users SET prefs=? WHERE id=?', p, user.id);
  }
  if (b.color) {
    need(/^#[0-9a-f]{6}$/i.test(b.color), 400, 'Couleur invalide.');
    run('UPDATE users SET color=? WHERE id=?', b.color, user.id);
  }
  if (b.password !== undefined) {
    need(auth.throttle(`p:${user.id}`), 429, 'Trop d’essais. Réessaie dans quelques minutes.');
    need(await auth.checkPassword(String(b.current || ''), user.pass), 403, 'Le mot de passe actuel n’est pas le bon.');
    const weak = auth.weakPassword(b.password, user.name);
    need(!weak, 400, weak);
    run('UPDATE users SET pass=? WHERE id=?', await auth.hashPassword(b.password), user.id);
    auth.closeOtherSessions(user.id, auth.readToken(req));
  }
  return { user: me(get('SELECT * FROM users WHERE id=?', user.id)) };
});

route('GET', '/projects', ({ user }) => ({
  projects: all(`SELECT p.id, p.name, p.tagline, p.owner_id owner,
      (SELECT count(*) FROM members WHERE project_id=p.id) members,
      (SELECT count(*) FROM docs WHERE project_id=p.id AND deleted IS NULL) docs,
      coalesce((SELECT max(updated) FROM docs WHERE project_id=p.id), p.created) updated
    FROM projects p JOIN members m ON m.project_id=p.id
    WHERE m.user_id=? AND p.deleted IS NULL ORDER BY updated DESC`, user.id),
}));

route('POST', '/projects', async ({ req, user }) => {
  const b = await readJson(req);
  const name = text(b.name, 60, 'Nom');
  const tagline = text(b.tagline ?? '', 200, 'Description', 0);
  need(get('SELECT count(*) n FROM projects WHERE owner_id=?', user.id).n < 50, 400, 'Tu as atteint la limite de 50 projets.');
  const id = randomUUID();
  tx(() => {
    run('INSERT INTO projects VALUES (?,?,?,?,?,?,NULL)', id, name, tagline, inviteCode(), user.id, Date.now());
    run('INSERT INTO members VALUES (?,?,?)', id, user.id, Date.now());
  });
  return { id };
});

route('POST', '/join', async ({ req, user }) => {
  need(auth.throttle(`j:${user.id}`, 20), 429, 'Trop d’essais. Réessaie dans quelques minutes.');
  const code = String((await readJson(req)).code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const p = get('SELECT id FROM projects WHERE invite=? AND deleted IS NULL', code);
  need(p, 404, 'Aucun projet ne correspond à ce code.');
  run('INSERT OR IGNORE INTO members VALUES (?,?,?)', p.id, user.id, Date.now());
  broadcast(p.id, { type: 'project' });
  return { id: p.id };
});

route('GET', '/projects/:id', ({ user, args: [pid] }) => {
  const p = projectFor(user, pid);
  return {
    project: { id: p.id, name: p.name, tagline: p.tagline, invite: p.invite, owner: p.owner_id, created: p.created },
    members: all('SELECT u.id,u.name,u.color FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=? ORDER BY m.joined', pid),
    docs: docsOf(pid),
  };
});

route('PATCH', '/projects/:id', async ({ req, user, args: [pid] }) => {
  const p = projectFor(user, pid);
  const b = await readJson(req);
  if (b.name !== undefined) run('UPDATE projects SET name=? WHERE id=?', text(b.name, 60, 'Nom'), pid);
  if (b.tagline !== undefined) run('UPDATE projects SET tagline=? WHERE id=?', text(b.tagline, 200, 'Description', 0), pid);
  if (b.newInvite) {
    need(p.owner_id === user.id, 403, 'Seul le créateur du projet peut changer le code.');
    run('UPDATE projects SET invite=? WHERE id=?', inviteCode(), pid);
  }
  broadcast(pid, { type: 'project' });
  return {};
});

route('DELETE', '/projects/:id', ({ user, args: [pid] }) => {
  need(projectFor(user, pid).owner_id === user.id, 403, 'Seul le créateur du projet peut le supprimer.');
  run('UPDATE projects SET deleted=? WHERE id=?', Date.now(), pid);
  broadcast(pid, { type: 'gone' });
  kick(pid);
  return {};
});

route('DELETE', '/projects/:id/members/:uid', ({ user, args: [pid, uid] }) => {
  const p = projectFor(user, pid);
  need(uid === user.id || p.owner_id === user.id, 403, 'Seul le créateur du projet peut retirer quelqu’un.');
  need(uid !== p.owner_id, 400, 'Le créateur ne peut pas quitter son projet.');
  tx(() => {
    run('DELETE FROM members WHERE project_id=? AND user_id=?', pid, uid);
    // La personne retirée connaît l'ancien code : il ne doit plus servir.
    if (uid !== user.id) run('UPDATE projects SET invite=? WHERE id=?', inviteCode(), pid);
  });
  kick(pid, uid);
  broadcast(pid, { type: 'project' });
  return {};
});

route('GET', '/projects/:id/export', ({ user, res, args: [pid] }) => {
  const p = projectFor(user, pid);
  res.setHeader('Content-Disposition', `attachment; filename="naevima-${pid.slice(0, 8)}.json"`);
  return {
    name: p.name, tagline: p.tagline, exported: new Date().toISOString(),
    docs: all('SELECT * FROM docs WHERE project_id=? AND deleted IS NULL', pid).map((d) => ({
      type: d.type, title: d.title, meta: JSON.parse(d.meta),
      items: all('SELECT id,kind,data FROM items WHERE doc_id=?', d.id).map((i) => ({ ...i, data: JSON.parse(i.data) })),
    })),
  };
});

route('GET', '/projects/:id/events', ({ req, res, user, url, args: [pid] }) => {
  projectFor(user, pid);
  need([...rooms.values()].reduce((n, r) => n + [...r].filter((x) => x.user.id === user.id).length, 0) < 20, 429, 'Trop d’onglets ouverts.');
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\ndata: {"type":"hello"}\n\n');
  const c = { req, res, user, client: String(url.searchParams.get('client')).slice(0, 40), doc: null };
  if (!rooms.has(pid)) rooms.set(pid, new Set());
  rooms.get(pid).add(c);
  presence(pid);
  res.on('close', () => {
    const r = rooms.get(pid);
    r?.delete(c);
    if (r && !r.size) rooms.delete(pid);
    presence(pid);
  });
  return undefined;
});

route('POST', '/projects/:id/presence', async ({ req, user, args: [pid] }) => {
  projectFor(user, pid);
  const b = await readJson(req);
  for (const c of rooms.get(pid) || []) {
    if (c.client === b.client && c.user.id === user.id) c.doc = typeof b.doc === 'string' ? b.doc.slice(0, 40) : null;
  }
  presence(pid);
  return {};
});

route('POST', '/projects/:id/docs', async ({ req, user, args: [pid] }) => {
  projectFor(user, pid);
  const b = await readJson(req, 4e6);
  need(['board', 'lang', 'map'].includes(b.type), 400, 'Type de document inconnu.');
  const title = text(b.title, 80, 'Nom');
  need(get('SELECT count(*) n FROM docs WHERE project_id=?', pid).n < 500, 400, 'Ce projet a atteint la limite de 500 documents.');
  const id = randomUUID();
  const now = Date.now();
  tx(() => {
    run('INSERT INTO docs VALUES (?,?,?,?,?,?,?,?,NULL)', id, pid, b.type, title, '{}', now, now, user.id);
    applyOps({ id, meta: '{}' }, b.ops || []);
  });
  broadcast(pid, { type: 'project' });
  return { id };
});

route('GET', '/docs/:id', ({ user, args: [id] }) => {
  const d = docFor(user, id);
  need(!d.deleted, 410, 'Ce document est dans la corbeille.');
  return {
    doc: docRow(d), meta: JSON.parse(d.meta),
    items: all('SELECT id,kind,data FROM items WHERE doc_id=?', id).map((i) => ({ id: i.id, kind: i.kind, data: JSON.parse(i.data) })),
  };
});

route('PATCH', '/docs/:id', async ({ req, user, args: [id] }) => {
  const d = docFor(user, id);
  const b = await readJson(req);
  if (b.title !== undefined) run('UPDATE docs SET title=? WHERE id=?', text(b.title, 80, 'Nom'), id);
  if (b.deleted !== undefined) run('UPDATE docs SET deleted=? WHERE id=?', b.deleted ? Date.now() : null, id);
  broadcast(d.project_id, { type: 'project' });
  return {};
});

route('POST', '/docs/:id/ops', async ({ req, user, args: [id] }) => {
  const b = await readJson(req, 8e6);
  const d = docFor(user, id);
  need(!d.deleted, 410, 'Ce document est dans la corbeille.');
  tx(() => {
    applyOps(d, b.ops);
    run('UPDATE docs SET updated=?, updated_by=? WHERE id=?', Date.now(), user.id, id);
  });
  broadcast(d.project_id, { type: 'ops', doc: id, user: user.id, ops: b.ops }, b.client);
  return {};
});

route('POST', '/projects/:id/files', async ({ req, user, args: [pid] }) => {
  projectFor(user, pid);
  const used = () => get('SELECT coalesce(sum(size),0) n FROM files WHERE project_id=?', pid).n;
  need(used() < QUOTA, 413, 'Ce projet n’a plus de place pour de nouvelles images.');
  const buf = await readBody(req, 20e6);
  need(used() + buf.length <= QUOTA, 413, 'Ce projet n’a plus de place pour cette image.');
  const mime = sniff(buf);
  need(mime, 415, 'Seules les images PNG, JPEG, GIF et WebP sont acceptées.');
  const id = randomUUID();
  await writeFile(join(UPLOADS, id), buf);
  run('INSERT INTO files VALUES (?,?,?,?,?,?)', id, pid, mime, buf.length, user.id, Date.now());
  return { id };
});

route('GET', '/files/:id', ({ res, user, args: [id] }) => {
  const f = get('SELECT * FROM files WHERE id=?', id);
  need(f, 404, 'Image introuvable.');
  projectFor(user, f.project_id);
  const s = createReadStream(join(UPLOADS, f.id));
  s.on('open', () => {
    res.writeHead(200, { 'Content-Type': f.mime, 'Content-Length': f.size, 'Cache-Control': 'private, max-age=31536000, immutable' });
    s.pipe(res);
  });
  s.on('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); });
  return undefined;
});

/* ---------- Fichiers du site ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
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
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (auth.ONLINE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; frame-ancestors 'none'; form-action 'self'; object-src 'none'; base-uri 'none'");
  const send = (status, body) => {
    if (res.headersSent) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  try {
    if (req.url === '/healthz') return send(200, { ok: true });
    if (auth.ONLINE && req.headers['x-forwarded-proto'] === 'http') {
      need(/^[\w.-]+(:\d+)?$/.test(req.headers.host || ''), 400, 'Adresse invalide.');
      need(req.method === 'GET', 403, 'Connexion non sécurisée refusée.');
      res.writeHead(301, { Location: `https://${req.headers.host}/` });
      return res.end();
    }
    const url = URL.parse(req.url, 'http://x');
    need(url, 400, 'Adresse invalide.');
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
    // Un autre site ne peut pas ajouter cet en-tête : protège des requêtes forgées.
    need(req.method === 'GET' || req.headers['x-naevima'], 403, 'Requête refusée.');
    for (const r of routes) {
      const m = r.method === req.method && r.re.exec(url.pathname);
      if (!m) continue;
      const user = auth.userOf(req);
      need(user || r.open, 401, 'Connecte-toi pour continuer.');
      const out = await r.fn({ req, res, url, user, args: m.slice(1) });
      if (out !== undefined) send(200, out);
      return;
    }
    throw new Fail(404, 'Adresse inconnue.');
  } catch (e) {
    if (!e.status) console.error(e);
    send(e.status || 500, { error: e.status ? e.message : 'Le serveur a rencontré une erreur.' });
  }
});
server.listen(PORT, HOST, () => console.log(`Naevima est ouvert sur http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Le port ${PORT} est déjà pris : Naevima tourne sûrement déjà, ouvre http://localhost:${PORT}.` : e);
  process.exit(1);
});
// Arrêt propre quand l'hébergeur redémarre le site.
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => {
  for (const r of rooms.values()) for (const c of r) c.res.end();
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(0), 5000).unref();
});

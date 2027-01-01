import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CODE = 'code-inscription-de-test';
const start = (env) => spawn(process.execPath, ['server/server.js'], { env: { ...process.env, DATA_DIR: mkdtempSync(join(tmpdir(), 'nv-')), ...env } });
const srv = start({ PORT: '4981', PUBLIC_MODE: '1', SIGNUP_CODE: CODE, PING_MS: '200', PROXY_HOPS: '1' });
await new Promise((r) => srv.stdout.once('data', r));
test.after(() => srv.kill());
const B = 'http://127.0.0.1:4981';
let n = 0;
const person = (ip = `10.0.0.${++n}`) => {
  let jar = '';
  const call = async (method, path, body, extra = {}) => {
    const r = await fetch(`${B}/api${path}`, { method, headers: { 'X-Naevima': '1', 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': ip, cookie: jar, ...extra }, body: body && JSON.stringify(body) });
    call.cookie = r.headers.get('set-cookie') || call.cookie;
    jar = r.headers.get('set-cookie')?.split(';')[0] || jar;
    return path.includes('/events') ? r : { status: r.status, ...(await r.json()) };
  };
  return call;
};
const member = async (name) => { const p = person(); const r = await p('POST', '/signup', { name, password: `secret-tres-long-${name}`, code: CODE }); assert.equal(r.status, 200); p.id = r.user.id; return p; };
const raw = (text) => new Promise((done) => { let out = ''; const s = net.connect(4981, '127.0.0.1', () => s.write(text)); s.on('data', (d) => { out += d; }); s.on('error', () => {}); s.on('close', () => done(out)); setTimeout(() => s.destroy(), 150); });

test('refuse de démarrer en ligne sans vrai code d’inscription', async () => {
  const p = start({ PORT: '4982', PUBLIC_MODE: '1', SIGNUP_CODE: 'court' });
  assert.equal(await new Promise((r) => p.on('exit', r)), 1);
});
test('les requêtes malformées ne font pas tomber le serveur', async () => {
  for (const path of ['//', '/%', '/%00', '/..%2f..%2fserver/db.js', '/api/%ff', '/../package.json', 'http://']) await raw(`GET ${path} HTTP/1.1\r\nHost: x\r\n\r\n`);
  assert.match(await raw('GET /..%5c..%5cserver%5cdb.js HTTP/1.1\r\nHost: x\r\n\r\n'), /^HTTP\/1\.1 404/);
  assert.equal((await fetch(`${B}/healthz`)).status, 200);
});
test('en-têtes de protection, HTTPS et cookie', async () => {
  const r = await fetch(B, { headers: { 'X-Forwarded-Proto': 'https' } });
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'.*frame-ancestors 'none'/);
  assert.ok(r.headers.get('strict-transport-security'));
  assert.equal((await fetch(B, { headers: { 'X-Forwarded-Proto': 'http' }, redirect: 'manual' })).status, 301);
  const p = await member('Cookie');
  assert.match(p.cookie, /^__Host-nv=.*Path=\/; HttpOnly; SameSite=Lax;.*Secure/);
});
test('inscription fermée sans le code, mots de passe faibles refusés', async () => {
  const p = person();
  assert.equal((await p('POST', '/signup', { name: 'Intrus', password: 'secret-tres-long', code: 'faux' })).status, 403);
  for (const password of ['court', 'motdepasse', 'aaaaaaaaaaaa', 'Intrus1234567890']) assert.equal((await p('POST', '/signup', { name: 'Intrus', password, code: CODE })).status, 400, password);
});
test('les essais de mot de passe sont bloqués, même avec une adresse falsifiée', async () => {
  await member('Cible');
  const seen = [];
  for (let i = 0; i < 12; i++) seen.push((await person(`6.6.6.${i}, 9.9.9.9`)('POST', '/login', { name: 'Cible', password: `essai-${i}` })).status);
  assert.deepEqual([seen[0], seen.at(-1)], [401, 429]);
});
test('une personne retirée perd le direct et ne peut pas revenir', async () => {
  const a = await member('Ana'), b = await member('Bob');
  const { id } = await a('POST', '/projects', { name: 'P' });
  const { invite } = (await a('GET', `/projects/${id}`)).project;
  await b('POST', '/join', { code: invite });
  const live = await b('GET', `/projects/${id}/events?client=b`);
  assert.equal((await a('DELETE', `/projects/${id}/members/${b.id}`)).status, 200);
  await live.text(); // se termine seulement si le serveur a coupé le direct
  assert.equal((await b('POST', '/join', { code: invite })).status, 404);
});
test('se déconnecter coupe aussi le direct', async () => {
  const a = await member('Zoe');
  const { id } = await a('POST', '/projects', { name: 'P' });
  const live = await a('GET', `/projects/${id}/events?client=z`);
  await a('POST', '/logout');
  await live.text();
});

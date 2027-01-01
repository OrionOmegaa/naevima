// La version Cloudflare, lancée avec le vrai moteur de Cloudflare sur cet ordinateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scenario } from './scenario.js';
import { stretch } from '../public/js/secret.js';

const WRANGLER = 'node_modules/wrangler/bin/wrangler.js';
const B = 'http://127.0.0.1:4983', code = 'code-inscription-de-test';
const skip = !existsSync(WRANGLER) && 'lance « npm install » pour tester la version Cloudflare';

test('version Cloudflare', { skip, timeout: 90000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nv-cf-')), env = join(dir, 'vars');
  writeFileSync(env, `SIGNUP_CODE=${code}\nRESET_CODE=Ana:code-de-secours-long\nPING_MS=200\n`);
  const p = spawn(process.execPath, [WRANGLER, 'dev', '--port', '4983', '--inspector-port', '0', '--persist-to', dir, '--env-file', env, '--show-interactive-dev-session=false'],
    { env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
  let log = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { log += d; });
  t.after(() => { p.stdin.end(); p.kill(); });
  for (let i = 0; !(await fetch(`${B}/api/me`).then((r) => r.ok, () => false)); i++) {
    if (i > 120 || p.exitCode != null) throw new Error(`wrangler ne démarre pas :\n${log}`);
    await new Promise((r) => setTimeout(r, 300));
  }
  await t.test('parcours complet', () => scenario(B, { secret: stretch, code }));
  const post = async (path, body, cookie = '') => fetch(`${B}/api${path}`, { method: 'POST', headers: { 'X-Naevima': '1', cookie }, body: JSON.stringify(body) });
  await t.test('site, en-têtes et cookie', async () => {
    const r = await fetch(B);
    assert.match(await r.text(), /<title>Naevima/);
    assert.match(r.headers.get('content-security-policy'), /default-src 'self'.*frame-ancestors 'none'/);
    for (const f of ['/_headers', '/server/worker.js', '/package.json']) assert.equal((await fetch(B + f)).status, 404, f);
    const me = await fetch(`${B}/api/me`);
    assert.equal(me.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await me.json()).stretched, true);
    assert.equal((await post('/signup', { name: 'Intrus', password: await stretch('Intrus', 'un-secret-solide'), code: 'faux' })).status, 403);
    assert.equal((await post('/signup', { name: 'Brut', password: 'un-secret-solide', code })).status, 400, 'un mot de passe brut est refusé');
  });
  await t.test('code de secours : seulement pour le pseudo prévu', async () => {
    const reset = async (name) => post('/signup', { name, password: await stretch(name, 'nouveau-secret'), code: 'code-de-secours-long' });
    assert.equal((await reset('Bob')).status, 403);
    const r = await reset('Ana');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('set-cookie'), /^__Host-nv=.*Secure/);
    assert.equal((await post('/login', { name: 'Ana', password: await stretch('Ana', 'un-secret-solide') })).status, 401);
    // Fermer un onglet libère bien sa place, et se déconnecter coupe le direct.
    const cookie = r.headers.get('set-cookie').split(';')[0];
    const { id } = await (await post('/projects', { name: 'P' }, cookie)).json();
    for (let i = 0; i < 25; i++) {
      const c = new AbortController();
      const live = await fetch(`${B}/api/projects/${id}/events?client=t${i}`, { headers: { cookie }, signal: c.signal });
      assert.equal(live.status, 200, `onglet ${i}`);
      c.abort();
      await new Promise((go) => setTimeout(go, 30));
    }
    const live = await fetch(`${B}/api/projects/${id}/events?client=z`, { headers: { cookie } });
    await post('/logout', {}, cookie);
    await live.text();
  });
  await t.test('les essais de mot de passe sont bloqués', async () => {
    const seen = [];
    for (let i = 0; i < 12; i++) seen.push((await post('/login', { name: 'Cible', password: 'a'.repeat(64) })).status);
    assert.deepEqual([seen[0], seen.at(-1)], [401, 429]);
  });
});

import assert from 'node:assert/strict';

function follow(r) {
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  return {
    async until(word) {
      for (let got = ''; ;) { const { done, value } = await reader.read(); if (done) throw new Error('direct coupé'); got += value; if (got.includes(word)) return got; }
    },
    stop: () => reader.cancel(),
  };
}
const person = (B) => () => {
  let jar = '';
  return async (method, path, body, headers = { 'X-Naevima': '1' }) => {
    const r = await fetch(`${B}/api${path}`, { method, headers: { ...headers, cookie: jar }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
    const c = r.headers.get('set-cookie');
    if (c) jar = c.split(';')[0];
    if (path.includes('/events')) return follow(r);
    return { res: r, status: r.status, ...(r.headers.get('content-type')?.includes('json') ? await r.json() : {}) };
  };
};
/** Le même parcours pour chaque façon d'héberger le site. */
export async function scenario(B, { secret, code }) {
  const someone = person(B);
  const login = async (name, pw) => ({ name, code, password: await secret(name, pw) });
  const a = someone(), b = someone(), x = someone();
  assert.equal((await a('GET', '/projects')).status, 401);
  for (const [p, n] of [[a, 'Ana'], [b, 'Bob'], [x, 'Xav']]) assert.equal((await p('POST', '/signup', await login(n, 'un-secret-solide'))).status, 200);
  assert.equal((await someone()('POST', '/signup', await login('ana', 'un-secret-solide'))).status, 409);
  assert.equal((await someone()('POST', '/login', await login('Ana', 'faux'))).status, 401);
  assert.equal((await someone()('POST', '/login', await login(' ANA ', 'un-secret-solide'))).status, 200);
  assert.equal((await a('POST', '/projects', { name: 'N' }, {})).status, 403, 'requête sans en-tête refusée');
  const { id } = await a('POST', '/projects', { name: 'Naevima' });
  const { project } = await a('GET', `/projects/${id}`);
  assert.equal((await b('GET', `/projects/${id}`)).status, 404);
  assert.equal((await b('POST', '/join', { code: project.invite })).id, id);
  const d = await a('POST', `/projects/${id}/docs`, { type: 'board', title: 'Idées' });
  assert.equal((await b('POST', `/docs/${d.id}/ops`, { ops: [{ op: 'put', id: 'n1', kind: 'note', data: { t: 'Dieu' } }, { op: 'meta', key: 'k', value: 2 }] })).status, 200);
  const got = await a('GET', `/docs/${d.id}`);
  assert.deepEqual(got.items, [{ id: 'n1', kind: 'note', data: { t: 'Dieu' } }]);
  assert.deepEqual(got.meta, { k: 2 });
  assert.equal((await b('POST', `/docs/${d.id}/ops`, { ops: [{ op: 'del', id: 'n1' }, { op: 'nimporte', id: 'z' }] })).status, 400);
  assert.equal((await a('GET', `/docs/${d.id}`)).items.length, 1, 'un lot refusé ne change rien');
  for (const [m, p, body] of [['GET', `/docs/${d.id}`], ['POST', `/docs/${d.id}/ops`, { ops: [] }], ['GET', `/projects/${id}/files`], ['PATCH', `/docs/${d.id}`, { title: 'z' }]]) assert.equal((await x(m, p, body)).status, 404);
  const live = await a('GET', `/projects/${id}/events?client=a`);
  const heard = live.until('"ops"');
  await b('POST', `/docs/${d.id}/ops`, { client: 'b', ops: [{ op: 'put', id: 'n2', kind: 'note', data: { t: 'en direct' } }] });
  assert.match(await heard, /en direct/);
  live.stop();
  assert.equal((await a('GET', `/projects/${id}`)).docs[0].n, 2);
  // Plus gros qu'une ligne de base de données chez Cloudflare.
  const big = Buffer.alloc(9e6, 7); Buffer.from('89504e470d0a1a0a', 'hex').copy(big);
  const bigId = (await a('POST', `/projects/${id}/files`, big)).id;
  assert.ok(Buffer.from(await (await b('GET', `/files/${bigId}`)).res.arrayBuffer()).equals(big), 'image rendue à l’identique');
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const f = await a('POST', `/projects/${id}/files`, png);
  assert.equal((await b('GET', `/files/${f.id}`)).status, 200);
  assert.equal((await x('GET', `/files/${f.id}`)).status, 404);
  assert.equal((await a('POST', `/projects/${id}/files`, Buffer.from('<svg onload=alert(1)></svg>'))).status, 415);
  assert.equal((await b('DELETE', `/projects/${id}`)).status, 403);
  assert.equal((await a('DELETE', `/projects/${id}/members/${(await b('GET', '/me')).user.id}`)).status, 200);
  assert.equal((await b('GET', `/docs/${d.id}`)).status, 404);
  assert.equal((await fetch(`${B}/..%2fserver%2fserver.js`)).status, 404);
}

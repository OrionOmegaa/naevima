// Sauvegarde complète d'un projet (textes, cartes et images) et son import, même sur un autre site.
import { api, upload, fileUrl } from './api.js';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const asDataUrl = (blob) => new Promise((ok, ko) => {
  const r = new FileReader();
  r.onload = () => ok(r.result); r.onerror = () => ko(new Error('Une image n’a pas pu être lue.'));
  r.readAsDataURL(blob);
});

export async function exportProject({ id, project, docs }, step = () => {}) {
  const live = docs.filter((d) => !d.deleted), out = [];
  for (const [i, d] of live.entries()) {
    step(`Document ${i + 1} sur ${live.length}`);
    const { meta, items } = await api('GET', `/docs/${d.id}`);
    out.push({ id: d.id, type: d.type, title: d.title, meta, items });
  }
  const body = JSON.stringify(out);
  const used = new Set(body.match(UUID)), { files } = await api('GET', `/projects/${id}/files`);
  const keep = files.filter((f) => used.has(f));
  // Assemblé par morceaux : avec beaucoup d'images, un seul texte serait trop long.
  const parts = [`{"naevima":1,"name":${JSON.stringify(project.name)},"tagline":${JSON.stringify(project.tagline)},"exported":"${new Date().toISOString()}","docs":${body},"files":{`];
  for (const [i, f] of keep.entries()) {
    step(`Image ${i + 1} sur ${keep.length}`);
    const r = await fetch(fileUrl(f));
    if (!r.ok) throw new Error('Une image n’a pas pu être récupérée. Réessaie.');
    parts.push(`${i ? ',' : ''}"${f}":${JSON.stringify(await asDataUrl(await r.blob()))}`);
  }
  parts.push('}}');
  return new Blob(parts, { type: 'application/json' });
}

/** Envois de taille raisonnable : les petits hébergements limitent le calcul par requête. */
export function batches(ops, maxOps = 250, maxChars = 150000) {
  const out = [];
  let cur = [], size = 0;
  for (const o of ops) {
    const n = JSON.stringify(o).length;
    if (cur.length && (cur.length >= maxOps || size + n > maxChars)) { out.push(cur); cur = []; size = 0; }
    cur.push(o); size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

export async function importProject(file, step = () => {}) {
  let b;
  try { b = JSON.parse(await file.text()); } catch { /* vérifié juste après */ }
  if (!b || typeof b.name !== 'string' || !Array.isArray(b.docs)) throw new Error('Ce fichier n’est pas une sauvegarde de Naevima.');
  const { id: pid } = await api('POST', '/projects', { name: b.name, tagline: b.tagline || '' });
  try {
    const ids = new Map(), files = Object.entries(b.files || {});
    for (const [i, [old, url]] of files.entries()) {
      step(`Image ${i + 1} sur ${files.length}`);
      const bytes = Uint8Array.from(atob(String(url).split(',')[1] || ''), (c) => c.charCodeAt(0));
      ids.set(old, await upload(pid, new Blob([bytes])));
    }
    // Tous les documents d'abord : ils peuvent se citer entre eux.
    const made = [];
    for (const d of b.docs) {
      const { id } = await api('POST', `/projects/${pid}/docs`, { type: d.type, title: d.title });
      if (d.id) ids.set(d.id, id);
      made.push(id);
    }
    for (const [i, d] of b.docs.entries()) {
      step(`Document ${i + 1} sur ${b.docs.length}`);
      const ops = [
        ...Object.entries(d.meta || {}).map(([key, value]) => ({ op: 'meta', key, value })),
        ...(d.items || []).map(({ id, kind, data }) => ({ op: 'put', id, kind, data }))];
      const mapped = JSON.parse(JSON.stringify(ops).replace(UUID, (u) => ids.get(u) || u));
      for (const part of batches(mapped)) await api('POST', `/docs/${made[i]}/ops`, { ops: part });
    }
  } catch (e) {
    await api('DELETE', `/projects/${pid}`).catch(() => {});
    throw new Error(`Import annulé : ${e.message}`, { cause: e });
  }
  return pid;
}

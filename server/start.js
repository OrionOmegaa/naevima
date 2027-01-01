// Point d'entrée en ligne. Les disques des hébergeurs appartiennent souvent à root :
// on rend le dossier de données au compte « node », puis on abandonne les droits root.
import { chownSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

if (process.getuid?.() === 0) {
  const dir = process.env.DATA_DIR || '/data', id = 1000;
  mkdirSync(dir, { recursive: true });
  chownSync(dir, id, id);
  for (const f of readdirSync(dir, { recursive: true })) if (f !== 'lost+found') chownSync(join(dir, f), id, id);
  process.setgroups([]);
  process.setgid(id);
  process.setuid(id);
}
await import('./server.js');

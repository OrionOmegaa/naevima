// Usage : npm run reset-password -- "Pseudo"
import { createInterface } from 'node:readline/promises';
import { get, run } from './db.js';
import { hashPassword } from './auth.js';
import { weakPassword } from '../public/js/secret.js';

const name = process.argv[2];
const user = name && get('SELECT id,name FROM users WHERE name_key=?', name.trim().toLowerCase());
if (!user) {
  console.error(name ? `Aucun compte « ${name} ».` : 'Indique le pseudo : npm run reset-password -- "Pseudo"');
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const pw = await rl.question(`Nouveau mot de passe pour ${user.name} (10 caractères minimum) : `);
rl.close();
const weak = weakPassword(pw, user.name);
if (weak) {
  console.error(`${weak} Rien n’a été changé.`);
  process.exit(1);
}
run('UPDATE users SET pass=? WHERE id=?', await hashPassword(pw), user.id);
run('DELETE FROM sessions WHERE user_id=?', user.id);
console.log('Mot de passe changé.');

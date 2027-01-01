import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const rawDerive = promisify(scrypt);
// Le calcul est volontairement lourd : on limite ceux qui tournent en même temps.
let running = 0;
const waiting = [];
async function derive(...a) {
  if (running >= 3) {
    if (waiting.length >= 50) throw Object.assign(new Error('Trop de connexions en cours. Réessaie dans un instant.'), { status: 503 });
    await new Promise((go) => waiting.push(go));
  } else running++;
  try { return await rawDerive(...a); } finally { const next = waiting.shift(); if (next) next(); else running--; }
}
const SESSION_MS = 30 * 864e5;
const sha = (s) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await derive(pw.normalize('NFKC'), salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
async function checkPassword(pw, stored) {
  const [salt, key] = stored.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(await derive(pw.normalize('NFKC'), salt, 64), key);
}
/* Variante « stretched » : le navigateur a déjà fait le calcul lourd (voir public/js/secret.js) et envoie
   une clé de 256 bits. Une empreinte simple suffit alors pour que la base volée ne permette pas de se connecter. */
const hashKey = (key, salt = randomBytes(16).toString('hex')) => `k:${salt}:${sha(salt + key)}`;
const checkKey = (key, stored) => sameText(hashKey(key, stored.split(':')[1]), stored);

/** Compare deux textes sans révéler par le temps de réponse où ils diffèrent. */
export const sameText = (a, b) => typeof a === 'string' && timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

/** Comptes et sessions. `online` : cookie réservé au HTTPS et lié à ce seul domaine. */
export function createAuth({ get, run }, { online, stretched }) {
  const NAME = online ? '__Host-nv' : 'nv';
  const hash = stretched ? async (k) => hashKey(k) : hashPassword;
  const check = stretched ? async (k, stored) => checkKey(k, stored) : checkPassword;
  let decoy;
  const readToken = (cookies) => new RegExp(`(?:^|;\\s*)${NAME}=([\\w-]+)`).exec(cookies || '')?.[1];
  return {
    hash, check, readToken,
    // Même durée de calcul quand le compte n'existe pas.
    checkNothing: async (pw) => check(pw, await (decoy ||= hash(randomBytes(12).toString('hex')))),
    openSession(userId) {
      const token = randomBytes(32).toString('base64url');
      run('DELETE FROM sessions WHERE expires < ?', Date.now());
      run('INSERT INTO sessions VALUES (?,?,?)', sha(token), userId, Date.now() + SESSION_MS);
      return token;
    },
    closeSession: (token) => run('DELETE FROM sessions WHERE token=?', sha(token)),
    closeOtherSessions: (userId, token) => run('DELETE FROM sessions WHERE user_id=? AND token<>?', userId, token ? sha(token) : ''),
    userOf(cookies) {
      const t = readToken(cookies);
      return t && get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?', sha(t), Date.now());
    },
    cookie: (token) => `${NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_MS / 1000 : 0}${online ? '; Secure' : ''}`,
    // Limite les essais répétés. Gardé en base : un redémarrage ne remet pas les compteurs à zéro.
    throttle(key, max = 10, windowMs = 15 * 6e4) {
      const now = Date.now();
      run('DELETE FROM tries WHERE until < ?', now);
      const n = (get('SELECT n FROM tries WHERE key=?', key)?.n || 0) + 1;
      if (n <= max + 1) run('INSERT INTO tries VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET n=excluded.n', key, n, now + windowMs);
      return n <= max;
    },
    unthrottle: (key) => run('DELETE FROM tries WHERE key=?', key),
  };
}

import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { get, run } from './db.js';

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
/** En ligne (PUBLIC_MODE=1) : cookie réservé au HTTPS et lié à ce seul domaine. */
export const ONLINE = process.env.PUBLIC_MODE === '1';
const NAME = ONLINE ? '__Host-nv' : 'nv';
const sha = (s) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await derive(pw.normalize('NFKC'), salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
export async function checkPassword(pw, stored) {
  const [salt, key] = stored.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(await derive(pw.normalize('NFKC'), salt, 64), key);
}
// Même durée de calcul quand le compte n'existe pas.
const decoy = await hashPassword(randomBytes(12).toString('hex'));
export const checkNothing = (pw) => checkPassword(pw, decoy);

export function openSession(userId) {
  const token = randomBytes(32).toString('base64url');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());
  run('INSERT INTO sessions VALUES (?,?,?)', sha(token), userId, Date.now() + SESSION_MS);
  return token;
}
export const closeSession = (token) => run('DELETE FROM sessions WHERE token=?', sha(token));
export const closeOtherSessions = (userId, token) =>
  run('DELETE FROM sessions WHERE user_id=? AND token<>?', userId, token ? sha(token) : '');

export const readToken = (req) => new RegExp(`(?:^|;\\s*)${NAME}=([\\w-]+)`).exec(req.headers.cookie || '')?.[1];
export function userOf(req) {
  const t = readToken(req);
  return t && get(
    'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?', sha(t), Date.now());
}
export function cookie(token) {
  const secure = ONLINE ? '; Secure' : '';
  return `${NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_MS / 1000 : 0}${secure}`;
}

const COMMON = ['motdepasse', 'password', 'azertyuiop', 'qwertyuiop', '1234567890', '0123456789', 'naevima'];
/** Compare deux textes sans révéler par le temps de réponse où ils diffèrent. */
export const sameText = (a, b) => typeof a === 'string' && timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
/** Renvoie le problème, ou null si le mot de passe convient. */
export function weakPassword(pw, name) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Le mot de passe doit faire au moins 10 caractères.';
  if (pw.length > 200) return 'Le mot de passe est trop long.';
  const low = pw.toLowerCase(), rest = [...COMMON, name.toLowerCase()].reduce((s, w) => s.replaceAll(w, ''), low);
  if (new Set(low).size < 5 || rest.length < 4) return 'Ce mot de passe est trop facile à deviner.';
  return null;
}
/** Adresse du visiteur. Derrière un hébergeur, seule la dernière adresse ajoutée par lui est fiable. */
export function ipOf(req) {
  const hops = Number(process.env.PROXY_HOPS ?? (ONLINE ? 1 : 0));
  const list = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
  return (hops && list.at(-hops)) || req.socket.remoteAddress;
}

// Limite les essais répétés (mots de passe, codes d'invitation).
const tries = new Map();
export function throttle(key, max = 10, windowMs = 15 * 6e4) {
  const now = Date.now();
  if (tries.size > 5000) for (const [k, v] of tries) if (v.until < now) tries.delete(k);
  let t = tries.get(key);
  if (!t || t.until < now) tries.set(key, (t = { n: 0, until: now + windowMs }));
  return ++t.n <= max;
}
export const unthrottle = (key) => tries.delete(key);

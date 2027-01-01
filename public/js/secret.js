// Règles et préparation des mots de passe, partagées par le site et le serveur.
const COMMON = ['motdepasse', 'password', 'azertyuiop', 'qwertyuiop', '1234567890', '0123456789', 'naevima'];
/** Renvoie le problème, ou null si le mot de passe convient. */
export function weakPassword(pw, name) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Le mot de passe doit faire au moins 10 caractères.';
  if (pw.length > 200) return 'Le mot de passe est trop long.';
  const low = pw.toLowerCase(), rest = [...COMMON, name.trim().toLowerCase()].reduce((s, w) => s.replaceAll(w, ''), low);
  if (new Set(low).size < 5 || rest.length < 4) return 'Ce mot de passe est trop facile à deviner.';
  return null;
}
/** Calcul lourd fait dans le navigateur quand l'hébergeur limite celui du serveur.
    Le mot de passe lui-même ne quitte alors jamais l'appareil. */
export async function stretch(name, pw) {
  const enc = (s) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey('raw', enc(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: enc(`naevima:${name.trim().toLowerCase()}`) }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

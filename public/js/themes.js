import { api } from './api.js';
import { h, field, range, dialog, btn } from './ui.js';

export const THEMES = [
  { id: 'abysse', name: 'Abysse', fx: 'bubbles', sw: ['#061d1f', '#ff8162', '#5fd0c0'] },
  { id: 'braise', name: 'Braise', fx: 'embers', sw: ['#220d12', '#ff6a3d', '#eab0b9'] },
  { id: 'orage', name: 'Orage', fx: 'rain', sw: ['#22202f', '#d3ec4f', '#a9a4dc'] },
  { id: 'velin', name: 'Vélin', fx: 'dust', sw: ['#ead9b0', '#8d2a1c', '#2f5d62'] },
  { id: 'canopee', name: 'Canopée', fx: 'spores', sw: ['#d5e2bd', '#a8391f', '#2f6440'] },
  { id: 'givre', name: 'Givre', fx: 'snow', sw: ['#e3eff6', '#1b55c4', '#4f7f96'] },
  { id: 'aurore', name: 'Aurore', fx: 'petals', sw: ['#f6d9d8', '#a81f5f', '#5b4a9c'] },
];
export const prefs = { theme: 'abysse', fx: 1, accent: '' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('nv-prefs') || '{}')); } catch { /* stockage indisponible */ }

export const themeOf = () => THEMES.find((t) => t.id === prefs.theme) || THEMES[0];
export const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
function readable(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.24 ? '#14100f' : '#ffffff';
}
export function applyPrefs(p, save) {
  Object.assign(prefs, p);
  const root = document.documentElement;
  root.dataset.theme = themeOf().id;
  if (/^#[0-9a-f]{6}$/i.test(prefs.accent)) {
    root.style.setProperty('--accent', prefs.accent);
    root.style.setProperty('--on-accent', readable(prefs.accent));
  } else { root.style.removeProperty('--accent'); root.style.removeProperty('--on-accent'); }
  try { localStorage.setItem('nv-prefs', JSON.stringify(prefs)); } catch { /* stockage indisponible */ }
  dispatchEvent(new Event('nv-theme'));
  if (save) { clearTimeout(applyPrefs.t); applyPrefs.t = setTimeout(() => api('PATCH', '/me', { prefs }).catch(() => {}), 500); }
}
export function themeDialog(signedIn = true) {
  dialog('Ambiance', () => {
    const color = h('input', { type: 'color', value: prefs.accent || css('--accent') || '#ff8162', oninput: () => applyPrefs({ accent: color.value }, signedIn) });
    const grid = h('div', { class: 'themes' }, THEMES.map((t) => h('button', {
      type: 'button', class: 'theme', 'aria-pressed': String(t.id === themeOf().id), style: { '--a': t.sw[0], '--b': t.sw[1], '--d': t.sw[2] },
      onclick: (e) => {
        applyPrefs({ theme: t.id, accent: '' }, signedIn);
        color.value = css('--accent');
        for (const b of grid.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      },
    }, h('i', null), h('span', null, t.name))));
    return h('div', { class: 'stack' }, grid,
      range('Effets d’ambiance', prefs.fx, 0, 2, 1, (v) => applyPrefs({ fx: v }, signedIn), null, (v) => ['aucun', 'discrets', 'intenses'][v]),
      h('div', { class: 'row end' }, field('Ta couleur d’accent', color),
        btn('Couleur du thème', () => { applyPrefs({ accent: '' }, signedIn); color.value = css('--accent'); }, { class: 'quiet' })));
  });
}

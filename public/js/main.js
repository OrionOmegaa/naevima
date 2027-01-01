import { api, CLIENT, Doc } from './api.js';
import { h, fill, btn, icon, field, input, toast, attempt, ask, confirmBox, dialog, popmenu, avatar, ago, plural, download, pickFile } from './ui.js';
import { applyPrefs, prefs, themeDialog } from './themes.js';
import { topo, startAmbient } from './ambient.js';
import { stretch, weakPassword } from './secret.js';
import { exportProject, importProject } from './backup.js';

const TYPES = {
  board: { one: 'Carte mentale', many: 'Cartes mentales', icon: 'board', add: 'Nouvelle carte mentale', ph: 'Ex. : Panthéon et légendes', none: 'Pose tes idées, tes images et relie-les entre elles.', load: () => import('./board.js') },
  lang: { one: 'Langue', many: 'Langues', icon: 'lang', add: 'Nouvelle langue', ph: 'Ex. : Langue 1, ou son vrai nom', none: 'Dictionnaire, conjugaison et écriture pour chaque langue.', load: () => import('./language.js') },
  map: { one: 'Carte', many: 'Mondes et lieux', icon: 'map', add: 'Nouvelle carte', ph: 'Ex. : Continent du Nord', none: 'Peins tes continents, tes villes et tes donjons.', load: () => import('./map.js') },
};
const app = document.getElementById('app');
let user = null, signupCode = false, stretched = false;
let cleanup = [];
let P = null; // projet ouvert

const clean = () => { for (const f of cleanup.splice(0)) f(); };
const go = (hash) => { location.hash = hash; };
/** Mot de passe tel que le serveur l'attend : brut chez soi, transformé en clé par le navigateur en ligne. */
const secret = (name, pw) => (stretched ? stretch(name, pw) : pw);
const checkNew = (name, pw) => { const bad = weakPassword(pw, name); if (bad) throw new Error(bad); };

/* ---------- Connexion ---------- */
function authPage() {
  clean(); closeProject();
  let mode = 'login';
  const canvas = h('canvas', { class: 'relief', 'aria-hidden': 'true' });
  const panel = h('form', { class: 'panel auth', onsubmit: attempt(async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(panel));
    const b = panel.querySelector('.main');
    b.disabled = true;
    try {
      if (mode === 'signup') checkNew(d.name, d.password);
      d.password = await secret(d.name, d.password);
      user = (await api('POST', `/${mode}`, d)).user;
    } finally { b.disabled = false; }
    afterLogin();
  }) });
  const draw = () => {
    const isNew = mode === 'signup';
    fill(panel,
      h('h2', null, isNew ? 'Créer un compte' : 'Se connecter'),
      field('Pseudo', input({ name: 'name', required: true, minLength: 2, maxLength: 30, autocomplete: 'username' })),
      field('Mot de passe', input({ name: 'password', type: 'password', required: true, minLength: isNew ? 10 : 1, autocomplete: isNew ? 'new-password' : 'current-password' }), isNew && '10 caractères minimum.'),
      isNew && signupCode && field('Code d’inscription', input({ name: 'code', required: true }), 'Demande-le à la personne qui héberge le site.'),
      btn(isNew ? 'Créer mon compte' : 'Se connecter', null, { type: 'submit', class: 'main wide' }),
      btn(isNew ? 'J’ai déjà un compte' : 'Créer un compte', () => { mode = isNew ? 'login' : 'signup'; draw(); panel.querySelector('input').focus(); }, { class: 'quiet wide' }));
  };
  draw();
  fill(app, h('main', { class: 'gate' }, canvas,
    h('div', { class: 'gate-in' },
      h('div', { class: 'gate-title' }, h('h1', null, 'Naevima'), h('p', null, 'L’atelier où votre monde prend forme : ses idées, ses langues et ses terres.')),
      panel),
    btn('Ambiance', () => themeDialog(false), { icon: 'palette', class: 'quiet corner' })));
  cleanup.push(topo(canvas, 'naevima', { live: true }));
  document.title = 'Naevima';
}
function afterLogin() {
  if (user.prefs.theme) applyPrefs(user.prefs); else applyPrefs({}, true);
  routeNow();
}

/** Fenêtre d'attente, qui reste ouverte tant que le travail n'est pas fini. */
async function busy(title, work) {
  const line = h('p', { role: 'status' }, 'Un instant…');
  let done = false;
  const d = dialog(title, () => h('div', null, line, h('p', { class: 'mute' }, 'Garde cette page ouverte.')), { onclose: () => { if (!done) document.getElementById('layer').append(d), d.showModal(); } });
  try { return await work((t) => { line.textContent = t; }); } finally { done = true; d.close(); }
}

/* ---------- Liste des projets ---------- */
async function projectsPage() {
  clean(); closeProject();
  const { projects } = await api('GET', '/projects');
  if (location.hash.length > 2) return;
  document.title = 'Mes projets · Naevima';
  const create = attempt(async () => {
    const v = await ask('Nouveau projet', [
      { name: 'name', label: 'Nom du projet', value: projects.length ? '' : 'Naevima', max: 60 },
      { name: 'tagline', label: 'En une phrase', optional: true, max: 200, placeholder: 'De quoi parle ce monde ?' }], 'Créer le projet');
    if (v) go(`#/p/${(await api('POST', '/projects', v)).id}`);
  });
  const join = attempt(async () => {
    const v = await ask('Rejoindre un projet', [{ name: 'code', label: 'Code d’invitation', max: 20, hint: 'Ton ami le trouve sur la page d’accueil du projet.' }], 'Rejoindre');
    if (v) go(`#/p/${(await api('POST', '/join', v)).id}`);
  });
  const restore = attempt(async () => {
    const f = await pickFile('.json,application/json');
    if (f) { go(`#/p/${await busy('Import du projet', (step) => importProject(f, step))}`); toast('Projet importé'); }
  });
  const me = btn(user.name, (e) => accountMenu(e.currentTarget), { class: 'quiet' });
  me.prepend(avatar(user));
  fill(app, h('main', { class: 'page' },
    h('header', { class: 'bar' }, h('span', { class: 'brand' }, 'Naevima'), me),
    h('div', { class: 'head' }, h('h1', null, projects.length ? 'Mes projets' : `Bienvenue, ${user.name}`),
      h('div', { class: 'row' }, btn('Importer une sauvegarde', restore, { icon: 'down', class: 'quiet' }), btn('Rejoindre avec un code', join, { icon: 'key' }), btn('Nouveau projet', create, { icon: 'plus', class: 'main' }))),
    projects.length
      ? h('div', { class: 'worlds' }, projects.map((p) => {
        const c = h('canvas', { 'aria-hidden': 'true' });
        cleanup.push(topo(c, p.id, { step: 9, scale: 130 }));
        return h('a', { class: 'world', href: `#/p/${p.id}` }, c, h('div', null, h('h2', null, p.name), p.tagline && h('p', null, p.tagline),
          h('small', null, `${plural(p.docs, 'document')}, ${plural(p.members, 'membre')}, modifié ${ago(p.updated)}`)));
      }))
      : h('p', { class: 'lead' }, 'Crée votre projet, puis envoie le code d’invitation à ton ami. Ou colle le code qu’il t’a donné.')));
}
function accountMenu(anchor) {
  popmenu(anchor, [
    { label: 'Ambiance et couleurs', icon: 'palette', run: () => themeDialog() },
    { label: 'Mon compte', icon: 'gear', run: account },
    { label: 'Se déconnecter', icon: 'out', run: attempt(async () => {
      await P?.doc?.flush();
      await api('POST', '/logout'); user = null; authPage();
    }) }]);
}
function account() {
  dialog('Mon compte', (close) => {
    const color = h('input', { type: 'color', value: user.color, onchange: attempt(async () => { user = (await api('PATCH', '/me', { color: color.value })).user; toast('Couleur enregistrée'); if (P) refreshProject(); }) });
    const cur = input({ type: 'password', required: true, autocomplete: 'current-password' });
    const pw = input({ type: 'password', required: true, minLength: 10, autocomplete: 'new-password' });
    return h('form', { onsubmit: attempt(async (e) => { e.preventDefault(); checkNew(user.name, pw.value); await api('PATCH', '/me', { current: await secret(user.name, cur.value), password: await secret(user.name, pw.value) }); toast('Mot de passe changé'); close(); }) },
      field('Ta couleur dans l’équipe', color),
      field('Mot de passe actuel', cur), field('Nouveau mot de passe', pw, '10 caractères minimum.'),
      h('footer', null, btn('Changer le mot de passe', null, { type: 'submit', class: 'main' })));
  });
}

/* ---------- Projet ---------- */
function closeProject() {
  if (!P) return;
  closeDoc();
  P.es?.close();
  P = null;
}
function closeDoc() {
  if (!P?.doc) return;
  P.view?.destroy?.();
  P.doc.flush();
  P.doc = P.view = null;
}
async function refreshProject() {
  if (!P) return;
  const pid = P.id;
  const d = await api('GET', `/projects/${pid}`);
  if (P?.id !== pid) return;
  Object.assign(P, d);
  P.onchange?.();
}
const member = (id) => P.members.find((m) => m.id === id);
const liveDocs = (type) => P.docs.filter((d) => !d.deleted && (!type || d.type === type));

async function openProject(pid) {
  clean(); closeProject();
  P = { id: pid, online: [], docs: [], members: [] };
  const mine = P;
  Object.assign(P, await api('GET', `/projects/${pid}`));
  if (P !== mine) return;
  P.side = h('aside', { class: 'side' });
  P.main = h('div', { class: 'stage' });
  P.shell = h('div', { class: 'shell' }, P.side, h('div', { class: 'scrim', onclick: () => P.shell.classList.remove('open') }), P.main);
  fill(app, P.shell);
  P.onchange = () => { drawSide(); P.redraw?.(); };
  connect(mine);
}
function connect(p) {
  let first = true;
  p.es = new EventSource(`/api/projects/${p.id}/events?client=${CLIENT}`);
  p.es.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'hello') {
      tellPresence();
      if (!first) { refreshProject().catch(() => {}); p.doc?.reload().catch(() => {}); }
      first = false;
    } else if (m.type === 'presence') { p.online = m.list; drawSide(); p.redraw?.(); }
    else if (m.type === 'ops') {
      const d = p.docs.find((x) => x.id === m.doc);
      if (d) { d.updated = Date.now(); d.by = m.user; }
      if (p.doc?.id === m.doc) p.doc.remote(m.ops);
    } else if (m.type === 'project') refreshProject().catch((err) => { if (err.status === 404) { toast('Tu n’as plus accès à ce projet.', true); go('#/'); } });
    else if (m.type === 'gone') { toast('Ce projet a été supprimé.', true); go('#/'); }
  };
  // Après un refus (accès retiré, session expirée), EventSource s'arrête : on retente à la main.
  p.es.onerror = () => { if (p.es.readyState === 2 && P === p) setTimeout(() => { if (P === p) refreshProject().then(() => connect(p), () => {}); }, 4000); };
}
const tellPresence = () => P && api('POST', `/projects/${P.id}/presence`, { client: CLIENT, doc: P.doc?.id || null }).catch(() => {});

const createDoc = attempt(async (type) => {
  const n = liveDocs(type).length + 1;
  const v = await ask(TYPES[type].add, [{ name: 'title', label: 'Nom', value: type === 'lang' ? `Langue ${n}` : '', placeholder: TYPES[type].ph }], 'Créer');
  if (!v || !P) return;
  const pid = P.id;
  const { id } = await api('POST', `/projects/${pid}/docs`, { type, title: v.title });
  await refreshProject();
  go(`#/p/${pid}/${id}`);
});
function docMenu(anchor, d) {
  popmenu(anchor, [
    { label: 'Renommer', icon: 'edit', run: attempt(async () => { const v = await ask('Renommer', [{ name: 'title', label: 'Nom', value: d.title }], 'Renommer'); if (v) { await api('PATCH', `/docs/${d.id}`, v); await refreshProject(); } }) },
    { label: 'Mettre à la corbeille', icon: 'trash', danger: true, run: attempt(async () => {
      if (P.doc?.id === d.id) await P.doc.flush();
      await api('PATCH', `/docs/${d.id}`, { deleted: true });
      toast(`« ${d.title} » est dans la corbeille du projet`);
      if (P.doc?.id === d.id) go(`#/p/${P.id}`);
      await refreshProject();
    }) }]);
}
function drawSide() {
  if (!P?.side) return;
  const scroll = P.side.querySelector('nav')?.scrollTop;
  const online = new Set(P.online.map((o) => o.user));
  fill(P.side,
    h('a', { class: 'side-top', href: `#/p/${P.id}`, 'aria-current': P.doc ? null : 'page' }, h('span', { class: 'brand' }, P.project.name)),
    h('nav', { 'aria-label': 'Documents du projet' }, Object.entries(TYPES).map(([type, T]) => h('section', null,
      h('div', { class: 'side-h' }, icon(T.icon), h('h2', null, T.many), btn(T.add, () => createDoc(type), { icon: 'plus', bare: true, class: 'quiet' })),
      liveDocs(type).map((d) => h('div', { class: `side-doc${P.doc?.id === d.id ? ' on' : ''}` },
        h('a', { href: `#/p/${P.id}/${d.id}`, 'aria-current': P.doc?.id === d.id ? 'page' : null }, d.title),
        P.online.filter((o) => o.doc === d.id && o.user !== user.id).map((o) => member(o.user) && avatar(member(o.user), true)),
        h('button', { type: 'button', class: 'dots', 'aria-label': `Options de ${d.title}`, onclick: (e) => docMenu(e.currentTarget, d) }, '⋯')))))),
    h('footer', null,
      h('div', { class: 'row tight' }, P.members.map((m) => avatar(m, online.has(m.id)))),
      btn('Tous les projets', () => go('#/'), { icon: 'home', bare: true, class: 'quiet' }),
      btn('Ambiance et couleurs', () => themeDialog(), { icon: 'palette', bare: true, class: 'quiet' }),
      btn('Mon compte', (e) => accountMenu(e.currentTarget), { icon: 'gear', bare: true, class: 'quiet' })));
  if (scroll) P.side.querySelector('nav').scrollTop = scroll;
}
const burger = () => btn('Menu du projet', () => { P.shell.classList.toggle(innerWidth < 900 ? 'open' : 'shut'); }, { icon: 'menu', bare: true, class: 'quiet' });

function homeView() {
  clean(); closeDoc();
  P.shell.classList.remove('open');
  const canvas = h('canvas', { class: 'relief', 'aria-hidden': 'true' });
  const body = h('div', { class: 'home-body' });
  const title = h('div', { class: 'home-title' });
  const isOwner = P.project.owner === user.id;
  const edit = attempt(async () => {
    const v = await ask('Modifier le projet', [{ name: 'name', label: 'Nom', value: P.project.name, max: 60 }, { name: 'tagline', label: 'En une phrase', value: P.project.tagline, optional: true, max: 200 }], 'Enregistrer');
    if (v) { await api('PATCH', `/projects/${P.id}`, v); await refreshProject(); }
  });
  const more = (e) => popmenu(e.currentTarget, [
    { label: 'Nom et description', icon: 'edit', run: edit },
    { label: 'Télécharger une sauvegarde', icon: 'down', run: attempt(async () => { const p = P; await p.doc?.flush(); const blob = await busy('Préparation de la sauvegarde', (step) => exportProject(p, step)); download(`${p.project.name}.naevima.json`, blob); }) },
    isOwner && { label: 'Changer le code d’invitation', icon: 'key', run: attempt(async () => { await api('PATCH', `/projects/${P.id}`, { newInvite: true }); await refreshProject(); toast('L’ancien code ne marche plus'); }) },
    isOwner ? { label: 'Supprimer le projet', icon: 'trash', danger: true, run: attempt(async () => {
      const v = await ask('Supprimer le projet', [{ name: 'name', label: `Écris « ${P.project.name} » pour confirmer`, hint: 'Le projet disparaît pour tous ses membres.' }], 'Supprimer le projet');
      if (!v) return;
      if (v.name !== P.project.name) return toast('Le nom ne correspond pas, rien n’a été supprimé.', true);
      await api('DELETE', `/projects/${P.id}`); go('#/');
    }) } : { label: 'Quitter le projet', icon: 'out', danger: true, run: attempt(async () => {
      if (await confirmBox('Quitter le projet', 'Il te faudra le code d’invitation pour revenir.', 'Quitter le projet')) { await api('DELETE', `/projects/${P.id}/members/${user.id}`); go('#/'); }
    }) }]);
  const draw = () => {
    fill(title, h('h1', null, P.project.name), h('p', null, P.project.tagline || 'Par où commence votre monde ?'));
    const trash = P.docs.filter((d) => d.deleted);
    const online = new Set(P.online.map((o) => o.user));
    fill(body,
      Object.entries(TYPES).map(([type, T]) => {
        const list = liveDocs(type).sort((a, b) => b.updated - a.updated);
        return h('section', { class: 'shelf' },
          h('header', null, icon(T.icon), h('h2', null, T.many), btn(T.add, () => createDoc(type), { icon: 'plus', class: list.length ? 'quiet' : 'main' })),
          list.length ? h('div', { class: 'docs' }, list.map((d) => h('a', { class: 'doc', href: `#/p/${P.id}/${d.id}` }, h('strong', null, d.title),
            h('small', null, `${d.n ? plural(d.n, 'élément') : 'Vide pour l’instant'}, modifié ${ago(d.updated)}${member(d.by) ? ` par ${member(d.by).id === user.id ? 'toi' : member(d.by).name}` : ''}`)))) : h('p', { class: 'mute' }, T.none));
      }),
      h('section', { class: 'shelf' }, h('header', null, icon('users'), h('h2', null, 'L’équipe')),
        h('div', { class: 'team' },
          h('ul', null, P.members.map((m) => h('li', null, avatar(m, online.has(m.id)), m.name, m.id === P.project.owner && h('small', null, 'a créé le projet'),
            isOwner && m.id !== user.id && btn(`Retirer ${m.name}`, attempt(async () => {
              if (await confirmBox(`Retirer ${m.name} ?`, 'Ses ajouts restent dans le projet, mais cette personne n’y aura plus accès.', 'Retirer du projet')) { await api('DELETE', `/projects/${P.id}/members/${m.id}`); await refreshProject(); }
            }), { icon: 'close', bare: true, class: 'quiet' })))),
          h('div', { class: 'invite' }, h('span', null, 'Code d’invitation'), h('code', null, P.project.invite),
            btn('Copier le lien', attempt(async () => {
              await navigator.clipboard.writeText(`${location.origin}/#/join/${P.project.invite}`).catch(() => { throw new Error('Copie impossible ici : envoie plutôt le code affiché.'); });
              toast('Lien d’invitation copié');
            }), { icon: 'copy' })))),
      trash.length > 0 && h('section', { class: 'shelf' }, h('header', null, icon('trash'), h('h2', null, 'Corbeille')),
        h('ul', { class: 'trash' }, trash.map((d) => h('li', null, icon(TYPES[d.type].icon), d.title, btn('Restaurer', attempt(async () => { await api('PATCH', `/docs/${d.id}`, { deleted: false }); await refreshProject(); }), { class: 'quiet' }))))));
  };
  P.redraw = draw;
  draw(); drawSide(); tellPresence();
  fill(P.main, h('main', { class: 'home' }, h('header', { class: 'hero' }, canvas, h('div', { class: 'hero-bar' }, burger(), btn('Options du projet', more, { icon: 'gear', class: 'quiet' })), title), body));
  cleanup.push(topo(canvas, P.id, { live: true }));
  document.title = `${P.project.name} · Naevima`;
}

async function docView(id) {
  clean(); closeDoc();
  P.redraw = null;
  const mine = P;
  fill(P.main, h('p', { class: 'loading' }, 'Ouverture…'));
  const doc = await Doc.open(id);
  const T = TYPES[doc.info.type];
  const mod = await T.load();
  if (P !== mine || !location.hash.endsWith(id)) return;
  P.doc = doc;
  P.shell.classList.remove('open');
  const title = h('span', { class: 'doc-title' });
  const who = h('span', { class: 'row tight' });
  const status = h('span', { class: 'status', role: 'status' });
  const body = h('div', { class: 'doc-body' });
  const undo = btn('Annuler (Ctrl+Z)', () => doc.undo(), { icon: 'undo', bare: true, class: 'quiet' });
  const redo = btn('Rétablir (Ctrl+Y)', () => doc.redo(), { icon: 'redo', bare: true, class: 'quiet' });
  const draw = () => {
    const d = P.docs.find((x) => x.id === id);
    if (d?.deleted) { toast('Ce document vient d’être mis à la corbeille.'); return go(`#/p/${P.id}`); }
    title.textContent = d?.title || doc.info.title;
    document.title = `${title.textContent} · Naevima`;
    fill(who, [...new Set(P.online.filter((o) => o.doc === id && o.user !== user.id).map((o) => o.user))].map((u) => member(u) && avatar(member(u), true)));
  };
  const stat = () => {
    status.textContent = { saved: 'Enregistré', saving: 'Enregistrement…', offline: 'Hors ligne, nouvel essai…' }[doc.status];
    status.classList.toggle('bad', doc.status === 'offline');
    undo.disabled = !doc.past.length; redo.disabled = !doc.future.length;
  };
  doc.addEventListener('status', stat);
  doc.addEventListener('change', stat);
  doc.addEventListener('refused', (e) => toast(`Changement refusé : ${e.detail}`, true));
  P.redraw = draw;
  fill(P.main, h('div', { class: 'doc-view' }, h('header', { class: 'doc-bar' }, burger(), title, who, h('span', { class: 'grow' }), status, undo, redo), body));
  draw(); stat();
  P.view = mod.mount(body, doc, {
    pid: P.id, title: () => title.textContent, docs: (type) => liveDocs(type).filter((d) => d.id !== id),
    open: (docId) => go(`#/p/${P.id}/${docId}`), typeIcon: (type) => TYPES[type].icon,
  });
  drawSide(); tellPresence();
}

/* ---------- Navigation ---------- */
async function routeNow() {
  if (!user) return authPage();
  const [, a, b, c] = location.hash.split('/');
  try {
    if (a === 'join' && b) {
      const { id } = await api('POST', '/join', { code: b });
      return location.replace(`#/p/${id}`);
    }
    if (a !== 'p' || !b) return await projectsPage();
    if (P?.id !== b) await openProject(b);
    if (P?.id !== b) return;
    if (c) await docView(c); else homeView();
  } catch (e) {
    if (e.status === 401) return;
    toast(e.message, true);
    if (e.status >= 400) location.replace(c && P?.project ? `#/p/${b}` : '#/');
    else fill(P?.main || app, h('div', { class: 'loading' }, h('p', null, e.message), btn('Réessayer', routeNow, { class: 'main' })));
  }
}
addEventListener('hashchange', routeNow);
addEventListener('nv-signedout', () => { if (user) { user = null; toast('Ta session a expiré, reconnecte-toi.', true); authPage(); } });
addEventListener('beforeunload', (e) => { if (P?.doc?.dirty) { P.doc.flush(true); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) P?.doc?.flush(); });
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || !P?.doc || e.target.closest?.('input,textarea,[contenteditable]:not([contenteditable=false]),dialog')) return;
  const k = e.key.toLowerCase();
  if (k === 'z') { e.preventDefault(); e.shiftKey ? P.doc.redo() : P.doc.undo(); } else if (k === 'y') { e.preventDefault(); P.doc.redo(); }
});

applyPrefs({});
startAmbient(document.getElementById('ambient'));
api('GET', '/me').then((r) => { user = r.user; signupCode = r.signupCode; stretched = r.stretched; user ? afterLogin() : authPage(); },
  (e) => fill(app, h('div', { class: 'loading' }, h('p', null, e.message), btn('Réessayer', () => location.reload(), { class: 'main' }))));

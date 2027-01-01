import { h, s, fill, btn, field, input, select, dialog, confirmBox, toast, newId, plural } from './ui.js';
import * as G from './grammar.js';

const POS = [['noun', 'Nom'], ['verb', 'Verbe'], ['adj', 'Adjectif'], ['adv', 'Adverbe'], ['pron', 'Pronom'], ['prep', 'Préposition'], ['conj', 'Conjonction'], ['num', 'Nombre'], ['interj', 'Interjection'], ['affix', 'Préfixe ou suffixe'], ['expr', 'Expression']];
const posName = (p) => POS.find((x) => x[0] === p)?.[1] || '';
const TABS = [['dico', 'Dictionnaire'], ['verb', 'Conjugaison'], ['noun', 'Déclinaisons'], ['rules', 'Grammaire'], ['script', 'Alphabet et écriture'], ['trad', 'Traduire'], ['gen', 'Inventer des mots']];

function glyph(strokes) {
  const d = (strokes || []).map((p) => {
    if (p.length < 4) return `M${p[0]} ${p[1]}h.1`;
    let o = `M${p[0]} ${p[1]}`;
    for (let i = 2; i < p.length - 2; i += 2) o += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
    return `${o}L${p.at(-2)} ${p.at(-1)}`;
  }).join('');
  return s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, s('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
}

export function mount(root, doc) {
  const ac = new AbortController();
  let tab = 'dico';
  try { tab = sessionStorage.getItem('lex-tab') || 'dico'; } catch { /* rien */ }
  if (!TABS.some((t) => t[0] === tab)) tab = 'dico';
  const st = { q: '', pos: '', text: '', dir: 'to', made: [], view: 'forms', current: {} };
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div', { class: 'lex-body', role: 'tabpanel' });
  const wrap = h('div', { class: 'wrap' });
  body.append(wrap);
  fill(root, h('div', { class: 'lex' }, tabs, body));

  const M = (k) => G.metaOf(doc.meta, k);
  const words = () => doc.all('word');
  const models = (cls) => doc.all('model').filter((m) => !cls || m.cls === cls).sort((a, b) => (a.o || 0) - (b.o || 0));
  const letters = () => doc.all('letter').sort((a, b) => (a.o || 0) - (b.o || 0));
  const title = (t, ...rest) => h('div', { class: 'row' }, h('h2', { class: 'grow' }, t), rest);
  const script = (text) => {
    const ls = letters();
    if (!ls.some((l) => l.g?.length)) return null;
    return G.tokenize(text, ls).map(({ ch, letter }) => (/\s/.test(ch) ? h('span', { class: 'sp' }) : letter?.g?.length ? glyph(letter.g) : h('span', { class: 'miss' }, ch)));
  };

  /* ---------- Fiche d'un mot ---------- */
  function wordDialog(w = {}, after) {
    dialog(w.id ? `Modifier « ${w.w} »` : 'Nouveau mot', (close, d) => {
      const f = {
        w: input({ value: w.w || '', required: true, maxLength: 120 }), tr: input({ value: w.tr || '', maxLength: 300, placeholder: 'Ex. : maison, foyer' }),
        ipa: input({ value: w.ipa || '', maxLength: 120, placeholder: 'Ex. : ʃa.ˈlu' }), def: h('textarea', { rows: 2, value: w.def || '', maxLength: 3000 }),
        ex: h('textarea', { rows: 2, value: w.ex || '', maxLength: 3000, placeholder: 'Une phrase, avec sa traduction' }), ety: input({ value: w.ety || '', maxLength: 600, placeholder: 'D’où vient ce mot ?' }),
      };
      const model = h('div');
      let mId = w.model || '';
      const drawModel = (p) => fill(model, G.AXES[p] && models(p).length ? field(p === 'verb' ? 'Modèle de conjugaison' : 'Modèle de déclinaison',
        select([['', 'Automatique, selon la terminaison'], ...models(p).map((m) => [m.id, m.name])], mId, (v) => { mId = v; })) : null);
      const pos = select(POS, w.pos || st.pos || 'noun', drawModel);
      drawModel(pos.value);
      const save = (again) => {
        const same = words().find((x) => x.id !== w.id && x.w.toLowerCase() === f.w.value.trim().toLowerCase() && x.pos === pos.value);
        if (same) toast(`« ${same.w} » existe déjà (${same.tr || 'sans traduction'}). Les deux sont gardés.`);
        const v = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()]));
        const base = (w.id && doc.get(w.id)) || { id: w.id || newId(), kind: 'word', irr: {} };
        doc.put({ ...base, ...v, pos: pos.value, model: mId });
        after?.(base.id);
        close();
        if (again) wordDialog({ pos: pos.value });
      };
      const form = h('form', { onsubmit: (e) => { e.preventDefault(); save(e.submitter?.dataset.again); } },
        h('div', { class: 'two' }, field('Mot', f.w), field('Nature', pos)), field('Traduction', f.tr, 'Sépare plusieurs sens par des virgules.'),
        h('div', { class: 'two' }, field('Prononciation', f.ipa), field('Origine', f.ety)), model, field('Définition et notes', f.def), field('Exemple', f.ex),
        h('footer', null,
          w.id && btn('Supprimer', async () => { if (await confirmBox('Supprimer ce mot ?', `« ${w.w} » sera retiré du dictionnaire. Ctrl+Z le remet.`, 'Supprimer le mot')) { doc.del(w.id); close(); } }, { class: 'quiet', icon: 'trash' }),
          w.id && G.AXES[w.pos] && btn(w.pos === 'verb' ? 'Conjuguer' : 'Décliner', () => { close(); const c = w.pos === 'verb' ? 'verb' : 'noun'; st.current[c] = w.id; st.view = 'forms'; show(c); }),
          !w.id && h('button', { type: 'submit', class: 'btn', data: { again: '1' } }, 'Ajouter et continuer'),
          btn(w.id ? 'Enregistrer' : 'Ajouter', null, { type: 'submit', class: 'main' })));
      // Entrée doit valider le bouton principal.
      form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); form.requestSubmit(form.querySelector('.main')); } });
      queueMicrotask(() => (w.w && !w.id ? f.tr : f.w).focus());
      return form;
    });
  }
  function bulkDialog() {
    dialog('Ajouter une liste', (close) => {
      const t = h('textarea', { rows: 10, required: true, placeholder: 'kelu = maison\nvara = manger\nsil = petit' });
      const pos = select(POS, 'noun');
      return h('form', { onsubmit: (e) => {
        e.preventDefault();
        const rows = t.value.split('\n').map((l) => l.split(/\s*[=;\t]\s*/)).filter((r) => r[0]?.trim());
        doc.tx(() => rows.forEach((r) => doc.put({ kind: 'word', w: r[0].trim().slice(0, 120), tr: r.slice(1).join(', ').trim(), pos: pos.value, irr: {} })));
        toast(`${plural(rows.length, 'mot ajouté', 'mots ajoutés')}`);
        close();
      } }, field('Un mot par ligne', t, 'Écris « mot = traduction ».'), field('Nature de ces mots', pos), h('footer', null, btn('Ajouter la liste', null, { type: 'submit', class: 'main' })));
    });
  }

  /* ---------- Onglets ---------- */
  const views = {
    dico() {
      const q = input({ type: 'search', value: st.q, placeholder: 'Chercher un mot ou une traduction', 'aria-label': 'Chercher', oninput: () => { st.q = q.value; list(); } });
      const pos = select([['', 'Toutes les natures'], ...POS], st.pos, (v) => { st.pos = v; list(); }, { 'aria-label': 'Nature' });
      const out = h('div');
      const count = h('span', { class: 'mute' });
      const list = () => {
        const ls = letters(), k = G.fold(st.q.trim());
        const rows = words().filter((w) => (!st.pos || w.pos === st.pos) && (!k || [w.w, w.tr, w.def].some((x) => G.fold(x).includes(k)))).sort(G.sorter(ls));
        count.textContent = plural(words().length, 'mot');
        if (!rows.length) {
          return fill(out, h('p', { class: 'lead' }, words().length ? 'Aucun mot ne correspond.' : 'Le dictionnaire est vide. Ajoute un premier mot, ou laisse « Inventer des mots » t’en proposer.'));
        }
        let cur = null;
        const hasGlyphs = ls.some((l) => l.g?.length);
        fill(out, h('div', { class: 'entries' }, rows.map((w) => {
          const t = G.tokenize(w.w, ls)[0], L = (t.letter?.l || t.ch).toUpperCase();
          const headEl = L !== cur && h('div', { class: 'letter' }, (cur = L));
          return [headEl, h('button', { type: 'button', class: 'entry', onclick: () => wordDialog(w) },
            hasGlyphs && t.letter?.g?.length > 0 && h('span', { class: 'glyphs' }, Object.assign(glyph(t.letter.g), { style: 'height:26px' })),
            h('b', null, w.w), w.ipa && h('span', { class: 'ipa' }, ` [${w.ipa.replace(/^[[/]|[\]/]$/g, '')}]`), ' ', h('i', null, posName(w.pos).toLowerCase()), ' ', w.tr, w.ex && h('em', null, w.ex))];
        })));
      };
      fill(wrap, h('div', { class: 'filters' }, q, pos, count, btn('Ajouter une liste', bulkDialog), btn('Nouveau mot', () => wordDialog({ w: '' }), { icon: 'plus', class: 'main' })), out);
      list();
      return list;
    },
    verb: () => inflect('verb'),
    noun: () => inflect('noun'),
    rules() {
      const rs = doc.all('rule').sort((a, b) => (a.o || 0) - (b.o || 0));
      const edit = (r = {}) => dialog(r.id ? 'Modifier la règle' : 'Nouvelle règle', (close) => {
        const t = input({ value: r.t || '', required: true, maxLength: 120, placeholder: 'Ex. : Ordre des mots' });
        const b = h('textarea', { rows: 9, value: r.b || '', maxLength: 50000 });
        return h('form', { onsubmit: (e) => { e.preventDefault(); doc.put({ o: Date.now(), ...r, kind: 'rule', t: t.value.trim(), b: b.value }); close(); } }, field('Titre', t), field('Explication et exemples', b),
          h('footer', null, r.id && btn('Supprimer', () => { doc.del(r.id); close(); toast('Règle supprimée. Ctrl+Z la remet.'); }, { class: 'quiet', icon: 'trash' }), btn('Enregistrer', null, { type: 'submit', class: 'main' })));
      });
      const ideas = ['Ordre des mots', 'Articles et genres', 'Former une question', 'Dire non', 'Politesse'].filter((i) => !rs.some((r) => r.t === i));
      const sr = M('rules');
      const setRule = (i, k, v) => doc.setMeta('rules', sr.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
      fill(wrap, title('Règles de grammaire', btn('Nouvelle règle', () => edit(), { icon: 'plus', class: 'main' })),
        rs.length < 5 && h('div', { class: 'chips' }, h('span', { class: 'mute' }, 'Pour commencer :'), ideas.map((i) => h('button', { type: 'button', class: 'chip pick', onclick: () => edit({ t: i }) }, i))),
        rs.map((r) => h('article', { class: 'card' }, title(r.t, btn('Modifier', () => edit(r), { icon: 'edit', class: 'quiet' })), r.b && h('div', { class: 'prose' }, r.b))),
        h('section', { class: 'card' }, title('Sons qui se transforment', btn('Ajouter', () => doc.setMeta('rules', [...sr, { from: '', to: '' }]), { icon: 'plus' })),
          h('p', { class: 'mute' }, 'Ces changements s’appliquent tout seuls aux mots conjugués, déclinés et inventés. Exemple : « aa » devient « a ». Mets ^ devant pour le début du mot, $ derrière pour la fin.'),
          sr.map((r, i) => h('div', { class: 'row' }, input({ value: r.from, 'aria-label': 'Son de départ', style: { width: '120px' }, onchange: (e) => setRule(i, 'from', e.target.value.trim()) }), 'devient',
            input({ value: r.to, 'aria-label': 'Son d’arrivée', style: { width: '120px' }, onchange: (e) => setRule(i, 'to', e.target.value.trim()) }), btn('Retirer', () => doc.setMeta('rules', M('rules').filter((_, j) => j !== i)), { icon: 'close', bare: true, class: 'quiet' })))));
    },
    script() {
      const ls = letters();
      const out = h('div', { class: 'script' });
      const t = input({ value: st.sample || words()[0]?.w || '', placeholder: 'Écris quelque chose', 'aria-label': 'Texte à écrire', oninput: () => { st.sample = t.value; test(); } });
      const test = () => fill(out, script(t.value) || h('span', { class: 'mute' }, 'Dessine au moins un signe pour voir ton écriture ici.'));
      fill(wrap, title('Alphabet', btn('Partir de l’alphabet latin', () => doc.tx(() => [...'abcdefghijklmnopqrstuvwxyz'].filter((c) => !ls.some((l) => l.l === c)).forEach((c, i) => doc.put({ kind: 'letter', l: c, son: '', type: 'aeiouy'.includes(c) ? 'v' : 'c', g: [], o: Date.now() + i })))), btn('Nouvelle lettre', () => letterDialog(), { icon: 'plus', class: 'main' })),
        h('p', { class: 'mute' }, 'L’ordre des lettres donne l’ordre du dictionnaire. Une lettre peut en contenir plusieurs, comme « sh ».'),
        ls.length ? h('div', { class: 'letters' }, ls.map((l) => h('button', { type: 'button', class: 'ltr', onclick: () => letterDialog(l) }, l.g?.length ? glyph(l.g) : h('span', { class: 'mute', style: { height: '52px', alignContent: 'center' } }, 'à dessiner'), h('b', null, l.l), h('span', { class: 'ipa' }, l.son ? `[${l.son}]` : ' ')))) : h('p', { class: 'lead' }, 'Aucune lettre pour l’instant.'),
        h('section', { class: 'card' }, h('h2', null, 'Essayer l’écriture'), t, out));
      test();
    },
    trad() {
      const out = h('div', { class: 'gloss' }), sc = h('div', { class: 'script' });
      const t = h('textarea', { rows: 3, value: st.text, 'aria-label': 'Texte à traduire', placeholder: 'Écris ta phrase', oninput: () => { st.text = t.value; go(); } });
      const go = () => {
        const res = st.dir === 'to' ? G.toLang(st.text, words()) : G.fromLang(st.text, G.formIndex(words(), models(), doc.meta));
        fill(out, res.map((r) => h('span', { class: !r.word && !r.punct ? 'unk' : '' }, h('b', null, r.out), h('small', null, r.punct ? '' : r.src), r.how && h('small', null, r.how),
          !r.word && !r.punct && btn('Ajouter', () => wordDialog(st.dir === 'to' ? { tr: r.src } : { w: r.src }), { class: 'quiet' }))));
        fill(sc, st.dir === 'to' && st.text.trim() ? script(res.map((r) => r.out).join(' ')) : null);
      };
      const seg = h('div', { class: 'seg' }, [['to', 'Français vers la langue'], ['from', 'Langue vers français']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(st.dir === k), onclick: () => { st.dir = k; render(); } }, n)));
      fill(wrap, h('section', { class: 'card' }, h('h2', null, 'Traduire une phrase'), seg, t, out, sc), h('p', { class: 'mute' }, 'La traduction est mot à mot. Vers le français, les formes conjuguées et déclinées sont reconnues. Les mots soulignés manquent au dictionnaire.'));
      go();
      return go;
    },
    gen() {
      const g = G.soundsOf(doc.meta, letters());
      const set = (k, v) => doc.setMeta('gen', { ...G.soundsOf(doc.meta, letters()), [k]: v });
      const inp = (k, label, hint) => field(label, input({ value: g[k], onchange: (e) => set(k, e.target.value) }), hint);
      const num = (k, label) => field(label, input({ type: 'number', min: 1, max: 8, value: g[k], onchange: (e) => set(k, Math.min(8, Math.max(1, +e.target.value || 1))) }));
      const out = h('div', { class: 'chips' });
      const draw = () => fill(out, st.made.map((w) => h('button', { type: 'button', class: 'chip pick', title: 'Ajouter au dictionnaire', onclick: () => wordDialog({ w }, () => { st.made = st.made.filter((x) => x !== w); }) }, w)));
      const roll = () => {
        st.made = G.makeWords(G.soundsOf(doc.meta, letters()), 40, M('rules'), new Set(words().map((w) => w.w.toLowerCase())));
        if (!st.made.length) toast('Il faut au moins une consonne, une voyelle et une forme de syllabe.', true);
        draw();
      };
      fill(wrap, h('div', { class: 'grid2' }, h('section', { class: 'card' }, h('h2', null, 'Sonorité de la langue'),
        inp('c', 'Consonnes', 'Répète une lettre pour l’entendre plus souvent.'), inp('v', 'Voyelles'), inp('pat', 'Formes de syllabes', 'C = consonne, V = voyelle. Tu peux fixer des lettres : CVn.'),
        h('div', { class: 'two' }, num('min', 'Syllabes, minimum'), num('max', 'Syllabes, maximum'))),
      h('section', { class: 'card' }, title('Propositions', btn('Inventer', roll, { icon: 'dice', class: 'main' })), h('p', { class: 'mute' }, 'Clique sur un mot pour lui donner un sens et l’ajouter au dictionnaire.'), out)));
      draw();
      return draw;
    },
  };

  /* ---------- Conjugaison et déclinaison ---------- */
  function inflect(cls) {
    const ax = G.AXES[cls], verb = cls === 'verb';
    const seg = h('div', { class: 'seg', style: { maxWidth: '440px' } }, [['forms', verb ? 'Tables de conjugaison' : 'Tables de déclinaison'], ['models', 'Modèles']].map(([k, n]) =>
      h('button', { type: 'button', 'aria-pressed': String(st.view === k), onclick: () => { st.view = k; render(); } }, n)));
    fill(wrap, seg, st.view === 'models' ? modelsView(cls, ax, verb) : formsView(cls, ax, verb));
  }
  function formsView(cls, ax, verb) {
    const list = words().filter((w) => (verb ? w.pos === 'verb' : w.pos === 'noun' || w.pos === 'adj')).sort(G.sorter(letters()));
    if (!list.length) return h('div', { class: 'stack' }, h('p', { class: 'lead' }, verb ? 'Ajoute un verbe au dictionnaire : ses tables apparaîtront ici toutes seules.' : 'Ajoute un nom ou un adjectif au dictionnaire pour voir ses formes ici.'), h('div', null, btn(verb ? 'Ajouter un verbe' : 'Ajouter un nom', () => wordDialog({ pos: cls }, (id) => { st.current[cls] = id; }), { icon: 'plus', class: 'main' })));
    const w = list.find((x) => x.id === st.current[cls]) || list[0];
    const model = G.modelFor(w, models());
    const rules = M('rules');
    const cellFor = (key) => {
      const f = G.formOf(w, model, key, rules);
      const b = h('button', { type: 'button', class: `cell${f?.odd ? ' odd' : ''}`, title: 'Cliquer pour écrire une forme irrégulière' });
      if (!f) b.textContent = '—';
      else {
        const at = f.stem ? f.f.lastIndexOf(f.stem) : -1;
        if (at < 0) b.textContent = f.f;
        else for (const [tag, part] of [['u', f.f.slice(0, at)], ['span', f.stem], ['u', f.f.slice(at + f.stem.length)]]) if (part) b.append(tag === 'u' ? h('u', null, part) : part);
      }
      b.onclick = () => {
        const i = input({ value: f?.f || '', 'aria-label': 'Forme irrégulière', placeholder: 'Vide = forme régulière' });
        let done = false;
        const save = (keep) => {
          if (done) return;
          done = true;
          const v = i.value.trim(), now = doc.get(w.id);
          i.blur();
          if (now && keep && v !== (f?.f || '')) { const irr = { ...now.irr }; if (v) irr[key] = v; else delete irr[key]; doc.patch(w.id, { irr }); } else { stale = true; soon(); }
        };
        i.onkeydown = (e) => { if (e.key === 'Enter') save(true); if (e.key === 'Escape') save(false); };
        i.onblur = () => save(true);
        b.replaceWith(i);
        i.focus(); i.select();
      };
      return b;
    };
    return [
      h('div', { class: 'filters' }, select(list.map((x) => [x.id, `${x.w}${x.tr ? ` (${x.tr})` : ''}`]), w.id, (v) => { st.current[cls] = v; render(); }, { 'aria-label': 'Mot', style: { flex: '1 1 240px' } }),
        h('span', { class: 'mute' }, model ? `Modèle : ${model.name}` : 'Aucun modèle ne correspond'), btn('Fiche du mot', () => wordDialog(w), { icon: 'edit' })),
      !model && h('p', { class: 'lead' }, 'Crée un modèle dans l’onglet « Modèles » et toutes les formes se rempliront. Tu peux aussi cliquer sur une case pour l’écrire à la main.'),
      h('div', { class: 'besch' }, M(ax.cols).map((c) => h('section', { class: 'tense' }, h('h3', null, c.n), M(ax.rows).map((r) => h('div', null, h('span', null, r.n), cellFor(`${c.id}|${r.id}`)))))),
      h('p', { class: 'mute' }, 'Ce qui s’ajoute au radical est en couleur. Un astérisque marque une forme irrégulière ; vide la case pour revenir à la forme régulière.')];
  }
  function axisEditor(key, label, addLabel) {
    const list = M(key);
    const add = input({ placeholder: addLabel, 'aria-label': addLabel, maxLength: 60, style: { width: '190px' } });
    const push = () => { const n = add.value.trim(); if (!n) return; add.value = ''; add.blur(); doc.setMeta(key, [...M(key), { id: newId().slice(0, 8), n }]); };
    add.onkeydown = (e) => { if (e.key === 'Enter') push(); };
    return h('div', { class: 'field' }, h('label', null, label), h('div', { class: 'chips' }, list.map((x) => h('span', { class: 'chip' },
      h('button', { type: 'button', class: 'btn quiet', style: { width: 'auto', padding: '0' }, title: 'Renommer', onclick: (e) => {
        const i = input({ value: x.n, 'aria-label': 'Nouveau nom', style: { width: '140px' } });
        i.onkeydown = (ev) => { if (ev.key === 'Enter') i.blur(); };
        i.onchange = () => { const n = i.value.trim(); if (n) doc.setMeta(key, M(key).map((y) => (y.id === x.id ? { ...y, n } : y))); };
        i.onblur = () => { stale = true; soon(); };
        e.currentTarget.replaceWith(i); i.focus();
      } }, x.n), btn(`Retirer ${x.n}`, () => (M(key).length > 1 ? doc.setMeta(key, M(key).filter((y) => y.id !== x.id)) : toast('Il en faut au moins un.')), { icon: 'close', bare: true, class: 'quiet' }))), add, btn('Ajouter', push, { icon: 'plus', bare: true })));
  }
  function modelsView(cls, ax, verb) {
    const list = [...models(cls), ...(verb ? [] : models('adj'))];
    const addModel = (c, name) => doc.put({ kind: 'model', cls: c, name, ending: '', forms: {}, o: Date.now() });
    return [
      h('section', { class: 'card' }, axisEditor(ax.rows, verb ? 'Personnes' : 'Cas', verb ? 'Ex. : on, duel' : 'Ex. : Accusatif'), axisEditor(ax.cols, verb ? 'Temps et modes' : 'Nombres', verb ? 'Ex. : Conditionnel' : 'Ex. : Duel')),
      title('Modèles', btn(verb ? 'Nouveau groupe de verbes' : 'Modèle de noms', () => addModel(cls, verb ? `Groupe ${list.length + 1}` : `Noms ${list.length + 1}`), { icon: 'plus', class: 'main' }), !verb && btn('Modèle d’adjectifs', () => addModel('adj', 'Adjectifs'), { icon: 'plus' })),
      h('p', { class: 'mute' }, 'Dans chaque case, ~ remplace le radical (le mot sans sa terminaison) et * le mot entier. Exemples : « ~o », « ka~ », « na ~en ».'),
      !list.length && h('p', { class: 'lead' }, verb ? 'Exemple : pour les verbes en « -ar », crée un groupe, mets « ar » comme terminaison, puis remplis les cases.' : 'Exemple : mets « ~i » au pluriel pour que « kelu » devienne « kelui ».'),
      list.map((m) => h('section', { class: 'card' },
        h('div', { class: 'row end' }, field('Nom', input({ value: m.name, maxLength: 60, onchange: (e) => doc.patch(m.id, { name: e.target.value.trim() || m.name }) })),
          field('Terminaison du mot', input({ value: m.ending, maxLength: 20, placeholder: 'Ex. : ar', onchange: (e) => doc.patch(m.id, { ending: e.target.value.trim().replace(/^-/, '') }) })), h('span', { class: 'grow' }),
          btn('Supprimer', () => { doc.del(m.id); toast('Modèle supprimé. Ctrl+Z le remet.'); }, { icon: 'trash', class: 'quiet' })),
        h('div', { class: 'tablewrap' }, h('table', { class: 'model' }, h('thead', null, h('tr', null, h('th'), M(ax.cols).map((c) => h('th', null, c.n)))),
          h('tbody', null, M(ax.rows).map((r) => h('tr', null, h('th', null, r.n), M(ax.cols).map((c) => h('td', null, input({
            value: m.forms?.[`${c.id}|${r.id}`] || '', 'aria-label': `${c.n}, ${r.n}`, maxLength: 60, placeholder: '~',
            onchange: (e) => doc.patch(m.id, { forms: { ...doc.get(m.id).forms, [`${c.id}|${r.id}`]: e.target.value.trim() } }),
          }))))))))))];
  }

  /* ---------- Dessin d'un signe ---------- */
  function letterDialog(l) {
    dialog(l ? `Lettre « ${l.l} »` : 'Nouvelle lettre', (close) => {
      let g = structuredClone(l?.g || []), cur = null;
      const ch = input({ value: l?.l || '', required: true, maxLength: 6 }), son = input({ value: l?.son || '', maxLength: 20 });
      const type = select([['c', 'Consonne'], ['v', 'Voyelle'], ['', 'Autre signe']], l?.type ?? 'c');
      const path = s('g', { fill: 'none', stroke: 'currentColor', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      const pad = s('svg', { viewBox: '0 0 100 100', class: 'pad', role: 'img', 'aria-label': 'Zone de dessin du signe' }, s('path', { d: 'M0 78H100M0 22H100', stroke: 'var(--line)', 'stroke-dasharray': '3 3' }), path);
      const draw = () => path.replaceChildren(...glyph(cur ? [...g, cur] : g).children);
      const at = (e) => { const r = pad.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100].map((v) => Math.round(Math.min(98, Math.max(2, v)) * 10) / 10); };
      pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); cur = at(e); draw(); });
      pad.addEventListener('pointermove', (e) => { if (!cur) return; const p = at(e); if (Math.hypot(p[0] - cur.at(-2), p[1] - cur.at(-1)) > 2.5) { cur.push(...p); draw(); } });
      pad.addEventListener('pointerup', () => { if (cur) { g.push(cur); cur = null; draw(); } });
      draw();
      const ls = letters(), i = l ? ls.findIndex((x) => x.id === l.id) : -1;
      const move = (d) => { const o = ls[i + d]; if (!o) return; const arr = [...ls]; [arr[i], arr[i + d]] = [arr[i + d], arr[i]]; doc.tx(() => arr.forEach((x, n) => { if (x.o !== n) doc.patch(x.id, { o: n }); })); close(); letterDialog(doc.get(l.id)); };
      return h('form', { onsubmit: (e) => { e.preventDefault(); doc.put({ o: Date.now(), ...(l ? doc.get(l.id) || l : {}), kind: 'letter', l: ch.value.trim(), son: son.value.trim(), type: type.value, g }); close(); } },
        h('div', { class: 'two' }, field('Lettre', ch), field('Son', son)), field('Type', type), pad,
        h('div', { class: 'row', style: { justifyContent: 'center' } }, btn('Effacer le dernier trait', () => { g.pop(); draw(); }, { icon: 'undo' }), btn('Recommencer', () => { g = []; draw(); }, { class: 'quiet' })),
        h('footer', null, l && [btn('Supprimer', () => { doc.del(l.id); close(); }, { class: 'quiet', icon: 'trash' }), btn('Avant', () => move(-1), { disabled: i < 1, class: 'quiet' }), btn('Après', () => move(1), { disabled: i === ls.length - 1, class: 'quiet' })], btn('Enregistrer', null, { type: 'submit', class: 'main' })));
    });
  }

  /* ---------- Rafraîchissement sans gêner la saisie ---------- */
  let refresh = null, stale = false, down = false;
  const busy = () => body.contains(document.activeElement) && document.activeElement.matches('input,textarea,select');
  function render() { stale = false; const top = body.scrollTop; refresh = views[tab]() || null; body.scrollTop = top; }
  function soon() { setTimeout(() => { if (ac.signal.aborted || !stale) return; if (down) return; if (!busy()) render(); }, 30); }
  function onchange() { if (down || (busy() && !refresh)) { stale = true; soon(); return; } if (refresh && busy()) refresh(); else render(); }
  function show(t) {
    tab = t;
    try { sessionStorage.setItem('lex-tab', t); } catch { /* rien */ }
    fill(tabs, TABS.map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => show(k) }, n)));
    body.scrollTop = 0;
    render();
  }
  addEventListener('pointerdown', () => { down = true; }, { signal: ac.signal, capture: true });
  addEventListener('pointerup', () => { down = false; soon(); }, { signal: ac.signal, capture: true });
  addEventListener('pointercancel', () => { down = false; soon(); }, { signal: ac.signal, capture: true });
  body.addEventListener('focusout', () => soon());
  doc.addEventListener('change', onchange);
  show(tab);
  return { destroy() { document.activeElement?.blur?.(); ac.abort(); doc.removeEventListener('change', onchange); } };
}

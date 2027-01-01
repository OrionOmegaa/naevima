import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../public/js/grammar.js';

const ar = { id: 'm1', cls: 'verb', ending: 'ar', forms: { 't1|p1': '~o', 't2|p1': 'ka~e', 't3|p1': '*-na' } };
const verb = { w: 'kelar', pos: 'verb', tr: 'parler, dire' };

test('conjugue avec radical, préfixe et mot entier', () => {
  const m = G.modelFor(verb, [{ id: 'm0', cls: 'verb', ending: '' }, ar]);
  assert.equal(m.id, 'm1');
  assert.equal(G.formOf(verb, m, 't1|p1').f, 'kelo');
  assert.equal(G.formOf(verb, m, 't2|p1').f, 'kakele');
  assert.equal(G.formOf(verb, m, 't3|p1').f, 'kelar-na');
  assert.equal(G.formOf(verb, m, 't1|p2'), null);
  assert.deepEqual(G.formOf({ ...verb, irr: { 't1|p1': 'kiu' } }, m, 't1|p1'), { f: 'kiu', odd: true });
});
test('règles de sons', () => {
  assert.equal(G.soundRules('kaato', [{ from: 'aa', to: 'a' }, { from: 'o$', to: 'u' }, { from: '^k', to: 'g' }]), 'gatu');
  assert.equal(G.soundRules('a.b', [{ from: '.', to: '' }]), 'ab');
});
test('tri selon l’alphabet de la langue', () => {
  const letters = ['s', 'sh', 'a'].map((l) => ({ id: l, l }));
  assert.deepEqual([{ w: 'a' }, { w: 'sha' }, { w: 'sa' }].sort(G.sorter(letters)).map((x) => x.w), ['sa', 'sha', 'a']);
});
test('traduction dans les deux sens', () => {
  const words = [{ ...verb, id: '1' }, { id: '2', w: 'vela', pos: 'noun', tr: 'la pomme de terre' }, { id: '3', w: 'nu', pos: 'noun', tr: 'étoile' }];
  assert.deepEqual(G.toLang('Dire pomme de terre, etoiles xyz', words).map((r) => r.out), ['kelar', 'vela', ',', 'nu', 'xyz']);
  const r = G.fromLang('Kelo nu', G.formIndex(words, [ar], {}));
  assert.deepEqual(r.map((x) => x.out), ['parler', 'étoile']);
  assert.equal(r[0].how, 'présent, je');
});
test('invente des mots dans les sons choisis', () => {
  const w = G.makeWords({ c: 'k', v: 'a', pat: 'CV', min: 1, max: 3 }, 10, [], new Set(['ka']));
  assert.deepEqual(w.sort(), ['kaka', 'kakaka']);
});

// Les mots d'un répertoire qui n'est pas fait de personnes (14/12, première version du répertoire) : `kind: 'items'` se relit et se réécrit sans rien perdre, une
// définition d'avant n'a pas la clé, chaque mot remplacé existe dans les deux langues avec les mêmes variables que celui qu'il remplace, et un annuaire des lieux
// garde ses mots de lieux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { ITEMS_WORDS, KIND_ITEMS, isItems, itemsT, wording } from '../js/annuaire/annuaire-kind.js';
import { createI18n } from '../js/i18n/i18n.js';

const varsOf = text => [...String(text).matchAll(/\{(\w+)(?:\|[^}]*)?\}/g)].map(found => found[1]).sort().join();

test('config : `kind` n\'est écrit que pour un répertoire de fiches, et se relit à l\'identique', () => {
  assert.equal('kind' in readConfig({}), false, 'une définition d\'avant n\'a pas la clé');
  assert.equal('kind' in readConfig({ kind: 'people' }), false);
  assert.equal('kind' in readConfig({ kind: 42 }), false);
  const items = readConfig({ kind: KIND_ITEMS, name: 'Titre' });
  assert.equal(items.kind, 'items');
  assert.equal(readConfig(writeConfig(items)).kind, 'items');
  assert.equal(writeConfig(readConfig({ name: 'Nom' })).includes('kind'), false);
});

test('isItems : seulement un répertoire de fiches qui n\'est pas un annuaire des lieux', () => {
  assert.equal(isItems({ config: { kind: 'items' } }), true);
  assert.equal(isItems({ config: { kind: 'items' }, places: { table: 'Lieux' } }), false);
  assert.equal(isItems({ config: {} }), false);
  assert.equal(isItems(null), false);
  assert.equal(isItems(undefined), false);
});

test('mots : chaque texte remplacé existe en français et en anglais, avec les mêmes variables que le texte d\'une personne', () => {
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang);
    for (const [from, to] of Object.entries(ITEMS_WORDS)) {
      assert.notEqual(t(to), to, `${lang} : « ${to} » n'existe pas`);
      assert.equal(varsOf(t(to)), varsOf(t(from)), `${lang} : « ${to} » n'a pas les variables de « ${from} »`);
    }
    assert.doesNotMatch(Object.keys(ITEMS_WORDS).map(key => t(ITEMS_WORDS[key], { n: 2, total: 5, table: 'T', names: 'a', name: 'a', reason: 'r' })).join(' | '),
      lang === 'fr' ? /personne|annuaire/i : /person|people|directory of people/i, `${lang} : un mot de personne est resté`);
  }
});

test('wording : les fiches parlent de fiches, les lieux de lieux, les personnes comme avant', () => {
  const { t } = createI18n('fr');
  const items = wording(t, { config: { kind: 'items' }, people: [] });
  assert.equal(items.t('an.count', { n: 3 }), '3 fiches');
  assert.equal(items.t('an.count', { n: 1 }), '1 fiche');
  assert.equal(items.t('an.title'), 'Répertoire');
  assert.equal(items.t('an.write'), t('an.write'), 'un mot qui n\'est pas remplacé reste celui de l\'annuaire');
  assert.equal(itemsT(t)('an.search'), t('an.search'));
  const people = wording(t, { config: {}, people: [] });
  assert.equal(people.t('an.count', { n: 3 }), '3 personnes');
  assert.equal(people.t('an.title'), 'Annuaire');
  const none = wording(t, null);
  assert.equal(none.data, null);
  assert.equal(none.t('an.count', { n: 2 }), '2 personnes');
});

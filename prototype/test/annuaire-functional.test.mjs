// L'« adresse fonctionnelle » de l'annuaire (22-23/12, demande du porteur : des adresses sans personne fixe derrière dans les personnes ; réponse : « rien à part un
// champ suggéré ») : la suggestion se propose quand la table n'a pas déjà une colonne de ce nom, jamais pour un répertoire de fiches ni un annuaire des lieux, et
// ses deux textes existent dans les deux langues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offersFunctional, FUNCTIONAL_TYPE } from '../js/annuaire/annuaire-functional.js';
import { createI18n } from '../js/i18n/i18n.js';

const table = (...ids) => ({ columns: ids.map(id => ({ id })) });
const PEOPLE = table('Nom', 'Prenom', 'Email', 'Poste', 'Fonction');

test('une table de personnes sans colonne de ce nom : la suggestion se propose (une « Fonction » n\'est pas « fonctionnel »)', () => {
  assert.equal(offersFunctional(PEOPLE, { kind: undefined }), true);
  assert.equal(offersFunctional(PEOPLE, {}), true);
});

test('une colonne qui dit déjà « fonctionnel » ou « functional », quelle que soit l\'écriture : rien à suggérer', () => {
  for (const id of ['Adresse_fonctionnelle', 'Fonctionnelle', 'FONCTIONNEL', 'Adresse fonctionnelle', 'Fonctionnel_oui', 'Functional_address', 'functional']) {
    assert.equal(offersFunctional(table('Nom', id), {}), false, id);
  }
});

test('un répertoire de fiches, un annuaire des lieux, ou rien à lire : non', () => {
  assert.equal(offersFunctional(PEOPLE, { kind: 'items' }), false);
  assert.equal(offersFunctional(table('Name', 'Kind', 'Parent'), {}), false, 'la forme d\'un annuaire des lieux');
  assert.equal(offersFunctional(null, {}), false);
  assert.equal(offersFunctional({}, {}), false);
  assert.equal(offersFunctional(PEOPLE, null), false);
});

test('la colonne créée est un oui/non', () => assert.equal(FUNCTIONAL_TYPE, 'Bool'));

test('les deux textes existent en français et en anglais, sans tutoiement', () => {
  for (const lang of ['fr', 'en']) {
    const { t } = createI18n(lang);
    for (const key of ['an.fld.functional', 'an.fld.functionalHint']) {
      const text = t(key);
      assert.ok(text && text !== key, `${lang} ${key}`);
    }
  }
  assert.match(createI18n('fr').t('an.fld.functional'), /Adresse fonctionnelle/);
  assert.match(createI18n('en').t('an.fld.functional'), /Functional address/);
});

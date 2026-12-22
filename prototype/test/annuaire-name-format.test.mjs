// Le format du nom tapé à la main (module Annuaire, demande du porteur du 22/12 : « laisser la personne entrer un formatage manuel, par exemple qu'elle puisse
// taper PRENOM-nom ») : ce que le format lit, ce qu'il écrit, ce que le réglage garde, et que le tri ne bouge pas. L'écran se mesure dans le labo
// (run-annuaire-nom-format.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNameFormat, formatName, formatFor, isNameFormat, NAME_FORMAT_MAX } from '../js/annuaire/annuaire-name-format.js';
import { nameOf, buildPeople } from '../js/annuaire/annuaire-model.js';
import { readConfig, writeConfig, NAME_ORDERS } from '../js/annuaire/annuaire-config.js';
import { draftName } from '../js/annuaire/annuaire-add.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

test('la casse tapée est celle du résultat : PRÉNOM-nom écrit CAMILLE-durand', () => {
  assert.equal(formatName('Camille', 'Durand', 'PRENOM-nom'), 'CAMILLE-durand');
  assert.equal(formatName('Camille', 'Durand', 'PRÉNOM-nom'), 'CAMILLE-durand', 'les accents ne comptent pas');
  assert.equal(formatName('Camille', 'Durand', 'prénom NOM'), 'camille DURAND');
  assert.equal(formatName('Camille', 'Durand', 'Prénom NOM'), 'Camille DURAND');
  assert.equal(formatName('camille', 'durand', 'Prénom Nom'), 'camille durand', '« Prénom » : tel qu\'il est écrit dans la table');
  assert.equal(formatName('Jean-Pierre', 'de La Fontaine', 'Nom, Prénom'), 'de La Fontaine, Jean-Pierre', 'rien n\'est recoupé');
});

test('l\'ordre et les séparateurs sont repris tels quels', () => {
  assert.equal(formatName('Camille', 'Durand', 'NOM Prénom'), 'DURAND Camille');
  assert.equal(formatName('Camille', 'Durand', 'Nom / Prénom'), 'Durand / Camille');
  assert.equal(formatName('Camille', 'Durand', 'Nom_prénom'), 'Durand_camille'.replace('camille', 'camille'), '« _ » n\'est pas une lettre : séparateur');
  assert.equal(formatName('Camille', 'Durand', '  Prénom  Nom  '), 'Camille  Durand', 'les bords sont retirés, le milieu reste');
  assert.equal(formatName('Camille', 'Durand', 'Dr Prénom NOM'), 'Dr Camille DURAND', 'un autre mot reste du texte');
  assert.equal(formatName('Camille', 'Durand', '(Nom) Prénom'), '(Durand) Camille');
  assert.equal(formatName('Camille', 'Durand', 'Nom'), 'Durand', 'le nom seul se peut');
});

test('les mots anglais se lisent aussi, quelle que soit la langue de la fenêtre', () => {
  assert.equal(formatName('Camille', 'Durand', 'FIRST-last'), 'CAMILLE-durand');
  assert.equal(formatName('Camille', 'Durand', 'Surname, FirstName'), 'Durand, Camille');
  assert.equal(formatName('Camille', 'Durand', 'LASTNAME first'), 'DURAND camille');
});

test('une lettre seule n\'est pas un mot du format (« N » ne devient pas le nom)', () => {
  assert.equal(formatName('Camille', 'Durand', 'P. Nom'), 'P. Durand');
  assert.deepEqual(parseNameFormat('N').parts, [{ literal: 'N' }]);
  assert.equal(parseNameFormat('N').valid, false);
});

test('un format sans « Nom » ne se lit pas : null, et l\'ordre de départ reste', () => {
  assert.equal(isNameFormat(''), false);
  assert.equal(isNameFormat('Prénom'), false);
  assert.equal(isNameFormat('Prénom-'), false);
  assert.equal(isNameFormat('Prénom Nom'), true);
  assert.equal(formatName('Camille', 'Durand', 'Prénom'), null);
  assert.equal(nameOf('Camille', 'Durand', 'custom', false, 'Prénom').name, 'Camille Durand', 'repli sur « Prénom Nom »');
  assert.equal(nameOf('Camille', 'Durand', 'custom', false, '').name, 'Camille Durand');
});

test('le nom porté, le tri et les initiales : le format n\'écrit que le nom montré', () => {
  const named = nameOf('Camille', 'Durand', 'custom', false, 'PRENOM-nom');
  assert.equal(named.name, 'CAMILLE-durand');
  assert.equal(named.sort, 'Durand Camille', 'le tri reste par nom de famille, tel qu\'il est écrit dans la table');
  assert.equal(named.initials, 'CD');
  assert.equal(nameOf('Camille', 'Durand', 'custom', true, 'Prénom Nom').name, 'Camille Durand', 'les capitales du réglage ne s\'ajoutent pas : on les tape dans le format');
  assert.equal(nameOf('', 'Durand', 'custom', false, 'PRENOM-nom').name, 'Durand', 'sans prénom : le nom seul, jamais « -durand »');
  assert.equal(nameOf('Camille', 'Durand', 'last-comma', false, 'PRENOM-nom').name, 'Durand, Camille', 'un ordre prêt ignore le format gardé');
});

test('le format qu\'on propose en passant à « Sur mesure » donne le même nom que l\'ordre d\'avant', () => {
  for (const order of NAME_ORDERS.filter(each => each !== 'custom')) {
    for (const upper of [false, true]) {
      const proposed = formatName('Camille', 'Durand', formatFor(order, upper));
      assert.equal(proposed, nameOf('Camille', 'Durand', order, upper).name, `${order} ${upper}`);
    }
  }
});

test('le réglage : écrit seulement avec « Sur mesure », relu à l\'identique', () => {
  assert.ok(NAME_ORDERS.includes('custom'));
  const config = readConfig({ ...configFixture(), first: 'Prenom', order: 'custom', nameFormat: '  PRENOM-nom ' });
  assert.equal(config.order, 'custom');
  assert.equal(config.nameFormat, 'PRENOM-nom');
  assert.deepEqual(readConfig(writeConfig(config)).nameFormat, 'PRENOM-nom', 'il survit à l\'écriture');
  assert.equal('nameFormat' in readConfig({ ...configFixture(), order: 'last-first', nameFormat: 'PRENOM-nom' }), false, 'un ordre prêt n\'écrit pas le format');
  assert.equal('nameFormat' in readConfig(configFixture()), false, 'une ligne écrite avant se relit à l\'identique');
  assert.equal(readConfig({ ...configFixture(), order: 'custom', nameFormat: 'x'.repeat(200) }).nameFormat.length, NAME_FORMAT_MAX, 'une longueur raisonnable');
  assert.equal(readConfig({ ...configFixture(), order: 'au hasard' }).order, 'first-last');
});

test('la liste, la fiche préparée et l\'aperçu écrivent le nom dans le format ; le tri ne change pas', () => {
  const doc = documentFixture();
  const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
  const split = structuredClone(doc);
  split.Personnes.Prenom = ['Camille', 'Inès', 'Nathan', 'Louis', 'Emma', 'Yanis'];
  split.Personnes.Famille = ['Durand', 'Marchand', 'Roussel', 'Girard', 'Rolland', 'Morel'];
  schema.Personnes.columns.push({ id: 'Prenom', type: 'Text', genre: 'text', ref: '', visible: '' }, { id: 'Famille', type: 'Text', genre: 'text', ref: '', visible: '' });
  const base = readConfig({ ...configFixture(), name: 'Famille', first: 'Prenom' });
  const custom = readConfig({ ...base, order: 'custom', nameFormat: 'NOM-prénom' });
  const plain = buildPeople(base, 'Personnes', split, schema);
  const styled = buildPeople(custom, 'Personnes', split, schema);
  assert.deepEqual(styled.map(person => person.row), plain.map(person => person.row), 'les mêmes personnes dans le même ordre');
  assert.equal(styled.find(person => person.row === 1).name, 'DURAND-camille');
  assert.equal(styled.find(person => person.row === 1).initials, 'CD');
  assert.equal(draftName({ first: 'Léa', name: 'Garnier' }, { order: 'custom', nameFormat: 'NOM Prénom' }), 'GARNIER Léa');
  assert.equal(draftName({ first: 'Léa', name: 'Garnier' }, { order: 'custom', nameFormat: 'Prénom' }), 'Léa Garnier', 'un format qui ne se lit pas : l\'ordre de départ');
});

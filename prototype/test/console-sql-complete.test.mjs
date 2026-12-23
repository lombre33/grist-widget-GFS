// La complétion par Tab de la requête SQL (retour du porteur du 23/12 : « de l'auto-complétion dans la console » ; js/console/sql-complete.js, contrats 6.4 point 48).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completeSql } from '../js/console/sql-complete.js';
import { sqlName } from '../js/console/console-window.js';

const SCHEMA = [{ name: 'Personnes', columns: [{ name: 'Nom' }, { name: 'Age' }, { name: 'Ville de naissance' }] },
  { name: 'Projets', columns: [{ name: 'Nom' }, { name: 'Budget' }] }, { name: 'Mes données', columns: [{ name: 'Valeur' }] }];
const tab = (text, caret = text.length) => completeSql(text, caret, SCHEMA, sqlName);

test('après FROM et JOIN, Tab complète un nom de table', () => {
  assert.equal(tab('select * from Pers').text, 'select * from Personnes');
  assert.equal(tab('select * from a join Proj').text, 'select * from a join Projets');
});

test('un nom de table qui a besoin de guillemets s\'écrit entre guillemets', () => {
  assert.equal(tab('select * from Mes').text, 'select * from "Mes données"');
});

test('plusieurs noms : Tab écrit ce qu\'ils partagent, puis les liste quand rien de plus ne s\'écrit', () => {
  const result = tab('select * from P');
  assert.equal(result.changed, false);
  assert.deepEqual(result.options, ['Personnes', 'Projets']);
  assert.equal(tab('select * from Pr').text, 'select * from Projets');
});

test('après « Table. », les colonnes de cette table', () => {
  assert.equal(tab('select Personnes.N').text, 'select Personnes.Nom');
  assert.equal(tab('select Personnes.V').text, 'select Personnes."Ville de naissance"');
  assert.equal(tab('select "Mes données".Va').text, 'select "Mes données".Valeur');
  assert.deepEqual(tab('select Inconnue.N').options, []);
});

test('hors FROM : les colonnes du document, puis les mots de SQL ; la casse et les accents ne comptent pas', () => {
  assert.equal(tab('select Ag').text, 'select Age');
  assert.equal(tab('sel').text, 'select');
  assert.equal(tab('SEL').text, 'SELECT');
  assert.equal(tab('select * from Personnes where vil').text, 'select * from Personnes where "Ville de naissance"');
  assert.equal(tab('select * from personnes').changed, true);
});

test('dans un nom entre guillemets, Tab complète le nom et ferme le guillemet', () => {
  assert.equal(tab('select * from "Per').text, 'select * from "Personnes"');
  assert.equal(tab('select * from "Mes d').text, 'select * from "Mes données"');
});

test('rien à compléter : le texte ne bouge pas (Tab reste Tab)', () => {
  assert.equal(tab('select * from ').changed, false);
  assert.deepEqual(tab('select * from ').options, []);
  assert.equal(tab('select zzzz').changed, false);
  assert.equal(tab('').changed, false);
});

test('le curseur au milieu du texte : ce qui suit reste en place', () => {
  const result = tab('select * from Pers where Age > 3', 'select * from Pers'.length);
  assert.equal(result.text, 'select * from Personnes where Age > 3');
  assert.equal(result.caret, 'select * from Personnes'.length);
});

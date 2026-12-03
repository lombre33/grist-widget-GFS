// Les choix de chaque personne dans une app, rangés dans la table du rangement (contrats 5.3 et 6.4) : la lecture de la ligne de la personne et les actions qui
// la mettent à jour. Du code pur : rien ne parle à Grist ici (la mesure : labo/run-choix-par-personne.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHOICES_APP, CHOICE_COLUMNS, readChoices, choiceActions } from '../js/files/app-choices.js';

// La table du rangement telle que `fetchTable` la rend : des colonnes de même longueur.
const table = rows => ({ id: rows.map((_, i) => i + 1), User: rows.map(r => r.User ?? ''), App: rows.map(r => r.App ?? ''), File: rows.map(r => r.File ?? ''),
  Value: rows.map(r => r.Value ?? ''), Folder: rows.map(r => r.Folder ?? '') });
const mine = (File, values, User = 'ana@exemple.fr') => ({ User, App: CHOICES_APP, File, Value: JSON.stringify(values) });

test('les colonnes nécessaires et l\'app réservée : aucune colonne de plus au rangement', () => {
  assert.equal(CHOICES_APP, 'gfs-choix');
  assert.deepEqual([...CHOICE_COLUMNS], ['User', 'App', 'File', 'Value']);
});

test('readChoices : la ligne de la personne, une par app ; celle d\'une autre personne, celles des autres sortes de lignes et celles sans app ne comptent pas', () => {
  const data = table([mine('calendrier', { cal_ui: '{"v":1}' }), mine('form', { theme: 'dark' }), mine('calendrier', { cal_ui: 'doublon' }),
    mine('calendrier', { cal_ui: 'autre' }, 'leo@exemple.fr'), { User: 'ana@exemple.fr', App: 'gfs-shortcut', File: 's1', Value: '{"target":"x"}' },
    { User: 'ana@exemple.fr', App: CHOICES_APP, File: '', Value: '{"a":"b"}' }, { User: '@document', App: 'gfs', File: 'apps', Value: '{}' }]);
  const found = readChoices(data, 'ana@exemple.fr');
  assert.deepEqual([...found.keys()], ['calendrier', 'form']);
  assert.deepEqual(found.get('calendrier'), { row: 1, values: { cal_ui: '{"v":1}' } }, 'la première ligne de l\'app fait foi');
  assert.deepEqual(found.get('form').values, { theme: 'dark' });
  assert.deepEqual([...readChoices(data, 'leo@exemple.fr').keys()], ['calendrier'], 'chacun lit les siennes');
});

test('readChoices : sans adresse ou sans table, rien ; un JSON illisible ou une valeur qui n\'est pas une chaîne est laissé de côté', () => {
  assert.equal(readChoices(table([mine('form', { a: 'b' })]), '').size, 0, 'les choix sont à la personne seule : sans adresse, personne');
  assert.equal(readChoices(null, 'ana@exemple.fr').size, 0);
  assert.equal(readChoices({}, 'ana@exemple.fr').size, 0);
  const rough = table([{ User: 'ana@exemple.fr', App: CHOICES_APP, File: 'a', Value: 'pas du json' }, { User: 'ana@exemple.fr', App: CHOICES_APP, File: 'b', Value: '[1,2]' },
    { User: 'ana@exemple.fr', App: CHOICES_APP, File: 'c', Value: '{"k":"v","n":3,"o":{"x":1},"z":null,"vide":""}' }]);
  const found = readChoices(rough, 'ana@exemple.fr');
  assert.deepEqual(found.get('a').values, {});
  assert.deepEqual(found.get('b').values, {});
  assert.deepEqual(found.get('c').values, { k: 'v', vide: '' }, 'les chaînes seules, la chaîne vide en est une');
});

const at = (rows, changes, app = 'calendrier') => choiceActions({ data: table(rows), tableId: 'GFS_Filing', identity: 'ana@exemple.fr' }, app, changes);

test('choiceActions : sans ligne, la ligne naît avec l\'espace donné ; sans rien à écrire, rien', () => {
  assert.deepEqual(at([], { theme: 'dark', zoom: '120' }), [['AddRecord', 'GFS_Filing', null,
    { User: 'ana@exemple.fr', App: 'gfs-choix', File: 'calendrier', Value: '{"theme":"dark","zoom":"120"}' }]]);
  assert.deepEqual(at([], { theme: null }), [], 'retirer une clé qui n\'est nulle part n\'écrit rien');
  assert.deepEqual(at([], {}), []);
});

test('choiceActions : avec une ligne, seules les clés nommées changent, sur ce que la table dit à l\'instant (la clé d\'un autre onglet reste)', () => {
  const rows = [mine('calendrier', { theme: 'dark', cal_ui: 'a', ailleurs: 'autre onglet' })];
  assert.deepEqual(at(rows, { cal_ui: 'b' }), [['UpdateRecord', 'GFS_Filing', 1, { Value: '{"theme":"dark","cal_ui":"b","ailleurs":"autre onglet"}' }]]);
  assert.deepEqual(at(rows, { theme: null }), [['UpdateRecord', 'GFS_Filing', 1, { Value: '{"cal_ui":"a","ailleurs":"autre onglet"}' }]]);
  assert.deepEqual(at(rows, { theme: 'dark' }), [], 'la valeur est déjà celle du document : rien à écrire');
});

test('choiceActions : la dernière clé retirée emporte la ligne ; une autre app, ou une autre personne, n\'est jamais touchée', () => {
  assert.deepEqual(at([mine('calendrier', { theme: 'dark' })], { theme: null }), [['RemoveRecord', 'GFS_Filing', 1]]);
  const rows = [mine('form', { theme: 'x' }), mine('calendrier', { theme: 'y' }, 'leo@exemple.fr')];
  assert.deepEqual(at(rows, { theme: 'z' }), [['AddRecord', 'GFS_Filing', null, { User: 'ana@exemple.fr', App: 'gfs-choix', File: 'calendrier', Value: '{"theme":"z"}' }]],
    'la ligne de Léo n\'est pas celle d\'Ana : une ligne neuve pour elle');
  assert.deepEqual(at(rows, { theme: 'z' }, 'form'), [['UpdateRecord', 'GFS_Filing', 1, { Value: '{"theme":"z"}' }]]);
});

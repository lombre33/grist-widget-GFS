// L'aperçu de « Nouveau > Répertoire… » (14/12) : la lecture faite en mémoire passe par les mêmes fonctions que la vraie, donc l'aperçu montre ce que la fenêtre de
// l'annuaire montrera ; quatre fiches inventées, rangées par les champs rangés, et la création qui écrit la table puis la définition (sans en refaire une deuxième
// quand la définition a échoué).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_COUNT, sampleRead } from '../js/annuaire/repertoire-sample.js';
import { columnsOf, draftOf, toggleRank } from '../js/annuaire/repertoire-spec.js';
import { makeDirectory, tableNameOf } from '../js/annuaire/repertoire-create.js';
import { NameTaken, TableDeclined } from '../js/annuaire/annuaire-store.js';

const WORDS = { value: 'Valeur', long: 'Un texte', title: 'Exemple' };

test('sampleRead : quatre fiches inventées, lues comme le fait l\'annuaire (champs aplatis, texte long gardé pour la fiche)', () => {
  const read = sampleRead(draftOf('actions'), WORDS);
  assert.equal(read.people.length, SAMPLE_COUNT);
  assert.equal(read.config.kind, 'items');
  const first = read.people[0];
  assert.equal(first.name, 'Exemple 1');
  assert.deepEqual(first.fields.Thematique, ['Valeur 1', 'Valeur 2'], 'un choix multiple en prend deux');
  assert.equal(first.fields.Budget[0], '1200');
  assert.deepEqual(Object.keys(first.long).sort(), ['Deploiement', 'Raisons', 'Resultats_attendus', 'Retour_d_experience'], 'seuls les textes longs sont gardés en paragraphes');
  assert.equal(read.annuaire.name, 'Actions');
  assert.equal(read.config.look.style, 'vitrine', 'une carte demandée : le style Vitrine');
});

test('sampleRead : les champs rangés font les niveaux de l\'arbre, et rien ne se range sans eux', () => {
  const draft = draftOf('actions');
  const ranked = sampleRead(draft, WORDS);
  assert.deepEqual(ranked.config.levels.map(level => level.label), ['Objectif']);
  assert.equal(ranked.tree.ch.length, 3, 'trois valeurs d\'exemple : trois branches');
  const none = sampleRead(draftOf('blank'), WORDS);
  assert.deepEqual(none.config.levels, []);
  assert.equal(none.config.hierarchy, false);
  const more = sampleRead(toggleRank(draft, draft.fields.find(field => field.label === 'Porteur').id), WORDS);
  assert.deepEqual(more.config.levels.map(level => level.label), ['Objectif', 'Porteur'], 'un deuxième rang : un deuxième niveau');
});

test('sampleRead : les valeurs de la personne servent d\'exemples', () => {
  const draft = draftOf('tools');
  draft.fields.find(field => field.label === 'Catégorie').values = ['Aide', 'Suivi'];
  const read = sampleRead(draft, WORDS);
  assert.deepEqual(read.people.map(person => person.fields.Categorie[0]), ['Aide', 'Suivi', 'Aide', 'Suivi']);
});

// Un faux magasin : ce qu'on teste est l'ordre des gestes et ce qui se reprend, jamais ce que Grist répond.
function fakeStore({ createFails = [] } = {}) {
  const calls = [];
  return { calls, agreed: task => task(), addTable: async (name, columns) => { calls.push(['addTable', name]); return { id: name, columns: columns.map(col => ({ id: col.id, type: col.type })) }; },
    create: async record => { calls.push(['create', record.name, record.table]); const fail = createFails.shift(); if (fail) throw fail; return { row: 7, name: record.name }; } };
}
const t = (key, vars = {}) => `${key} ${Object.values(vars).join(' ')}`.trim();

test('makeDirectory : la table avec ses colonnes, puis la définition, qui porte les colonnes réelles', async () => {
  const store = fakeStore();
  const draft = draftOf('actions', 'Mes actions');
  const made = await makeDirectory({ store, t, schema: {} })(draft);
  assert.deepEqual(made, { name: 'Mes actions', row: 7 });
  assert.deepEqual(store.calls, [['addTable', 'Directory_Mes_actions'], ['create', 'Mes actions', 'Directory_Mes_actions']]);
  assert.equal(tableNameOf({ Directory_Mes_actions: {} }, draft), 'Directory_Mes_actions_2', 'une table du même nom : « _2 »');
});

test('makeDirectory : une définition qui échoue laisse la table, le dit, et réessayer ne crée pas une deuxième table', async () => {
  const store = fakeStore({ createFails: [new TableDeclined('GFS_Directories')] });
  const make = makeDirectory({ store, t, schema: {} });
  const draft = draftOf('blank', 'Essai');
  await assert.rejects(() => make(draft), /rp\.kept/);
  assert.deepEqual(await make(draft), { name: 'Essai', row: 7 });
  assert.equal(store.calls.filter(call => call[0] === 'addTable').length, 1, 'la table déjà créée se reprend');
  draft.fields.push({ id: 'f9', label: 'Autre', shape: 'short', filter: false, card: false, rank: 0, values: [] });
  await make(draft);
  assert.equal(store.calls.filter(call => call[0] === 'addTable').length, 2, 'des colonnes qui ont changé : une nouvelle table');
  assert.notDeepEqual(columnsOf(draft), columnsOf(draftOf('blank')));
});

test('makeDirectory : un nom de répertoire déjà pris se dit en clair', async () => {
  const store = fakeStore({ createFails: [new NameTaken('Essai')] });
  await assert.rejects(() => makeDirectory({ store, t, schema: {} })(draftOf('blank', 'Essai')), /rp\.err\.taken/);
});

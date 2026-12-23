// La fenêtre courte qui crée un annuaire, un guide ou un répertoire (23/12, changement 11 de l'audit de l'interface ; contrats 6.4, point 61) : ce qui se
// calcule sans écran. Les colonnes reconnues dans une table de personnes, la table proposée d'avance, le nom proposé, et l'écriture (« Créer » est l'accord :
// aucune deuxième question ; une table déjà créée se reprend). L'écran se mesure dans un vrai Grist (labo/run-creer-court.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGrist } from './fake-grist.mjs';
import { AnnuaireStore } from '../js/annuaire/annuaire-store.js';
import { PEOPLE_COLUMNS, readConfig } from '../js/annuaire/annuaire-config.js';
import { guessColumns, guessTable } from '../js/annuaire/annuaire-guess.js';
import { maker } from '../js/annuaire/annuaire-make.js';
import { freeName } from '../js/annuaire/create-window.js';

const cols = (...ids) => ids.map(id => (typeof id === 'string' ? { id, genre: 'text' } : id));
const none = { name: '', first: '', email: '', phone: '' };

test('les colonnes se reconnaissent à leur nom, en français et en anglais, sans accent ni casse', () => {
  assert.deepEqual(guessColumns(cols('Nom', 'Prenom', 'Adresse_e_mail', 'Telephone')), { name: 'Nom', first: 'Prenom', email: 'Adresse_e_mail', phone: 'Telephone' });
  assert.deepEqual(guessColumns(cols('FirstName', 'LastName', 'Email', 'Phone')), { name: 'LastName', first: 'FirstName', email: 'Email', phone: 'Phone' });
  assert.deepEqual(guessColumns(cols('Name', 'Email')), { name: 'Name', first: '', email: 'Email', phone: '' });
  assert.deepEqual(guessColumns(cols('NomComplet', 'Nom', 'Courriel')), { ...none, name: 'NomComplet', email: 'Courriel' }, 'le nom complet avant le seul « Nom »');
  assert.deepEqual(guessColumns(cols('Nom', 'Mail', { id: 'Portable', genre: 'number' })), { ...none, name: 'Nom', email: 'Mail', phone: 'Portable' });
});

test('ce qui ne se reconnaît pas reste vide : jamais une colonne au hasard', () => {
  assert.deepEqual(guessColumns(cols('Matricule', 'Service', 'Adresse')), none, '« Adresse » est peut-être postale');
  assert.deepEqual(guessColumns([{ id: 'Nom', genre: 'ref' }, { id: 'Email', genre: 'date' }]), none, 'une référence ou une date n\'est pas un nom');
});

test('la table proposée d\'avance porte un nom de table de personnes, un nom et une adresse ; sinon une table neuve', () => {
  const people = { columns: cols('Nom', 'Email') };
  assert.equal(guessTable({ Clients: people, Personnes: people }), 'Personnes');
  assert.equal(guessTable({ Clients: people }), '', 'des clients ne sont pas l\'annuaire : la personne choisit');
  assert.equal(guessTable({ Agents: { columns: cols('Nom') } }), '', 'sans adresse, rien n\'est proposé d\'avance');
  assert.equal(guessTable({ GFS_Directories: people, _grist_Tables: people }), '');
});

test('le nom proposé évite les noms pris', () => {
  assert.equal(freeName('Annuaire', []), 'Annuaire');
  assert.equal(freeName('Annuaire', ['annuaire', 'Annuaire 2']), 'Annuaire 3');
});

// Un document vide, avec les tables internes que GFS lit.
const world = () => fakeGrist({ _grist_Tables: { columns: ['id', 'tableId'], rows: [] }, _grist_Tables_column: { columns: ['id', 'parentId', 'colId', 'type'], rows: [] } });
const words = { taken: 'pris', kept: (table, reason) => `gardée ${table} ${reason}` };

test('« Créer » est l\'accord : la table des personnes et GFS_Directories naissent sans deuxième question, et la suivante la pose de nouveau', async () => {
  const grist = world();
  let asked = 0;
  const store = new AnnuaireStore({ port: grist.port, consent: async () => { asked += 1; return false; } });
  const make = maker({ store, words });
  const annuaire = await make({ name: 'Annuaire', fresh: { name: 'Directory_People', columns: PEOPLE_COLUMNS },
    config: made => readConfig({ name: made[0].id, email: made[1].id }) });
  assert.equal(asked, 0);
  assert.equal(annuaire.table, 'Directory_People');
  assert.equal(annuaire.config.name, 'Name');
  assert.ok('GFS_Directories' in grist.tables);
  const other = new AnnuaireStore({ port: world().port, consent: async () => { asked += 1; return false; } });
  await assert.rejects(() => other.create({ name: 'Autre', table: 'T', config: readConfig({}) }));
  assert.equal(asked, 1, 'hors de la fenêtre courte, la question reste');
});

test('une définition qui échoue le dit et garde la table ; réessayer la reprend', async () => {
  const calls = [];
  const fails = [new Error('réseau')];
  const store = { agreed: task => task(), addTable: async (name, columns) => { calls.push(name); return { id: name, columns }; },
    create: async record => { if (fails.length) throw fails.shift(); return record; } };
  const make = maker({ store, words });
  const spec = { name: 'A', fresh: { name: 'Directory_People', columns: PEOPLE_COLUMNS }, config: () => ({}) };
  await assert.rejects(() => make(spec), /gardée Directory_People réseau/);
  assert.equal((await make(spec)).table, 'Directory_People');
  assert.deepEqual(calls, ['Directory_People']);
});

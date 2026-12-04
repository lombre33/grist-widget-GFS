// Les annuaires donnés à une app et la ligne de la personne choisie (js/annuaire/annuaire-directories.js, contrats 5.4, point 17) : seuls les annuaires
// principaux que la personne lit, avec la colonne du nom quand elle est simple ; la source d'une personne, dans une liste simple comme dans la vue fusionnée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directoryEntry, directoriesOf, placesEntry, placesOf, sourceOf } from '../js/annuaire/annuaire-directories.js';
import { mergeReads } from '../js/annuaire/annuaire-merge.js';
import { personPayload } from '../js/annuaire/annuaire-pick.js';

const SCHEMA = { Personnes: { columns: [{ id: 'Nom' }, { id: 'Prenom' }, { id: 'Poste' }] }, Equipe: { columns: [{ id: 'Nom' }] }, Cachee: { columns: [{ id: 'Nom' }] } };
const annuaire = (row, name, table, config = {}, extra = {}) => ({ row, name, table, config: { name: 'Nom', first: '', ...config }, parent: '', ...extra });

test('directoryEntry : la colonne du nom quand c\'est une colonne simple de la table, sinon null', () => {
  assert.deepEqual(directoryEntry(annuaire(1, 'Annuaire', 'Personnes'), SCHEMA), { nom: 'Annuaire', table: 'Personnes', colonneNom: 'Nom' });
  assert.equal(directoryEntry(annuaire(1, 'A', 'Personnes', { first: 'Prenom' }), SCHEMA).colonneNom, null, 'un prénom à part : le nom affiché n\'est pas une colonne');
  assert.equal(directoryEntry(annuaire(1, 'A', 'Personnes', { name: 'Poste › Intitule' }), SCHEMA).colonneNom, null, 'un chemin vers une autre table');
  assert.equal(directoryEntry(annuaire(1, 'A', 'Personnes', { name: 'Absente' }), SCHEMA).colonneNom, null, 'une colonne que la table n\'a pas');
  assert.equal(directoryEntry(annuaire(1, 'A', 'Personnes', { name: '' }), SCHEMA).colonneNom, null, 'sans colonne du nom');
});

// Un magasin joué : la liste, le schéma et ce que la personne lit.
const store = (reads = ['Personnes', 'Equipe']) => ({ schema: async () => SCHEMA, canRead: async table => reads.includes(table) });

test('directoriesOf : les annuaires principaux que la personne lit, dans l\'ordre de la liste ; ni sous-annuaire, ni table fermée ou absente', async () => {
  const list = [annuaire(1, 'Annuaire', 'Personnes'), annuaire(2, 'Copie', 'Personnes', {}, { parent: '1' }), annuaire(3, 'Équipe', 'Equipe'), annuaire(4, 'Fermé', 'Cachee'),
    annuaire(5, 'Disparu', 'Supprimee')];
  assert.deepEqual(await directoriesOf(store(), list), [{ nom: 'Annuaire', table: 'Personnes', colonneNom: 'Nom' }, { nom: 'Équipe', table: 'Equipe', colonneNom: 'Nom' }]);
  assert.deepEqual(await directoriesOf(store([]), list), [], 'la personne ne lit aucune table : aucun annuaire');
  assert.deepEqual(await directoriesOf(store(), []), []);
});

// Les tables de lieux (contrats 5.4, point 21) : celle d'un annuaire de lieux et celle que le plan d'un annuaire désigne, lues une seule fois chacune.
const PLACES = { Directory_Places: { columns: [{ id: 'Name' }, { id: 'Kind' }, { id: 'Use' }, { id: 'Capacity' }, { id: 'Parent' }] }, Salles: { columns: [{ id: 'Libelle' }, { id: 'Places' }] },
  Personnes: SCHEMA.Personnes };
const placesStore = (reads = ['Directory_Places', 'Salles', 'Personnes']) => ({ schema: async () => PLACES, canRead: async table => reads.includes(table) });

test('placesEntry : les colonnes de la table des lieux de GFS ; null pour celles que la table n\'a pas ; le nom retombe sur la colonne de l\'annuaire', () => {
  assert.deepEqual(placesEntry('Lieux', 'Directory_Places', PLACES), { nom: 'Lieux', table: 'Directory_Places', colonneNom: 'Name', colonneUsage: 'Use', colonneCapacite: 'Capacity' });
  assert.deepEqual(placesEntry('Salles', 'Salles', PLACES, { name: 'Libelle', first: '' }), { nom: 'Salles', table: 'Salles', colonneNom: 'Libelle', colonneUsage: null, colonneCapacite: null },
    'une table désignée à la main : seule la colonne du nom de l\'annuaire se dit, jamais une colonne devinée');
  assert.equal(placesEntry('S', 'Salles', PLACES, { name: 'Libelle', first: 'Prenom' }).colonneNom, null, 'un prénom à part : pas de colonne simple');
  assert.equal(placesEntry('S', 'Salles', PLACES).colonneNom, null);
});

test('placesOf : la table du plan d\'un annuaire et celle d\'un annuaire de lieux, une fois chacune ; ni copie figée, ni table fermée ou absente', async () => {
  const people = annuaire(1, 'Annuaire', 'Personnes', { plan: { table: 'Directory_Places', office: 'Bureau' } });
  assert.deepEqual(await placesOf(placesStore(), [people]), [{ nom: 'Annuaire', table: 'Directory_Places', colonneNom: 'Name', colonneUsage: 'Use', colonneCapacite: 'Capacity' }],
    'le plan désigne la table des lieux : le nom est celui de l\'annuaire qui la désigne');
  const own = annuaire(2, 'Lieux', 'Directory_Places', { name: 'Name' });
  const both = await placesOf(placesStore(), [people, own]);
  assert.deepEqual(both.map(each => [each.nom, each.table]), [['Annuaire', 'Directory_Places']], 'la même table n\'est dite qu\'une fois, au premier annuaire de la liste');
  assert.deepEqual((await placesOf(placesStore(), [own])).map(each => each.nom), ['Lieux'], 'un annuaire de lieux seul : sa table');
  const copy = annuaire(3, 'Copie', 'Directory_Places', { plan: { table: 'Directory_Places' } }, { parent: '2' });
  assert.deepEqual(await placesOf(placesStore(), [copy]), [], 'un sous-annuaire est une copie figée : aucune table du document ne la porte');
  assert.deepEqual(await placesOf(placesStore([]), [people, own]), [], 'une table que la personne ne lit pas n\'est pas dite');
  assert.deepEqual(await placesOf(placesStore(), [annuaire(4, 'Disparu', 'Absente', { plan: { table: 'Absente' } })]), [], 'une table qui n\'existe plus');
  assert.deepEqual(await placesOf(placesStore(), [annuaire(5, 'Sans plan', 'Personnes')]), [], 'ni plan ni annuaire de lieux : rien');
  assert.deepEqual(await placesOf(placesStore(), [annuaire(6, 'Salles', 'Salles', { name: 'Libelle' })]), [], 'une table qui n\'a pas la forme de celle des lieux n\'en est pas une');
  assert.deepEqual(await placesOf(placesStore(), []), []);
});

test('sourceOf : { table, ligne } d\'un annuaire principal ; null pour la copie d\'un sous-annuaire ou un annuaire sans table', () => {
  assert.deepEqual(sourceOf(annuaire(1, 'A', 'Personnes'), { row: 12 }), { table: 'Personnes', ligne: 12 });
  assert.equal(sourceOf(annuaire(2, 'Copie', 'Personnes', {}, { parent: '1' }), { row: 12 }), null);
  assert.equal(sourceOf({ row: 3, name: 'Sans table' }, { row: 12 }), null);
});

const person = (row, name, email) => ({ row, name, sort: name.toLowerCase(), initials: 'XX', title: '', email, phone: '', levels: [], fields: {}, rel: {}, lead: false, manager: null });
const LABELS = { origin: 'Annuaire', path: 'Rattachement' };

test('mergeReads : chaque personne garde la table et la ligne de la première fiche d\'un annuaire principal qui la cite', () => {
  const main = { annuaire: annuaire(1, 'Annuaire', 'Personnes'), read: { people: [person(7, 'Camille', 'c@e.fr'), person(8, 'Hugo', 'h@e.fr')] } };
  const other = { annuaire: annuaire(2, 'Équipe', 'Equipe'), read: { people: [person(3, 'Hugo', 'H@e.fr'), person(4, 'Alix', 'a@e.fr')] } };
  const { people } = mergeReads([main, other], LABELS);
  const of = name => people.find(each => each.name === name).source;
  assert.deepEqual(of('Camille'), { table: 'Personnes', ligne: 7 });
  assert.deepEqual(of('Hugo'), { table: 'Personnes', ligne: 8 }, 'cité par deux annuaires : le premier de la liste');
  assert.deepEqual(of('Alix'), { table: 'Equipe', ligne: 4 });
});

test('mergeReads : une copie de sous-annuaire n\'a pas de source ; la fiche citée aussi par un annuaire principal prend la sienne', () => {
  const copy = { annuaire: annuaire(2, 'Copie', 'Personnes', {}, { parent: '1' }), read: { people: [person(1, 'Hugo', 'h@e.fr'), person(2, 'Zoé', 'z@e.fr')] } };
  const main = { annuaire: annuaire(1, 'Annuaire', 'Personnes'), read: { people: [person(8, 'Hugo', 'h@e.fr')] } };
  const { people } = mergeReads([copy, main], LABELS);
  assert.equal(people.find(each => each.name === 'Zoé').source, null, 'seulement la copie : rien à viser dans le document');
  assert.deepEqual(people.find(each => each.name === 'Hugo').source, { table: 'Personnes', ligne: 8 }, 'la fiche réelle, même si la copie la cite en premier');
});

test('personPayload : la source rejoint les cinq textes ; sans source, null', () => {
  const asked = personPayload({ name: 'Léa', email: 'l@e.fr', title: 'T', phone: '01', row: 9, fields: { x: 1 } }, 'Annuaire', { table: 'Personnes', ligne: 9 });
  assert.deepEqual(asked, { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '01', annuaire: 'Annuaire', source: { table: 'Personnes', ligne: 9 } });
  assert.equal(personPayload({ name: 'Léa' }, 'A').source, null);
  assert.equal(personPayload({ name: 'Léa' }, 'A', null).source, null);
});

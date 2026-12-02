// Les annuaires donnés à une app et la ligne de la personne choisie (js/annuaire/annuaire-directories.js, contrats 5.4, point 17) : seuls les annuaires
// principaux que la personne lit, avec la colonne du nom quand elle est simple ; la source d'une personne, dans une liste simple comme dans la vue fusionnée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directoryEntry, directoriesOf, sourceOf } from '../js/annuaire/annuaire-directories.js';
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

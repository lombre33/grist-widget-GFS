// « Choisir dans l'organigramme » (23/12 : un arbre à gauche, des cases à droite, Maj et Ctrl, tout cocher à chaque niveau), en code pur : le rangement des postes
// et des personnes dans la hiérarchie de l'annuaire (js/annuaire/annuaire-poste-tree.js) et les gestes des cases (js/sharing/org-pick-model.js). La fenêtre se mesure
// dans un vrai Grist à 700 × 400 (labo/run-groupes-poste-ui.mjs) ; la formule qui suit les postes cochés, dans labo/run-groupes-poste.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../js/i18n/i18n.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildPeople } from '../js/annuaire/annuaire-model.js';
import { posteChoices } from '../js/annuaire/annuaire-groups-poste-view.js';
import { posteTree } from '../js/annuaire/annuaire-poste-tree.js';
import { openFor, pathOf, rangeOf, rowsFor, stateOf, summaryOf, toggled, underOf, visibleNodes } from '../js/sharing/org-pick-model.js';

const { t } = createI18n('fr');
const col = (id, type, extra = {}) => ({ id, type, genre: type.startsWith('Ref:') ? 'ref' : 'text', ref: type.startsWith('Ref:') ? type.slice(4) : '', visible: '', formula: false, ...extra });
const SCHEMA = {
  People: { columns: [col('Name', 'Text'), col('Email', 'Text'), col('Poste', 'Ref:Postes', { visible: 'Intitule' })] },
  Postes: { columns: [col('Intitule', 'Text'), col('Structure', 'Ref:Structures', { visible: 'Service' })] },
  Structures: { columns: [col('Pole', 'Text'), col('Direction', 'Text'), col('Service', 'Text')] },
};
const config = readConfig({ name: 'Name', email: 'Email', title: 'Poste', levels: [{ label: 'Pôle', path: ['Poste', 'Structure', 'Pole'] },
  { label: 'Direction', path: ['Poste', 'Structure', 'Direction'] }, { label: 'Service', path: ['Poste', 'Structure', 'Service'] }] });
// 1 Budget (finances), 2 Achats (finances), 3 Recrutement (RH) ; les postes 1 à 5 y sont, le 6 n'a pas de structure
const DATA = {
  People: { id: [1, 2, 3, 4, 5], Name: ['Nathan Roussel', 'Inès Moreau', 'Paul Girard', 'Anna Perrin', 'Sans Poste'], Email: ['nathan@x.fr', 'ines@x.fr', 'paul@x.fr', '', 'sp@x.fr'],
    Poste: [1, 2, 3, 4, 0] },
  Postes: { id: [1, 2, 3, 4, 5, 6], Intitule: ['Directeur des finances', 'Cheffe du budget', 'Chef des achats', 'Cheffe de recrutement', 'Contrôleur de gestion', 'Poste libre'],
    Structure: [1, 1, 2, 3, 1, 0] },
  Structures: { id: [1, 2, 3], Pole: ['Ressources', 'Ressources', 'Ressources'], Direction: ['Finances', 'Finances', 'RH'], Service: ['Budget', 'Achats', 'Recrutement'] },
};
const people = buildPeople(config, 'People', DATA, SCHEMA);
const postes = posteChoices({ postRows: DATA.Postes.id.map((id, i) => ({ id, Intitule: DATA.Postes.Intitule[i] })), people: DATA.People.id.map((id, i) =>
  ({ id, Poste: DATA.People.Poste[i] })), column: 'Poste', label: 'Intitule' });
const tree = posteTree({ people, config, schema: SCHEMA, data: DATA, table: 'People', column: 'Poste', posteTable: 'Postes', postes, rootName: 'Université' });
const node = name => tree.nodes.find(each => each.name === name);

test('l\'arbre : la racine puis les niveaux (pôle, direction, service), chaque nœud avec ses postes et ses personnes, ici et dessous', () => {
  assert.equal(tree.nodes[0].id, '');
  assert.equal(tree.nodes[0].name, 'Université');
  assert.deepEqual(tree.nodes.map(each => `${'-'.repeat(each.depth)}${each.name}`), ['Université', '-Ressources', '--Finances', '---Achats', '---Budget', '--RH', '---Recrutement']);
  assert.deepEqual(node('Finances').postes.sort(), [1, 2, 3, 5], 'les postes du budget et des achats, vacant compris');
  assert.deepEqual(node('Budget').postes.sort(), [1, 2, 5]);
  assert.deepEqual(node('Finances').people.sort(), [1, 2, 3]);
  assert.equal(node('Ressources').kids.length, 2);
});

test('un poste se range là où ses titulaires se rangent ; un poste vacant, là où sa propre ligne le place ; sans structure, à la racine : jamais un poste perdu', () => {
  const where = id => tree.postes.find(poste => poste.id === id).node;
  assert.equal(where(1), node('Budget').id);
  assert.equal(where(5), node('Budget').id, 'le poste vacant suit sa structure (Poste › Structure › Service)');
  assert.equal(where(6), '', 'sans structure : à la racine');
  assert.ok(tree.nodes[0].postes.includes(6), 'et la racine le porte');
  assert.deepEqual(tree.postes.find(poste => poste.id === 5).holders, [], 'vacant : aucun titulaire');
  assert.deepEqual(tree.postes.find(poste => poste.id === 1).holders, [{ row: 1, name: 'Nathan Roussel', email: 'nathan@x.fr' }]);
});

test('une personne se range comme dans l\'organigramme de l\'annuaire, avec le libellé de son poste ; sans poste ni niveau, à la racine', () => {
  const nathan = tree.people.find(person => person.row === 1);
  assert.equal(nathan.poste, 'Directeur des finances');
  assert.equal(nathan.node, node('Budget').id);
  const none = tree.people.find(person => person.row === 5);
  assert.equal(none.poste, '');
  assert.equal(none.node, '');
});

test('un poste dont les niveaux ne passent pas par la colonne du poste et qui n\'a pas de titulaire reste à la racine (rien d\'inventé)', () => {
  const flat = readConfig({ name: 'Name', email: 'Email', title: 'Poste', levels: [{ label: 'Pôle', path: ['Name'] }] });
  const out = posteTree({ people: buildPeople(flat, 'People', DATA, SCHEMA), config: flat, schema: SCHEMA, data: DATA, table: 'People', column: 'Poste', posteTable: 'Postes',
    postes, rootName: 'A' });
  assert.equal(out.postes.find(poste => poste.id === 5).node, '');
});

test('les lignes d\'un niveau : les postes du nœud et de tout ce qui est dessous, le titulaire (ou « vacant »), la structure ; la recherche : mots dans n\'importe quel ordre, accents ignorés', () => {
  const rows = rowsFor(tree, { mode: 'postes', node: node('Finances').id, query: '' }, { t });
  assert.deepEqual(rows.map(row => row.label).sort(), ['Chef des achats', 'Cheffe du budget', 'Contrôleur de gestion', 'Directeur des finances']);
  assert.equal(rows.find(row => row.id === 5).vacant, true);
  assert.equal(rows.find(row => row.id === 5).where, 'Budget');
  assert.equal(rows.find(row => row.id === 1).who, 'Nathan Roussel');
  assert.deepEqual(rowsFor(tree, { mode: 'postes', node: '', query: 'CONTROLEUR gestion' }, { t }).map(row => row.id), [5]);
  assert.deepEqual(rowsFor(tree, { mode: 'postes', node: node('Achats').id, query: 'budget' }, { t }), [], 'la recherche reste dans le niveau vu');
  assert.deepEqual(rowsFor(tree, { mode: 'postes', node: '', query: 'nathan' }, { t }).map(row => row.id), [1], 'on cherche aussi le titulaire');
});

test('les personnes : celle sans adresse est grisée avec sa raison (jamais masquée) et ne se coche pas', () => {
  const rows = rowsFor(tree, { mode: 'people', node: '', query: '' }, { t });
  assert.equal(rows.length, 5);
  const anna = rows.find(row => row.label === 'Anna Perrin');
  assert.match(anna.locked, /adresse/);
  assert.equal(rows.find(row => row.label === 'Nathan Roussel').locked, '');
  assert.deepEqual(underOf(tree, '', 'people').sort(), [1, 2, 3, 5], 'sans Anna : rien à ajouter au groupe');
  assert.deepEqual(underOf(tree, node('RH').id, 'people'), [], 'un nœud dont personne n\'a d\'adresse ne couvre rien');
  assert.deepEqual(underOf(tree, node('RH').id, 'postes'), [4], 'les postes, eux, se cochent toujours');
});

test('l\'état d\'une case : pleine quand tout est coché, un trait pour une partie, vide sinon (et vide quand il n\'y a rien à cocher)', () => {
  assert.equal(stateOf([1, 2, 3], new Set([1, 2, 3])), 'on');
  assert.equal(stateOf([1, 2, 3], new Set([2])), 'mixed');
  assert.equal(stateOf([1, 2, 3], new Set()), 'off');
  assert.equal(stateOf([], new Set([1])), 'off');
});

test('cocher et décocher un niveau ne touche que ses lignes ; l\'ensemble d\'avant n\'est pas modifié', () => {
  const before = new Set([9]);
  const after = toggled(before, [1, 2], true);
  assert.deepEqual([...after].sort(), [1, 2, 9]);
  assert.deepEqual([...before], [9]);
  assert.deepEqual([...toggled(after, [1, 9], false)], [2]);
});

test('Maj + clic : la plage va de l\'ancre au clic, dans l\'ordre de la liste, dans les deux sens ; sans ancre dans la liste, le clic seul', () => {
  const ids = [10, 20, 30, 40, 50];
  assert.deepEqual(rangeOf(ids, 20, 40), [20, 30, 40]);
  assert.deepEqual(rangeOf(ids, 40, 20), [20, 30, 40]);
  assert.deepEqual(rangeOf(ids, 99, 30), [30]);
  assert.deepEqual(rangeOf(ids, 20, 99), []);
});

test('l\'arbre se déplie : la racine, et le chemin de chaque ligne déjà cochée (on retrouve ce qu\'on a coché) ; replié, ce qui est dessous ne se voit pas', () => {
  const picked = { postes: new Set([5]), people: new Set() };
  const open = openFor(tree, picked);
  assert.deepEqual(visibleNodes(tree, open).map(each => each.name), ['Université', 'Ressources', 'Finances', 'Achats', 'Budget', 'RH']);
  assert.deepEqual(visibleNodes(tree, new Set([''])).map(each => each.name), ['Université', 'Ressources'].slice(0, 2));
  assert.deepEqual(pathOf(tree, node('Budget').id), ['Université', 'Ressources', 'Finances', 'Budget']);
});

test('la phrase du pied : le nombre de postes et de personnes, ou « Rien de coché »', () => {
  assert.equal(summaryOf({ postes: new Set(), people: new Set() }, t), 'Rien de coché');
  assert.equal(summaryOf({ postes: new Set([1]), people: new Set() }, t), '1 poste');
  assert.equal(summaryOf({ postes: new Set([1, 2, 3]), people: new Set([4, 5]) }, t), '3 postes · 2 personnes');
});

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
import { coveredBy, followToggled, followerOf, nodeStateOf, openFor, pathOf, rangeOf, resultOf, rowsFor, stateOf, summaryOf, toggled, underOf,
  visibleNodes } from '../js/sharing/org-pick-model.js';
import { holdersTip } from '../js/sharing/holders-tip.js';
import { peopleOfGroup, viewOf, countsOf } from '../js/sharing/group-people-model.js';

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

// « Service entier » (23/12) : le groupe suit un nœud et tout ce qui est dessous.
test('suivre un service : il couvre ses nœuds et ses lignes ; la racine ne se suit pas ; un nœud sous un service suivi ne se suit pas deux fois', () => {
  const none = new Set();
  const finances = new Set([node('Finances').id]);
  assert.equal(followerOf(tree, node('Budget').id, finances).name, 'Finances', 'un service couvre ce qui est dessous');
  assert.equal(followerOf(tree, node('Finances').id, finances).name, 'Finances', 'et lui-même');
  assert.equal(followerOf(tree, node('Recrutement').id, finances), null, 'pas un autre service');
  assert.equal(followerOf(tree, node('Ressources').id, finances), null, 'pas ce qui est au-dessus');
  assert.equal(followToggled(tree, none, ''), none, 'la racine ne se suit pas');
  assert.equal(followToggled(tree, finances, node('Budget').id), finances, 'sous un service suivi : rien de plus');
  assert.deepEqual([...followToggled(tree, none, node('Budget').id)], [node('Budget').id]);
  assert.deepEqual([...followToggled(tree, finances, node('Finances').id)], [], 'un second clic ne le suit plus');
  const both = followToggled(tree, new Set([node('Budget').id, node('Achats').id]), node('Finances').id);
  assert.deepEqual([...both], [node('Finances').id], 'suivre le service entier remplace ce que ses services suivaient déjà');
  assert.deepEqual([...coveredBy(tree, finances, 'postes')].sort(), [1, 2, 3, 5]);
  assert.deepEqual([...coveredBy(tree, finances, 'people')].sort(), [1, 2, 3]);
});

test('les lignes d\'un service suivi se voient cochées et grisées, avec « Suivi par « … » » ; la case de ses nœuds est pleine', () => {
  const follow = new Set([node('Finances').id]);
  const rows = rowsFor(tree, { mode: 'postes', node: node('Ressources').id, query: '', follow }, { t });
  const row = id => rows.find(each => each.id === id);
  assert.equal(row(1).followed, true);
  assert.equal(row(1).locked, 'Suivi par « Finances »');
  assert.equal(row(4).followed, false, 'le poste de l\'autre direction se coche seul');
  assert.equal(row(4).locked, '');
  const picked = { postes: new Set(), people: new Set(), follow };
  const covered = coveredBy(tree, follow, 'postes');
  const state = id => nodeStateOf(tree, id, { mode: 'postes', picked, follow, covered });
  assert.equal(state(node('Finances').id), 'on');
  assert.equal(state(node('Budget').id), 'on', 'sous un service suivi : pleine');
  assert.equal(state(node('Ressources').id), 'mixed', 'au-dessus : une partie');
  assert.equal(state(node('RH').id), 'off');
});

test('la phrase du pied compte les services, puis ce que les services ne couvrent pas déjà ; le résultat laisse les postes couverts et garde les adresses', () => {
  const follow = new Set([node('Finances').id]);
  const picked = { postes: new Set([1, 2, 4]), people: new Set([1, 3]), follow };
  assert.equal(summaryOf(picked, t, tree), '1 service suivi · 1 poste · 0 personne'.replace(' · 0 personne', ''), 'le poste 4 seul est hors du service ; les deux personnes y sont déjà');
  assert.equal(summaryOf({ postes: new Set(), people: new Set(), follow: new Set() }, t, tree), 'Rien de coché');
  assert.equal(summaryOf({ postes: new Set([1]), people: new Set(), follow: new Set([node('Finances').id, node('RH').id]) }, t, tree), '2 services suivis');
  const out = resultOf(tree, picked);
  assert.deepEqual(out.postes, [4], 'les postes déjà suivis par le service ne se répètent pas dans le champ');
  assert.deepEqual(out.people.sort(), [1, 3], 'une adresse choisie reste choisie');
  assert.deepEqual(out.follow, [node('Finances').id]);
  assert.deepEqual([...openFor(tree, { postes: new Set(), people: new Set(), follow: new Set([node('Budget').id]) })].sort(), ['', node('Ressources').id, node('Finances').id].sort(),
    'l\'arbre s\'ouvre jusqu\'au service suivi');
});

test('les titulaires au survol (« 3 titulaires » : je veux les voir) : un nom par ligne, quinze au plus puis « … et n autres », rien pour un poste vacant', () => {
  assert.equal(holdersTip(['Ana', 'Bob'], t), 'Ana\nBob');
  assert.equal(holdersTip([], t), '', 'un poste vacant : le mot « vacant » se lit déjà à côté');
  assert.equal(holdersTip(['', '  ', null], t), '');
  const many = Array.from({ length: 18 }, (_, i) => `P${i}`);
  const lines = holdersTip(many, t).split('\n');
  assert.equal(lines.length, 16);
  assert.equal(lines.at(-1), '… et 3 autres');
  assert.equal(holdersTip(many.slice(0, 16), t).split('\n').at(-1), '… et 1 autre');
  assert.equal(holdersTip(many.slice(0, 16), createI18n('en').t).split('\n').at(-1), '… and 1 more');
  const row = rowsFor(tree, { mode: 'postes', node: '', query: '' }, { t }).find(each => each.label === 'Directeur des finances');
  assert.equal(row.tip, 'Nathan Roussel', 'la ligne d\'un poste porte les noms de ses titulaires');
  assert.equal(rowsFor(tree, { mode: 'postes', node: '', query: '' }, { t }).find(each => each.label === 'Poste libre').tip, '');
});

test('« Cochés » : la liste ne garde que ce que le groupe prend déjà (lignes cochées, ou couvertes par un service suivi) ; les personnes sont rangées par nom', () => {
  const all = rowsFor(tree, { mode: 'postes', node: '', query: '' }, { t });
  const ticked = new Set([all[0].id, all[2].id]);
  const only = rowsFor(tree, { mode: 'postes', node: '', query: '', only: true, ticked }, { t });
  assert.deepEqual(only.map(row => row.id), [all[0].id, all[2].id]);
  assert.deepEqual(rowsFor(tree, { mode: 'postes', node: '', query: '', only: true, ticked: new Set() }, { t }), [], 'rien de coché : une liste vide (la fenêtre propose « Tout afficher »)');
  const finances = node('Finances');
  const covered = rowsFor(tree, { mode: 'postes', node: finances.id, query: '', only: true, ticked: new Set(), follow: new Set([finances.id]) }, { t });
  assert.equal(covered.length, finances.postes.length, 'un service suivi couvre ses postes : ils comptent comme cochés');
  const names = rowsFor(tree, { mode: 'people', node: '', query: '' }, { t }).map(row => row.label);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
});

test('qui est dans le groupe : une personne par ligne avec ce qui l\'y met (poste, service suivi, adresse tapée) ; une fiche sans adresse est dite, jamais masquée', () => {
  const finances = node('Finances');
  const posteId = tree.postes.find(poste => poste.label === 'Chef des achats').id;
  const rows = peopleOfGroup({ tree, ids: [posteId], follow: [finances.id], addresses: ['dehors@x.fr', 'paul@x.fr'] });
  const byName = Object.fromEntries(rows.map(row => [row.name || row.email, row]));
  assert.deepEqual(byName['Paul Girard'].via, ['poste', 'service', 'address'], 'Paul : son poste, le service suivi et son adresse tapée, une seule ligne');
  assert.deepEqual(byName['Nathan Roussel'].via, ['service']);
  assert.deepEqual(byName['dehors@x.fr'].via, ['address'], 'une adresse tapée qui n\'est celle de personne : une ligne avec l\'adresse');
  assert.equal(byName['Nathan Roussel'].poste, 'Directeur des finances');
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length, 'chaque personne une fois');
  const nomail = peopleOfGroup({ tree, ids: [tree.postes.find(poste => poste.label === 'Cheffe de recrutement').id] });
  assert.equal(nomail.length, 1);
  assert.equal(nomail[0].mail, false, 'Anna Perrin n\'a pas d\'adresse : la ligne est grisée, le groupe ne peut pas la prendre');
  assert.deepEqual(peopleOfGroup({ tree }), [], 'rien de choisi : personne');
});

test('le listing : la recherche (mots dans n\'importe quel ordre, accents ignorés), le filtre par origine, le tri par colonne dans les deux sens', () => {
  const rows = peopleOfGroup({ tree, ids: tree.postes.map(poste => poste.id), follow: [], addresses: ['dehors@x.fr'] });
  assert.deepEqual(countsOf(rows), { all: rows.length, poste: rows.length - 1, service: 0, address: 1 });
  assert.deepEqual(viewOf(rows, { query: 'girard paul' }).map(row => row.name), ['Paul Girard'], 'les mots dans n\'importe quel ordre');
  assert.deepEqual(viewOf(rows, { query: 'inès' }).map(row => row.name), ['Inès Moreau']);
  assert.deepEqual(viewOf(rows, { via: 'address' }).map(row => row.email), ['dehors@x.fr']);
  const asc = viewOf(rows, { sort: 'name', dir: 1 }).map(row => row.name || row.email);
  assert.deepEqual(viewOf(rows, { sort: 'name', dir: -1 }).map(row => row.name || row.email), [...asc].reverse());
  const byPoste = viewOf(rows, { sort: 'poste' }).map(row => row.poste);
  assert.deepEqual(byPoste, [...byPoste].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })));
  assert.equal(viewOf(rows, { query: 'zzzz' }).length, 0);
});

// « Regrouper les établissements » (module Annuaire, 22/12, demande du porteur : « les membres du PUI, les CR… à gauche dans le volet et sur l'organigramme, en
// plus de la hiérarchie classique ») : un niveau choisit des groupes de GFS, qui forment l'étage juste au-dessus de lui. Sur le document fictif de
// test/annuaire-fixtures.mjs, avec la colonne d'aide `GFS_GroupBy` (les groupes choisis dont chaque personne est membre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { buildPeople, buildTree, buildView, findNode, peopleIn, regroupState } from '../js/annuaire/annuaire-model.js';
import { GROUP_COLUMN, NONE, chosenOf, groupChild, isGroup, layersOf, nodeName, readGroupBy, realId, shownTree } from '../js/annuaire/annuaire-group-layer.js';
import { structureItems, nodeLevelLabel } from '../js/annuaire/annuaire-items.js';
import { reducedTree, orgData } from '../js/annuaire/annuaire-org-data.js';
import { attachSides } from '../js/annuaire/annuaire-org-links.js';
import { presenceView } from '../js/annuaire/annuaire-presence.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

// Camille : PUI ; Inès : PUI et CR ; Nathan : CR ; les trois autres ne sont d'aucun groupe choisi.
const doc = documentFixture();
doc._grist_Tables_column.id.push(60);
doc._grist_Tables_column.parentId.push(1);
doc._grist_Tables_column.colId.push(GROUP_COLUMN);
doc._grist_Tables_column.type.push('ChoiceList');
doc._grist_Tables_column.visibleCol.push(0);
doc._grist_Tables_column.widgetOptions.push('');
doc._grist_Tables_column.isFormula.push(true);
doc.Personnes[GROUP_COLUMN] = [['L', 'PUI'], ['L', 'PUI', 'CR'], ['L', 'CR'], null, null, null];
const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
const t = key => ({ 'an.gb.none': 'Sans groupe', 'an.gb.group': 'Groupe' }[key] || key);
const base = readConfig(configFixture());
const levels = [{ label: 'Pôle', path: ['Structure', 'Pole'], groupBy: ['PUI', 'CR'] }, { label: 'Direction', path: ['Structure', 'Direction'] }];
const config = { ...base, levels, hierarchy: true };
const people = buildPeople(config, 'Personnes', doc, schema);
const named = (tree, name) => people.find(person => person.name === name) && tree.ch.find(node => node.name === name);
const regroup = regroupState(config, 'Personnes', schema);
const view = buildView(people, config.levels, 'Tout', [], regroup);
const tree = buildTree(people, config.levels, 'Tout');
const names = list => list.map(person => person.name.split(' ')[0]).sort();

test('config : « groupBy » d\'un niveau ne s\'écrit que quand il y a des groupes, et se relit à l\'identique', () => {
  const plain = readConfig({ levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }] });
  assert.equal('groupBy' in plain.levels[0], false, 'rien choisi : rien d\'écrit, la ligne d\'avant se relit à l\'identique');
  const on = readConfig({ levels: [{ label: 'Pôle', path: ['Structure', 'Pole'], groupBy: [' PUI ', 'CR', 'PUI', '', null] }] });
  assert.deepEqual(on.levels[0].groupBy, ['PUI', 'CR'], 'les espaces et les doublons partent, l\'ordre du réglage reste');
  assert.deepEqual(readConfig(writeConfig(on)), on);
  assert.deepEqual(readGroupBy('PUI'), [], 'pas une liste : rien');
  assert.equal(readGroupBy(Array.from({ length: 30 }, (_, i) => `G${i}`)).length, 12, 'douze groupes au plus par niveau');
  assert.deepEqual(chosenOf(levels), ['PUI', 'CR']);
});

test('lecture : les groupes d\'une personne ne se lisent que si un niveau en choisit et que la colonne d\'aide existe', () => {
  assert.deepEqual(names(people.filter(person => person.groups.includes('PUI'))), ['Camille', 'Inès']);
  assert.deepEqual(people.find(person => person.name === 'Inès Marchand').groups, ['PUI', 'CR']);
  const without = buildPeople({ ...config, levels: levels.map(({ groupBy, ...level }) => level) }, 'Personnes', doc, schema);
  assert.equal('groups' in without[0], false, 'aucun regroupement : la personne est celle d\'avant');
  const missing = schemaOf(doc._grist_Tables, { ...doc._grist_Tables_column, colId: doc._grist_Tables_column.colId.map(id => (id === GROUP_COLUMN ? 'Autre' : id)) });
  assert.equal('groups' in buildPeople(config, 'Personnes', doc, missing)[0], false, 'sans la colonne : rien à lire');
  assert.deepEqual(regroupState(config, 'Personnes', schema), { names: ['PUI', 'CR'], ok: true, why: '' });
  assert.deepEqual(regroupState(config, 'Personnes', missing), { names: ['PUI', 'CR'], ok: false, why: 'column' });
  assert.equal(regroupState(base, 'Personnes', schema), null, 'aucun niveau ne choisit de groupe');
  assert.equal(buildView(people, config.levels, 'Tout', [], regroupState(config, 'Personnes', missing)), null, 'sans la colonne, pas d\'arbre regroupé');
  assert.equal(buildView(people, base.levels, 'Tout', [], { ok: true }), null, 'sans groupe choisi, pas d\'arbre regroupé');
});

test('arbre regroupé : les groupes dans l\'ordre du réglage, « Sans groupe » à la fin, chacun avec ses seuls membres', () => {
  assert.deepEqual(view.ch.map(node => [nodeName(node, t), node.count]), [['PUI', 2], ['CR', 2], ['Sans groupe', 3]]);
  assert.ok(view.ch.every(isGroup));
  assert.equal(view.ch.at(-1).group, NONE, '« Sans groupe » est le groupe sans nom, rangé après les autres');
  const [pui, cr, none] = view.ch;
  assert.deepEqual(pui.ch.map(node => [node.name, node.count]), [['Pôle Ressources', 2]], 'un établissement figure sous un groupe avec ses seuls membres');
  assert.deepEqual(names(peopleIn(pui)), ['Camille', 'Inès']);
  assert.deepEqual(names(peopleIn(cr)), ['Inès', 'Nathan']);
  assert.deepEqual(names(peopleIn(none)), ['Emma', 'Louis', 'Yanis']);
  assert.deepEqual(none.ch.map(node => node.name), ['Pôle Numérique', 'Pôle Ressources', 'Pôle Vie de campus'], 'les niveaux d\'un groupe restent triés par nom');
});

test('arbre regroupé : une personne de deux groupes est sous chacun mais ne compte qu\'une fois au-dessus', () => {
  assert.equal(view.count, 6, 'six personnes, pas sept');
  assert.equal(view.count, tree.count, 'le total est celui de la hiérarchie');
  assert.equal(peopleIn(view).length, 6, 'la liste du nœud racine n\'a pas de doublon');
  assert.equal(peopleIn(view).filter(person => person.name.startsWith('Inès')).length, 1);
  const both = view.ch.filter(node => node.ch.some(kid => peopleIn(kid).some(person => person.name.startsWith('Inès'))));
  assert.deepEqual(both.map(node => node.name), ['PUI', 'CR'], 'sous chacun de ses groupes');
});

test('identifiants : l\'arbre de la hiérarchie ne change pas, un nœud de niveau d\'un groupe s\'y ramène', () => {
  const again = buildTree(people, config.levels, 'Tout');
  assert.deepEqual(JSON.stringify(again), JSON.stringify(tree), 'construire le regroupé n\'a rien modifié à l\'arbre de la hiérarchie');
  const ressources = tree.ch.find(node => node.name === 'Pôle Ressources');
  const [pui] = view.ch;
  assert.equal(pui.ch[0].id, `${pui.id}\u001f0:Pôle Ressources`, 'l\'identifiant d\'un nœud sous un groupe : celui du groupe, puis le sien');
  assert.equal(realId(pui.ch[0].id), ressources.id, 'son identifiant dans la hiérarchie est celui de l\'arbre ordinaire');
  assert.equal(realId(pui.id), '', 'un groupe de la racine : la racine');
  assert.equal(realId(''), '');
  assert.equal(realId(`${view.ch[2].id}\u001f0:Pôle Numérique\u001f1:Direction du numérique`), '\u001f0:Pôle Numérique\u001f1:Direction du numérique');
  const twins = view.ch.map(group => group.ch.find(node => node.name === 'Pôle Ressources')).filter(Boolean);
  assert.equal(twins.length, 3, 'le pôle Ressources est sous les trois groupes');
  assert.equal(new Set(twins.map(node => node.id)).size, 3, 'trois nœuds jumeaux, trois identifiants');
  assert.equal(findNode(view, twins[1].id), twins[1], 'chacun se retrouve par son identifiant');
});

test('niveau sauté : une personne sans valeur au niveau du regroupement reste où elle est, sans groupe', () => {
  const alone = { row: 90, name: 'Seule', levels: ['', 'Direction X'], groups: ['PUI'] };
  const tall = { row: 91, name: 'Haute', levels: ['Pôle Y', 'Direction Y'], groups: ['PUI'] };
  const shape = buildTree([alone, tall], levels, 'Tout', [], layersOf(levels));
  assert.deepEqual(shape.ch.map(node => [nodeName(node, t), isGroup(node)]), [['PUI', true], ['Direction X', false]], 'les groupes d\'abord, le reste après, par nom');
  assert.equal(shape.count, 2);
  assert.deepEqual(shape.ch[1].own.map(person => person.name), ['Seule'], 'sans valeur au niveau 0 : ni groupe ni « Sans groupe »');
});

test('structure sans personne : sans aucun membre, elle est sous « Sans groupe », avec un compte de 0', () => {
  const withEmpty = buildTree(people, levels, 'Tout', [['Pôle Culture', ''], ['', 'Direction orpheline']], layersOf(levels));
  const none = withEmpty.ch.find(node => node.group && node.group.none);
  assert.deepEqual(none.ch.map(node => [node.name, node.count]), [['Pôle Culture', 0], ['Pôle Numérique', 1], ['Pôle Ressources', 1], ['Pôle Vie de campus', 1]],
    'rangée avec les autres structures sans groupe');
  assert.deepEqual(withEmpty.ch.filter(isGroup).map(node => node.name), ['PUI', 'CR', ''], 'PUI, CR, Sans groupe');
  assert.equal(withEmpty.count, 6, 'personne de plus');
  const orphan = withEmpty.ch.find(node => node.name === 'Direction orpheline');
  assert.equal(isGroup(orphan), false, 'son niveau haut est sauté : pas de groupe non plus, elle reste à la racine comme avant');
  assert.equal(orphan.count, 0);
});

test('plusieurs niveaux qui choisissent des groupes : chaque personne est rangée sous chaque combinaison de ses groupes', () => {
  const two = [{ label: 'Pôle', path: [], groupBy: ['A', 'B'] }, { label: 'Direction', path: [], groupBy: ['X'] }];
  const one = { row: 1, name: 'Une', levels: ['P', 'D'], groups: ['A', 'B', 'X'] };
  const shape = buildTree([one], two, 'Tout', [], layersOf(two));
  assert.deepEqual(layersOf(two).branches(['P', 'D'], one).map(groups => groups.map(group => group.name)), [['A', 'X'], ['B', 'X']]);
  assert.deepEqual(shape.ch.map(node => node.name), ['A', 'B']);
  assert.equal(shape.ch[0].ch[0].ch[0].name, 'X', 'le groupe du niveau 1 s\'intercale entre le pôle et la direction');
  assert.equal(shape.count, 1);
  assert.equal(realId(shape.ch[0].ch[0].ch[0].ch[0].id), '\u001f0:P\u001f1:D');
});

test('l\'écran : « Groupe » à la place du niveau, « Sans groupe » dit dans la langue de la personne', () => {
  const [pui, , none] = view.ch;
  assert.equal(nodeLevelLabel(pui, levels, t), 'Groupe');
  assert.equal(nodeLevelLabel(pui.ch[0], levels, t), 'Pôle');
  assert.equal(nodeLevelLabel(view, levels, t), '', 'la racine n\'a pas de niveau');
  assert.equal(nodeName(none, t), 'Sans groupe');
  assert.equal(nodeName(none, key => (key === 'an.gb.none' ? 'No group' : key)), 'No group');
  const [root] = structureItems(view, levels, { t });
  assert.deepEqual(root.ch.map(item => [item.card.title, item.card.sub, item.card.count, Boolean(item.group)]),
    [['PUI', 'Groupe', 2, true], ['CR', 'Groupe', 2, true], ['Sans groupe', 'Groupe', 3, true]]);
  assert.equal(root.ch[0].ch[0].group, undefined, 'une structure n\'est pas un groupe');
  assert.equal(root.ch[0].ch[0].card.sub, 'Pôle');
  const [plain] = structureItems(tree, levels, { t });
  assert.ok(plain.ch.every(item => !('group' in item)), 'sans regroupement, les cartes sont celles d\'avant');
});

test('organigramme : réduit par une recherche, l\'arbre reste regroupé ; sans recherche, c\'est l\'arbre regroupé', () => {
  const data = { config, tree, view, regroup, people };
  assert.equal(shownTree(data), view);
  assert.equal(shownTree({ tree, view: null }), tree);
  assert.equal(reducedTree(data, people, ''), view);
  const found = people.filter(person => ['Camille Durand', 'Nathan Roussel'].includes(person.name));
  const reduced = reducedTree(data, found, 'q');
  assert.deepEqual(reduced.ch.map(node => [node.name, node.count]), [['PUI', 1], ['CR', 1]], 'un groupe sans membre trouvé n\'est pas dessiné ; « Sans groupe » non plus');
  const without = reducedTree({ ...data, view: null, regroup: { ok: false } }, found, 'q');
  assert.deepEqual(without.ch.map(node => node.name), ['Pôle Ressources'], 'sans la colonne d\'aide, l\'arbre de la hiérarchie');
  const lines = orgData({ mode: 'structures', data, query: 'Durand', filters: {}, wantPeople: false, linesOf: () => [], t });
  assert.deepEqual(lines.roots.map(item => item.card.title), ['PUI'], 'la carte de l\'annuaire se range sous la première ligne : les groupes sont ses enfants');
});

test('liens fonctionnels : une carte posée à côté d\'une structure ne va pas sur un groupe du même nom', () => {
  const same = [{ ...people[0], links: { Lien: ['PUI'] } }];
  const roots = structureItems(buildTree(same, levels, 'Tout', [], layersOf([{ ...levels[0], groupBy: ['PUI'] }, levels[1]])), levels, { t });
  const planted = attachSides(roots, same, [{ id: 'sl:Lien', kind: 'structure', col: 'Lien', line: 'dashed' }]);
  const walk = item => [item, ...item.ch.flatMap(walk)];
  assert.deepEqual(planted.flatMap(walk).filter(item => item.sides).map(item => item.card.title), [], 'PUI est un groupe, pas une structure');
});

test('présence : l\'arbre regroupé suit les personnes masquées', () => {
  const read = { people, tree, view, regroup, config, annuaire: { name: 'Tout', table: 'Personnes' }, empties: [], data: doc };
  assert.equal(presenceView(read, { admin: true }).view, view, 'option éteinte : la lecture est la même');
  // Nathan (3) coche « masqué » ; un lecteur ordinaire ne voit plus sa fiche, ni sous « CR » : le groupe garde son autre membre
  const masking = { ...config, presence: { on: true, col: 'Chef', mode: 'hide' } };
  const seen = presenceView({ ...read, config: masking, data: { ...doc, Personnes: { ...doc.Personnes, Chef: [false, false, true, false, false, false] } } },
    { admin: false, identity: '' });
  assert.deepEqual(seen.view.ch.map(node => [nodeName(node, t), node.count]), [['PUI', 2], ['CR', 1], ['Sans groupe', 3]]);
  assert.equal(seen.view.count, 5);
  assert.equal(seen.tree.count, 5, 'la hiérarchie dit la même chose');
});

test('groupChild : un même groupe n\'est créé qu\'une fois sous un parent', () => {
  const parent = { id: '', ch: [] };
  const first = groupChild(parent, 0, { name: 'PUI', rank: 0 });
  assert.equal(groupChild(parent, 0, { name: 'PUI', rank: 0 }), first);
  assert.equal(parent.ch.length, 1);
  assert.notEqual(groupChild(parent, 1, { name: 'PUI', rank: 0 }), first, 'un autre niveau, un autre étage');
});

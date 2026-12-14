// Les groupes de valeurs d'un filtre de l'annuaire (js/annuaire/annuaire-value-groups.js, retour du porteur du 14/12 : « des menus déroulants à n niveaux »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGroups, valuesIn, toggledMany, groupState, groupLayout, GROUP_DEPTH } from '../js/annuaire/annuaire-value-groups.js';

const TREE = [
  { name: 'Actions', values: ['Sobriété'], groups: [{ name: 'Achats', values: ['Marchés', 'Clauses'], groups: [{ name: 'Matériel', values: ['Reconditionné'], groups: [] }] }] },
  { name: 'Compétences', values: ['Audit'], groups: [] },
];

test('la lecture : toujours complète, sans rien d\'inconnu ; un groupe sans nom est écarté, une valeur n\'est que dans un groupe', () => {
  assert.deepEqual(readGroups(undefined), []);
  assert.deepEqual(readGroups('x'), []);
  assert.deepEqual(readGroups(TREE), TREE, 'une définition valide ne change pas');
  const rough = readGroups([{ name: '  Actions  ', values: ['A', ' A ', '', 3, 'B'], groups: [{ name: '', values: ['Z'] }, { name: 'Sous', values: ['B', 'C'], extra: 1 }] },
    null, { values: ['Q'] }, { name: 'Actions bis', values: ['A', 'D'] }]);
  assert.deepEqual(rough, [
    { name: 'Actions', values: ['A', 'B'], groups: [{ name: 'Sous', values: ['C'], groups: [] }] },
    { name: 'Actions bis', values: ['D'], groups: [] }], 'les doublons disparaissent (la première fois gagne), les noms se coupent, le reste est écarté');
  assert.equal(readGroups([{ name: 'x'.repeat(200) }])[0].name.length, 60);
});

test('la profondeur est limitée : au-delà de quatre niveaux, les sous-groupes sont écartés', () => {
  let node = { name: 'N0', values: [], groups: [] };
  const root = node;
  for (let i = 1; i < GROUP_DEPTH + 3; i++) { const child = { name: `N${i}`, values: [], groups: [] }; node.groups.push(child); node = child; }
  let depth = 0;
  for (let at = readGroups([root])[0]; at; at = at.groups[0]) depth++;
  assert.equal(depth, GROUP_DEPTH);
});

test('toutes les valeurs d\'un groupe, dessous compris', () => {
  assert.deepEqual(valuesIn(TREE[0]), ['Sobriété', 'Marchés', 'Clauses', 'Reconditionné']);
  assert.deepEqual(valuesIn(TREE[1]), ['Audit']);
});

test('cocher un groupe coche tout ce qui est dessous ; recliquer tout décoche ; un groupe à moitié coché se complète', () => {
  const values = valuesIn(TREE[0]);
  assert.deepEqual([...toggledMany(undefined, values)].sort(), [...values].sort());
  assert.equal(toggledMany(new Set(values), values).size, 0, 'tout était coché : tout se décoche');
  const half = toggledMany(new Set(['Marchés', 'Audit']), values);
  assert.deepEqual([...half].sort(), ['Audit', ...values].sort(), 'une partie cochée : le groupe se complète, le reste (Audit) ne bouge pas');
  assert.equal(toggledMany(new Set(['x']), []).size, 1, 'un groupe sans valeur ne change rien');
});

test('l\'état de la case d\'un groupe : tout, une partie, rien', () => {
  const values = valuesIn(TREE[0]);
  assert.equal(groupState(values, undefined), 'false');
  assert.equal(groupState(values, new Set(['Audit'])), 'false');
  assert.equal(groupState(values, new Set(['Marchés'])), 'mixed');
  assert.equal(groupState(values, new Set(values)), 'true');
});

const ENTRIES = ['Sobriété', 'Marchés', 'Reconditionné', 'Audit', 'Libre'].map((value, at) => ({ value, count: 5 - at }));

test('le dessin d\'un filtre : des groupes qui ont des valeurs présentes, leurs chemins, leurs comptes ; les valeurs rangées nulle part restent à plat', () => {
  const asked = [];
  const layout = groupLayout(ENTRIES, TREE, set => { asked.push([...set].sort()); return set.size * 10; });
  assert.deepEqual(layout.groups.map(group => [group.name, group.path, group.count]), [['Actions', '0', 30], ['Compétences', '1', 10]]);
  const [actions] = layout.groups;
  assert.deepEqual(actions.own.map(entry => entry.value), ['Sobriété']);
  assert.deepEqual(actions.all, ['Sobriété', 'Marchés', 'Reconditionné'], '« Clauses » n\'est portée par personne : elle n\'est pas dans le dessin');
  assert.deepEqual(actions.groups.map(group => [group.name, group.path]), [['Achats', '0.0']]);
  assert.deepEqual(actions.groups[0].groups.map(group => [group.name, group.path, group.all]), [['Matériel', '0.0.0', ['Reconditionné']]]);
  assert.deepEqual(layout.loose.map(entry => entry.value), ['Libre']);
  assert.ok(asked.some(set => set.join() === 'Marchés,Reconditionné'), 'le compte d\'un groupe porte sur ses valeurs et celles de dessous');
});

test('un groupe sans aucune valeur présente disparaît ; sans groupe qui compte, le filtre reste à plat', () => {
  const layout = groupLayout(ENTRIES.filter(entry => entry.value !== 'Audit'), TREE, set => set.size);
  assert.deepEqual(layout.groups.map(group => group.name), ['Actions'], '« Compétences » n\'a plus de valeur : elle n\'est pas montrée');
  assert.deepEqual(groupLayout([{ value: 'Autre', count: 1 }], TREE, set => set.size), {});
  assert.deepEqual(groupLayout(ENTRIES, [], set => set.size), {});
  assert.deepEqual(groupLayout(ENTRIES, undefined, set => set.size), {});
});

// ---------- ce que la fenêtre fait des groupes ----------

const edit = await import('../js/annuaire/annuaire-value-groups-edit.js');

test('la fenêtre : l\'état se relit des groupes et revient à l\'identique', () => {
  const state = edit.stateFrom(TREE);
  assert.deepEqual(edit.flatten(state).map(each => [each.name, each.depth, each.label]),
    [['Actions', 1, 'Actions'], ['Achats', 2, 'Actions › Achats'], ['Matériel', 3, 'Actions › Achats › Matériel'], ['Compétences', 1, 'Compétences']]);
  assert.deepEqual(edit.groupsFrom(state, ['Sobriété', 'Marchés', 'Clauses', 'Reconditionné', 'Audit']), TREE);
  assert.deepEqual(edit.groupsFrom(edit.stateFrom([]), []), []);
});

test('la fenêtre : ajouter un groupe, un sous-groupe jusqu\'au niveau maximum, renommer, ranger, déplacer', () => {
  const state = edit.stateFrom([]);
  const a = edit.addGroup(state, null, 'Actions');
  let id = a;
  for (let depth = 2; depth <= GROUP_DEPTH; depth++) id = edit.addGroup(state, id, `N${depth}`);
  assert.equal(edit.addGroup(state, id, 'trop profond'), '', 'au-delà du niveau maximum, rien n\'est ajouté');
  assert.equal(edit.canNest(state, id), false);
  assert.equal(edit.canNest(state, a), true);
  edit.renameGroup(state, a, 'Actions menées');
  assert.equal(edit.locate(state, a).node.name, 'Actions menées');
  const b = edit.addGroup(state, null, 'Compétences');
  assert.equal(edit.moveGroup(state, b, -1), true);
  assert.deepEqual(state.tree.map(node => node.name), ['Compétences', 'Actions menées']);
  assert.equal(edit.moveGroup(state, b, -1), false, 'déjà en haut');
  edit.assignValue(state, 'Audit', b);
  edit.assignValue(state, 'Sobriété', a);
  assert.deepEqual(edit.groupsFrom(state, ['Sobriété', 'Audit']).map(group => [group.name, group.values]), [['Compétences', ['Audit']], ['Actions menées', ['Sobriété']]]);
  edit.assignValue(state, 'Audit', '');
  assert.equal(state.assign.has('Audit'), false, 'sans groupe : la valeur n\'est plus rangée');
});

test('la fenêtre : retirer un groupe retire ses sous-groupes et le rangement de leurs valeurs, jamais celui des autres', () => {
  const state = edit.stateFrom(TREE);
  const [actions] = state.tree;
  edit.removeGroup(state, actions.id);
  assert.deepEqual(state.tree.map(node => node.name), ['Compétences']);
  assert.deepEqual([...state.assign.keys()], ['Audit']);
});

test('la fenêtre : une valeur que la colonne n\'a plus reste dans la liste tant qu\'un groupe la range ; l\'ordre des valeurs est celui de la colonne', () => {
  const state = edit.stateFrom(TREE);
  assert.deepEqual(edit.valueList(['Audit', 'Nouveau'], state), ['Audit', 'Nouveau', 'Sobriété', 'Marchés', 'Clauses', 'Reconditionné']);
  const out = edit.groupsFrom(state, ['Clauses', 'Marchés']);
  assert.deepEqual(out[0].groups[0].values, ['Clauses', 'Marchés'], 'dans l\'ordre de la colonne');
});

test('la fenêtre : un groupe sans nom ou deux groupes de même nom (même niveau) empêchent d\'enregistrer', () => {
  const state = edit.stateFrom(TREE);
  assert.equal(edit.problem(state), '');
  const blank = edit.addGroup(state, null, '  ');
  assert.equal(edit.problem(state), 'an.vg.errName');
  edit.renameGroup(state, blank, 'actions');
  assert.equal(edit.problem(state), 'an.vg.errTaken', 'la casse ne compte pas');
  edit.renameGroup(state, blank, 'Autre');
  assert.equal(edit.problem(state), '');
  const sub = edit.addGroup(state, blank, 'Achats'); // « Achats » sous un autre groupe que le premier : permis
  assert.ok(sub);
  assert.equal(edit.problem(state), '');
});

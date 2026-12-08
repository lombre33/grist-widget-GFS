// Les listes de diffusion de l'annuaire (module Annuaire, demande du porteur du 08/12) : ce qu'une définition peut contenir (js/annuaire/annuaire-lists.js), ce
// qu'une liste désigne aujourd'hui (js/annuaire/annuaire-lists-resolve.js) et son écriture (js/annuaire/annuaire-store.js `updateLists`) sur un faux Grist en
// mémoire. Ce que Grist envoie vraiment se mesure dans le labo (labo/run-annuaire-lists.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeGrist } from './fake-grist.mjs';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';
import { AnnuaireStore, MissingTable } from '../js/annuaire/annuaire-store.js';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { buildTree, nodeId } from '../js/annuaire/annuaire-model.js';
import { lineKey, readLists, newListId, nameProblem, addLine, dropLine, dropWhere, toggleBelow, upsertList, removeList, blankList, linesFromView, LISTS_MAX, LINES_MAX }
  from '../js/annuaire/annuaire-lists.js';
import { listContext, resolveList, holdersOf, lineLabel, listNodes, listPosts, nodePath } from '../js/annuaire/annuaire-lists-resolve.js';

const rowsOf = data => {
  const names = Object.keys(data).filter(name => name !== 'id');
  return { columns: ['id', ...names], rows: data.id.map((id, i) => Object.fromEntries([['id', id], ...names.map(name => [name, data[name][i]])])) };
};
const world = () => fakeGrist(Object.fromEntries(Object.entries(documentFixture()).map(([name, data]) => [name, rowsOf(data)])));
const store = grist => new AnnuaireStore({ port: grist.port, consent: async () => true });
const FINANCES = '\u001f0:Pôle Ressources\u001f1:Direction des finances';
const POLE = '\u001f0:Pôle Ressources';

// L'annuaire des essais, lu comme la fenêtre le lit : les personnes, la hiérarchie, ses niveaux.
async function opened() {
  const grist = world();
  const one = store(grist);
  await one.create({ name: 'Principal', table: 'Personnes', config: configFixture() });
  const [annuaire] = await one.list();
  const read = await one.read(annuaire);
  return { grist, one, annuaire, read, ctx: listContext({ people: read.people, tree: read.tree, levels: read.config.levels }) };
}
const named = (people, ...names) => people.filter(person => names.includes(person.name)).map(person => person.name);
const list = (include, except = []) => ({ id: 'l1', name: 'Essai', include, except });

test('une définition sans listes en lit une vide ; les listes se relisent à l\'identique', () => {
  assert.deepEqual(readConfig({}).lists, []);
  assert.deepEqual(readConfig('pas du JSON').lists, []);
  const written = { id: 'abc', name: 'Finances', include: [{ kind: 'node', node: FINANCES, below: true }, { kind: 'person', row: 3, name: 'Nathan' }], except: [] };
  const config = readConfig({ lists: [written] });
  assert.deepEqual(config.lists, [written]);
  assert.deepEqual(readConfig(writeConfig(config)).lists, [written]);
});

test('une liste mal écrite est ignorée, jamais une exception : sans nom, sans identifiant, identifiant pris, ligne sans sens', () => {
  const good = { id: 'a', name: ' Finances  et achats ', include: [{ kind: 'post', title: ' Directeur ', node: '' }] };
  const lists = readLists([good, { id: 'a', name: 'Double' }, { id: '', name: 'Sans id' }, { id: 'b' }, { id: 'c d', name: 'Espace' }, null, 3,
    { id: 'e', name: 'Lignes', include: [{ kind: 'node', node: 'pas un nœud' }, { kind: 'tag', key: 'x', values: [] }, { kind: 'tag', key: '', values: ['a'] },
      { kind: 'person', row: 0 }, { kind: 'person', row: 1.5 }, { kind: 'inconnue' }, { kind: 'post', title: '' }, null,
      { kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Titulaire', 'Titulaire', ' Stagiaire ', ''] }] }]);
  assert.deepEqual(lists.map(each => each.id), ['a', 'e']);
  assert.equal(lists[0].name, 'Finances et achats');
  assert.deepEqual(lists[0].include, [{ kind: 'post', title: 'Directeur', node: '' }]);
  assert.deepEqual(lists[1].include, [{ kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Titulaire', 'Stagiaire'] }]);
  assert.deepEqual(readLists('rien'), []);
  assert.equal(readLists(Array.from({ length: LISTS_MAX + 20 }, (unused, i) => ({ id: `l${i}`, name: `L${i}` }))).length, LISTS_MAX);
});

test('les lignes : deux lignes de même clé n\'en font qu\'une, les tags d\'un champ se réunissent, une valeur se retire seule', () => {
  let lines = addLine([], { kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Titulaire'] });
  lines = addLine(lines, { kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Stagiaire', 'Titulaire'] });
  lines = addLine(lines, { kind: 'node', node: POLE, below: true });
  lines = addLine(lines, { kind: 'node', node: POLE, below: false });
  assert.equal(lines.length, 2, 'la même structure deux fois ne se double pas');
  assert.deepEqual(lines[0].values, ['Titulaire', 'Stagiaire']);
  assert.deepEqual(dropLine(lines, 0, 'Titulaire')[0].values, ['Stagiaire']);
  assert.equal(dropLine(dropLine(lines, 0, 'Titulaire'), 0, 'Stagiaire').length, 1, 'la dernière valeur retirée emporte la ligne');
  assert.equal(dropLine(lines, 1).length, 1);
  assert.equal(toggleBelow(lines, 1)[1].below, false);
  assert.equal(toggleBelow(lines, 0)[0].values.length, 2, 'seule une structure a « ce qui est dessous »');
  assert.deepEqual(addLine(lines, { kind: 'rien' }), lines);
  const full = Array.from({ length: LINES_MAX }, (unused, i) => ({ kind: 'person', row: i + 1, name: '' }));
  assert.equal(addLine(full, { kind: 'person', row: 999, name: '' }).length, LINES_MAX);
});

test('le nom d\'une liste : vide, trop long ou déjà pris (casse et espaces ignorés) est refusé ; le sien ne l\'est pas', () => {
  const lists = [{ id: 'a', name: 'Finances et achats' }];
  assert.equal(nameProblem('  ', lists), 'blank');
  assert.equal(nameProblem('x'.repeat(81), lists), 'long');
  assert.equal(nameProblem(' finances  ET achats ', lists), 'taken');
  assert.equal(nameProblem('Finances et achats', lists, 'a'), '');
  assert.equal(nameProblem('CODIR', lists), '');
  const id = newListId(lists, () => 0);
  assert.match(id, /^l[0-9a-z]{6}$/);
  const draws = [0, 0.5];
  assert.notEqual(newListId([{ id }], () => draws.shift() ?? 0.9), id, 'un identifiant pris n\'est pas rendu');
  assert.deepEqual(blankList([], '  Neuve ').include, []);
});

test('ce que la fenêtre montre devient UNE ligne : la structure vue, restreinte par chaque filtre actif, jamais la recherche', () => {
  const lines = linesFromView({ node: FINANCES, filters: { Contrat: new Set(['Titulaire']), Vide: new Set(), '@L0': new Set(['Pôle Ressources']) },
    labelOf: key => ({ Contrat: 'Contrat de travail', '@L0': 'Pôle' })[key] || key });
  assert.deepEqual(lines, [{ kind: 'node', node: FINANCES, below: true, where: [{ key: 'Contrat', label: 'Contrat de travail', values: ['Titulaire'] },
    { key: '@L0', label: 'Pôle', values: ['Pôle Ressources'] }] }]);
  assert.deepEqual(linesFromView({ node: '', filters: {}, labelOf: String }), [{ kind: 'node', node: '', below: true }], 'la racine seule : tout l\'annuaire, sans « where »');
  const [line] = lines;
  assert.deepEqual(dropWhere(lines, 0, 'Contrat', 'Titulaire')[0].where.map(tag => tag.key), ['@L0']);
  assert.equal('where' in dropWhere(dropWhere(lines, 0, 'Contrat', 'Titulaire'), 0, '@L0', 'Pôle Ressources')[0], false, 'la dernière restriction retirée laisse la structure seule');
  assert.deepEqual(dropWhere([{ kind: 'person', row: 1, name: '' }], 0, 'x', 'y'), [{ kind: 'person', row: 1, name: '' }]);
  assert.notEqual(lineKey(line), lineKey({ ...line, where: [] }), 'la même structure avec et sans restriction : deux lignes');
  const read = readLists([{ id: 'a', name: 'A', include: [{ kind: 'node', node: POLE, where: [{ key: 'Contrat', values: ['Titulaire', 'Titulaire'] }, { key: 'Contrat', values: ['Autre'] },
    { key: '', values: ['x'] }, { key: 'Site', values: [] }, null, 'texte'] }] }]);
  assert.deepEqual(read[0].include, [{ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: '', values: ['Titulaire'] }] }], 'une restriction mal écrite est ignorée');
});

test('une structure restreinte par des tags ne garde que les personnes qui ont les deux : « et » ; les lignes entre elles : « ou »', async () => {
  const { ctx } = await opened();
  const names = line => named(holdersOf(line, ctx).people, 'Camille Durand', 'Inès Marchand', 'Nathan Roussel', 'Louis Girard', 'Emma Rolland', 'Yanis Morel').sort();
  assert.deepEqual(names({ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: 'Contrat', values: ['Contractuelle'] }] }), ['Inès Marchand']);
  assert.deepEqual(names({ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: 'Contrat', values: ['Contractuelle', 'Titulaire'] },
    { key: 'Competences', label: 'Compétences', values: ['Marchés publics'] }] }), ['Camille Durand', 'Inès Marchand'], 'des valeurs d\'un même champ : « ou » ; des champs : « et »');
  assert.deepEqual(names({ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: 'Contrat', values: ['Stagiaire'] }] }), []);
  assert.equal(holdersOf({ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: 'Contrat', values: ['Stagiaire'] }] }, ctx).issue, 'empty');
  const union = resolveList(list([{ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: 'Contrat', values: ['Contractuelle'] }] },
    { kind: 'person', row: 5, name: 'Emma Rolland' }]), ctx);
  assert.deepEqual(union.members.map(person => person.name), ['Inès Marchand', 'Emma Rolland'].sort((a, b) => ctx.order.get(ctx.people.find(p => p.name === a).row) - ctx.order.get(ctx.people.find(p => p.name === b).row)));
  assert.equal(lineLabel({ kind: 'node', node: POLE, below: true, where: [{ key: 'Contrat', label: 'Contrat', values: ['Contractuelle'] }] }, ctx), 'Pôle Ressources · Contrat : Contractuelle');
});

test('structure, tag, poste, personne : chaque ligne désigne ses personnes d\'après l\'annuaire lu', async () => {
  const { ctx, read } = await opened();
  const who = line => named(holdersOf(line, ctx).people, 'Camille Durand', 'Inès Marchand', 'Nathan Roussel', 'Louis Girard', 'Emma Rolland', 'Yanis Morel');
  assert.deepEqual(who({ kind: 'node', node: POLE, below: true }).sort(), ['Camille Durand', 'Emma Rolland', 'Inès Marchand', 'Nathan Roussel']);
  assert.deepEqual(who({ kind: 'node', node: POLE, below: false }), ['Emma Rolland'], 'sans ce qui est dessous : la structure seule');
  assert.deepEqual(who({ kind: 'node', node: '', below: true }).length, 6, 'la racine : tout l\'annuaire');
  assert.deepEqual(who({ kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Contractuelle'] }), ['Inès Marchand']);
  assert.deepEqual(who({ kind: 'tag', key: 'Competences', label: 'Compétences', values: ['Budget', 'Pilotage'] }).sort(), ['Camille Durand', 'Louis Girard'], '« ou » entre valeurs');
  assert.deepEqual(who({ kind: 'post', title: 'Directeur des finances', node: FINANCES }), ['Nathan Roussel']);
  assert.deepEqual(who({ kind: 'post', title: 'Directeur des finances', node: '' }), ['Nathan Roussel'], 'partout');
  assert.deepEqual(who({ kind: 'person', row: read.people.find(person => person.name === 'Yanis Morel').row, name: 'Yanis' }), ['Yanis Morel']);
});

test('une structure dont le nom en commence un autre ne la prend pas : la frontière est le séparateur', () => {
  const levels = [{ label: 'Pôle', path: ['P'] }];
  const people = [{ row: 1, name: 'A', email: 'a@x.fr', title: 'Chef', levels: ['B'], fields: {} }, { row: 2, name: 'B', email: 'b@x.fr', title: 'Chef', levels: ['Beta'], fields: {} }];
  const ctx = listContext({ people, tree: buildTree(people, levels, 'Racine'), levels });
  assert.deepEqual(holdersOf({ kind: 'post', title: 'Chef', node: nodeId(people[0], levels) }, ctx).people.map(person => person.row), [1]);
  assert.deepEqual(holdersOf({ kind: 'node', node: nodeId(people[0], levels), below: true }, ctx).people.map(person => person.row), [1]);
});

test('un poste suit son titulaire, une personne reste ; un poste vacant et une personne partie restent dans la liste, avec leur raison', async () => {
  const { ctx, read } = await opened();
  const nathan = read.people.find(person => person.name === 'Nathan Roussel');
  const succession = list([{ kind: 'post', title: 'Directeur des finances', node: FINANCES }, { kind: 'person', row: nathan.row, name: 'Nathan Roussel' }]);
  const before = resolveList(succession, ctx);
  assert.deepEqual(before.addresses, ['nathan.roussel@exemple.fr']);
  assert.deepEqual(before.rows.map(row => [row.line, row.also]), [[0, [1]]], 'la même personne par deux lignes n\'est comptée qu\'une fois');
  // Nathan change de poste ; quelqu'un d'autre prend le poste de directeur des finances, dans la même structure.
  const people = read.people.map(person => (person.row === nathan.row ? { ...person, title: 'Conseiller' } : person)).concat([{ ...nathan, row: 99, name: 'Nouvelle Arrivée',
    email: 'nouvelle.arrivee@exemple.fr', title: 'Directeur des finances' }]);
  const later = resolveList(succession, listContext({ people, tree: buildTree(people, read.config.levels, 'Principal'), levels: read.config.levels }));
  assert.deepEqual(later.members.map(person => person.name), ['Nathan Roussel', 'Nouvelle Arrivée'], 'le poste suit la nouvelle personne, la personne reste');
  assert.deepEqual(later.addresses.sort(), ['nathan.roussel@exemple.fr', 'nouvelle.arrivee@exemple.fr']);
  const vacant = resolveList(list([{ kind: 'post', title: 'Directeur des finances', node: FINANCES }, { kind: 'person', row: 4242, name: 'Partie' }]),
    listContext({ people: people.filter(person => person.row !== 99 && person.row !== nathan.row), tree: buildTree(people.filter(person => person.row !== 99 && person.row !== nathan.row),
      read.config.levels, 'Principal'), levels: read.config.levels }));
  assert.deepEqual(vacant.members, []);
  assert.deepEqual(vacant.rows.map(row => [row.person, row.line, row.issue]), [[null, 0, 'vacant'], [null, 1, 'gone']], 'chaque ligne vide reste, avec sa raison');
  assert.equal(vacant.vacant, 2);
  assert.deepEqual(vacant.lines.map(line => line.issue), ['vacant', 'gone']);
});

test('« sauf » retire des personnes, quelle que soit la ligne qui les amène ; une structure absente est « introuvable »', async () => {
  const { ctx } = await opened();
  const got = resolveList(list([{ kind: 'node', node: POLE, below: true }, { kind: 'node', node: '\u001f0:Pôle Disparu', below: true }],
    [{ kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Contractuelle'] }, { kind: 'person', row: 5, name: 'Emma Rolland' }]), ctx);
  assert.deepEqual(got.members.map(person => person.name), ['Camille Durand', 'Nathan Roussel']);
  assert.deepEqual(got.lines.map(line => [line.count, line.issue]), [[2, null], [0, 'gone']]);
  assert.deepEqual(got.except.map(each => each.people.length), [1, 1]);
  assert.equal(got.vacant, 1);
});

test('les adresses : sans doublon, et les membres sans adresse sont dits', async () => {
  const { ctx } = await opened();
  const all = resolveList(list([{ kind: 'node', node: '', below: true }]), ctx);
  assert.equal(all.members.length, 6);
  assert.deepEqual(all.noAddress.map(person => person.name), ['Yanis Morel']);
  assert.equal(all.addresses.length, 5);
  const twin = { row: 77, name: 'Camille D.', email: 'CAMILLE.durand@exemple.fr', title: '', levels: ['', '', ''], fields: {} };
  const people = [...ctx.people, twin];
  const doubled = resolveList(list([{ kind: 'node', node: '', below: true }]), listContext({ people, tree: buildTree(people, ctx.levels, 'Principal'), levels: ctx.levels }));
  assert.equal(doubled.members.length, 7);
  assert.equal(doubled.addresses.length, 5, 'une adresse écrite deux fois, à la casse près, n\'est écrite qu\'une fois');
});

test('les choix d\'une ligne : structures du haut vers le bas, postes avec leur structure (et « partout » quand un intitulé est dans plusieurs)', async () => {
  const { ctx, read } = await opened();
  const nodes = listNodes(read.tree);
  assert.deepEqual(nodes[0], { id: '', label: 'Principal', count: 6, depth: 0 });
  assert.ok(nodes.some(node => node.id === FINANCES && node.label === 'Pôle Ressources › Direction des finances' && node.depth >= 1));
  assert.equal(nodePath(FINANCES), 'Pôle Ressources › Direction des finances');
  assert.equal(lineLabel({ kind: 'node', node: FINANCES, below: true }, ctx), 'Pôle Ressources › Direction des finances');
  assert.equal(lineLabel({ kind: 'person', row: 3, name: 'Ancien nom' }, ctx), 'Nathan Roussel', 'le nom d\'aujourd\'hui quand la personne existe');
  assert.equal(lineLabel({ kind: 'person', row: 4242, name: 'Partie' }, ctx), 'Partie');
  assert.equal(lineLabel({ kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['A', 'B'] }, ctx), 'Contrat : A, B');
  const same = [{ row: 1, title: 'Chef', levels: ['A'] }, { row: 2, title: 'Chef', levels: ['B'] }, { row: 3, title: '', levels: ['A'] }];
  const posts = listPosts(same, [{}]);
  assert.deepEqual(posts.map(post => [post.title, nodePath(post.node), post.count]), [['Chef', '', 2], ['Chef', 'A', 1], ['Chef', 'B', 1]]);
});

test('écrire une liste ne réécrit que la colonne de la définition, et relit la ligne avant d\'écrire : deux administrateurs ne s\'écrasent pas', async () => {
  const { grist, annuaire } = await opened();
  const one = store(grist);
  const two = store(grist);
  const a = { id: 'a', name: 'Finances', include: [{ kind: 'node', node: FINANCES, below: true }], except: [] };
  const b = { id: 'b', name: 'CODIR', include: [{ kind: 'post', title: 'Directeur des finances', node: '' }], except: [] };
  const before = grist.actions.length;
  assert.deepEqual((await one.updateLists(annuaire, upsertList(a))).map(each => each.id), ['a']);
  assert.deepEqual((await two.updateLists(annuaire, upsertList(b))).map(each => each.id), ['a', 'b'], 'la seconde écriture part de la ligne relue, pas de la lecture ancienne');
  const written = grist.actions.slice(before);
  assert.deepEqual(written.map(action => [action[0], action[1]]), [['UpdateRecord', 'GFS_Directories'], ['UpdateRecord', 'GFS_Directories']]);
  assert.deepEqual(Object.keys(written[0][3]), ['Config'], 'une seule colonne : jamais une colonne absente');
  const [again] = await store(grist).list();
  assert.deepEqual(again.config.lists, [a, b]);
  assert.equal(again.config.name, 'Nom', 'le reste de la définition est gardé');
  assert.deepEqual((await one.updateLists(annuaire, upsertList({ ...a, name: 'Finances et achats' }))).map(each => each.name), ['Finances et achats', 'CODIR']);
  assert.deepEqual((await one.updateLists(annuaire, removeList('b'))).map(each => each.id), ['a']);
});

test('écrire une liste dans un annuaire qui n\'existe plus : l\'erreur le dit, rien n\'est créé', async () => {
  const { grist, annuaire } = await opened();
  await store(grist).updateLists(annuaire, upsertList({ id: 'a', name: 'A', include: [], except: [] }));
  await assert.rejects(store(grist).updateLists({ ...annuaire, row: 4242 }, upsertList({ id: 'b', name: 'B', include: [], except: [] })), MissingTable);
  assert.deepEqual((await store(world()).list()), []);
  await assert.rejects(store(world()).updateLists(annuaire, upsertList({ id: 'b', name: 'B', include: [], except: [] })), MissingTable);
});

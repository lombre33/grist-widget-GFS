// Qui modifie une fiche (js/annuaire/annuaire-edit-rights.js, retour du porteur du 25/11 : « par défaut les administrateurs, mais aussi chacun sa propre fiche,
// les personnes de son niveau hiérarchique avec en option celles du niveau en dessous, ou un rôle désigné »). La règle de GFS, essayée sans page : le dessin du
// bouton grisé se mesure sous Firefox (test/annuaire-droits-firefox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../js/i18n/i18n.js';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { editRight, editorRows, activeRules, editWhy, editGroup, inGroup, groupsOfPerson, ficheGroups } from '../js/annuaire/annuaire-edit-rights.js';
import { nodeId, buildTree } from '../js/annuaire/annuaire-model.js';

const LEVELS = [{ label: 'Pôle', path: ['Pole'] }, { label: 'Direction', path: ['Direction'] }, { label: 'Service', path: ['Service'] }];
const person = (row, email, ...levels) => ({ row, name: `Personne ${row}`, email, levels: [levels[0] || '', levels[1] || '', levels[2] || ''] });
const PEOPLE = [
  person(1, 'a@exemple.fr', 'Ressources', 'Finances', 'Paie'), person(2, 'b@exemple.fr', 'Ressources', 'Finances', 'Paie'),
  person(3, 'c@exemple.fr', 'Ressources', 'Finances', 'Achats'), person(4, 'd@exemple.fr', 'Ressources', 'Finances'),
  person(5, 'e@exemple.fr', 'Ressources', 'Personnel', 'Recrutement'), person(6, 'f@exemple.fr', 'Recherche', 'Finances', 'Paie'),
  person(7, 'g@exemple.fr'), person(8, 'h@exemple.fr', 'Ressources', '', 'Paie'),
];
const config = edit => readConfig({ levels: LEVELS, edit });
const NO_GROUP = { name: '', node: '', scope: 'below' }; // aucun groupe désigné : la valeur lue par défaut
const can = (who, whom, edit, extra = {}) => editRight(PEOPLE.find(each => each.row === whom), { identity: PEOPLE.find(each => each.row === who).email, people: PEOPLE,
  config: config(edit), ...extra }).can;

test('par défaut, seuls les administrateurs modifient une fiche, et nul autre ne se sait propriétaire', () => {
  assert.deepEqual(readConfig({}).edit, { self: false, level: '', role: '', group: NO_GROUP });
  assert.deepEqual(editRight(PEOPLE[0], { admin: true, config: config({}), people: PEOPLE }), { can: true, rule: 'admin' });
  assert.equal(can(1, 1, {}), false, 'sa propre fiche non plus : seule la règle « chacun la sienne » l\'ouvre');
  assert.equal(can(1, 2, {}), false);
  assert.deepEqual(activeRules(config({})), []);
});

test('« chacun sa propre fiche » : la sienne seulement, retrouvée par son adresse (casse et espaces ignorés)', () => {
  assert.equal(can(1, 1, { self: true }), true);
  assert.equal(can(1, 2, { self: true }), false);
  assert.equal(editRight(PEOPLE[0], { identity: '  A@Exemple.fr ', people: PEOPLE, config: config({ self: true }) }).rule, 'self');
  assert.equal(editRight(PEOPLE[0], { identity: '', people: PEOPLE, config: config({ self: true }) }).can, false, 'sans adresse connue : personne n\'est reconnu');
  assert.equal(editRight(PEOPLE[0], { identity: 'inconnu@exemple.fr', people: PEOPLE, config: config({ self: true }) }).can, false, 'une adresse qui n\'est pas dans l\'annuaire non plus');
});

test('« son niveau » : les personnes du même nœud ; « et en dessous » : aussi celles des nœuds qui sont dessous, jamais au-dessus ni à côté', () => {
  const own = { level: 'own' };
  assert.equal(can(1, 2, own), true, 'même pôle, même direction, même service');
  assert.equal(editRight(PEOPLE[1], { identity: 'a@exemple.fr', people: PEOPLE, config: config(own) }).rule, 'own');
  assert.equal(can(1, 3, own), false, 'un autre service : pas de son nœud');
  assert.equal(can(1, 4, own), false, 'la direction est au-dessus de son service');
  assert.equal(can(4, 1, own), false, 'sans « en dessous », la direction ne modifie pas ses services');
  const below = { level: 'below' };
  assert.equal(can(4, 1, below), true, 'la direction, avec « en dessous », modifie ses services');
  assert.equal(editRight(PEOPLE[0], { identity: 'd@exemple.fr', people: PEOPLE, config: config(below) }).rule, 'below');
  assert.equal(can(4, 3, below), true);
  assert.equal(can(4, 2, below), true);
  assert.equal(can(4, 5, below), false, 'une autre direction du même pôle : à côté, pas dessous');
  assert.equal(can(4, 6, below), false, 'une direction de même nom dans un autre pôle n\'est pas la sienne');
  assert.equal(can(1, 4, below), false, 'jamais vers le haut');
  assert.equal(can(4, 4, below), true, 'et le même nœud reste permis');
});

test('une personne sans niveau n\'a aucun droit de niveau, et un niveau sauté ne confond pas les nœuds', () => {
  assert.equal(nodeId(PEOPLE[6], config({}).levels), '');
  assert.equal(can(7, 7, { level: 'below' }), false, 'la racine n\'est pas un niveau : sinon elle modifierait tout le monde');
  assert.equal(can(7, 1, { level: 'below' }), false);
  assert.equal(can(8, 1, { level: 'own' }), false, 'le pôle et le service sans direction ne sont pas le nœud d\'un service complet');
  assert.equal(can(8, 8, { level: 'below' }), true);
  // le nœud d'une personne est celui que `buildTree` lui donne
  const tree = buildTree(PEOPLE, config({}).levels, 'Annuaire');
  const holder = tree.ch.flatMap(function walk(node) { return [node, ...node.ch.flatMap(walk)]; }).find(node => node.own.some(each => each.row === 8));
  assert.equal(holder.id, nodeId(PEOPLE[7], config({}).levels));
});

test('« postes et hiérarchie » éteint : plus de niveaux, donc plus de droit de niveau', () => {
  const off = readConfig({ levels: LEVELS, hierarchy: false, edit: { level: 'below' } });
  assert.equal(editRight(PEOPLE[0], { identity: 'd@exemple.fr', people: PEOPLE, config: off }).can, false);
});

test('« un rôle désigné » : les personnes dont la case oui/non est cochée modifient toutes les fiches', () => {
  const read = { config: config({ role: 'Gestionnaire' }), annuaire: { table: 'Personnes' },
    data: { Personnes: { id: [1, 2, 3, 4], Gestionnaire: [false, true, null, true] } } };
  assert.deepEqual([...editorRows(read)], [2, 4], 'seules les cases vraiment cochées comptent (une case vide non)');
  const editors = editorRows(read);
  assert.equal(can(2, 5, { role: 'Gestionnaire' }, { editors }), true);
  assert.equal(editRight(PEOPLE[4], { identity: 'b@exemple.fr', people: PEOPLE, config: read.config, editors }).rule, 'role');
  assert.equal(can(1, 5, { role: 'Gestionnaire' }, { editors }), false);
  assert.equal(can(3, 5, { role: 'Gestionnaire' }, { editors }), false, 'une case vide ne désigne personne');
  assert.deepEqual([...editorRows({ ...read, config: config({}) })], [], 'sans colonne de rôle : personne');
  assert.deepEqual([...editorRows({ ...read, data: { Personnes: { id: [1] } } })], [], 'une colonne absente de la table : personne, sans erreur');
});

test('les règles se cumulent, et la configuration lue et réécrite les garde', () => {
  assert.equal(can(1, 1, { self: true, level: 'own' }), true);
  assert.equal(can(1, 2, { self: true, level: 'own' }), true);
  assert.equal(can(1, 3, { self: true, level: 'own' }), false);
  const edit = { self: true, level: 'below', role: 'Gestionnaire' };
  assert.deepEqual(readConfig(writeConfig(config(edit))).edit, { ...edit, group: NO_GROUP });
  assert.deepEqual(activeRules(config(edit)), ['self', 'below', 'role']);
  assert.deepEqual(readConfig({ edit: { self: 'oui', level: 'tout', role: 3 } }).edit, { self: false, level: '', role: '', group: NO_GROUP }, 'une valeur inconnue : la règle par défaut');
});

test('la phrase du bouton grisé dit qui modifie, dans la langue de la personne', () => {
  const fr = createI18n('fr').t;
  const en = createI18n('en').t;
  assert.equal(editWhy(config({}), fr, 'fr'), fr('an.edit.whyAdmins'));
  assert.match(editWhy(config({}), fr, 'fr'), /administrateurs/);
  const all = config({ self: true, level: 'below', role: 'Gestionnaire' });
  const said = editWhy(all, fr, 'fr');
  assert.match(said, new RegExp(fr('an.edit.who.self')));
  assert.match(said, new RegExp(fr('an.edit.who.below')));
  assert.match(said, new RegExp(fr('an.edit.who.role')));
  assert.match(said, / et /, 'la liste se termine par « et »');
  assert.match(editWhy(all, en, 'en'), /, and |\band\b/, 'et en anglais « and »');
  assert.notEqual(editWhy(config({ level: 'own' }), fr, 'fr'), editWhy(config({ level: 'below' }), fr, 'fr'));
});

test('quand GFS ne connaît pas l\'adresse de la personne, la phrase le dit : c\'est ce qui l\'empêche d\'être reconnue', () => {
  const fr = createI18n('fr').t;
  const mine = config({ self: true });
  assert.equal(editWhy(mine, fr, 'fr', ''), `${editWhy(mine, fr, 'fr')} ${fr('an.edit.whyNoIdentity')}`);
  assert.equal(editWhy(mine, fr, 'fr', 'a@exemple.fr'), editWhy(mine, fr, 'fr'), 'une adresse connue : rien de plus');
  assert.equal(editWhy(config({}), fr, 'fr', ''), fr('an.edit.whyAdmins'), 'sans règle qui reconnaît quelqu\'un : rien de plus');
  assert.equal(editWhy(config({ role: 'Gestion' }), fr, 'fr', ''), editWhy(config({ role: 'Gestion' }), fr, 'fr'), 'le rôle désigné se reconnaît aussi à l\'adresse : rien de plus ici');
});

// ---------- « Personnes d'un groupe » (03/12, suite des groupes de l'organigramme) ----------

const FINANCES = { name: 'Finances', node: '\u001f0:Ressources\u001f1:Finances', scope: 'below' };

test('le groupe désigné se lit et se réécrit, jamais à moitié : sans nom ou sans nœud, aucun groupe', () => {
  const edit = { self: false, level: '', role: '', group: FINANCES };
  assert.deepEqual(readConfig(writeConfig(config(edit))).edit.group, FINANCES);
  assert.equal(editGroup(config(edit)), 'Finances');
  assert.deepEqual(readConfig({ edit: { group: { name: 'Finances', node: '\u001f0:Ressources', scope: 'only' } } }).edit.group,
    { name: 'Finances', node: '\u001f0:Ressources', scope: 'only' });
  for (const half of [{ name: 'Finances' }, { node: FINANCES.node }, { name: 'Finances', node: 'Ressources' }, { name: 3, node: FINANCES.node }, 'Finances', null]) {
    assert.deepEqual(readConfig({ edit: { group: half } }).edit.group, NO_GROUP, JSON.stringify(half));
  }
  assert.equal(readConfig({ edit: { group: { ...FINANCES, scope: 'autre' } } }).edit.group.scope, 'below', 'une portée inconnue : le niveau et dessous');
  assert.deepEqual(activeRules(config({ self: true, group: FINANCES })), ['self', 'group'], 'la règle du groupe vient après les autres dans le réglage');
});

test('« les personnes d\'un groupe » : celles du niveau du groupe, avec ce qui est dessous ; « ce niveau seulement » : lui seul ; jamais le niveau voisin de même nom', () => {
  const group = { group: FINANCES };
  for (const who of [1, 2, 3, 4]) assert.equal(can(who, 5, group), true, `la personne ${who} est dans « Ressources › Finances »`);
  assert.equal(can(5, 1, group), false, 'une autre direction du même pôle n\'en est pas');
  assert.equal(can(6, 1, group), false, 'la « Finances » de Recherche, de même nom, n\'en est pas');
  assert.equal(can(7, 1, group), false, 'une personne sans niveau n\'en est pas');
  assert.equal(editRight(PEOPLE[4], { identity: 'a@exemple.fr', people: PEOPLE, config: config(group) }).rule, 'group');
  const only = { group: { ...FINANCES, scope: 'only' } };
  assert.equal(can(4, 5, only), true, 'rangée à la direction elle-même');
  assert.equal(can(1, 5, only), false, 'un service de la direction n\'est plus dans le groupe');
  assert.equal(can(1, 1, { self: true, group: only.group }), true, 'les règles se cumulent');
  assert.equal(can(5, 5, group), false, 'sans la règle « chacun sa fiche », un membre n\'est pas hors du groupe');
  assert.equal(inGroup(PEOPLE[0], { node: '\u001f0:Ress', scope: 'below' }, config({}).levels), false, '« Ress » n\'est pas le début d\'un niveau « Ressources »');
  assert.equal(inGroup(PEOPLE[0], { node: '', scope: 'below' }, config({}).levels), false, 'un groupe sans nœud n\'a personne');
});

test('la phrase du bouton grisé nomme le groupe, dans les deux langues', () => {
  const fr = createI18n('fr').t, en = createI18n('en').t;
  assert.match(editWhy(config({ group: FINANCES }), fr, 'fr'), /groupe « Finances »/);
  assert.match(editWhy(config({ group: FINANCES }), en, 'en'), /group “Finances”/);
  assert.match(editWhy(config({ group: FINANCES }), fr, 'fr', ''), new RegExp(fr('an.edit.whyNoIdentity')), 'le groupe aussi reconnaît la personne à son adresse');
});

test('la fiche dit les groupes d\'une personne par son adresse, avec leur origine ; sans droit de les lire, la fiche le dit sans les lire', () => {
  const groups = [{ name: 'Finances', org: { table: 'People', node: FINANCES.node, scope: 'below' }, source: '', members: ['a@exemple.fr', 'b@exemple.fr'] },
    { name: 'Achats', org: null, source: '', members: ['a@exemple.fr'] }, { name: 'Contacts', org: null, source: 'Contacts', members: ['c@exemple.fr', 'a@exemple.fr'] }];
  assert.deepEqual(groupsOfPerson({ email: ' A@Exemple.fr ' }, groups), [{ name: 'Finances', kind: 'org' }, { name: 'Achats', kind: 'typed' }, { name: 'Contacts', kind: 'table' }]);
  assert.deepEqual(groupsOfPerson({ email: 'c@exemple.fr' }, groups), [{ name: 'Contacts', kind: 'table' }]);
  assert.deepEqual(groupsOfPerson({ email: '' }, groups), [], 'sans adresse, aucun groupe');
  assert.deepEqual(ficheGroups({ email: 'b@exemple.fr' }, { groups }), { state: 'list', items: [{ name: 'Finances', kind: 'org' }] });
  assert.deepEqual(ficheGroups({ email: 'z@exemple.fr' }, { groups }), { state: 'list', items: [] }, 'aucun groupe : la section le dit');
  assert.deepEqual(ficheGroups({ email: 'a@exemple.fr' }, { groups: false }), { state: 'locked', items: [] }, 'pas propriétaire : grisé, jamais lu');
  assert.deepEqual(ficheGroups({ email: 'a@exemple.fr' }, { groups: null }), { state: 'off', items: [] }, 'partage pas activé');
  assert.equal(ficheGroups({ email: 'a@exemple.fr' }, {}), null, 'une liste fusionnée ou une copie : pas de section');
  assert.equal(ficheGroups({ email: 'a@exemple.fr' }, null), null);
});

// L'onglet « Personnes » en code pur (js/sharing/people-control.js, js/sharing/manage-control.js ; 22/12) : ce que la fenêtre lit selon qui l'ouvre (un propriétaire, un
// administrateur du document ou d'un espace, un éditeur sans rôle), les fichiers dont la personne est l'auteur, le choix d'une personne. Les mêmes rôles se mesurent
// dans un vrai Grist (labo/run-acces-personne-lecture.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ManageControl } from '../js/sharing/manage-control.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const CAM = 'cam@example.com';
const table = columns => ({ id: Object.values(columns)[0].map((_, at) => at + 1), ...columns });
const plans = { close: { ok: true }, open: { ok: false, reason: 'none' }, shared: { ok: false }, 'remove-level': { ok: false }, sharing: { ok: false, reason: 'already' }, unsharing: { ok: true } };
const target = { table: 'Fichiers', prefix: 'gfs-fichiers:', id: null, author: 'GFS_Author', stamped: true };
const tables = {
  GFS_Shares: table({ Target: ['espace:direction', 'espace:direction', 'gfs-fichiers:1', '*'], Person: ['#Equipe', 'esp@example.com', CAM, 'doc@example.com'],
    PersonL: ['#equipe', 'esp@example.com', CAM, 'doc@example.com'], Right: ['ecriture', 'admin', 'lecture', 'admin'], Author: ['o@x.fr', 'o@x.fr', 'o@x.fr', 'o@x.fr'],
    AuthorOwner: [true, true, true, true], Valid: [true, true, true, true], Active: [true, true, true, true] }),
  GFS_Groups: table({ Name: ['Equipe'], Count: [2], Source: [''], People: [`${CAM}\nesp@example.com`], Members: [['L', CAM, 'esp@example.com']] }),
  GFS_Spaces: table({ Key: ['direction'], Name: ['Direction'], Sees: [['L', CAM, 'esp@example.com']] }),
  GFS_Placement: table({ Target: ['gfs-fichiers:2'], Space: ['direction'], Folder: [''] }),
  GFS_Filing: table({ User: [CAM], App: [''], File: [''], Folder: ['Perso'] }),
  Fichiers: table({ Name: ['A', 'B', 'C'], GFS_Author: [CAM, CAM, 'autre@x.fr'], GFS_Folder: ['Perso', '', ''] }),
};
const make = ({ owner = true, me = 'owner@example.com', extra = {}, written = [] } = {}) => new ManageControl({
  t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [], identity: () => me, targets: () => [target],
  reader: { owner: async () => owner, raw: async () => ({ tables: [], columns: [], resources: [{ id: 1, tableId: 'Salaires' }],
    rules: [{ resource: 1, aclFormula: `user.Email == "${CAM}"`, memo: '' }] }) },
  writer: { plansFrom: () => plans, plans: async () => plans }, files: () => [{ key: 'gfs-fichiers:1', name: 'Contrat.pdf' }],
  port: { doc: { fetchTable: async name => { if (!tables[name]) throw new Error('absente'); return tables[name]; }, applyUserActions: async actions => { written.push(actions); } } },
  ...extra,
});

test('un propriétaire lit les accès d\'une personne : ses groupes, ses espaces, ce qu\'on lui a donné, ce qu\'elle a créé, les règles à la main qui la citent', async () => {
  const control = make();
  const state = await control.load();
  assert.equal(state.owner, true);
  assert.equal(state.admin, undefined);
  const view = await control.people.read(state, CAM);
  assert.deepEqual(view.groups.map(group => group.name), ['Equipe']);
  assert.deepEqual(view.spaces.map(space => [space.key, space.right, space.through.map(line => line.who)]), [['direction', 'ecriture', ['#Equipe']]]);
  assert.deepEqual(view.received.map(item => [item.name, item.right]), [['Contrat.pdf', 'lecture']]);
  assert.deepEqual(view.created, { count: 2, shared: 0, folders: 1, inSpaces: { direction: 1 }, sharedFolders: 0, inMoi: 1 });
  assert.deepEqual(view.handRules, ['Salaires']);
});

test('un administrateur d\'espace : l\'onglet est le sien, avec ses espaces seulement ; il ne lit ni les groupes ni les dossiers de « Moi »', async () => {
  const control = make({ owner: false, me: 'ESP@example.com' });
  const state = await control.load();
  assert.deepEqual([state.owner, state.admin, state.active], [false, { kind: 'spaces', keys: ['direction'] }, true]);
  const view = await control.people.read(state, CAM);
  assert.equal(view.membersKnown, false);
  assert.deepEqual(view.groups, []);
  assert.deepEqual(view.spaces.map(space => [space.key, space.unknownVia, space.candidates]), [['direction', true, ['Equipe']]]);
  assert.deepEqual(view.created, { count: 1, shared: 0, folders: 0, inSpaces: { direction: 1 }, sharedFolders: 0, inMoi: 0 });
  assert.deepEqual(view.handRules, []);
});

test('un administrateur du document lit toutes les lignes de partage ; un éditeur sans rôle ne lit que « à qui s\'adresser »', async () => {
  const doc = await make({ owner: false, me: 'doc@example.com' }).load();
  assert.deepEqual(doc.admin, { kind: 'document' });
  assert.equal(doc.shareRows.length, 4);
  const plain = await make({ owner: false, me: 'ed@example.com' }).load();
  assert.deepEqual([plain.owner, plain.admin, plain.active, plain.shareRows], [false, null, false, []]);
});

test('une adresse que GFS ne connaît pas encore : l\'administrateur n\'a pas d\'onglet (rien ne devine son adresse), jamais d\'erreur', async () => {
  const state = await make({ owner: false, me: '', extra: { rangement: { identify: async () => 'esp@example.com' } } }).load();
  assert.deepEqual(state.admin, { kind: 'spaces', keys: ['direction'] });
  assert.equal((await make({ owner: false, me: '' }).load()).admin, null);
});

test('choisir une personne : la liste propose les adresses connues, l\'annuaire et une adresse tapée ; celle qu\'on remplace n\'y est pas', async () => {
  const control = make();
  const state = await control.load();
  const seen = [];
  const answers = [CAM, { create: ' Neuve@Example.com ' }, '@annuaire', null];
  const choose = make({ extra: { pick: async options => { seen.push(options); return answers.shift(); }, pickPerson: async () => ({ email: 'Dir@Example.com' }) } });
  assert.equal(await choose.people.choose(state), CAM);
  const [first] = seen;
  assert.deepEqual(first.items.map(item => item.value), ['@annuaire', CAM, 'doc@example.com', 'esp@example.com', 'o@x.fr', 'owner@example.com']);
  assert.equal(first.create.refuse('pas une adresse'), t('people.pick.refuse'));
  assert.equal(first.create.refuse('ok@x.fr'), null);
  assert.equal(await choose.people.choose(state, { skip: [CAM] }), 'neuve@example.com');
  assert.deepEqual(seen[1].items.map(item => item.value).includes(CAM), false);
  assert.equal(seen[1].create.refuse(CAM.toUpperCase()), t('people.pick.same'));
  assert.equal(await choose.people.choose(state), 'dir@example.com');
  assert.equal(await choose.people.choose(state), null);
  void control;
});

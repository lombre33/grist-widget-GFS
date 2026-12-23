// « Accès d'une personne » en code pur (js/sharing/people-model.js ; 22/12) : ce que les lignes lues disent d'une adresse, et d'où vient chaque accès. Ce que chaque
// rôle lit pour de vrai se mesure dans un vrai Grist (labo/run-acces-personne-lecture.mjs) ; ici, des lignes comme Grist les rend.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessOf, adminScope, handRulesOf, inScope, lineOf, parseTarget, stronger } from '../js/sharing/people-model.js';
import { groupsOf } from '../js/sharing/sharing-model.js';

const CAM = 'cam@example.com';
const share = (id, target, who, right, extra = {}) => ({ id, Target: target, Person: who, PersonL: who.toLowerCase(), Right: right, Valid: true, Active: true,
  Author: 'owner@example.com', AuthorOwner: true, ...extra });
const groups = groupsOf([{ id: 1, Name: 'Equipe', People: `${CAM}\nesp@example.com`, Count: 2, Source: '', Members: ['L', CAM, 'esp@example.com'] },
  { id: 2, Name: 'Référents RH', Source: 'Equipes', Count: 2, Members: ['L', CAM, 'z@example.com'] },
  { id: 3, Name: 'PUI', Source: 'org:Personnes', Node: '0:PUI', Scope: '', Count: 5, Members: ['L', CAM, 'a@example.com'] },
  { id: 4, Name: 'Autres', People: 'x@example.com', Count: 1, Members: ['L', 'x@example.com'] }]);
const spaces = [{ id: 1, Key: 'direction', Name: 'Direction', Sees: ['L', CAM, 'esp@example.com'] }, { id: 2, Key: 'achats', Name: 'Achats', Sees: ['L', CAM] }];
const shares = [
  share(1, 'espace:direction', '#Equipe', 'ecriture'), share(2, 'espace:direction', 'esp@example.com', 'admin'), share(3, 'espace:achats', CAM, 'lecture'),
  share(4, 'dossier:direction/Budget', CAM, 'lecture'), share(5, 'essai:2', CAM, 'lecture', { Author: 'alex@example.com', AuthorOwner: false, End: 1798000000 }),
  share(6, '*', 'doc@example.com', 'admin'), share(7, 'dossier:moi:cam@example.com/Perso', 'lea@example.com', 'lecture', { Author: CAM, AuthorOwner: false }),
  share(8, 'espace:direction', CAM, 'aucun'), share(9, 'espace:achats', 'ed@example.com', 'lecture', { Author: CAM, AuthorOwner: true }),
  share(10, 'dossier:moi:alex@example.com//12', CAM, 'ecriture', { Author: 'alex@example.com', AuthorOwner: false }), share(11, '*', '@editeurs', 'lecture')];

test('une cible dit ce qu\'elle vise : la racine, un espace, un dossier d\'espace, un dossier de « Moi » (chemin ou numéro) ou un fichier', () => {
  assert.deepEqual(parseTarget('*'), { kind: 'root' });
  assert.deepEqual(parseTarget('espace:direction'), { kind: 'space', space: 'direction' });
  assert.deepEqual(parseTarget('dossier:direction/Budget/2027'), { kind: 'folder', space: 'direction', path: 'Budget/2027' });
  assert.deepEqual(parseTarget('dossier:moi:Cam@Example.com/Perso'), { kind: 'moi', owner: CAM, id: '', path: 'Perso' });
  assert.deepEqual(parseTarget('dossier:moi:cam@example.com//12'), { kind: 'moi', owner: CAM, id: '12', path: '' });
  assert.deepEqual(parseTarget('essai:2'), { kind: 'file' });
  assert.equal(stronger('lecture', 'admin'), 'admin');
  assert.equal(stronger('ecriture', 'lecture'), 'ecriture');
});

test('un propriétaire : les groupes de la personne et d\'où ils viennent (saisi, table, organigramme), sans ceux où elle n\'est pas', () => {
  const view = accessOf({ person: ` ${CAM.toUpperCase()} `, shares, groups, membersKnown: true, spaces });
  assert.equal(view.person, CAM);
  assert.deepEqual(view.groups.map(group => [group.name, group.origin, group.source, group.opens]),
    [['Equipe', 'typed', '', 1], ['PUI', 'org', 'Personnes', 0], ['Référents RH', 'table', 'Equipes', 0]]);
});

test('les espaces : directe, par un groupe, exception « Aucun accès », dossiers donnés ; l\'exception ne compte pas pour le droit', () => {
  const view = accessOf({ person: CAM, shares, groups, membersKnown: true, spaces });
  const [achats, direction] = view.spaces;
  assert.deepEqual([achats.key, achats.name, achats.right, achats.direct.id, achats.through.length], ['achats', 'Achats', 'lecture', 3, 0]);
  assert.deepEqual([direction.key, direction.right, direction.direct, direction.through.map(line => line.who), direction.exception.id, direction.folders.map(line => line.path)],
    ['direction', 'ecriture', null, ['#Equipe'], 8, ['Budget']]);
  assert.equal(direction.unknownVia, false);
});

test('« Partagé avec cette personne » : un fichier donné par quelqu\'un d\'autre, avec sa fin d\'accès ; un dossier de « Moi » d\'un autre ; pas les lignes d\'espace', () => {
  const view = accessOf({ person: CAM, shares, groups, membersKnown: true, spaces, names: { file: key => (key === 'essai:2' ? 'Contrat.pdf' : ''), folder: () => 'Budget' } });
  assert.deepEqual(view.received.map(item => [item.kind, item.name, item.right, item.by, item.end]),
    [['file', 'Contrat.pdf', 'lecture', 'alex@example.com', 1798000000], ['moi', 'Budget', 'ecriture', 'alex@example.com', null]]);
  assert.deepEqual(view.exceptions.map(line => line.id), [8]);
});

test('ce que la personne a donné : ses lignes, avec le nom de la cible ; ses dossiers de « Moi » partagés se comptent à part', () => {
  const view = accessOf({ person: CAM, shares: [...shares, share(12, 'essai:2', 'lea@example.com', 'lecture')], groups, membersKnown: true, spaces,
    created: [{ key: 'essai:2', space: '', folder: 'Perso' }, { key: 'essai:3', space: 'direction', folder: '' }] });
  assert.deepEqual(view.given.map(line => [line.id, line.label, line.authorOwner]), [[9, 'Achats', true]]);
  assert.deepEqual(view.created, { count: 2, shared: 1, folders: 1, inSpaces: { direction: 1 }, sharedFolders: 1, inMoi: 1 });
});

test('quelqu\'un qui ne lit pas les groupes : aucun groupe, mais un espace qui la voit sans ligne à son adresse dit ses candidats', () => {
  const lines = [share(1, 'espace:direction', '#Equipe', 'ecriture'), share(2, 'espace:direction', 'esp@example.com', 'admin'), share(3, 'espace:direction', '#Autres', 'lecture')];
  const view = accessOf({ person: CAM, shares: lines, groups: [], membersKnown: false, spaces: [spaces[0]], scope: { kind: 'spaces', keys: ['direction'] } });
  assert.deepEqual(view.groups, []);
  assert.equal(view.spaces.length, 1);
  const [direction] = view.spaces;
  assert.deepEqual([direction.direct, direction.right, direction.seen, direction.unknownVia, direction.candidates], [null, '', true, true, ['Equipe', 'Autres']]);
});

test('un administrateur d\'espace compte les lignes de ses espaces et de leurs dossiers, ni un partage de fichier, ni un autre espace, ni un dossier de « Moi »', () => {
  const view = accessOf({ person: CAM, shares, groups: [], membersKnown: false, spaces: [spaces[0]], scope: { kind: 'spaces', keys: ['direction'] } });
  assert.deepEqual(view.spaces.map(space => [space.key, space.folders.map(line => line.target)]), [['direction', ['dossier:direction/Budget']]]);
  assert.deepEqual([view.received.length, view.given.length], [0, 0]);
  const scope = { kind: 'spaces', keys: ['direction'] };
  const kept = target => inScope(scope, lineOf(share(1, target, CAM, 'lecture')));
  assert.deepEqual(['espace:direction', 'dossier:direction/Budget', 'dossier:direction/', 'dossier:direction'].map(kept), [true, true, true, true]);
  assert.deepEqual(['espace:achats', 'dossier:achats/Budget', 'dossier:moi:cam@example.com/Perso', 'essai:2', '*'].map(kept), [false, false, false, false, false]);
  assert.equal(inScope({ kind: 'document' }, lineOf(share(1, 'dossier:achats/Budget', CAM, 'lecture'))), true);
  assert.equal(inScope(null, lineOf(share(1, 'essai:2', CAM, 'lecture'))), true);
});

test('qui administre quoi : une ligne `*` en administration, ou une ligne par espace ; une ligne non valide ou terminée ne compte pas', () => {
  assert.deepEqual(adminScope(shares, 'DOC@example.com'), { kind: 'document' });
  assert.deepEqual(adminScope(shares, 'esp@example.com'), { kind: 'spaces', keys: ['direction'] });
  assert.equal(adminScope(shares, CAM), null);
  assert.equal(adminScope([share(1, '*', 'x@y.fr', 'admin', { Valid: false })], 'x@y.fr'), null);
  assert.equal(adminScope([share(1, '*', 'x@y.fr', 'admin', { Active: false })], 'x@y.fr'), null);
  assert.equal(adminScope(shares, ''), null);
});

test('les règles écrites à la main qui citent l\'adresse : les tables qu\'elles visent ; une règle de GFS n\'est jamais comptée', () => {
  const raw = { resources: [{ id: 1, tableId: 'Salaires' }, { id: 2, tableId: '*' }, { id: 3, tableId: 'GFS_Shares' }],
    rules: [{ resource: 1, aclFormula: `user.Email == "${CAM}"`, memo: '' }, { resource: 2, aclFormula: `user.Email in ["${CAM.toUpperCase()}"]`, memo: 'à moi' },
      { resource: 3, aclFormula: `user.Email == "${CAM}"`, memo: 'GFS : Partages · les propriétaires tiennent les groupes' }, { resource: 1, aclFormula: 'user.Access in [OWNER]', memo: '' }] };
  assert.deepEqual(handRulesOf(raw, CAM), ['*', 'Salaires']);
  assert.deepEqual(handRulesOf(raw, 'autre@example.com'), []);
  assert.deepEqual(handRulesOf(null, CAM), []);
});

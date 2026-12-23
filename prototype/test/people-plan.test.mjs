// « Accès d'une personne », lot 2 (22/12 ; contrats 11.7, point 13.q) : les plans de js/sharing/people-plan.js, du code pur. Chaque test dit ce qui s'écrit, ou ce
// qui est refusé. Les droits d'écriture de chaque rôle ont été MESURÉS dans un vrai Grist (labo/run-acces-personne-ecriture.mjs, faits vérifiés 349).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEditGroup, canWriteLine, givenLost, memberList, planException, planExceptionRemove, planGroupMember, planRemoveLine, planReplaceLine } from '../js/sharing/people-plan.js';
import { lineOf } from '../js/sharing/people-model.js';

const row = (id, target, who, right, extra = {}) => ({ id, Target: target, Person: who, PersonL: who.toLowerCase(), Right: right, Download: false, End: null, Valid: true,
  Active: true, Author: 'o@x.fr', AuthorOwner: true, ...extra });
const CAM = 'cam@example.com';
const LEA = 'lea@example.com';

test('un propriétaire et un administrateur du document écrivent toute ligne ; un administrateur d\'espace celles de ses espaces et de leurs dossiers, rien d\'autre', () => {
  const space = lineOf(row(1, 'espace:direction', CAM, 'lecture'));
  const other = lineOf(row(2, 'espace:achats', CAM, 'lecture'));
  const folder = lineOf(row(3, 'dossier:direction/Budget', CAM, 'lecture'));
  const elsewhere = lineOf(row(5, 'dossier:achats/Budget', CAM, 'lecture'));
  const mine = lineOf(row(6, 'dossier:moi:cam@example.com/Perso', LEA, 'lecture'));
  const file = lineOf(row(4, 'essai:2', CAM, 'lecture'));
  assert.ok([space, other, folder, elsewhere, mine, file].every(line => canWriteLine({ owner: true }, line)));
  assert.ok([space, other, folder, elsewhere, mine, file].every(line => canWriteLine({ owner: false, admin: { kind: 'document' } }, line)));
  const spaces = { owner: false, admin: { kind: 'spaces', keys: ['direction'] } };
  assert.equal(canWriteLine(spaces, space), true);
  assert.equal(canWriteLine(spaces, other), false, 'pas l\'espace d\'un autre');
  assert.equal(canWriteLine(spaces, folder), true, 'les dossiers de son espace sont à lui (23/12 : js/sharing/admins-step.js)');
  assert.equal(canWriteLine(spaces, elsewhere), false, 'pas un dossier de l\'espace d\'un autre');
  assert.equal(canWriteLine(spaces, mine), false, 'un dossier de « Moi » n\'a pas d\'espace');
  assert.equal(canWriteLine(spaces, file), false);
  assert.equal(canWriteLine({ owner: false, admin: null }, space), false, 'un éditeur sans rôle n\'écrit rien');
});

test('seul un propriétaire change un groupe, et seulement un groupe tapé dans GFS', () => {
  assert.equal(canEditGroup({ owner: true }, { origin: 'typed' }), true);
  assert.equal(canEditGroup({ owner: true }, { origin: 'table' }), false);
  assert.equal(canEditGroup({ owner: true }, { origin: 'org' }), false);
  assert.equal(canEditGroup({ owner: false, admin: { kind: 'document' } }, { origin: 'typed' }), false);
});

test('retirer une ligne : un seul RemoveRecord', () => {
  assert.deepEqual(planRemoveLine(lineOf(row(7, 'espace:direction', CAM, 'lecture'))), { ok: true, actions: [['RemoveRecord', 'GFS_Shares', 7]] });
  assert.equal(planRemoveLine(null).ok, false);
});

test('remplacer : la ligne passe à l\'autre adresse, UpdateRecord de Person seulement (jamais l\'auteur, la fin ni le téléchargement)', () => {
  const line = lineOf(row(7, 'espace:direction', CAM, 'lecture', { End: 1900000000, Download: true }));
  const plan = planReplaceLine({ line, to: ' Lea@Example.com ', shares: [row(7, 'espace:direction', CAM, 'lecture')] });
  assert.deepEqual(plan, { ok: true, merge: null, actions: [['UpdateRecord', 'GFS_Shares', 7, { Person: 'Lea@Example.com' }]] });
  assert.equal(JSON.stringify(plan.actions).includes('Author'), false);
});

test('remplacer par la même personne, ou sans personne : refusé', () => {
  const line = lineOf(row(7, 'espace:direction', CAM, 'lecture'));
  assert.deepEqual(planReplaceLine({ line, to: CAM.toUpperCase(), shares: [] }), { ok: false, reason: 'same' });
  assert.equal(planReplaceLine({ line, to: '', shares: [] }).ok, false);
});

test('remplacer quand l\'autre a déjà une ligne sur la même cible : le droit le plus fort, la fin la plus lointaine (ou aucune), le téléchargement ; la ligne remplacée part', () => {
  const line = lineOf(row(7, 'espace:direction', CAM, 'ecriture', { End: 1900000000, Download: true }));
  const twin = row(8, 'espace:direction', LEA, 'lecture', { End: 1800000000 });
  const plan = planReplaceLine({ line, to: LEA, shares: [row(7, 'espace:direction', CAM, 'ecriture'), twin] });
  assert.equal(plan.ok, true);
  assert.equal(plan.merge.right, 'ecriture');
  assert.deepEqual(plan.actions, [['UpdateRecord', 'GFS_Shares', 8, { Right: 'ecriture', End: 1900000000, Download: true }], ['RemoveRecord', 'GFS_Shares', 7]]);
  const noEnd = planReplaceLine({ line: lineOf(row(7, 'espace:direction', CAM, 'lecture')), to: LEA, shares: [row(8, 'espace:direction', LEA, 'lecture', { End: 1800000000 })] });
  assert.deepEqual(noEnd.actions[0], ['UpdateRecord', 'GFS_Shares', 8, { Right: 'lecture', End: null, Download: false }], 'une ligne sans fin vaut pour toujours');
  const same = planReplaceLine({ line: lineOf(row(7, 'espace:direction', CAM, 'lecture')), to: LEA, shares: [row(8, 'espace:direction', LEA, 'ecriture')] });
  assert.deepEqual(same.actions, [['RemoveRecord', 'GFS_Shares', 7]], 'l\'autre a déjà le plus fort : seule la ligne remplacée part');
});

test('une exception d\'un seul côté n\'est pas fondue : conflit à régler d\'abord ; deux exceptions : une seule reste', () => {
  const line = lineOf(row(7, 'espace:direction', CAM, 'lecture'));
  const conflict = planReplaceLine({ line, to: LEA, shares: [row(8, 'espace:direction', LEA, 'aucun')] });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, 'conflict');
  const both = planReplaceLine({ line: lineOf(row(7, 'espace:direction', CAM, 'aucun')), to: LEA, shares: [row(8, 'espace:direction', LEA, 'aucun')] });
  assert.deepEqual(both.actions, [['RemoveRecord', 'GFS_Shares', 7]]);
});

test('les adresses d\'un groupe tapé : une par ligne ou séparées par des virgules', () => {
  assert.deepEqual(memberList('a@x.fr, b@x.fr\n c@x.fr ,\n'), ['a@x.fr', 'b@x.fr', 'c@x.fr']);
  assert.deepEqual(memberList(null), []);
});

test('retirer ou remplacer quelqu\'un dans un groupe tapé : la liste se réécrit, une adresse par ligne, les autres ne changent pas', () => {
  const group = { id: 3, here: `ana@x.fr\n${CAM}, bob@x.fr` };
  assert.deepEqual(planGroupMember({ group, person: CAM.toUpperCase() }), { ok: true, already: false, people: ['ana@x.fr', 'bob@x.fr'],
    actions: [['UpdateRecord', 'GFS_Groups', 3, { People: 'ana@x.fr\nbob@x.fr' }]] });
  assert.deepEqual(planGroupMember({ group, person: CAM, to: LEA }).people, ['ana@x.fr', LEA, 'bob@x.fr'], 'à la même place');
  const twice = planGroupMember({ group, person: CAM, to: 'bob@x.fr' });
  assert.equal(twice.already, true);
  assert.deepEqual(twice.people, ['ana@x.fr', 'bob@x.fr'], 'déjà membre : elle sort, rien n\'est écrit deux fois');
  assert.deepEqual(planGroupMember({ group, person: 'zoe@x.fr' }), { ok: false, reason: 'absent' });
  assert.equal(planGroupMember({ group: { here: 'a@x.fr' }, person: 'a@x.fr' }).ok, false, 'sans identifiant de ligne : refusé');
});

test('l\'exception « Aucun accès ici » : une ligne « aucun » à l\'adresse ; la ligne directe part avec ; deux exceptions : refusé', () => {
  const space = { key: 'direction', name: 'Direction', direct: null, exception: null };
  const plan = planException({ space, person: CAM });
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.actions, [['AddRecord', 'GFS_Shares', null, { Target: 'espace:direction', Person: CAM, Right: 'aucun', Download: false, End: null }]]);
  const direct = planException({ space: { ...space, direct: lineOf(row(7, 'espace:direction', CAM, 'lecture')) }, person: CAM });
  assert.equal(direct.actions[0][0], 'RemoveRecord');
  assert.equal(direct.actions.length, 2);
  assert.deepEqual(planException({ space: { ...space, exception: lineOf(row(9, 'espace:direction', CAM, 'aucun')) }, person: CAM }), { ok: false, reason: 'already' });
  assert.equal(planException({ space: null, person: CAM }).ok, false);
});

test('retirer l\'exception : la ligne « aucun » part', () => {
  assert.deepEqual(planExceptionRemove({ space: { exception: lineOf(row(9, 'espace:direction', CAM, 'aucun')) } }), { ok: true, actions: [['RemoveRecord', 'GFS_Shares', 9]] });
  assert.equal(planExceptionRemove({ space: { exception: null } }).ok, false);
});

test('retirer une administration fait perdre ce que la personne avait donné en simple éditeur, dans ce périmètre ; une lecture ne fait rien perdre', () => {
  const given = [{ target: 'espace:direction', kind: 'space', space: 'direction', authorOwner: false }, { target: 'dossier:direction/Budget', kind: 'folder', space: 'direction', authorOwner: false },
    { target: 'espace:achats', kind: 'space', space: 'achats', authorOwner: false }, { target: 'espace:direction', kind: 'space', space: 'direction', authorOwner: true },
    { target: 'essai:2', kind: 'file', authorOwner: false }];
  assert.equal(givenLost(lineOf(row(1, 'espace:direction', CAM, 'admin')), given), 2, 'l\'espace et son dossier, pas l\'autre espace, pas ce qui a été écrit en propriétaire');
  assert.equal(givenLost(lineOf(row(2, '*', CAM, 'admin')), given), 4);
  assert.equal(givenLost(lineOf(row(3, 'essai:2', CAM, 'admin')), given), 1);
  assert.equal(givenLost(lineOf(row(4, 'espace:direction', CAM, 'ecriture')), given), 0);
});

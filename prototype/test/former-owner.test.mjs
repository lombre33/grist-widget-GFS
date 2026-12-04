// Les partages d'un ancien propriétaire (js/sharing/former-owner.js, défaut 6 de l'audit du 25/11 ; contrats 11.7, point 18) : qui a écrit des lignes en propriétaire, ce
// qui part quand on retire une personne, et ce qui reste. Ce que Grist en fait (l'ancien propriétaire perd l'accès qu'il s'était donné) se mesure dans un vrai Grist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerAuthors, planFormerOwner } from '../js/sharing/former-owner.js';

const line = (id, Author, Person, extra = {}) => ({ id, Author, AuthorOwner: true, Person, Target: '*', Right: 'admin', ...extra });
const rows = [
  line(1, 'Ex@Exemple.fr', 'ex@exemple.fr'), line(2, 'ex@exemple.fr', 'eda@exemple.fr', { Target: 'gfs-fichiers:a', Right: 'lecture' }),
  line(3, 'ex@exemple.fr', '@tous', { Right: 'lecture' }), line(4, 'chef@exemple.fr', 'ex@exemple.fr', { Right: 'ecriture' }),
  line(5, 'ex@exemple.fr', 'eda@exemple.fr', { AuthorOwner: false }), line(6, '', 'eda@exemple.fr'), line(7, 'chef@exemple.fr', 'eda@exemple.fr'),
];

test('les adresses qui ont écrit des lignes en propriétaire : comptées sans tenir compte de la casse, les plus nombreuses d\'abord ; une ligne écrite en éditeur ou sans auteur ne compte pas', () => {
  assert.deepEqual(ownerAuthors(rows), [{ address: 'ex@exemple.fr', count: 3 }, { address: 'chef@exemple.fr', count: 2 }]);
  assert.deepEqual(ownerAuthors([]), []);
  assert.deepEqual(ownerAuthors(null), []);
});

test('retirer un ancien propriétaire : ses lignes écrites en propriétaire partent en une écriture (celles qu\'il s\'est données et celles qu\'il a données), rien d\'autre', () => {
  const plan = planFormerOwner(rows, ' EX@exemple.fr ');
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.actions, [['BulkRemoveRecord', 'GFS_Shares', [1, 2, 3]]]);
  assert.deepEqual([plan.count, plan.self], [3, 1], 'trois lignes, dont une qui le vise lui-même');
  assert.ok(!plan.actions[0][2].includes(4), 'ce qu\'un autre propriétaire lui a donné reste');
  assert.ok(!plan.actions[0][2].includes(5), 'une ligne écrite quand il n\'était plus propriétaire reste (sa validité se lit dans les administrateurs du fichier)');
});

test('une personne qui n\'a rien écrit en propriétaire, ou une adresse vide : rien à retirer', () => {
  assert.deepEqual(planFormerOwner(rows, 'eda@exemple.fr'), { ok: false, reason: 'none' });
  assert.deepEqual(planFormerOwner(rows, ''), { ok: false, reason: 'none' });
  assert.deepEqual(planFormerOwner(undefined, 'ex@exemple.fr'), { ok: false, reason: 'none' });
});

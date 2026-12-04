// Les lignes de partage d'un fichier qui part à la corbeille (js/sharing/file-shares.js, contrats 11.7, point 15). Ce que Grist en fait se mesure dans un vrai Grist
// (banc de l'audit du 25/11) : ici, ce que GFS lit et ce qu'il demande d'écrire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeShares, shareIdsOf } from '../js/sharing/file-shares.js';

const columns = rows => ({ id: rows.map(row => row.id), Target: rows.map(row => row.Target), Person: rows.map(row => row.Person) });
const lines = [{ id: 4, Target: 'publipostage:12', Person: 'a@example.com' }, { id: 5, Target: 'publipostage:120', Person: 'b@example.com' },
  { id: 6, Target: 'publipostage:12', Person: '#Achats' }, { id: 7, Target: 'dossier:moi:a@example.com/Stock', Person: 'c@example.com' }];
const portOf = ({ table = columns(lines), fail = null } = {}) => {
  const written = [];
  return { written, doc: {
    fetchTable: async name => { if (name !== 'GFS_Shares' || !table) throw new Error('Table not found'); return table; },
    applyUserActions: async actions => { if (fail) throw fail; written.push(actions); return { retValues: [] }; },
  } };
};

test('les lignes d\'un fichier : celles dont la cible est sa clé, jamais celles du fichier 120 ni d\'un dossier', () => {
  assert.deepEqual(shareIdsOf(lines, 'publipostage:12'), [4, 6]);
  assert.deepEqual(shareIdsOf(lines, 'publipostage:1'), []);
  assert.deepEqual(shareIdsOf(null, 'x:1'), []);
});

test('un fichier qui part : toutes ses lignes partent dans un seul lot, et leur nombre est rendu', async () => {
  const port = portOf();
  assert.equal(await removeShares({ port, key: 'publipostage:12' }), 2);
  assert.deepEqual(port.written, [[['BulkRemoveRecord', 'GFS_Shares', [4, 6]]]]);
});

test('rien à retirer : rien n\'est écrit (un fichier sans partage, une clé vide, le partage pas activé)', async () => {
  const none = portOf();
  assert.equal(await removeShares({ port: none, key: 'publipostage:99' }), 0);
  assert.equal(await removeShares({ port: none, key: '' }), 0);
  assert.deepEqual(none.written, []);
  const inactive = portOf({ table: null });
  assert.equal(await removeShares({ port: inactive, key: 'publipostage:12' }), 0);
  assert.deepEqual(inactive.written, []);
});

test('Grist refuse (qui n\'administre pas le fichier ne retire pas les lignes d\'un autre) : 0, la console le sait, rien ne lève', async () => {
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    assert.equal(await removeShares({ port: portOf({ fail: new Error('[Sandbox] access denied') }), key: 'publipostage:12' }), 0);
  } finally { console.warn = warn; }
  assert.equal(warnings.length, 1);
});

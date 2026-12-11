// Une table que GFS écrit lui-même (js/files/own-table.js) : lire ses colonnes sans lire ses lignes (`data: false`), pour une écriture qui n'en a pas besoin (fait 311 : la corbeille
// garde la copie de chaque fichier supprimé, la relire en entier avant chaque écriture coûtait des mégaoctets par fichier).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OwnTable } from '../js/files/own-table.js';

const COLUMNS = [{ id: 'A', type: 'Text' }, { id: 'B', type: 'Text' }];

function doc({ internals = true } = {}) {
  const reads = [];
  const tables = {
    GFS_Test: { id: [1, 2], A: ['x', 'y'], B: ['u', 'v'], manualSort: [1, 2] },
    _grist_Tables: { id: [10, 11], tableId: ['Autre', 'GFS_Test'] },
    _grist_Tables_column: { id: [1, 2, 3, 4, 5], parentId: [10, 11, 11, 11, 11], colId: ['Z', 'manualSort', 'A', 'B', 'gristHelper_X'] },
  };
  return {
    reads,
    port: { doc: {
      listTables: async () => ['Autre', 'GFS_Test'],
      fetchTable: async name => {
        reads.push(name);
        if (!internals && name.startsWith('_grist_')) throw new Error('refusé');
        return tables[name];
      },
      applyUserActions: async () => ({ retValues: [] }),
    } },
  };
}
const table = fake => new OwnTable({ port: fake.port, name: 'GFS_Test', columns: COLUMNS, consent: async () => true });
const dataReads = fake => fake.reads.filter(name => name === 'GFS_Test').length;

test('`data: false` : l\'existence et les colonnes viennent des tables internes de Grist, les lignes ne sont pas lues', async () => {
  const fake = doc();
  const own = table(fake);
  const state = await own.load({ data: false });
  assert.deepEqual([state.exists, state.data], [true, null]);
  assert.deepEqual(state.columns.sort(), ['A', 'B', 'gristHelper_X', 'id', 'manualSort']);
  assert.equal(dataReads(fake), 0);
  assert.equal(own.known, true);
  await own.load({ data: false });
  assert.equal(dataReads(fake), 0, 'même quand la table a déjà été vue (la lecture d\'avance est faite pour les lignes seulement)');
});

test('sans `data: false`, la table est lue en entier, comme avant', async () => {
  const fake = doc();
  const state = await table(fake).load();
  assert.deepEqual(state.data.A, ['x', 'y']);
  assert.equal(dataReads(fake), 1);
});

test('les tables internes illisibles : les colonnes viennent de la table lue en entier, le résultat est le même', async () => {
  const fake = doc({ internals: false });
  const state = await table(fake).load({ data: false });
  assert.deepEqual(state.columns.sort(), ['A', 'B', 'id', 'manualSort']);
  assert.equal(dataReads(fake), 1);
});

test('`ready` sans les lignes : une colonne absente est ajoutée, une table présente n\'est pas relue', async () => {
  const fake = doc();
  const written = [];
  fake.port.doc.applyUserActions = async actions => { written.push(actions); return { retValues: [] }; };
  const own = table(fake);
  await own.ready(['A'], { data: false });
  assert.deepEqual([written.length, dataReads(fake)], [0, 0]);
  const more = new OwnTable({ port: fake.port, name: 'GFS_Test', columns: [...COLUMNS, { id: 'C', type: 'Text' }], consent: async () => true });
  await more.ready(['A', 'C'], { data: false });
  assert.deepEqual(written, [[['AddColumn', 'GFS_Test', 'C', { type: 'Text' }]]]);
  assert.equal(dataReads(fake), 0);
});

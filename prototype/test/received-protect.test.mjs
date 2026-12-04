// La protection des fichiers reçus d'un autre document (js/sharing/received-protect.js, contrats 11.7 point 16 ; défaut 7 de l'audit du 25/11) : posée à la réception et à l'ouverture de la page
// par un propriétaire, seulement quand le partage est activé, en une écriture, puis plus rien. Ce que les règles font dans Grist se mesure dans un vrai Grist (labo hors dépôt de l'audit).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, planReceived } from '../js/sharing/sharing-model.js';
import { protectReceived } from '../js/sharing/received-protect.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { base, applied } from './sharing-fixtures.mjs';

const RECEIVED = ['FileId', 'Name', 'Type', 'Date', 'Author', 'Content', 'Size', 'Origin'];
// Un document déjà partagé qui vient de recevoir une table d'un autre document.
const shared = () => applied(base(), planSharing(base(), filesColumns()).actions);
const received = (table = 'GFS_Received', columns = RECEIVED) => {
  const old = shared();
  return { ...old, tables: [...old.tables, { id: 60, tableId: table }], columns: [...old.columns, ...columns.map(colId => ({ parentId: 60, colId }))] };
};
// Le document tel que Grist le rend : les quatre tables internes que la protection lit, en colonnes.
const docOf = (state, writes) => ({
  fetchTable: async name => {
    const columns = state.columns.map((column, at) => ({ id: at + 1, ...column }));
    const list = { _grist_ACLResources: state.resources, _grist_ACLRules: state.rules, _grist_Tables: state.tables, _grist_Tables_column: columns }[name] || [];
    const keys = [...new Set(list.flatMap(row => Object.keys(row)))];
    return Object.fromEntries(keys.map(key => [key, list.map(row => row[key])]));
  },
  applyUserActions: async actions => { writes.push(actions); },
});

test('planReceived : sans partage activé rien ne se pose ; avec lui, les marques, la colonne des refus et les règles, une fois', () => {
  assert.deepEqual(planReceived({ ...base(), tables: [{ id: 60, tableId: 'GFS_Received' }], columns: RECEIVED.map(colId => ({ parentId: 60, colId })) }),
    { ok: false, reason: 'inactive' }, 'sans la table des partages, la colonne des refus n\'aurait rien à lire');
  const plan = planReceived(received());
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.tables, ['GFS_Received']);
  assert.deepEqual(plan.actions.filter(action => action[0] === 'AddColumn').map(action => action[2]), ['Accepted', 'Refused', 'GFS_Denied']);
  assert.ok(plan.actions.some(action => action[1] === '_grist_ACLRules'), 'les règles viennent avec');
  assert.equal(planReceived(applied(received(), plan.actions)).reason, 'already', 'un second passage ne trouve plus rien');
});

test('planReceived : une table reçue qui porte déjà une règle, d\'un autre auteur, est laissée', () => {
  const state = received();
  state.resources = [...state.resources, { id: 90, tableId: 'GFS_Received', colIds: '*' }];
  state.rules = [...state.rules, { id: 91, resource: 90, aclFormula: '', permissionsText: '-D', memo: 'écrite à la main' }];
  assert.equal(planReceived(state).reason, 'already');
});

test('protectReceived écrit le plan en une liasse, puis ne fait plus rien ; sans partage activé, rien', async () => {
  const writes = [];
  const state = received();
  assert.deepEqual(await protectReceived(docOf(state, writes)), { changed: true, tables: ['GFS_Received'] });
  assert.equal(writes.length, 1, 'une seule écriture : tout ou rien');
  assert.ok(writes[0].some(action => action[1] === '_grist_ACLRules'));
  assert.deepEqual(await protectReceived(docOf(applied(state, writes[0]), writes)), { changed: false, tables: [] });
  assert.equal(writes.length, 1, 'rien de plus écrit');
  const idle = [];
  assert.deepEqual(await protectReceived(docOf({ ...base(), tables: [{ id: 60, tableId: 'GFS_Received' }], columns: [] }, idle)), { changed: false, tables: [] });
  assert.deepEqual(idle, []);
});

test('un échec de lecture ou d\'écriture est dit en avertissement et ne lève rien', async () => {
  const warned = [];
  const original = console.warn;
  console.warn = (...args) => warned.push(args);
  try {
    const broken = { fetchTable: async () => { throw new Error('Access not granted'); }, applyUserActions: async () => {} };
    assert.deepEqual(await protectReceived(broken), { changed: false, tables: [] });
    const refusing = { ...docOf(received(), []), applyUserActions: async () => { throw new Error('refusé'); } };
    assert.deepEqual(await protectReceived(refusing), { changed: false, tables: [] });
  } finally { console.warn = original; }
  assert.equal(warned.length, 2);
});

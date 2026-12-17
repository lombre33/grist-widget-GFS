// Deux pages de GFS qui ajoutent la même colonne en même temps (fait 335) : Grist crée la seconde sous un nom libre (`Accepted2`) et le rend dans `retValues` ;
// `applyAddingColumns` (js/files/add-columns.js) retire celle que l'appel vient de créer, par le nom que Grist a rendu. Le faux Grist ci-dessous ne fait que ce que
// le vrai a fait dans labo/run-colonnes-deux-pages.mjs (mesuré) : renommer sans refuser, rendre { colRef, colId } par `AddColumn`. Les essais du vrai Grist sont dans le labo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAddingColumns, renamedForConflict } from '../js/files/add-columns.js';
import { ensureMarks } from '../js/sharing/received-marks.js';
import { OwnTable } from '../js/files/own-table.js';

const lower = text => String(text).toLowerCase();

// Un document : { table: [colonnes] }. `hold(n)` : les n prochains lots qui ajoutent une colonne partent ensemble, une fois arrivés tous (deux pages qui ont fini de lire).
function fakeDocument(tables) {
  let refs = 100;
  let waiting = [];
  let need = 0;
  const calls = [];
  const document = {
    tables,
    calls,
    hold(count) { need = count; },
    docApi: {
      listTables: async () => Object.keys(tables),
      fetchTable: async name => {
        if (name === '_grist_Tables') return { id: Object.keys(tables).map((_, i) => i + 1), tableId: Object.keys(tables) };
        if (name === '_grist_Tables_column') {
          const out = { id: [], parentId: [], colId: [] };
          Object.keys(tables).forEach((table, i) => tables[table].forEach(column => { out.id.push(++refs); out.parentId.push(i + 1); out.colId.push(column); }));
          return out;
        }
        return Object.fromEntries([['id', []], ...tables[name].map(column => [column, []])]);
      },
      applyUserActions: async actions => {
        calls.push(actions.map(action => action.slice(0, 3)));
        if (need && actions.some(action => action[0] === 'AddColumn')) {
          await new Promise(resolve => { waiting.push(resolve); if (waiting.length >= need) { const go = waiting; waiting = []; need = 0; go.forEach(each => each()); } });
        }
        const retValues = actions.map(([verb, table, id]) => {
          if (verb === 'AddColumn') {
            let name = id;
            for (let n = 2; tables[table].some(column => lower(column) === lower(name)); n += 1) name = `${id}${n}`;
            tables[table].push(name);
            return { colRef: ++refs, colId: name };
          }
          if (verb === 'RemoveColumn') tables[table].splice(tables[table].findIndex(column => column === id), 1);
          return null;
        });
        return { retValues, isModification: true };
      },
    },
  };
  return document;
}

test('un nom rendu qui est le nom demandé suivi de chiffres est un doublon, rien d\'autre', () => {
  assert.equal(renamedForConflict('Accepted', 'Accepted2'), true);
  assert.equal(renamedForConflict('Accepted', 'accepted12'), true);
  assert.equal(renamedForConflict('Accepted', 'Accepted'), false);
  assert.equal(renamedForConflict('Accepted', 'ACCEPTED'), false);
  assert.equal(renamedForConflict('Accepted', 'Accepted_sent'), false);
  assert.equal(renamedForConflict('Accepté', 'Accept_'), false);
  assert.equal(renamedForConflict('Total.1', 'Total.12'), true, 'le nom demandé est pris tel quel, pas comme une expression');
  assert.equal(renamedForConflict('Total.1', 'TotalX12'), false);
  assert.equal(renamedForConflict('Accepted', undefined), false);
});

test('une colonne que Grist a dû renommer est retirée par le nom rendu, celle qui garde son nom reste', async () => {
  const document = fakeDocument({ T: ['A', 'Marque'] });
  const result = await applyAddingColumns(document.docApi, [['AddColumn', 'T', 'Marque', { type: 'Bool' }], ['AddColumn', 'T', 'Autre', { type: 'Text' }]]);
  assert.deepEqual(document.tables.T, ['A', 'Marque', 'Autre']);
  assert.deepEqual(document.calls[1], [['RemoveColumn', 'T', 'Marque2']]);
  assert.equal(result.retValues[0].colId, 'Marque2', 'la réponse du lot est rendue telle que Grist l\'a donnée');
});

test('rien n\'est retiré sans réponse lisible, ni quand le nom est celui demandé', async () => {
  const none = { applyUserActions: async () => undefined };
  const calls = [];
  const bare = { applyUserActions: async actions => { calls.push(actions); return { retValues: [null] }; } };
  await applyAddingColumns(none, [['AddColumn', 'T', 'X', {}]]);
  await applyAddingColumns(bare, [['AddColumn', 'T', 'X', {}]]);
  assert.equal(calls.length, 1);
  const document = fakeDocument({ T: [] });
  await applyAddingColumns(document.docApi, [['AddColumn', 'T', 'X', {}], ['ModifyColumn', 'T', 'X', {}]]);
  assert.equal(document.calls.length, 1);
});

test('un retrait refusé ne lève rien : la colonne en trop reste comme avant', async () => {
  const document = fakeDocument({ T: ['Marque'] });
  const real = document.docApi.applyUserActions;
  document.docApi.applyUserActions = async actions => {
    if (actions[0][0] === 'RemoveColumn') throw new Error('refusé');
    return real(actions);
  };
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try { await applyAddingColumns(document.docApi, [['AddColumn', 'T', 'Marque', {}]]); } finally { console.warn = warn; }
  assert.deepEqual(document.tables.T, ['Marque', 'Marque2']);
  assert.equal(warnings.length, 1);
});

test('ensureMarks sur deux pages à la fois : deux colonnes de marque, pas quatre', async () => {
  const document = fakeDocument({ GFS_Received: ['FileId', 'Name'] });
  document.hold(2);
  const [a, b] = await Promise.all([ensureMarks(document.docApi, ['GFS_Received']), ensureMarks(document.docApi, ['GFS_Received'])]);
  assert.deepEqual(document.tables.GFS_Received, ['FileId', 'Name', 'Accepted', 'Refused']);
  assert.deepEqual([a, b], [['GFS_Received'], ['GFS_Received']]);
});

test('OwnTable.existing sur deux pages à la fois : la colonne en plus n\'est ajoutée qu\'une fois', async () => {
  const document = fakeDocument({ GFS_Filing: ['FileId'] });
  document.hold(2);
  const open = () => new OwnTable({ port: { doc: document.docApi }, name: 'GFS_Filing', columns: [{ id: 'FileId', type: 'Text' }, { id: 'Extra', type: 'Text' }], consent: async () => true });
  const states = await Promise.all([open().existing(['Extra']), open().existing(['Extra'])]);
  assert.deepEqual(document.tables.GFS_Filing, ['FileId', 'Extra']);
  assert.ok(states.every(Boolean));
});

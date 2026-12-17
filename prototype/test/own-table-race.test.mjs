// Deux pages de GFS qui créent la même table de GFS en même temps (fait 335, suite) : Grist crée la seconde sous un nom libre (`GFS_Neuve2`) avec sa page et sa vue,
// et `OwnTable` gardait ce nom : la seconde page écrivait dans une table que personne ne lit. Il retire désormais la table que CET appel vient de créer, par le nom
// que Grist a rendu, quand la table demandée existe, et continue sur elle. Le faux Grist : test/fake-grist-renames.mjs (mesuré dans labo/run-table-deux-pages.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OwnTable, onTableCreated } from '../js/files/own-table.js';
import { fakeDocument } from './fake-grist-renames.mjs';

const COLUMNS = [{ id: 'FileId', type: 'Text' }, { id: 'Name', type: 'Text' }];
const open = doc => new OwnTable({ port: { doc }, name: 'GFS_Neuve', columns: COLUMNS, consent: async () => true });

test('deux pages créent la table ensemble : une seule table, les deux pages écrivent dedans, une seule annonce', async () => {
  const document = fakeDocument({ Clients: ['Nom'] });
  document.hold(2);
  const announced = [];
  const stop = onTableCreated(name => announced.push(name));
  try {
    const [a, b] = [open(document.docApi), open(document.docApi)];
    const states = await Promise.all([a.ready(['FileId']), b.ready(['FileId'])]);
    assert.deepEqual(Object.keys(document.tables), ['Clients', 'GFS_Neuve']);
    assert.deepEqual([a.id, b.id], ['GFS_Neuve', 'GFS_Neuve']);
    assert.deepEqual(announced, ['GFS_Neuve'], 'la table retirée n\'est jamais annoncée (js/files/page-tree.js ne range que celle qui reste)');
    assert.ok(document.calls.some(call => call.some(action => action[0] === 'RemoveTable' && action[1] === 'GFS_Neuve2')), 'retirée par le nom que Grist a rendu');
    assert.ok(states.every(state => state.exists && state.columns.includes('FileId')));
    assert.equal(states.filter(state => state.created).length, 2, 'les deux ont été interrogées : ce qu\'elles ont lu pendant ce temps est à relire');
  } finally { stop(); }
});

test('une table rendue sous un autre nom sans que la demandée existe reste utilisée telle quelle (comme avant)', async () => {
  const calls = [];
  const doc = {
    listTables: async () => [],
    fetchTable: async () => ({ id: [] }),
    applyUserActions: async actions => { calls.push(actions); return { retValues: [{ table_id: 'GFS_Neuve2' }] }; },
  };
  const warn = console.warn;
  console.warn = () => {};
  const own = open(doc);
  try { await own.ready(); } finally { console.warn = warn; }
  assert.equal(own.id, 'GFS_Neuve2');
  assert.equal(calls.length, 1, 'rien n\'est retiré');
});

test('un retrait refusé : un avertissement, la page continue sur la table qui existe', async () => {
  const document = fakeDocument({});
  document.hold(2);
  const real = document.docApi.applyUserActions;
  document.docApi.applyUserActions = async actions => {
    if (actions[0][0] === 'RemoveTable') throw new Error('refusé');
    return real(actions);
  };
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  const [a, b] = [open(document.docApi), open(document.docApi)];
  try { await Promise.all([a.ready(), b.ready()]); } finally { console.warn = warn; }
  assert.deepEqual([a.id, b.id], ['GFS_Neuve', 'GFS_Neuve']);
  assert.deepEqual(Object.keys(document.tables), ['GFS_Neuve', 'GFS_Neuve2'], 'la table en trop reste, comme avant : elle ne sert plus');
  assert.ok(warnings.length >= 1);
});

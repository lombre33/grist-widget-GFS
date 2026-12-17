// Le contrôle des noms que le courtier fait après un lot qui crée ou renomme une table (contrats 3.3, point 4) : seules les tables que CE lot a posées sont jugées, d'après
// l'identifiant que Grist rend pour chacune. Audit du 15/12, défaut 3 : le contrôle comparait tout `_grist_Tables` avant et après le lot ; une table `GFS_*` créée au même
// instant par un autre (GFS, une autre app, un collègue) passait pour celle de l'app, était retirée, et l'app recevait une erreur ; un renommage défait pouvait même donner
// à la table de l'autre le nom d'une table de l'app. Un faux Grist ne sert ici qu'à rejouer l'ordre des appels ; ce que Grist rend vraiment est mesuré dans un vrai Grist
// (labo/run-noms-concurrence.mjs, faits vérifiés 321).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCallHandler } from '../js/broker/broker.js';
import { tableResults, createdTables, undoActions } from '../js/broker/table-names.js';
import { policyOf, publipostage } from './helpers.mjs';

const sleep = ms => new Promise(done => setTimeout(done, ms));
const columnar = rows => Object.fromEntries(['id', 'tableId'].map(key => [key, rows.map(row => row[key])]));
const PP = 'Publipostage_';

// Un Grist qui rejoue les actions comme le vrai : `AddTable` rend `{ id, table_id, columns, views }`, `RenameTable` l'identifiant réel (un numéro si le nom est pris),
// `RemoveTable` rien. `spelled` : les noms que ce Grist écrit autrement (un nettoyage des noms qui divergerait du jugement du courtier).
function fakeGrist(spelled = {}) {
  const state = { tables: [{ id: 1, tableId: 'Clients' }, { id: 2, tableId: `${PP}Avant` }], next: 3, applied: [], reads: [] };
  const free = name => { let real = spelled[name] || name; for (let n = 2; state.tables.some(row => row.tableId === real); n += 1) real = `${spelled[name] || name}${n}`; return real; };
  const apply = async (actions, wait = 0) => {
    await sleep(wait);
    state.applied.push(actions.map(action => action.slice(0, 3)));
    const retValues = actions.map(action => {
      if (action[0] === 'AddTable') { const row = { id: state.next++, tableId: free(action[1]) }; state.tables.push(row); return { id: row.id, table_id: row.tableId, columns: [], views: [] }; }
      if (action[0] === 'RenameTable') { const row = state.tables.find(table => table.tableId === action[1]); row.tableId = free(action[2]); return row.tableId; }
      if (action[0] === 'RemoveTable') state.tables = state.tables.filter(table => table.tableId !== action[1]);
      return null;
    });
    return { retValues };
  };
  const port = { doc: { fetchTable: async id => { state.reads.push(id); return columnar(state.tables); }, applyUserActions: (actions, options) => apply(actions, options && options.wait) } };
  return { state, apply, port };
}

function setup(spelled) {
  const grist = fakeGrist(spelled);
  // `wait` n'est pas une option du vrai appel : le courtier la retire (`cleanApplyOptions`) ; le faux Grist lit donc le retard sur son propre port.
  const slow = ms => ({ ...grist.port, doc: { ...grist.port.doc, applyUserActions: (actions, options) => grist.apply(actions, (options && options.wait) || ms) } });
  const env = { policy: policyOf(publipostage()), port: slow(40), level: 'full', readonly: false, declared: new Set(), onConfigure() {}, authorize: async () => true };
  const call = actions => makeCallHandler(env)({ iface: 'GristDocAPI', meth: 'applyUserActions', args: [actions, {}] });
  const names = () => grist.state.tables.map(row => row.tableId).sort();
  return { ...grist, call, names };
}

const settled = promise => promise.then(value => ({ ok: true, value }), error => ({ ok: false, error }));

test('une table que quelqu\'un d\'autre crée pendant le lot de l\'app n\'est pas retirée, et l\'app ne reçoit aucune erreur (le lot de l\'app dure 40 ms, l\'autre arrive à 10 ms)', async () => {
  const { call, apply, names } = setup();
  const lot = settled(call([['AddTable', `${PP}Essai`, [{ id: 'Nom', type: 'Text' }]]]));
  await sleep(10);
  await apply([['AddTable', 'GFS_Trash', []]]);
  const result = await lot;
  assert.equal(result.ok, true, result.error && result.error.message);
  assert.deepEqual(names(), ['Clients', 'GFS_Trash', `${PP}Avant`, `${PP}Essai`], 'la table de l\'autre est là, celle de l\'app aussi');
});

test('un renommage de l\'app pendant que l\'autre crée sa table : le lot passe et chaque table garde son nom', async () => {
  const { call, apply, names } = setup();
  const lot = settled(call([['RenameTable', `${PP}Avant`, `${PP}Apres`]]));
  await sleep(10);
  await apply([['AddTable', 'Automation_Autre', []]]);
  const result = await lot;
  assert.equal(result.ok, true, result.error && result.error.message);
  assert.deepEqual(names(), ['Automation_Autre', 'Clients', `${PP}Apres`]);
});

test('un nom que Grist écrit autrement et qui devient un nom de GFS : la table créée par CE lot est retirée et le lot refusé, celle de l\'autre créée en même temps reste', async () => {
  const { call, apply, names } = setup({ [`${PP}Piege`]: 'GFS_Piege' });
  const lot = settled(call([['AddTable', `${PP}Piege`, []], ['AddTable', `${PP}Sain`, []]]));
  await sleep(10);
  await apply([['AddTable', 'GFS_Trash', []]]);
  const result = await lot;
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'GFS_REFUSE');
  assert.match(result.error.message, /GFS_Piege/);
  assert.doesNotMatch(result.error.message, /GFS_Trash/);
  assert.deepEqual(names(), ['Clients', 'GFS_Trash', `${PP}Avant`, `${PP}Sain`], 'GFS_Piege est retirée ; GFS_Trash (celle de l\'autre) et la table saine du lot restent');
});

test('un renommage que Grist écrit comme un nom de GFS : la table retrouve son nom, et la table que l\'autre crée au même instant n\'est pas renommée à sa place', async () => {
  const { call, apply, names } = setup({ [`${PP}Piege`]: 'GFS_Piege' });
  const lot = settled(call([['RenameTable', `${PP}Avant`, `${PP}Piege`]]));
  await sleep(10);
  await apply([['AddTable', 'GFS_Trash', []]]);
  const result = await lot;
  assert.equal(result.ok, false);
  assert.match(result.error.message, /GFS_Piege/);
  assert.deepEqual(names(), ['Clients', 'GFS_Trash', `${PP}Avant`], 'l\'ancien nom est rendu à la table de l\'app ; GFS_Trash garde le sien');
});

test('un nom déjà pris : Grist rend un numéro, le lot passe (le nom réel est permis)', async () => {
  const { call, names } = setup();
  await call([['AddTable', `${PP}Prise`, []]]);
  const result = await call([['RenameTable', `${PP}Avant`, `${PP}Prise`]]);
  assert.deepEqual(result.retValues, [`${PP}Prise2`]);
  assert.deepEqual(names(), ['Clients', `${PP}Prise`, `${PP}Prise2`]);
});

test('le contrôle ne relit plus le document : un lot qui crée ou renomme ne lit pas _grist_Tables (un aller-retour de moins, deux lectures de moins)', async () => {
  const { call, state } = setup();
  await call([['AddTable', `${PP}Un`, []], ['RenameTable', `${PP}Avant`, `${PP}Deux`]]);
  assert.deepEqual(state.reads, []);
});

test('une réponse de Grist sans identifiant : le lot passe, le courtier le dit par un avertissement (le nom réel n\'a pas pu être contrôlé) et ne touche à rien', async t => {
  const { state, names } = setup();
  const warn = t.mock.method(console, 'warn', () => {});
  const env = { policy: policyOf(publipostage()), port: { doc: { fetchTable: async () => columnar(state.tables), applyUserActions: async () => ({ retValues: [] }) } }, level: 'full', readonly: false,
    declared: new Set(), onConfigure() {}, authorize: async () => true };
  const result = await makeCallHandler(env)({ iface: 'GristDocAPI', meth: 'applyUserActions', args: [[['AddTable', `${PP}Muette`, []]], {}] });
  assert.deepEqual(result.retValues, []);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0].arguments[0]), /n'a pas rendu l'identifiant/);
  assert.deepEqual(names(), ['Clients', `${PP}Avant`], 'rien n\'est retiré ni renommé');
});

test('tableResults : une entrée par AddTable et RenameTable, dans l\'ordre ; createdTables ne garde que les créations lisibles ; undoActions défait de la dernière à la première', () => {
  const actions = [['AddTable', 'A', []], ['AddRecord', 'A', null, {}], ['RenameTable', 'B', 'C'], ['AddTable', 'D', []], 'x'];
  const result = { retValues: [{ id: 5, table_id: 'A2' }, 9, 'C2', null] };
  assert.deepEqual(tableResults(actions, result), [{ verb: 'AddTable', from: '', real: 'A2' }, { verb: 'RenameTable', from: 'B', real: 'C2' }, { verb: 'AddTable', from: '', real: '' }]);
  assert.deepEqual(createdTables(actions, result), ['A2']);
  assert.deepEqual(undoActions(tableResults(actions, result).filter(entry => entry.real)), [['RenameTable', 'C2', 'B'], ['RemoveTable', 'A2']]);
  assert.deepEqual([tableResults(actions, null), tableResults(null, result), tableResults(actions, { retValues: 'x' }).map(entry => entry.real)], [[{ verb: 'AddTable', from: '', real: '' }, { verb: 'RenameTable', from: 'B', real: '' }, { verb: 'AddTable', from: '', real: '' }], [], ['', '', '']]);
});

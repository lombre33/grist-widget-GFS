// Le contrôle des noms que le courtier fait après un lot qui crée ou renomme une table (contrats 3.3, point 4) : seules les tables que CE lot a posées sont jugées, d'après
// l'identifiant que Grist rend pour chacune. Audit du 15/12, défaut 3 : le contrôle comparait tout `_grist_Tables` avant et après le lot ; une table `GFS_*` créée au même
// instant par un autre (GFS, une autre app, un collègue) passait pour celle de l'app, était retirée, et l'app recevait une erreur ; un renommage défait pouvait même donner
// à la table de l'autre le nom d'une table de l'app. Un faux Grist ne sert ici qu'à rejouer l'ordre des appels, avec les retours que le vrai Grist rend ; ce qu'il rend vraiment
// est mesuré dans un vrai Grist (labo/run-noms-concurrence.mjs, labo/run-noms-retour-reel.mjs, faits vérifiés 321).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCallHandler } from '../js/broker/broker.js';
import { tableResults, createdTables, undoActions, changedTables, badTables } from '../js/broker/table-names.js';
import { policyOf, publipostage, form } from './helpers.mjs';

const sleep = ms => new Promise(done => setTimeout(done, ms));
const columnar = rows => Object.fromEntries(['id', 'tableId'].map(key => [key, rows.map(row => row[key])]));
const PP = 'Publipostage_';

// Un Grist qui rejoue les actions comme le vrai : `AddTable` rend `{ id, table_id, columns, views }`, `RenameTable` l'identifiant réel (un numéro si le nom est pris),
// `CreateViewSection` avec la table 0 `{ tableRef, viewRef, sectionRef }` (le numéro de la table, pas son nom), `RemoveTable` rien. `spelled` : les noms que ce Grist écrit
// autrement (un nettoyage des noms qui divergerait du jugement du courtier). `mute` : il ne rend rien (`retValues` vide) ; `bare` : il ne rend que le numéro d'une
// table créée ; `stuck` : `RemoveTable` échoue.
function fakeGrist(spelled = {}, how = {}) {
  const state = { tables: [{ id: 1, tableId: 'Clients' }, { id: 2, tableId: `${PP}Avant` }], next: 3, applied: [], reads: [] };
  const free = name => { let real = spelled[name] || name; for (let n = 2; state.tables.some(row => row.tableId === real); n += 1) real = `${spelled[name] || name}${n}`; return real; };
  const add = name => { const row = { id: state.next++, tableId: free(name) }; state.tables.push(row); return row; };
  const apply = async (actions, wait = 0) => {
    await sleep(wait);
    state.applied.push(actions.map(action => action.slice(0, 3)));
    const retValues = actions.map(action => {
      if (action[0] === 'AddTable') { const row = add(action[1]); return how.bare ? { id: row.id } : { id: row.id, table_id: row.tableId, columns: [], views: [] }; }
      if (action[0] === 'CreateViewSection' && action[1] === 0) { const row = add(action[5]); return { tableRef: row.id, viewRef: row.id, sectionRef: row.id }; }
      if (action[0] === 'RenameTable') { const row = state.tables.find(table => table.tableId === action[1]); row.tableId = free(action[2]); return row.tableId; }
      if (action[0] === 'RemoveTable') {
        if (how.stuck) throw new Error('boom : [Sandbox] KeyError interne de Grist');
        state.tables = state.tables.filter(table => table.tableId !== action[1]);
      }
      return null;
    });
    return { retValues: how.mute ? [] : retValues };
  };
  const port = { doc: { fetchTable: async id => { state.reads.push(id); return columnar(state.tables); }, applyUserActions: (actions, options) => apply(actions, options && options.wait) } };
  return { state, apply, port };
}

function setup(spelled, how = {}, manifest = publipostage()) {
  const grist = fakeGrist(spelled, how);
  // Le lot de l'app dure 40 ms ; l'hôte, lui, appelle `apply` sans attendre.
  const slow = { ...grist.port, doc: { ...grist.port.doc, applyUserActions: (actions) => grist.apply(actions, 40) } };
  const env = { policy: policyOf(manifest), port: slow, level: 'full', readonly: false, declared: new Set(), onConfigure() {}, authorize: async () => true };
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

test('le chemin normal ne lit le document qu\'une fois, AVANT le lot (la carte de repli) ; un lot sans table ne le lit pas', async () => {
  const { call, state } = setup();
  await call([['AddTable', `${PP}Un`, []], ['RenameTable', `${PP}Avant`, `${PP}Deux`]]);
  assert.deepEqual(state.reads, ['_grist_Tables']);
  state.reads.length = 0;
  await call([['AddRecord', 'Clients', null, { Nom: 'x' }]]);
  assert.deepEqual(state.reads, []);
});

test('une réponse de Grist sans identifiant : le contrôle ne s\'éteint pas, le lot est jugé sur le document par numéro de ligne, avec un avertissement', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const sain = setup({}, { mute: true });
  await sain.call([['AddTable', `${PP}Muette`, []]]);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0].arguments[0]), /n'a pas rendu l'identifiant/);
  assert.deepEqual(sain.names(), ['Clients', `${PP}Avant`, `${PP}Muette`], 'un nom permis : rien n\'est touché');

  const piege = setup({ [`${PP}Piege`]: 'GFS_Piege', [`${PP}Autre`]: 'GFS_Autre' }, { mute: true });
  const result = await settled(piege.call([['AddTable', `${PP}Piege`, []], ['RenameTable', `${PP}Avant`, `${PP}Autre`]]));
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'GFS_REFUSE');
  assert.match(result.error.message, /GFS_Piege/);
  assert.deepEqual(piege.names(), ['Clients', `${PP}Avant`], 'le nom interdit est arrêté : la table créée est retirée, la table renommée retrouve son nom (retrouvée par son numéro de ligne)');
});

test('une réponse qui ne rend que le numéro de la table : son nom est lu dans _grist_Tables par ce numéro, et jugé', async () => {
  const { call, names, state } = setup({ [`${PP}Piege`]: 'GFS_Piege' }, { bare: true });
  const result = await settled(call([['AddTable', `${PP}Piege`, []]]));
  assert.equal(result.ok, false);
  assert.match(result.error.message, /GFS_Piege/);
  assert.deepEqual(names(), ['Clients', `${PP}Avant`]);
  assert.deepEqual(state.reads, ['_grist_Tables', '_grist_Tables'], 'une lecture avant le lot, une après');
});

test('CreateViewSection avec la table 0 crée une table : son nom réel, lu par le numéro que Grist rend, est jugé ; la table nommée GFS_ est retirée et le lot refusé', async () => {
  const { call, apply, names } = setup({ FormPlus_Vue: 'GFS_Vue' }, {}, form());
  const lot = settled(call([['CreateViewSection', 0, 0, 'record', null, 'FormPlus_Vue']]));
  await sleep(10);
  await apply([['AddTable', 'GFS_Trash', []]]);
  const result = await lot;
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'GFS_REFUSE');
  assert.match(result.error.message, /GFS_Vue/);
  assert.deepEqual(names(), ['Clients', 'GFS_Trash', `${PP}Avant`], 'GFS_Vue est retirée ; la table de l\'autre, créée en même temps, reste');
});

test('CreateViewSection avec la table 0 sous un nom permis : le lot passe ; sur une table qui existe déjà (table_ref non nul), aucun contrôle de nom après le lot', async () => {
  const { call, names, state } = setup({}, {}, form());
  await call([['CreateViewSection', 0, 0, 'record', null, 'FormPlus_Vue']]);
  assert.deepEqual(names(), ['Clients', 'FormPlus_Vue', `${PP}Avant`]);
  state.reads.length = 0;
  await call([['CreateViewSection', 1, 0, 'record', null, null]]);
  assert.deepEqual(state.reads, ['_grist_Tables'], 'une seule lecture : celle qui retrouve la table du lot par son numéro avant le lot (contrats 3.3, point 2) ; rien après');
});

test('CreateViewSection avec la table 0 sans numéro dans la réponse : le repli juge le lot sur le document', async t => {
  t.mock.method(console, 'warn', () => {});
  const { call, names } = setup({ FormPlus_Vue: 'GFS_Vue' }, { mute: true }, form());
  const result = await settled(call([['CreateViewSection', 0, 0, 'record', null, 'FormPlus_Vue']]));
  assert.equal(result.ok, false);
  assert.match(result.error.message, /GFS_Vue/);
  assert.deepEqual(names(), ['Clients', `${PP}Avant`]);
});

test('un retour arrière qui échoue : l\'app reçoit un refus clair qui dit que la table reste, jamais l\'erreur de Grist', async t => {
  t.mock.method(console, 'warn', () => {});
  const { call, names } = setup({ [`${PP}Piege`]: 'GFS_Piege' }, { stuck: true });
  const result = await settled(call([['AddTable', `${PP}Piege`, []]]));
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'GFS_REFUSE');
  assert.match(result.error.message, /GFS_Piege/);
  assert.match(result.error.message, /n'a pas pu défaire/);
  assert.match(result.error.message, /reste dans le document/);
  assert.doesNotMatch(result.error.message, /boom|Sandbox|KeyError/);
  assert.deepEqual(names(), ['Clients', 'GFS_Piege', `${PP}Avant`], 'la table reste : le refus le dit');
});

test('tableResults : une entrée par AddTable, RenameTable et CreateViewSection avec la table 0, dans l\'ordre ; createdTables ne garde que les AddTable lisibles ; undoActions défait de la dernière à la première', () => {
  const actions = [['AddTable', 'A', []], ['AddRecord', 'A', null, {}], ['RenameTable', 'B', 'C'], ['AddTable', 'D', []], 'x', ['CreateViewSection', 0, 0, 'record', null, 'E'], ['CreateViewSection', 4, 0, 'record', null, null]];
  const result = { retValues: [{ id: 5, table_id: 'A2' }, 9, 'C2', null, null, { tableRef: 8, viewRef: 8, sectionRef: 9 }, { tableRef: 4, viewRef: 8, sectionRef: 10 }] };
  assert.deepEqual(tableResults(actions, result), [
    { verb: 'AddTable', from: '', real: 'A2', ref: 5 }, { verb: 'RenameTable', from: 'B', real: 'C2', ref: 0 },
    { verb: 'AddTable', from: '', real: '', ref: 0 }, { verb: 'CreateViewSection', from: '', real: '', ref: 8 }]);
  assert.deepEqual(createdTables(actions, result), ['A2']);
  assert.deepEqual(undoActions(tableResults(actions, result).filter(entry => entry.real)), [['RenameTable', 'C2', 'B'], ['RemoveTable', 'A2']]);
  assert.deepEqual(tableResults(null, result), []);
  assert.deepEqual(tableResults(actions, { retValues: 'x' }).map(entry => [entry.real, entry.ref]), [['', 0], ['', 0], ['', 0], ['', 0]]);
});

test('changedTables et badTables : le repli lit les numéros de ligne (une table nouvelle, une table au nom changé) ; la réponse de Grist, quand elle parle, reste la référence', () => {
  const before = new Map([[1, 'Clients'], [2, `${PP}Avant`]]);
  const after = new Map([[1, 'Clients'], [2, 'GFS_Piege'], [3, 'GFS_Trash'], [4, `${PP}Neuve`]]);
  assert.deepEqual(changedTables(before, after), [
    { verb: 'RenameTable', from: `${PP}Avant`, real: 'GFS_Piege', ref: 2 }, { verb: 'AddTable', from: '', real: 'GFS_Trash', ref: 3 }, { verb: 'AddTable', from: '', real: `${PP}Neuve`, ref: 4 }]);
  const refused = name => (/^GFS_/.test(name) ? 'refusé' : null);
  const spoken = [{ verb: 'AddTable', from: '', real: `${PP}Neuve`, ref: 4 }];
  assert.deepEqual(badTables(spoken, before, after, refused), [], 'la réponse dit le nom de chaque table du lot : GFS_Trash (d\'un autre) n\'est pas jugée');
  assert.deepEqual(badTables([...spoken, { verb: 'AddTable', from: '', real: '', ref: 0 }], before, after, refused).map(entry => entry.real), ['GFS_Piege', 'GFS_Trash'], 'une table du lot sans nom ni numéro : le repli juge le document');
});

// La table du document (contrats 6.4, 6.2, 7.4) : lire ne crée rien, écrire relit puis écrit, la table naît avec l'accord de la personne.
// Le port est un faux Grist en mémoire (fake-grist.mjs) ; ce qui dépend de ce que Grist envoie vraiment (identifiant rendu par AddTable, colonnes lues,
// adresse écrite par la formule déclenchée) se mesure dans le labo (run-modules.mjs, run-identite.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rangement, TableDeclined, TABLE, RESERVED } from '../js/files/rangement.js';
import { fakeGrist } from './fake-grist.mjs';
import { appFilingOf } from '../js/files/app-filing.js';
import { publipostage } from './helpers.mjs';

const row = (id, extra) => ({ id, User: '', App: '', File: '', Favorite: false, Folder: '', Collapsed: false, Value: '', Address: '', Name: '', ...extra });
const full = ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Value', 'Address', 'Name'];
const accept = () => async () => true;
// Grist réutilise les numéros de ligne libérés : un essai ne s'appuie jamais sur le numéro d'une ligne que la sonde a précédée.
const withoutIds = rows => rows.map(({ id, ...line }) => line);
// Les essais qui ne portent pas sur l'identité : la sonde n'écrit rien (document en lecture seule), ils comptent les écritures de ce qu'ils testent.
const noProbe = { canWrite: () => false };
// Le numéro de structure (structure.js) est noté après le premier geste qui écrit dans la table, dans un lot à part : les essais qui ne portent pas sur lui ne le
// comptent pas (ceux qui le gardent sont plus bas, « numéro de structure »).
const isMark = action => Boolean(action[3]) && action[3].App === 'gfs' && action[3].File === 'structure';
const unmarked = actions => actions.filter(action => !isMark(action));
const dataRows = rows => rows.filter(line => line.File !== 'structure');

test('lire sans la table : rien n\'existe, rien n\'est créé', async () => {
  const { port, actions } = fakeGrist({ Clients: { columns: ['id', 'Nom'], rows: [] } });
  const state = await new Rangement({ port, consent: () => assert.fail('aucune question en lecture') }).read();
  assert.deepEqual(state, { exists: false, columns: [], rowId: null, raw: null, structure: null });
  assert.deepEqual(actions, []);
});

test('lire : la ligne réservée est retrouvée parmi les autres lignes ; un texte illisible vaut aucune valeur', async () => {
  const value = { publipostage: { extensions: ['graphique'] } };
  const tables = { [TABLE]: { columns: full, rows: [
    row(1, { User: 'a@b.fr', App: 'publipostage', File: '3', Favorite: true }),
    row(2, { ...RESERVED, Value: JSON.stringify(value) }),
  ] } };
  const { port } = fakeGrist(tables);
  const state = await new Rangement({ port, consent: accept() }).read();
  assert.equal(state.exists, true);
  assert.equal(state.rowId, 2);
  assert.deepEqual(state.raw, value);
  tables[TABLE].rows[1].Value = '{pas du json';
  const broken = await new Rangement({ port, consent: accept() }).read();
  assert.deepEqual([broken.rowId, broken.raw], [2, null]);
});

test('lire : le nom de la table se reconnaît sans tenir compte de la casse', async () => {
  const { port } = fakeGrist({ gfs_filing: { columns: full, rows: [row(1, { ...RESERVED, Value: '{}' })] } });
  const state = await new Rangement({ port, consent: accept() }).read();
  assert.deepEqual([state.exists, state.rowId, state.raw], [true, 1, {}]);
});

test('écrire sans la table, accord refusé : rien n\'est créé ni écrit, l\'erreur le dit', async () => {
  const { port, actions } = fakeGrist();
  let asked = 0;
  const store = new Rangement({ port, consent: async () => { asked += 1; return false; } });
  await assert.rejects(store.update(() => ({ a: 1 })), error => error instanceof TableDeclined && error.code === 'GFS_TABLE_REFUSEE');
  assert.equal(asked, 1);
  assert.deepEqual(actions, []);
});

test('écrire sans la table, accord donné : la table naît avec toutes ses colonnes, la sonde passe, puis la ligne réservée', async () => {
  const { port, tables, actions } = fakeGrist();
  const store = new Rangement({ port, consent: accept() });
  const seen = [];
  const written = await store.update(raw => { seen.push(raw); return { publipostage: { extensions: [] } }; });
  assert.deepEqual(seen, [null]);
  assert.deepEqual(written, { publipostage: { extensions: [] } });
  assert.deepEqual(unmarked(actions).map(action => action[0]), ['AddTable', 'AddRecord', 'RemoveRecord', 'AddRecord']);
  assert.deepEqual(tables[TABLE].columns, full);
  assert.deepEqual(actions[0][2].map(column => `${column.id}:${column.type}`), ['User:Text', 'App:Text', 'File:Text', 'Favorite:Bool', 'Folder:Text', 'Collapsed:Bool', 'Value:Text', 'Address:Text', 'Name:Text']);
  assert.deepEqual(withoutIds(dataRows(tables[TABLE].rows)), [{ ...RESERVED, Value: '{"publipostage":{"extensions":[]}}', Address: '', Name: '' }], 'la ligne-sonde est partie, la ligne réservée est seule');
});

test('la colonne Adresse naît avec sa formule déclenchée : Grist la remplit à la création d\'une ligne, jamais ensuite, et seulement pour la ligne-sonde', async () => {
  const { port, actions } = fakeGrist();
  await new Rangement({ port, consent: accept() }).update(() => ({}));
  const column = actions[0][2].find(item => item.id === 'Address');
  assert.deepEqual([column.isFormula, column.recalcWhen, column.recalcDeps], [false, 0, null]);
  assert.equal(column.formula, "user.Email if $User == '@sonde' else ''");
});

test('la colonne Name naît avec sa formule déclenchée sur `user.Name` (22/12) : comme l\'adresse, remplie à la création de la ligne-sonde seulement', async () => {
  const { port, actions } = fakeGrist();
  await new Rangement({ port, consent: accept() }).update(() => ({}));
  const column = actions[0][2].find(item => item.id === 'Name');
  assert.deepEqual([column.type, column.isFormula, column.recalcWhen, column.recalcDeps], ['Text', false, 0, null]);
  assert.equal(column.formula, "(user.Name or '') if $User == '@sonde' else ''");
});

test('l\'identifiant que Grist a vraiment donné à la table est celui des écritures suivantes', async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const { port, tables, actions } = fakeGrist({}, { renameTo: 'GFS_Filing2' });
    await new Rangement({ port, consent: accept() }).update(() => ({}));
    assert.ok(actions.slice(1).every(action => action[1] === 'GFS_Filing2'), 'la sonde comme la ligne réservée vont à la table que Grist a nommée');
    assert.equal(dataRows(tables.GFS_Filing2.rows).length, 1);
  } finally { console.warn = warn; }
});

test('écrire une table qui existe : la ligne est relue puis mise à jour, les autres lignes ne bougent pas', async () => {
  const other = row(1, { User: 'a@b.fr', App: 'publipostage', File: '3', Favorite: true });
  const tables = { [TABLE]: { columns: full, rows: [other, row(2, { ...RESERVED, Value: '{"automation":{"extensions":[]}}' })] } };
  const { port, actions } = fakeGrist(tables);
  const store = new Rangement({ port, consent: () => assert.fail('la table existe : pas de question'), ...noProbe });
  const seen = [];
  await store.update(raw => { seen.push(raw); return { ...raw, publipostage: { extensions: [] } }; });
  assert.deepEqual(seen, [{ automation: { extensions: [] } }], 'la valeur est relue juste avant d\'écrire');
  assert.deepEqual(unmarked(actions), [['UpdateRecord', TABLE, 2, { Value: '{"automation":{"extensions":[]},"publipostage":{"extensions":[]}}' }]]);
  assert.deepEqual(tables[TABLE].rows[0], other);
  tables[TABLE].rows[1].Value = '{"autre":{"extensions":[]}}'; // quelqu'un d'autre a écrit entre-temps
  await store.update(raw => { seen.push(raw); return raw; });
  assert.deepEqual(seen.at(-1), { autre: { extensions: [] } }, 'chaque écriture relit');
});

test('une table sans ligne réservée : la ligne est ajoutée, sans toucher aux autres', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { User: 'a@b.fr', App: 'x', File: '1', Folder: 'Factures' })] } };
  const { port, actions } = fakeGrist(tables);
  await new Rangement({ port, consent: () => assert.fail('pas de question'), ...noProbe }).update(() => ({ x: { extensions: [] } }));
  assert.deepEqual(unmarked(actions).map(action => action[0]), ['AddRecord']);
  assert.equal(dataRows(tables[TABLE].rows).length, 2);
  assert.equal(tables[TABLE].rows[0].Folder, 'Factures');
});

test('une colonne absente est ajoutée avant d\'être écrite : un seul écrit sur une colonne inconnue annulerait tout', async () => {
  const noValue = full.filter(column => column !== 'Value');
  const { port, tables, actions } = fakeGrist({ [TABLE]: { columns: noValue, rows: [row(1, { User: 'a@b.fr' })] } });
  await new Rangement({ port, consent: accept(), ...noProbe }).update(() => ({ x: { extensions: [] } }));
  assert.deepEqual(unmarked(actions).map(action => [action[0], action[1]]), [['AddColumn', TABLE], ['AddRecord', TABLE]]);
  assert.equal(actions[0][2], 'Value');
  assert.ok(tables[TABLE].columns.includes('Value'));
});

test('la table est née pendant la question : pas de seconde création', async () => {
  const tables = {};
  const { port, actions } = fakeGrist(tables);
  const consent = async () => { tables[TABLE] = { columns: full, rows: [row(1, { ...RESERVED, Value: '{"a":{"extensions":[]}}' })] }; return true; };
  const seen = [];
  await new Rangement({ port, consent, ...noProbe }).update(raw => { seen.push(raw); return raw; });
  assert.deepEqual(seen, [{ a: { extensions: [] } }], 'la valeur est relue après la question');
  assert.deepEqual(unmarked(actions).map(action => action[0]), ['UpdateRecord']);
});

// Le rangement des fichiers par GFS (contrats 6.4) : une ligne par (personne, app, fichier), relue puis écrite en un seul lot.
const countLots = port => {
  const apply = port.doc.applyUserActions;
  const lots = [];
  port.doc.applyUserActions = list => { if (!(list.length === 1 && isMark(list[0]))) lots.push(list.length); return apply(list); };
  return lots;
};

test('setFiling : la ligne de la personne est mise à jour, celle qui manque est ajoutée, en un seul lot ; les autres ne bougent pas', async () => {
  const mine = row(1, { App: 'publipostage', File: '3', Folder: 'Factures' });
  const other = row(2, { User: 'a@b.fr', App: 'publipostage', File: '3', Favorite: true, Folder: 'Privé' });
  const reserved = row(3, { ...RESERVED, Value: '{}' });
  const tables = { [TABLE]: { columns: full, rows: [mine, other, reserved] } };
  const { port, actions } = fakeGrist(tables);
  const lots = countLots(port);
  await new Rangement({ port, consent: () => assert.fail('la table existe : pas de question'), ...noProbe }).setFiling([
    { app: 'publipostage', file: 3, pinned: true, folder: 'Factures/2026' },
    { app: 'form', file: '7', pinned: false, folder: '' },
  ]);
  assert.deepEqual(lots, [2]);
  assert.deepEqual(unmarked(actions), [
    ['UpdateRecord', TABLE, 1, { Favorite: true, Folder: 'Factures/2026' }],
    ['AddRecord', TABLE, null, { User: '', App: 'form', File: '7', Favorite: false, Folder: '' }],
  ]);
  assert.deepEqual(tables[TABLE].rows[1], other);
  assert.deepEqual(tables[TABLE].rows[2], reserved);
});

test('setFiling : une liste vide n\'écrit rien, pas même la sonde', async () => {
  const { port, actions } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: 'ana@exemple.org' });
  await new Rangement({ port, consent: accept() }).setFiling([]);
  assert.deepEqual(actions, []);
});

test('setFiling : les dossiers gardés sans fichier (6.4, point 11) — une ligne d\'état ajoutée si elle manque, toutes celles de la personne retirées, dans le même lot que les fichiers ; ni les autres personnes ni les lignes de fichiers ne bougent', async () => {
  const tables = { [TABLE]: { columns: full, rows: [
    row(1, { Folder: 'Contrats' }),
    row(2, { Folder: 'Vieux' }), row(3, { Folder: 'Vieux' }),
    row(4, { User: 'a@b.fr', Folder: 'Vieux' }),
    row(5, { App: 'publipostage', File: '3', Folder: 'Vieux' }),
  ] } };
  const { port, actions } = fakeGrist(tables);
  const lots = countLots(port);
  await new Rangement({ port, consent: () => assert.fail('la table existe : pas de question'), ...noProbe }).setFiling(
    [{ app: 'publipostage', file: 3, pinned: false, folder: 'Neuf' }],
    { add: ['Contrats', 'Neuf', 'Neuf', 'Vieux'], drop: ['Vieux', 'Absent'] },
  );
  assert.deepEqual(lots, [4], 'un seul lot : le fichier, deux retraits, un ajout');
  assert.deepEqual(unmarked(actions), [
    ['UpdateRecord', TABLE, 5, { Favorite: false, Folder: 'Neuf' }],
    ['RemoveRecord', TABLE, 2, undefined], ['RemoveRecord', TABLE, 3, undefined],
    ['AddRecord', TABLE, null, { User: '', App: '', File: '', Folder: 'Neuf', Favorite: false }],
  ], '« Contrats » est déjà gardé ; « Neuf » une seule fois ; « Vieux » est retiré, pas rajouté ; « Absent » n\'a aucune ligne');
  assert.deepEqual(withoutIds(dataRows(tables[TABLE].rows)).map(line => [line.User, line.App, line.File, line.Folder]),
    [['', '', '', 'Contrats'], ['a@b.fr', '', '', 'Vieux'], ['', 'publipostage', '3', 'Neuf'], ['', '', '', 'Neuf']]);
});

test('setFiling : des dossiers seuls s\'écrivent sans fichier ; un lot qui n\'a rien à dire n\'écrit rien ; les lignes d\'état sont celles de la personne que Grist connaît', async () => {
  const tables = { [TABLE]: { columns: full, rows: [] } };
  const { port, actions } = fakeGrist(tables, { email: 'ana@exemple.org' });
  const rangement = new Rangement({ port, consent: accept() });
  await rangement.setFiling([], { add: [], drop: [] });
  assert.deepEqual(actions, []);
  await rangement.setFiling([], { add: ['Contrats/2026'] });
  const written = tables[TABLE].rows.filter(line => line.Folder === 'Contrats/2026');
  assert.equal(written.length, 1);
  assert.deepEqual([written[0].User, written[0].App, written[0].File, written[0].Favorite], ['ana@exemple.org', '', '', false], 'à elle seule, sans app ni fichier');
  await rangement.setFiling([], { drop: ['Contrats/2026'] });
  assert.equal(tables[TABLE].rows.filter(line => line.Folder === 'Contrats/2026').length, 0);
});

test('setFiling : un dossier qui revient avec son apparence (Ctrl+Z d\'une suppression) écrit sa cellule `Value` ; la colonne absente est ajoutée avant, une ligne qui existe déjà n\'est pas touchée', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { User: 'ana@exemple.org', Folder: 'Present' })] } };
  const { port } = fakeGrist(tables, { email: 'ana@exemple.org' });
  await new Rangement({ port, consent: accept() }).setFiling([], { add: ['Vide', 'Present'], looks: { Vide: { color: 'red', emoji: '🧾' }, Present: { color: 'blue' }, Autre: { glyph: 'star' } } });
  const mine = dataRows(tables[TABLE].rows).filter(line => line.User === 'ana@exemple.org' && !line.App && !line.File);
  assert.deepEqual(mine.map(line => [line.Folder, line.Value]).sort(), [['Present', ''], ['Vide', JSON.stringify({ look: { color: 'red', emoji: '🧾' } })]],
    '« Present » a déjà sa ligne, laissée telle quelle ; « Autre » n\'est pas ajouté : seule l\'apparence d\'un dossier ajouté s\'écrit');
  const older = fakeGrist({ [TABLE]: { columns: full.filter(name => name !== 'Value'), rows: [] } }, { email: 'ana@exemple.org' });
  await new Rangement({ port: older.port, consent: accept() }).setFiling([], { add: ['Vide'], looks: { Vide: { glyph: 'star' } } });
  const at = verb => older.actions.findIndex(action => action[0] === verb && (verb !== 'AddColumn' || action[2] === 'Value') && (verb !== 'AddRecord' || action[3].Folder === 'Vide'));
  assert.ok(at('AddColumn') >= 0 && at('AddRecord') > at('AddColumn'), 'la colonne `Value` d\'abord : une colonne inconnue annulerait le lot');
  const plain = fakeGrist({ [TABLE]: { columns: full.filter(name => name !== 'Value'), rows: [] } }, { email: 'ana@exemple.org' });
  await new Rangement({ port: plain.port, consent: accept() }).setFiling([], { add: ['Vide'] });
  assert.equal(plain.actions.some(action => action[0] === 'AddColumn' && action[2] === 'Value'), false, 'sans apparence, rien de plus qu\'avant : la colonne `Value` n\'est pas demandée');
});

test('setFiling en sourdine : sans la table rien n\'est écrit et rien n\'est demandé, avec elle le lot part, une colonne de rangement absente n\'est jamais ajoutée ; rend true seulement quand un lot est parti', async () => {
  const none = fakeGrist({ Clients: { columns: ['id', 'Nom'], rows: [] } });
  assert.equal(await new Rangement({ port: none.port, consent: () => assert.fail('aucune question'), ...noProbe }).setFiling([], { add: ['A'], quiet: true }), false);
  assert.deepEqual(none.actions, [], 'la table n\'est pas créée');
  const tables = { [TABLE]: { columns: full, rows: [] } };
  const here = fakeGrist(tables);
  assert.equal(await new Rangement({ port: here.port, consent: () => assert.fail('aucune question'), ...noProbe }).setFiling([], { add: ['A'], quiet: true }), true);
  assert.deepEqual(unmarked(here.actions), [['AddRecord', TABLE, null, { User: '', App: '', File: '', Folder: 'A', Favorite: false }]]);
  const old = fakeGrist({ [TABLE]: { columns: ['id', 'User', 'App', 'File', 'Value'], rows: [] } });
  assert.equal(await new Rangement({ port: old.port, consent: () => assert.fail('aucune question'), ...noProbe }).setFiling([], { add: ['A'], quiet: true }), false);
  assert.deepEqual(old.actions, [], 'ni colonne ajoutée, ni ligne écrite');
});

test('setFiling : un dossier déjà gardé et rien d\'autre à écrire n\'envoie aucun lot', async () => {
  const { port, actions } = fakeGrist({ [TABLE]: { columns: full, rows: [row(1, { Folder: 'A' })] } });
  assert.equal(await new Rangement({ port, consent: accept(), ...noProbe }).setFiling([], { add: ['A'] }), false);
  assert.deepEqual(actions, []);
});

test('setFiling sans la table : la personne décide ; refus, rien n\'est écrit ; accord, la table naît puis la ligne', async () => {
  const refused = fakeGrist();
  await assert.rejects(new Rangement({ port: refused.port, consent: async () => false }).setFiling([{ app: 'x', file: '1', pinned: true, folder: '' }]),
    error => error instanceof TableDeclined);
  assert.deepEqual(refused.actions, []);
  const given = fakeGrist();
  await new Rangement({ port: given.port, consent: accept(), ...noProbe }).setFiling([{ app: 'x', file: '1', pinned: true, folder: 'A' }]);
  assert.deepEqual(unmarked(given.actions).map(action => action[0]), ['AddTable', 'AddRecord']);
  assert.deepEqual(dataRows(given.tables[TABLE].rows), [{ id: 1, User: '', App: 'x', File: '1', Favorite: true, Folder: 'A', Address: '', Name: '' }]);
});

test('setFiling : une table d\'une version ancienne reçoit d\'abord ses colonnes de rangement, avec leur type', async () => {
  const old = ['id', 'User', 'App', 'File', 'Value'];
  const { port, tables, actions } = fakeGrist({ [TABLE]: { columns: [...old], rows: [row(1, { ...RESERVED, Value: '{}' })] } });
  await new Rangement({ port, consent: accept(), ...noProbe }).setFiling([{ app: 'x', file: '1', pinned: true, folder: 'A' }]);
  assert.deepEqual(actions.slice(0, 2), [['AddColumn', TABLE, 'Favorite', { type: 'Bool' }], ['AddColumn', TABLE, 'Folder', { type: 'Text' }]]);
  assert.equal(actions[2][0], 'AddRecord');
  assert.deepEqual(tables[TABLE].columns, [...old, 'Favorite', 'Folder']);
});

// ---------- l'adresse de la personne (contrats 6.4, point 6) : une ligne-sonde, ajoutée puis retirée, dont Grist remplit `Address`

const ANA = 'ana@exemple.org';
const BEN = 'ben@exemple.org';
const PROBE_ROW = { User: '@sonde' };
const verbs = actions => actions.map(action => action[0]);
const mine = (tables, who) => tables[TABLE].rows.filter(line => line.User === who);

test('identify : la sonde est ajoutée puis retirée aussitôt, l\'adresse que Grist a écrite est retenue, et rien ne se rejoue', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { ...RESERVED, Value: '{}' })] } };
  const { port, actions } = fakeGrist(tables, { email: ANA });
  const heard = [];
  const store = new Rangement({ port, consent: () => assert.fail('la sonde ne demande rien'), onIdentity: address => heard.push(address) });
  assert.equal(store.identity, '', 'avant la sonde, la personne est inconnue : rangement commun');
  assert.equal(await store.identify(), ANA);
  assert.deepEqual(actions, [['AddRecord', TABLE, null, PROBE_ROW], ['RemoveRecord', TABLE, 2, undefined]]);
  assert.deepEqual(tables[TABLE].rows.map(line => line.id), [1], 'la ligne-sonde n\'est plus là');
  assert.equal(store.identity, ANA);
  assert.equal(await store.identify(), ANA);
  assert.equal(actions.length, 2, 'une seule sonde par ouverture');
  assert.deepEqual(heard, [ANA]);
});

test('identify : le nom que Grist a écrit avec l\'adresse est retenu (22/12), sans chevrons ni plus de 120 signes ; il est donné avant l\'adresse annoncée', async () => {
  const tables = { [TABLE]: { columns: full, rows: [] } };
  const { port } = fakeGrist(tables, { email: ANA, name: '  Ana <b>Durand  ' });
  const heard = [];
  const store = new Rangement({ port, consent: accept(), onIdentity: address => heard.push([address, store.personName]) });
  assert.equal(store.personName, '', 'avant la sonde, aucun nom');
  assert.equal(await store.identify(), ANA);
  assert.equal(store.personName, 'Ana bDurand');
  assert.deepEqual(heard, [[ANA, 'Ana bDurand']], 'l\'app qui reçoit l\'adresse reçoit aussi le nom');
  const long = new Rangement({ port: fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA, name: 'x'.repeat(300) }).port, consent: accept() });
  await long.identify();
  assert.equal(long.personName.length, 120);
});

test('identify : sans nom (Grist n\'en donne pas) ou sans adresse (l\'anonyme), le nom reste vide', async () => {
  const nameless = new Rangement({ port: fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA }).port, consent: accept() });
  assert.equal(await nameless.identify(), ANA);
  assert.equal(nameless.personName, '');
  const anonymous = new Rangement({ port: fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: 'anon@getgrist.com', name: 'Anonymous' }).port, consent: accept() });
  assert.equal(await anonymous.identify(), '');
  assert.equal(anonymous.personName, '', 'le nom d\'une personne inconnue n\'est jamais gardé');
});

test('identify : un document d\'avant (sans colonne Name) la reçoit au passage de la sonde, sans toucher aux lignes ; si elle ne peut pas être ajoutée, l\'adresse est lue quand même', async () => {
  const before = ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Value', 'Address'];
  const tables = { [TABLE]: { columns: [...before], rows: [{ id: 1, ...RESERVED, Favorite: false, Folder: '', Collapsed: false, Value: '{}', Address: '' }] } };
  const { port, actions } = fakeGrist(tables, { email: ANA, name: 'Ana' });
  const store = new Rangement({ port, consent: accept() });
  assert.equal(await store.identify(), ANA);
  assert.equal(actions[0][0], 'AddColumn', 'la colonne manquante est ajoutée avant la sonde');
  assert.equal(actions[0][2], 'Name');
  assert.equal(store.personName, 'Ana');
  assert.equal(tables[TABLE].rows.length, 1, 'aucune autre ligne touchée');
  const warn = console.warn;
  console.warn = () => {};
  try {
    const refused = fakeGrist({ [TABLE]: { columns: [...before], rows: [] } }, { email: ANA, name: 'Ana', fail: { AddColumn: 'refusé' } });
    const blocked = new Rangement({ port: refused.port, consent: accept() });
    assert.equal(await blocked.identify(), ANA, 'l\'adresse n\'attend pas le nom');
    assert.equal(blocked.personName, '');
  } finally { console.warn = warn; }
});

test('identify : sans table, rien n\'est créé ni écrit ; la table née plus tard, le geste suivant apprend l\'adresse', async () => {
  const tables = {};
  const { port, actions } = fakeGrist(tables, { email: ANA });
  const store = new Rangement({ port, consent: () => assert.fail('la sonde ne crée jamais la table') });
  assert.equal(await store.identify(), '');
  assert.deepEqual(actions, []);
  tables[TABLE] = { columns: full, rows: [] };
  assert.equal(await store.identify(), ANA, 'pas de refus gardé : la table existe maintenant');
});

test('identify : en lecture seule, rien n\'est tenté (un refus de plus pour rien) ; plus tard, quand l\'écriture est permise, la sonde passe', async () => {
  const tables = { [TABLE]: { columns: full, rows: [] } };
  const { port, actions } = fakeGrist(tables, { email: ANA });
  let writable = false;
  const store = new Rangement({ port, consent: accept(), canWrite: () => writable });
  assert.equal(await store.identify(), '');
  assert.deepEqual(actions, []);
  writable = true;
  assert.equal(await store.identify(), ANA);
});

test('identify : ce que Grist écrit n\'est pas toujours une adresse (anonyme, vide, erreur de la formule, nom réservé) : la personne reste inconnue, sans refaire la sonde', async () => {
  for (const email of [null, '', 'anon@getgrist.com', 'ANON@GetGrist.com', ['E', 'AttributeError'], '@document', 'sans-arobase', 'deux@arobases@exemple.org', 'avec espace@exemple.org']) {
    const { port, actions } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email });
    const heard = [];
    const store = new Rangement({ port, consent: accept(), onIdentity: address => heard.push(address) });
    assert.equal(await store.identify(), '', JSON.stringify(email));
    await store.identify();
    assert.deepEqual(verbs(actions), ['AddRecord', 'RemoveRecord'], `${JSON.stringify(email)} : une seule sonde, même sans adresse`);
    assert.deepEqual(heard, []);
  }
});

test('identify : l\'adresse est rendue sans les blancs autour', async () => {
  const { port } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: `  ${ANA} ` });
  assert.equal(await new Rangement({ port, consent: accept() }).identify(), ANA);
});

test('identify ne lève jamais : une ligne refusée par Grist laisse la personne inconnue, le dit une fois, et le geste suivant réessaie', async () => {
  const warn = console.warn;
  const warned = [];
  console.warn = (...parts) => warned.push(parts.join(' '));
  try {
    const { port, actions } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA, fail: { AddRecord: 'accès refusé' } });
    const store = new Rangement({ port, consent: accept() });
    assert.equal(await store.identify(), '');
    assert.equal(warned.length, 1);
    assert.match(warned[0], /adresse de la personne/);
    assert.deepEqual(verbs(actions), ['AddRecord'], 'rien à retirer : la ligne n\'a pas été ajoutée');
    const retry = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA });
    assert.equal(await new Rangement({ port: retry.port, consent: accept() }).identify(), ANA);
  } finally { console.warn = warn; }
});

test('identify : une sonde qu\'on ne peut pas retirer le dit, et l\'adresse lue vaut quand même', async () => {
  const warn = console.warn;
  const warned = [];
  console.warn = (...parts) => warned.push(parts.join(' '));
  try {
    const { port } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA, fail: { RemoveRecord: 'refusé' } });
    assert.equal(await new Rangement({ port, consent: accept() }).identify(), ANA);
    await new Promise(resolve => setImmediate(resolve)); // le retrait part sans que l'adresse l'attende : son échec se dit un instant après
    assert.equal(warned.length, 1);
    assert.match(warned[0], /ligne-sonde/);
  } finally { console.warn = warn; }
});

// ---------- les lignes-sondes restées (25/11 : la page est refaite par Grist entre l'ajout et le retrait, le retrait est perdu) : retirées en tâche de fond

const left = (id, address) => row(id, { User: '@sonde', Address: address });
const settled = () => new Promise(resolve => setImmediate(resolve));

test('sweepProbes : les lignes-sondes que la personne a laissées partent d\'un seul lot ; celles d\'un autre, les autres lignes et la ligne réservée restent', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { ...RESERVED, Value: '{}' }), left(2, ANA), row(3, { User: ANA, App: 'publipostage', File: '4' }), left(4, BEN), left(5, ' Ana@Exemple.org ')] } };
  const { port, actions, batches } = fakeGrist(tables, { email: ANA });
  const store = new Rangement({ port, consent: () => assert.fail('retirer ne demande rien') });
  assert.equal(await store.sweepProbes(), 0, 'sans adresse connue, rien n\'est retiré (celle de qui ?)');
  assert.deepEqual(actions, []);
  assert.equal(await store.identify(), ANA);
  actions.length = 0; batches.length = 0;
  assert.equal(await store.sweepProbes(), 2);
  assert.deepEqual(actions, [['BulkRemoveRecord', TABLE, [2, 5], undefined]], 'un seul lot, les deux lignes de la personne');
  assert.deepEqual(tables[TABLE].rows.map(line => line.id), [1, 3, 4], 'la ligne de Ben, la ligne de rangement et la ligne réservée restent');
  actions.length = 0;
  assert.equal(await store.sweepProbes(), 0);
  assert.deepEqual(actions, [], 'plus rien à retirer : aucune écriture');
});

test('sweepProbes : rien sans table, en lecture seule, ni sur un document qu\'une version plus récente a préparé', async () => {
  const { port: none, actions: noneActions } = fakeGrist({}, { email: ANA });
  const absent = new Rangement({ port: none, consent: accept() });
  assert.equal(await absent.sweepProbes(), 0);
  assert.deepEqual(noneActions, []);

  let writable = true;
  const rows = () => [left(2, ANA)];
  const { port, actions, tables } = fakeGrist({ [TABLE]: { columns: full, rows: rows() } }, { email: ANA });
  const store = new Rangement({ port, consent: accept(), canWrite: () => writable });
  await store.identify();
  actions.length = 0;
  tables[TABLE].rows.push(left(7, ANA));
  writable = false;
  assert.equal(await store.sweepProbes(), 0, 'en lecture seule : aucune écriture');
  assert.deepEqual(actions, []);

  const newer = { [TABLE]: { columns: full, rows: [row(1, { ...RESERVED, App: 'gfs', File: 'apps', Value: '{}' }), row(2, { User: '@document', App: 'gfs', File: 'structure', Value: '{"structure":99}' })] } };
  const future = fakeGrist(newer, { email: ANA });
  const later = new Rangement({ port: future.port, consent: accept() });
  await later.identify();
  newer[TABLE].rows.push(left(9, ANA));
  future.actions.length = 0;
  assert.equal(await later.sweepProbes(), 0, 'un document plus récent ne s\'écrit pas');
  assert.deepEqual(future.actions, []);
});

test('sweepLater : une seule fois par ouverture, en tâche de fond ; un échec ne se dit que dans la console et n\'empêche rien', async () => {
  const tables = { [TABLE]: { columns: full, rows: [left(2, ANA)] } };
  const { port, actions } = fakeGrist(tables, { email: ANA });
  const store = new Rangement({ port, consent: accept() });
  await store.identify();
  await settled(); // le retrait de la sonde de l'ouverture part sans que l'adresse l'attende
  actions.length = 0;
  assert.deepEqual(tables[TABLE].rows.map(line => line.id), [2], 'la sonde de l\'ouverture est partie, la restée reste');
  store.sweepLater(0);
  store.sweepLater(0);
  assert.deepEqual(actions, [], 'rien ne part avant l\'échéance : le démarrage n\'attend rien');
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(actions.map(action => action[0]), ['BulkRemoveRecord'], 'un seul retrait, malgré deux appels');
  assert.equal(tables[TABLE].rows.length, 0);

  const warn = console.warn;
  const warned = [];
  console.warn = (...parts) => warned.push(parts.join(' '));
  try {
    const broken = fakeGrist({ [TABLE]: { columns: full, rows: [left(2, ANA)] } }, { email: ANA, fail: { BulkRemoveRecord: 'refusé' } });
    const sweeper = new Rangement({ port: broken.port, consent: accept() });
    await sweeper.identify();
    sweeper.sweepLater(0);
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(warned.length, 1);
    assert.match(warned[0], /lignes-sondes/);
  } finally { console.warn = warn; }
});

test('identify : une ligne-sonde que le retrait en tâche de fond d\'une autre page a emportée ne dit pas que la personne est inconnue : le geste suivant réessaie', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { ...RESERVED, Value: '{}' })] } };
  const { port, actions } = fakeGrist(tables, { email: ANA });
  const fetchTable = port.doc.fetchTable;
  let first = true;
  port.doc.fetchTable = async name => {
    if (first && name === TABLE && tables[TABLE].rows.some(line => line.User === '@sonde')) { first = false; tables[TABLE].rows = tables[TABLE].rows.filter(line => line.User !== '@sonde'); }
    return fetchTable(name);
  };
  const store = new Rangement({ port, consent: accept() });
  assert.equal(await store.identify(), '', 'cette fois la ligne manque : rien n\'est retenu');
  assert.equal(await store.identify(), ANA, 'le geste suivant refait la sonde et apprend l\'adresse');
  assert.equal(verbs(actions).filter(verb => verb === 'AddRecord').length, 2);
});

test('identify : une table d\'une version ancienne reçoit d\'abord sa colonne Adresse, à formule déclenchée, puis la sonde passe', async () => {
  const old = full.filter(column => column !== 'Address');
  const { port, tables, actions } = fakeGrist({ [TABLE]: { columns: [...old], rows: [row(1, { ...RESERVED, Value: '{}' })] } }, { email: ANA });
  assert.equal(await new Rangement({ port, consent: accept() }).identify(), ANA);
  assert.deepEqual(verbs(actions), ['AddColumn', 'AddRecord', 'RemoveRecord']);
  assert.deepEqual(actions[0].slice(0, 3), ['AddColumn', TABLE, 'Address']);
  assert.deepEqual([actions[0][3].type, actions[0][3].isFormula, actions[0][3].recalcWhen, actions[0][3].recalcDeps], ['Text', false, 0, null]);
  assert.match(actions[0][3].formula, /^user\.Email if \$User == '@sonde'/);
  assert.deepEqual(tables[TABLE].columns, [...old, 'Address']);
});

test('identify : une table sans colonne Utilisateur n\'est pas touchée (la ligne-sonde ne s\'y écrirait pas)', async () => {
  const { port, actions } = fakeGrist({ [TABLE]: { columns: ['id', 'Autre'], rows: [] } }, { email: ANA });
  assert.equal(await new Rangement({ port, consent: accept() }).identify(), '');
  assert.deepEqual(actions, []);
});

test('identify : des demandes qui se chevauchent n\'ajoutent qu\'une seule ligne-sonde', async () => {
  const { port, actions } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA });
  const store = new Rangement({ port, consent: accept() });
  assert.deepEqual(await Promise.all([store.identify(), store.identify(), store.identify()]), [ANA, ANA, ANA]);
  assert.deepEqual(verbs(actions), ['AddRecord', 'RemoveRecord']);
});

test('setFiling : les lignes sont à la personne que Grist connaît ; une autre personne a les siennes, que la première ne touche pas', async () => {
  const tables = { [TABLE]: { columns: full, rows: [
    row(1, { User: ANA, App: 'publipostage', File: '3', Favorite: true, Folder: 'Factures' }),
    row(2, { User: BEN, App: 'publipostage', File: '3', Favorite: false, Folder: 'Privé' }),
    row(3, { User: '', App: 'publipostage', File: '3', Folder: 'Commun' }),
  ] } };
  const ana = fakeGrist(tables, { email: ANA });
  await new Rangement({ port: ana.port, consent: accept() }).setFiling([{ app: 'publipostage', file: 3, pinned: false, folder: 'Factures/2026' }, { app: 'form', file: '7', pinned: true, folder: '' }]);
  assert.deepEqual(mine(tables, ANA).map(line => [line.App, line.File, line.Favorite, line.Folder]), [['publipostage', '3', false, 'Factures/2026'], ['form', '7', true, '']]);
  assert.deepEqual(mine(tables, BEN).map(line => line.Folder), ['Privé'], 'celles de Ben ne bougent pas');
  assert.deepEqual(mine(tables, '').map(line => line.Folder), ['Commun'], 'le rangement commun d\'avant ne bouge pas');
  const ben = fakeGrist(tables, { email: BEN });
  await new Rangement({ port: ben.port, consent: accept() }).setFiling([{ app: 'form', file: '7', pinned: true, folder: 'Mes formulaires' }]);
  assert.deepEqual(mine(tables, BEN).map(line => [line.App, line.Folder]), [['publipostage', 'Privé'], ['form', 'Mes formulaires']]);
  assert.deepEqual(mine(tables, ANA).map(line => line.Folder), ['Factures/2026', ''], 'celles d\'Ana ne bougent pas');
});

test('setFiling sans la table : la personne accepte, la table naît, GFS apprend son adresse, et la première ligne est déjà à elle', async () => {
  const { port, tables, actions } = fakeGrist({}, { email: ANA });
  const heard = [];
  const store = new Rangement({ port, consent: accept(), onIdentity: address => heard.push(address) });
  await store.setFiling([{ app: 'x', file: '1', pinned: true, folder: 'A' }]);
  assert.deepEqual(verbs(unmarked(actions)), ['AddTable', 'AddRecord', 'RemoveRecord', 'AddRecord']);
  assert.deepEqual(withoutIds(dataRows(tables[TABLE].rows)), [{ User: ANA, App: 'x', File: '1', Favorite: true, Folder: 'A', Address: '', Name: '' }]);
  assert.equal(store.identity, ANA);
  assert.deepEqual(heard, [ANA]);
});

test('setFiling : une personne que Grist ne connaît pas (anonyme, lecture seule) range dans le rangement commun, comme avant', async () => {
  const anonymous = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: 'anon@getgrist.com' });
  await new Rangement({ port: anonymous.port, consent: accept() }).setFiling([{ app: 'x', file: '1', pinned: true, folder: '' }]);
  assert.deepEqual(dataRows(anonymous.tables[TABLE].rows).map(line => line.User), ['']);
  const reader = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA });
  await new Rangement({ port: reader.port, consent: accept(), ...noProbe }).setFiling([{ app: 'x', file: '1', pinned: true, folder: '' }]);
  assert.deepEqual(dataRows(reader.tables[TABLE].rows).map(line => line.User), ['']);
  assert.ok(!verbs(reader.actions).includes('RemoveRecord'), 'aucune sonde en lecture seule');
});

test('update (les apps installées) reconnaît aussi la personne avant d\'écrire : la table peut naître là', async () => {
  const { port, tables, actions } = fakeGrist({}, { email: ANA });
  const store = new Rangement({ port, consent: accept() });
  await store.update(() => ({ publipostage: { extensions: [] } }));
  assert.equal(store.identity, ANA);
  assert.deepEqual(verbs(unmarked(actions)), ['AddTable', 'AddRecord', 'RemoveRecord', 'AddRecord']);
  assert.deepEqual(dataRows(tables[TABLE].rows).map(line => line.User), ['@document']);
});

test('les dossiers suivis « à jour » : une ligne par lien et dossier (app « gfs-suivi »), la liste des fichiers en valeur ; sans table, rien ne s\'écrit et rien ne se demande ; mise à jour sur place, retrait par lien et dossier', async () => {
  const none = fakeGrist({});
  const bare = new Rangement({ port: none.port, consent: () => assert.fail('aucune question : un dossier suivi ne crée jamais la table'), ...noProbe });
  assert.deepEqual(await bare.followed(), []);
  assert.equal(await bare.follow('e1', 'Contrats', ['a']), false);
  assert.equal(await bare.unfollow('e1', 'Contrats'), 0);
  assert.deepEqual(none.actions, []);

  const tables = { [TABLE]: { columns: full, rows: [row(1, { App: 'gfs', File: 'f1', Folder: 'Contrats' })] } };
  const { port, actions } = fakeGrist(tables);
  const filing = new Rangement({ port, consent: () => assert.fail('aucune question'), ...noProbe });
  assert.equal(await filing.follow('e1', 'Contrats', ['a', 'b']), true);
  assert.equal(await filing.follow('e2', 'Contrats', ['a']), true);
  assert.equal(await filing.follow('e1', 'Contrats', ['a', 'b', 'c']), true, 'la ligne du lien et du dossier est mise à jour, pas doublée');
  assert.deepEqual(await filing.followed(), [{ link: 'e1', path: 'Contrats', ids: ['a', 'b', 'c'] }, { link: 'e2', path: 'Contrats', ids: ['a'] }]);
  assert.deepEqual(actions.map(action => action[0]), ['AddRecord', 'AddRecord', 'UpdateRecord']);
  assert.equal(await filing.unfollow('e1', 'Contrats'), 1);
  assert.deepEqual((await filing.followed()).map(each => each.link), ['e2']);
  assert.equal(tables[TABLE].rows.filter(line => line.App === 'gfs').length, 1, 'le rangement des fichiers n\'est pas touché');
});

test('les dossiers suivis sont ceux de la personne : la ligne d\'une autre n\'est pas lue, et une colonne des valeurs absente est ajoutée avant d\'écrire', async () => {
  const tables = { [TABLE]: { columns: ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Address'], rows: [] } };
  const { port, actions } = fakeGrist(tables);
  const filing = new Rangement({ port, consent: () => assert.fail('aucune question'), ...noProbe });
  assert.deepEqual(await filing.followed(), [], 'sans la colonne « Valeur » : rien de suivi, rien d\'ajouté en lecture');
  assert.deepEqual(actions, []);
  assert.equal(await filing.follow('e1', 'Contrats', ['a']), true);
  assert.deepEqual(actions.map(action => action[0]), ['AddColumn', 'AddRecord'], 'la colonne d\'abord (une colonne inconnue annulerait le lot)');
  tables[TABLE].rows.push({ id: 9, User: 'autre@x.fr', App: 'gfs-suivi', File: 'e7', Folder: 'Secret', Value: '["z"]' });
  assert.deepEqual((await filing.followed()).map(each => each.path), ['Contrats'], 'chacun ses dossiers suivis');
});

test('identify rend l\'adresse sans attendre le retrait de la ligne-sonde (une écriture de plus à Grist, deux fois le prix d\'une lecture) ; `learning` est la promesse tant que la sonde est en route, puis l\'adresse', async () => {
  const { port, actions } = fakeGrist({ [TABLE]: { columns: full, rows: [] } }, { email: ANA });
  let stuck = false;
  const apply = port.doc.applyUserActions;
  port.doc.applyUserActions = list => (list[0][0] === 'RemoveRecord' ? (stuck = true, new Promise(() => {})) : apply(list));
  const store = new Rangement({ port, consent: accept() });
  assert.equal(store.learning, '', 'avant la sonde : rien de connu');
  const first = store.identify();
  assert.equal(store.learning, first, 'la sonde en route : la même promesse, sans refaire la sonde');
  const answer = await Promise.race([first, new Promise(resolve => setTimeout(() => resolve('trop long'), 500))]);
  assert.equal(answer, ANA);
  assert.ok(stuck, 'le retrait est parti');
  assert.equal(store.learning, ANA, 'la sonde finie : ce que GFS en sait');
  assert.deepEqual(actions.map(action => action[0]), ['AddRecord'], 'la ligne-sonde est ajoutée une fois ; son retrait est celui qui reste en route');
});

// ----- Le rangement que l'app tient et laisse écrire (js/files/app-filing.js ; contrats 2.4 `rangement.ecriture`, 6.4 point 8) : ses fichiers se rangent chez elle.
const PREFS = 'Publipostage_PreferencesModeles';
const prefColumns = ['id', 'Utilisateur', 'ModeleId', 'Epingle', 'Dossier', 'Replie'];
const pref = (id, extra) => ({ id, Utilisateur: '', ModeleId: 0, Epingle: false, Dossier: '', Replie: false, ...extra });
const appFilings = () => [appFilingOf(publipostage())];
// Le faux Grist note `[verbe, table, ligne, colonnes]` : sans colonnes (un retrait), la quatrième case est vide.
const sent = list => list.map(action => (action[3] === undefined ? action.slice(0, 3) : action));

test('setFiling avec `ecriture` : un fichier de l\'app se range dans sa table, un fichier d\'une autre app dans GFS_Filing, en un seul lot ; GFS_Filing ne reçoit rien pour l\'app', async () => {
  const tables = {
    [TABLE]: { columns: full, rows: [] },
    [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 3, Dossier: 'Factures' }), pref(2, { Utilisateur: 'a@b.fr', ModeleId: 3, Dossier: 'Privé' })] },
  };
  const { port, actions } = fakeGrist(tables);
  const lots = countLots(port);
  await new Rangement({ port, consent: () => assert.fail('les tables existent : pas de question'), appFilings, ...noProbe }).setFiling([
    { app: 'publipostage', file: '3', pinned: true, folder: 'Factures/2026' },
    { app: 'publipostage', file: '4', pinned: false, folder: 'Contrats' },
    { app: 'form', file: '7', pinned: false, folder: 'Formulaires' },
  ]);
  assert.deepEqual(lots, [3], 'un seul lot, que Grist rejoue en entier ou pas du tout');
  assert.deepEqual(unmarked(actions), [
    ['AddRecord', TABLE, null, { User: '', App: 'form', File: '7', Favorite: false, Folder: 'Formulaires' }],
    ['UpdateRecord', PREFS, 1, { Epingle: true, Dossier: 'Factures/2026' }],
    ['AddRecord', PREFS, null, { Utilisateur: '', ModeleId: 4, Epingle: false, Dossier: 'Contrats' }],
  ]);
  assert.deepEqual(tables[PREFS].rows.find(row => row.id === 2), pref(2, { Utilisateur: 'a@b.fr', ModeleId: 3, Dossier: 'Privé' }), 'la ligne d\'une autre personne ne bouge pas');
  assert.equal(tables[TABLE].rows.filter(row => row.App === 'publipostage').length, 0);
});

test('setFiling avec `ecriture` : les dossiers gardés sans fichier s\'écrivent aux deux endroits (une ligne d\'état chez GFS, une chez l\'app), se retirent des deux, sans doublon', async () => {
  const tables = {
    [TABLE]: { columns: full, rows: [row(1, { Folder: 'Vieux' }), row(2, { Folder: 'Déjà' })] },
    [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 0, Dossier: 'Vieux' }), pref(2, { ModeleId: 0, Dossier: 'Déjà' })] },
  };
  const { port, actions } = fakeGrist(tables);
  await new Rangement({ port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling([], { add: ['Neuf', 'Neuf', 'Déjà'], drop: ['Vieux'] });
  assert.deepEqual(sent(unmarked(actions)), [
    ['RemoveRecord', TABLE, 1],
    ['AddRecord', TABLE, null, { User: '', App: '', File: '', Folder: 'Neuf', Favorite: false }],
    ['RemoveRecord', PREFS, 1],
    ['AddRecord', PREFS, null, { Utilisateur: '', ModeleId: 0, Epingle: false, Dossier: 'Neuf' }],
  ]);
  assert.deepEqual(tables[PREFS].rows.map(row => row.Dossier), ['Déjà', 'Neuf']);
  assert.deepEqual(dataRows(tables[TABLE].rows).map(row => row.Folder), ['Déjà', 'Neuf']);
});

test('setFiling avec `ecriture` : ce que GFS_Filing disait déjà de l\'app passe chez elle et part de GFS_Filing, dans le même lot (rien n\'est perdu, rien ne défait plus un rangement fait dans l\'app)', async () => {
  const tables = {
    [TABLE]: { columns: full, rows: [
      row(1, { App: 'publipostage', File: '5', Favorite: true, Folder: 'Archives' }),
      row(2, { App: 'publipostage', File: '6', Folder: '' }),
      row(3, { App: 'form', File: '1', Folder: 'Formulaires' }),
      row(4, { Folder: 'Gardé' }),
      row(5, { ...RESERVED, Value: '{}' }),
    ] },
    [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 6, Dossier: 'Contrats' })] },
  };
  const { port, actions } = fakeGrist(tables);
  const lots = countLots(port);
  await new Rangement({ port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling([{ app: 'publipostage', file: '8', pinned: false, folder: 'Neuf' }]);
  assert.deepEqual(lots, [6]);
  assert.deepEqual(sent(unmarked(actions)), [
    ['AddRecord', PREFS, null, { Utilisateur: '', ModeleId: 8, Epingle: false, Dossier: 'Neuf' }],
    ['AddRecord', PREFS, null, { Utilisateur: '', ModeleId: 5, Epingle: true, Dossier: 'Archives' }],
    ['UpdateRecord', PREFS, 1, { Epingle: false, Dossier: '' }],
    ['AddRecord', PREFS, null, { Utilisateur: '', ModeleId: 0, Epingle: false, Dossier: 'Gardé' }],
    ['RemoveRecord', TABLE, 1],
    ['RemoveRecord', TABLE, 2],
  ]);
  assert.deepEqual(dataRows(tables[TABLE].rows).map(each => each.id), [3, 4, 5], 'la ligne d\'une autre app, la ligne d\'état et la ligne réservée restent');
  await new Rangement({ port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling([{ app: 'publipostage', file: '8', pinned: false, folder: 'Neuf' }]);
  assert.equal(unmarked(actions).length, 7, 'la reprise n\'a lieu qu\'une fois : le second rangement n\'écrit que la ligne du fichier');
});

test('setFiling avec `ecriture` : sans la table de l\'app, ou sans l\'une de ses colonnes, GFS range comme avant dans GFS_Filing ; jamais une table ni une colonne ajoutée chez l\'app', async () => {
  const entry = [{ app: 'publipostage', file: '3', pinned: true, folder: 'Factures' }];
  const first = { [TABLE]: { columns: full, rows: [] } };
  const one = fakeGrist(first);
  await new Rangement({ port: one.port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling(entry);
  assert.deepEqual(unmarked(one.actions), [['AddRecord', TABLE, null, { User: '', App: 'publipostage', File: '3', Favorite: true, Folder: 'Factures' }]]);
  const second = { [TABLE]: { columns: full, rows: [] }, [PREFS]: { columns: ['id', 'Utilisateur', 'ModeleId', 'Dossier'], rows: [] } };
  const two = fakeGrist(second);
  await new Rangement({ port: two.port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling(entry);
  assert.deepEqual(unmarked(two.actions), [['AddRecord', TABLE, null, { User: '', App: 'publipostage', File: '3', Favorite: true, Folder: 'Factures' }]]);
});

test('setFiling avec `ecriture` : la personne identifiée écrit sa propre ligne chez l\'app (la même adresse que celle de GFS_Filing)', async () => {
  const tables = { [TABLE]: { columns: full, rows: [] }, [PREFS]: { columns: prefColumns, rows: [pref(1, { Utilisateur: 'ana@exemple.org', ModeleId: 3, Dossier: 'A' })] } };
  const { port, actions } = fakeGrist(tables, { email: 'ana@exemple.org' });
  await new Rangement({ port, consent: () => assert.fail('pas de question'), appFilings }).setFiling([{ app: 'publipostage', file: '3', pinned: false, folder: 'B' }]);
  assert.deepEqual(actions.filter(([verb, name]) => name === PREFS), [['UpdateRecord', PREFS, 1, { Epingle: false, Dossier: 'B' }]]);
});

// Un dossier de « Moi » partagé se désigne par le numéro de sa ligne d'état (js/sharing/folder-identity.js) : renommer ou déplacer le dossier garde ce numéro.
test('setFiling avec `moved` : la ligne d\'état du dossier change de chemin SUR PLACE (même numéro, jamais retirée puis recréée), celle des sous-dossiers de même', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { Folder: 'E' }), row(2, { Folder: 'E/F' }), row(3, { Folder: 'Autre' })] } };
  const { port, actions } = fakeGrist(tables);
  await new Rangement({ port, consent: () => assert.fail('pas de question'), ...noProbe }).setFiling([], { moved: [['E', 'Neuf'], ['E/F', 'Neuf/F']] });
  assert.deepEqual(unmarked(actions), [['UpdateRecord', TABLE, 1, { Folder: 'Neuf' }], ['UpdateRecord', TABLE, 2, { Folder: 'Neuf/F' }]]);
  assert.deepEqual(dataRows(tables[TABLE].rows).map(line => [line.id, line.Folder]), [[1, 'Neuf'], [2, 'Neuf/F'], [3, 'Autre']], 'les numéros ne bougent pas');
});

test('setFiling avec `merged` : un dossier gardé qui se fond dans un dossier qui existe déjà perd sa ligne (chez GFS et chez l\'app), celle du dossier d\'arrivée ne bouge pas', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { Folder: 'E' }), row(2, { Folder: 'Neuf' })] },
    [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 0, Dossier: 'E' }), pref(2, { ModeleId: 0, Dossier: 'Neuf' })] } };
  const { port, actions } = fakeGrist(tables);
  await new Rangement({ port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling([], { merged: [['E', 'Neuf']] });
  assert.deepEqual(sent(unmarked(actions)), [['RemoveRecord', TABLE, 1], ['RemoveRecord', PREFS, 1]]);
});

test('setFiling avec `moved` : un chemin d\'arrivée qui a déjà sa ligne garde la sienne (celle qui arrive est retirée) ; sans ligne au départ, l\'arrivée est gardée comme avant', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { Folder: 'E' }), row(2, { Folder: 'Neuf' })] } };
  const { port, actions } = fakeGrist(tables);
  await new Rangement({ port, consent: () => assert.fail('pas de question'), ...noProbe }).setFiling([], { moved: [['E', 'Neuf'], ['Sans', 'Autre']] });
  assert.deepEqual(unmarked(actions), [['RemoveRecord', TABLE, 1, undefined],
    ['AddRecord', TABLE, null, { User: '', App: '', File: '', Folder: 'Autre', Favorite: false }]]);
});

test('setFiling avec `moved` et `extra` : un seul lot ; les actions de plus (partages, liens) partent avec ; chez l\'app, la ligne d\'état est retirée puis ajoutée', async () => {
  const tables = {
    [TABLE]: { columns: full, rows: [row(1, { Folder: 'E' })] },
    [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 0, Dossier: 'E' })] },
    GFS_Shares: { columns: ['id', 'Target'], rows: [{ id: 7, Target: 'dossier:moi:a@b.fr/E' }] },
  };
  const { port, actions } = fakeGrist(tables);
  const lots = countLots(port);
  const extra = [['UpdateRecord', 'GFS_Shares', 7, { Target: 'dossier:moi:a@b.fr//1' }]];
  await new Rangement({ port, consent: () => assert.fail('pas de question'), appFilings, ...noProbe }).setFiling([], { moved: [['E', 'Neuf']], extra });
  assert.deepEqual(lots, [4]);
  assert.deepEqual(sent(unmarked(actions)), [['UpdateRecord', TABLE, 1, { Folder: 'Neuf' }], ['RemoveRecord', PREFS, 1],
    ['AddRecord', PREFS, null, { Utilisateur: '', ModeleId: 0, Epingle: false, Dossier: 'Neuf' }], extra[0]]);
  assert.equal(tables.GFS_Shares.rows[0].Target, 'dossier:moi:a@b.fr//1');
});

test('folderRows et folderIds : les lignes d\'état de la personne (numéro, chemin), jamais celles d\'une autre ni d\'un fichier ; `create` ajoute celles qui manquent, aux deux endroits, et rend leur numéro', async () => {
  const tables = {
    [TABLE]: { columns: full, rows: [row(1, { User: ANA, Folder: 'A' }), row(2, { User: BEN, Folder: 'B' }),
      row(3, { User: ANA, App: 'publipostage', File: '4', Folder: 'A' }), row(4, { User: ANA, Folder: '' })] },
    [PREFS]: { columns: prefColumns, rows: [] },
  };
  const rangement = new Rangement({ port: fakeGrist(tables, { email: ANA }).port, consent: () => assert.fail('pas de question'), appFilings });
  assert.deepEqual(await rangement.folderRows(), [{ id: 1, path: 'A' }]);
  assert.deepEqual([...(await rangement.folderIds(['A', 'Neuf'])).entries()], [['A', 1]], 'sans `create`, un dossier sans ligne manque');
  const made = await rangement.folderIds(['A', 'Neuf'], true);
  assert.equal(made.get('A'), 1, 'celui qui a sa ligne la garde');
  assert.ok(made.get('Neuf') > 4, 'celui qui n\'en avait pas en reçoit une');
  assert.deepEqual(tables[PREFS].rows.filter(line => line.ModeleId === 0).map(line => line.Dossier), ['A', 'Neuf'],
    'chez l\'app aussi (A avec ce que GFS disait de l\'app), comme un dossier gardé sans fichier');
  assert.deepEqual(mine(tables, BEN).map(line => line.Folder), ['B'], 'les lignes de Ben ne bougent pas');
});

// ----- Les lectures d'avant l'écriture partent ensemble (23/11, étude « écrire sans attendre » : huit allers-retours en file avant que le dossier ne s'affiche).
// Un faux Grist dont chaque lecture dure un instant : `peak` est le plus grand nombre de lectures de tables ou de listes en même temps.
function slowReads(port) {
  const state = { peak: 0, open: 0, calls: [] };
  for (const method of ['listTables', 'fetchTable']) {
    const real = port.doc[method];
    port.doc[method] = async (...args) => {
      state.calls.push([method, args[0] || '']);
      state.open += 1;
      state.peak = Math.max(state.peak, state.open);
      await new Promise(resolve => setTimeout(resolve, 15));
      try { return await real(...args); } finally { state.open -= 1; }
    };
  }
  return state;
}

test('setFiling : la table du rangement et celle de l\'app se lisent en même temps, non l\'une après l\'autre', async () => {
  const tables = { [TABLE]: { columns: full, rows: [] }, [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 3 })] } };
  const { port } = fakeGrist(tables);
  const reads = slowReads(port);
  const store = new Rangement({ port, consent: () => assert.fail('les tables existent'), appFilings, ...noProbe });
  await store.setFiling([{ app: 'publipostage', file: '3', pinned: true, folder: 'A' }]);
  assert.equal(reads.peak, 2, 'la première fois : la liste des tables se lit deux fois à la fois (rangement et app), puis les deux tables');
  reads.peak = 0;
  await store.setFiling([{ app: 'publipostage', file: '3', pinned: false, folder: 'A' }]);
  assert.equal(reads.peak, 4, 'les identifiants sont connus : les deux tables et les deux listes partent ensemble');
});

test('une table déjà vue est lue en même temps que la liste qui confirme son nom : le deuxième geste attend un aller-retour de moins', async () => {
  const { port } = fakeGrist({ [TABLE]: { columns: full, rows: [row(1, { ...RESERVED, Value: '{}' })] } });
  const reads = slowReads(port);
  const store = new Rangement({ port, consent: accept() });
  await store.read();
  assert.deepEqual(reads.calls.map(call => call[0]), ['listTables', 'fetchTable'], 'la première fois : la liste, puis la table');
  reads.calls.length = 0;
  reads.peak = 0;
  await store.read();
  assert.equal(reads.peak, 2, 'la deuxième fois : la table part sans attendre la liste');
  assert.deepEqual(reads.calls.map(call => call[0]).sort(), ['fetchTable', 'listTables']);
});

test('une table vue qui change de nom ou disparaît : la liste fait foi, la lecture d\'avance est jetée sans erreur', async () => {
  const tables = { [TABLE]: { columns: full, rows: [row(1, { ...RESERVED, Value: '{"a":1}' })] } };
  const { port } = fakeGrist(tables);
  const store = new Rangement({ port, consent: accept() });
  assert.equal((await store.read()).exists, true);
  tables.gfs_filing = tables[TABLE]; // Grist rend la table sous un autre nom (la casse)
  delete tables[TABLE];
  assert.deepEqual((await store.read()).raw, { a: 1 }, 'lue sous son nouveau nom');
  delete tables.gfs_filing;
  assert.equal((await store.read()).exists, false, 'disparue : rien n\'existe, sans erreur ni lecture en suspens');
});

test('setFiling : la table du rangement née pendant la question, les tables des apps sont relues après sa création', async () => {
  const tables = { [PREFS]: { columns: prefColumns, rows: [pref(1, { ModeleId: 3 })] } };
  const { port } = fakeGrist(tables);
  const events = [];
  const apply = port.doc.applyUserActions;
  port.doc.applyUserActions = list => { events.push(`écrit:${list[0][0]}`); return apply(list); };
  const fetch = port.doc.fetchTable;
  port.doc.fetchTable = name => { events.push(`lu:${name}`); return fetch(name); };
  await new Rangement({ port, consent: async () => { events.push('question'); return true; }, appFilings, ...noProbe }).setFiling([{ app: 'publipostage', file: '3', pinned: true, folder: 'A' }]);
  assert.ok(events.lastIndexOf(`lu:${PREFS}`) > events.indexOf('écrit:AddTable'), `la table de l'app est relue après la création : ${events.join(' ')}`);
  assert.ok(events.indexOf('question') < events.indexOf('écrit:AddTable'));
});

// La console SQL (js/console/console-guard.js, console-sql.js, console-schema.js ; contrats 6.4 point 45, faits vérifiés 365) : ce que GFS laisse partir vers `GET /sql`
// quand la personne tape une requête, le jeton qui part avec, ce que la console dit de chaque refus, et la liste des tables qu'elle montre. Les refus du serveur
// sont ceux mesurés dans un vrai Grist le 23/12 (labo/run-console-sql.mjs les rejoue : ici, des doublures qui rendent ce qu'il a rendu).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, inspect, STATEMENT_MAX } from '../js/console/console-guard.js';
import { runStatement, shape, describe, ROWS_MAX } from '../js/console/console-sql.js';
import { readSchema, filterSchema } from '../js/console/console-schema.js';
import { TransferError } from '../js/broker/transfer.js';

const refused = () => new TransferError('http', 'Grist a refusé', 403);
const silent = () => new TransferError('network', 'NetworkError when attempting to fetch resource.');

test('la garde laisse partir les lectures : SELECT, WITH, VALUES, avec ou sans « ; » final, commentaires compris', () => {
  for (const text of ['SELECT 1', 'select * from Personnes where Age > 30 limit 5;', '  WITH a AS (SELECT 1 AS x) SELECT x FROM a', 'VALUES (1), (2)',
    '-- les adultes\nSELECT Nom FROM Personnes /* tous */ WHERE Age >= 18 ;  -- fini\n', 'SELECT "Nom du client" FROM [Clients] WHERE x = \'a;b\'']) {
    assert.deepEqual(check(text), { problem: null }, text);
  }
});

test('la garde refuse ce qui n\'est pas une lecture : le jeton qui peut écrire ne part jamais avec', () => {
  for (const text of ['UPDATE Personnes SET Age = 1', 'DELETE FROM Personnes', 'INSERT INTO Personnes VALUES (1)', 'DROP TABLE Personnes', 'PRAGMA table_info(Personnes)',
    'ATTACH DATABASE \'x\' AS y', 'CREATE TABLE z (a)', '(SELECT 1)', '/* SELECT */ DELETE FROM Personnes']) {
    assert.equal(check(text).problem, 'kind', text);
  }
});

test('la garde refuse une seconde instruction, un guillemet ou un commentaire qui ne se ferme pas, une requête vide ou trop longue', () => {
  assert.equal(check('SELECT 1; SELECT 2').problem, 'several');
  assert.equal(check('; SELECT 1').problem, 'several');
  assert.equal(check('SELECT 1; DELETE FROM Personnes').problem, 'several');
  assert.equal(check('SELECT \'ouvert').problem, 'unterminated');
  assert.equal(check('SELECT "ouvert').problem, 'unterminated');
  assert.equal(check('SELECT [ouvert').problem, 'unterminated');
  assert.equal(check('SELECT 1 /* ouvert').problem, 'unterminated');
  for (const text of ['', '   \n', '-- rien', null, undefined, 3]) assert.equal(check(text).problem, text === '-- rien' ? 'kind' : 'empty', String(text));
  assert.equal(check(`SELECT ${'1,'.repeat(STATEMENT_MAX)}1`).problem, 'long');
});

test('la garde refuse les tables que le courtier ne laisse jamais lire (partages, déclencheurs) et les tables système, écrites de toutes les façons', () => {
  const forbidden = ['SELECT * FROM _grist_Shares', 'select * from _GRIST_SHARES', 'SELECT * FROM "_grist_Triggers"', 'SELECT * FROM [_grist_Triggers]',
    'SELECT * FROM `_grist_Shares`', 'SELECT * FROM main._grist_Shares', 'SELECT * FROM _gristsys_Files', 'SELECT * FROM "_gristsys_FileInfo"',
    'WITH s AS (SELECT * FROM _grist_Shares) SELECT * FROM s', 'SELECT * FROM pragma_table_info(\'_grist_Shares\')', 'SELECT * FROM "_grist_Shares" -- ok',
    'SELECT * FROM Personnes JOIN _grist_Triggers ON 1'];
  for (const text of forbidden) assert.equal(check(text).problem, 'table', text);
  assert.equal(check('SELECT * FROM _grist_Shares').table, '_grist_Shares');
  // Ce qui reste permis : la structure du document, que la fenêtre lit elle-même, et un mot qui ne fait que ressembler.
  for (const text of ['SELECT * FROM _grist_Tables', 'SELECT * FROM _grist_Tables_column', 'SELECT * FROM _grist_Pages', 'SELECT _grist_shares_count FROM Personnes',
    'SELECT \'grist_shares\'']) assert.deepEqual(check(text), { problem: null }, text);
});

test('un commentaire ou un texte ne cache pas un nom : un « ; » dans un texte n\'est pas une fin, un nom dans un commentaire n\'est pas lu', () => {
  assert.deepEqual(check('SELECT \'; DROP TABLE x\' AS t'), { problem: null });
  assert.deepEqual(check('SELECT 1 -- _grist_Shares\n'), { problem: null });
  assert.deepEqual(check('SELECT 1 /* _grist_Shares */'), { problem: null });
  assert.deepEqual(inspect('SELECT "a""b"').names, ['SELECT', 'a"b']);
});

test('shape : les colonnes dans l\'ordre de Grist, l\'union des clés, une réponse sans ligne n\'a pas de colonne, un long résultat est tronqué', () => {
  const some = shape([{ id: 1, Nom: 'Ada' }, { id: 2, Nom: 'Bob', Age: 41 }], 12);
  assert.deepEqual(some.columns, ['id', 'Nom', 'Age']);
  assert.deepEqual(some.rows, [[1, 'Ada', null], [2, 'Bob', 41]]);
  assert.deepEqual([some.total, some.truncated, some.ms, some.ok], [2, false, 12, true]);
  assert.deepEqual(shape([], 3).columns, []);
  const many = shape(Array.from({ length: ROWS_MAX + 5 }, (_, i) => ({ n: i })), 1);
  assert.equal(many.rows.length, ROWS_MAX);
  assert.deepEqual([many.total, many.truncated], [ROWS_MAX + 5, true]);
});

test('describe : chaque refus du serveur a son mot ; une erreur de Grist dit son texte', () => {
  assert.equal(describe(refused()).problem, 'denied');
  assert.equal(describe(silent()).problem, 'network');
  assert.equal(describe(new TransferError('http', 'a slow statement resulted in a database interrupt', 400)).problem, 'slow');
  const syntax = describe(new TransferError('http', 'near "FORM": syntax error', 400));
  assert.deepEqual([syntax.problem, syntax.detail], ['sql', 'near "FORM": syntax error']);
  assert.equal(describe(new TransferError('http', 'no such table: Absente', 400)).problem, 'sql');
  assert.equal(describe(new TransferError('timeout', 'trop long')).problem, 'failed');
  assert.equal(describe(new TransferError('http', 'erreur', 500)).problem, 'failed');
});

// Un serveur de doublure : rend les lignes, ou lève ce que `fail(writable)` désigne ; `tokens` : le jeton de chaque requête partie.
function server(fail = null, rows = [{ id: 1, Nom: 'Ada' }]) {
  const calls = [];
  return { calls, sql: async (statement, writable) => { calls.push([statement, writable]); const error = fail ? fail(writable) : null; if (error) throw error; return rows; } };
}

test('runStatement : une lecture part avec le jeton en lecture seule et revient en colonnes et lignes', async () => {
  const remote = server();
  const result = await runStatement('SELECT id, Nom FROM Personnes', { sql: remote.sql, denied: async () => false });
  assert.deepEqual([result.ok, result.columns, result.rows, result.total], [true, ['id', 'Nom'], [[1, 'Ada']], 1]);
  assert.deepEqual(remote.calls, [['SELECT id, Nom FROM Personnes', false]]);
});

test('runStatement : rien ne part quand la garde refuse (le serveur n\'est jamais appelé)', async () => {
  const remote = server();
  for (const [text, problem] of [['DELETE FROM Personnes', 'kind'], ['SELECT * FROM _grist_Shares', 'table'], ['', 'empty'], ['SELECT 1; SELECT 2', 'several']]) {
    const result = await runStatement(text, { sql: remote.sql, denied: async () => false });
    assert.deepEqual([result.ok, result.problem], [false, problem], text);
  }
  assert.deepEqual(remote.calls, []);
  const table = await runStatement('SELECT * FROM _grist_Triggers', { sql: remote.sql, denied: async () => false });
  assert.equal(table.detail, '_grist_Triggers');
});

test('runStatement : un document à règles d\'accès refuse le jeton en lecture seule, la requête repart une fois avec celui qui peut écrire', async () => {
  const remote = server(writable => (writable ? null : refused()));
  const result = await runStatement('SELECT 1', { sql: remote.sql, denied: async () => false });
  assert.equal(result.ok, true);
  assert.deepEqual(remote.calls.map(call => call[1]), [false, true]);
});

test('runStatement : le refus déjà connu de la page fait partir la requête d\'emblée avec le jeton qui peut écrire, sans requête refusée de plus', async () => {
  const remote = server(writable => (writable ? null : refused()));
  const result = await runStatement('SELECT 1', { sql: remote.sql, denied: async () => true });
  assert.equal(result.ok, true);
  assert.deepEqual(remote.calls.map(call => call[1]), [true]);
});

test('runStatement : un second refus (le jeton qui peut écrire aussi) est dit `denied`, une seule fois, sans boucle', async () => {
  const remote = server(() => refused());
  const result = await runStatement('SELECT 1', { sql: remote.sql, denied: async () => false });
  assert.deepEqual([result.ok, result.problem], [false, 'denied']);
  assert.equal(remote.calls.length, 2);
  const known = server(() => refused());
  const again = await runStatement('SELECT 1', { sql: known.sql, denied: async () => true });
  assert.equal(again.problem, 'denied');
  assert.equal(known.calls.length, 1);
});

test('runStatement : un pare-feu qui coupe (erreur de réseau), une requête lente, une faute de syntaxe : un mot chacun, sans lever', async () => {
  const quiet = await runStatement('SELECT CASE WHEN 1 THEN 2 END', { sql: server(() => silent()).sql, denied: async () => false });
  assert.deepEqual([quiet.ok, quiet.problem], [false, 'network']);
  const slow = await runStatement('SELECT 1', { sql: server(() => new TransferError('http', 'a slow statement resulted in a database interrupt', 400)).sql,
    denied: async () => false });
  assert.equal(slow.problem, 'slow');
  const bad = await runStatement('SELECT * FORM Personnes', { sql: server(() => new TransferError('http', 'near "FORM": syntax error', 400)).sql,
    denied: async () => false });
  assert.deepEqual([bad.problem, bad.detail], ['sql', 'near "FORM": syntax error']);
});

test('runStatement mesure son temps avec l\'horloge qu\'on lui donne', async () => {
  let at = 1000;
  const result = await runStatement('SELECT 1', { sql: async () => { at += 42; return [{ a: 1 }]; }, denied: async () => false, now: () => at });
  assert.equal(result.ms, 42);
});

// Le document : des colonnes comme `fetchTable` les rend (une liste par champ).
const doc = {
  fetchTable: async name => (name === '_grist_Tables'
    ? { id: [1, 2, 3], tableId: ['Personnes', 'Services', 'Archive_2023'] }
    : { id: [1, 2, 3, 4, 5, 6, 7], parentId: [1, 1, 1, 1, 2, 2, 9], colId: ['Nom', 'manualSort', 'Age', 'gristHelper_Display', 'Libelle', 'Nom', 'Orpheline'],
      type: ['Text', 'ManualSortPos', 'Int', 'Any', 'Text', 'Text', 'Text'], isFormula: [false, false, false, true, false, true, false], parentPos: [3, 2, 1, 4, 1, 2, 1] }),
};

test('readSchema : les tables par nom, leurs colonnes dans l\'ordre de Grist, sans les colonnes d\'aide ; une colonne à formule est marquée', async () => {
  const schema = await readSchema(doc);
  assert.deepEqual(schema.map(table => table.name), ['Archive_2023', 'Personnes', 'Services']);
  assert.deepEqual(schema[1].columns, [{ name: 'Age', type: 'Int', formula: false }, { name: 'Nom', type: 'Text', formula: false }]);
  assert.deepEqual(schema[2].columns.map(column => [column.name, column.formula]), [['Libelle', false], ['Nom', true]]);
  assert.deepEqual(schema[0].columns, []);
});

test('filterSchema : mots dans n\'importe quel ordre, accents et casse ignorés ; une table qui correspond montre tout, sinon ses colonnes qui correspondent', async () => {
  const schema = await readSchema(doc);
  assert.equal(filterSchema(schema, '').length, 3);
  const byTable = filterSchema(schema, 'PERSONNES');
  assert.deepEqual([byTable.length, byTable[0].shown.length, byTable[0].open], [1, 2, false]);
  const byColumn = filterSchema(schema, 'libellé services');
  assert.deepEqual(byColumn.map(found => [found.table.name, found.shown.map(column => column.name), found.open]), [['Services', ['Libelle'], true]]);
  const nom = filterSchema(schema, 'nom');
  assert.deepEqual(nom.map(found => [found.table.name, found.shown.map(column => column.name), found.open]),
    [['Personnes', ['Nom'], true], ['Services', ['Nom'], true]]);
  assert.deepEqual(filterSchema(schema, 'zzz'), []);
});

test('l\'export : le texte d\'une cellule, le tableau à coller et le CSV du tableur français (point-virgule, BOM, formule neutralisée)', async () => {
  const { cellText, tsvOf, csvOfResult } = await import('../js/console/console-export.js');
  assert.deepEqual([null, undefined, 0, false, 'a', ['L', 'x'], { a: 1 }].map(cellText), ['', '', '0', 'false', 'a', '["L","x"]', '{"a":1}']);
  const columns = ['id', 'Nom'];
  const rows = [[1, 'Ada\tLovelace'], [2, 'ligne\nsuite'], [3, '=SOMME(A1)'], [4, null]];
  assert.equal(tsvOf(columns, rows), 'id\tNom\n1\tAda Lovelace\n2\tligne suite\n3\t\'=SOMME(A1)\n4\t');
  const csv = csvOfResult(columns, rows);
  assert.ok(csv.startsWith('﻿id;Nom\r\n1;Ada\tLovelace\r\n'));
  assert.ok(csv.includes('\r\n3;\'=SOMME(A1)\r\n'));
  assert.ok(csv.endsWith('\r\n4;\r\n'));
  assert.equal(csvOfResult(['a;b'], [['x"y;z']]), '﻿"a;b"\r\n"x""y;z"\r\n');
});

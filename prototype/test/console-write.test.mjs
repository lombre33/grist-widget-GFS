// La console SQL qui modifie (js/console/console-write-*.js, console-write.js, console-journal.js ; contrats 6.4 point 46) : le découpage d'un INSERT, d'un UPDATE
// et d'un DELETE, la lecture qu'on en fait, les actions de Grist et leurs inverses, l'aperçu qui n'écrit rien, l'application qui relit avant d'écrire, et le retour
// en arrière qui n'écrase rien. Les lignes que Grist rend sont des doublures (labo/run-console-sql.mjs rejoue tout dans un vrai Grist).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWrite, tokens } from '../js/console/console-write-parse.js';
import { toCell, sameCell } from '../js/console/console-write-values.js';
import { target, readQuery, buildPlan, WRITE_MAX } from '../js/console/console-write-plan.js';
import { previewWrite, applyWrite, undoWrite } from '../js/console/console-write.js';
import { Journal, JOURNAL_KEY } from '../js/console/console-journal.js';
import { isWrite, check } from '../js/console/console-guard.js';

const SCHEMA = [
  { name: 'Personnes', columns: [{ name: 'Nom', type: 'Text', formula: false }, { name: 'Age', type: 'Int', formula: false }, { name: 'Actif', type: 'Bool', formula: false },
    { name: 'Tags', type: 'ChoiceList', formula: false }, { name: 'Total', type: 'Numeric', formula: true }, { name: 'Ville Nom', type: 'Text', formula: false }] },
  { name: 'GFS_Files', columns: [{ name: 'name', type: 'Text', formula: false }] },
];

test('isWrite reconnaît INSERT, UPDATE et DELETE, et rien d\'autre', () => {
  for (const text of ['insert into t values (1)', ' UPDATE t SET a = 1', '-- x\nDELETE FROM t']) assert.equal(isWrite(text), true, text);
  for (const text of ['select 1', 'with a as (select 1) select * from a', 'drop table t', 'update t set a = 1; delete from t', '']) assert.equal(isWrite(text), false, text);
});

test('le découpage rend la table, les colonnes et les expressions, avec les virgules et parenthèses des expressions', () => {
  assert.deepEqual(parseWrite("INSERT INTO Personnes (Nom, Age) VALUES ('Dupont, Jean', 3 + (4 * 2)), (upper('x'), max(1, 2));"), {
    kind: 'insert', table: 'Personnes', columns: ['Nom', 'Age'], values: [["'Dupont, Jean'", '3 + (4 * 2)'], ["upper('x')", 'max(1, 2)']], select: null });
  assert.deepEqual(parseWrite('insert into "Mes Notes" ("A b", c) select x, y from Autre where z > 1'), {
    kind: 'insert', table: 'Mes Notes', columns: ['A b', 'c'], values: null, select: 'select x, y from Autre where z > 1' });
  assert.deepEqual(parseWrite("UPDATE Personnes SET Age = Age + 1, Nom = upper(Nom) || ', ' || substr(Nom, 1, 2) WHERE Age IN (SELECT Age FROM Personnes WHERE Age > 3)"), {
    kind: 'update', table: 'Personnes', sets: [{ column: 'Age', expr: 'Age + 1' }, { column: 'Nom', expr: "upper(Nom) || ', ' || substr(Nom, 1, 2)" }],
    where: 'Age IN (SELECT Age FROM Personnes WHERE Age > 3)' });
  assert.deepEqual(parseWrite('update P set [A b] = 1'), { kind: 'update', table: 'P', sets: [{ column: 'A b', expr: '1' }], where: '' });
  assert.deepEqual(parseWrite('DELETE FROM Personnes WHERE Age < 3 ;'), { kind: 'delete', table: 'Personnes', where: 'Age < 3' });
  assert.deepEqual(parseWrite('delete from Personnes'), { kind: 'delete', table: 'Personnes', where: '' });
});

test('ce que la console ne comprend pas se dit avec le mot en cause, sans rien deviner', () => {
  const cases = [['INSERT OR REPLACE INTO t (a) VALUES (1)', 'or'], ['INSERT INTO t (a) VALUES (1) ON CONFLICT DO NOTHING', 'ON'], ['INSERT INTO t DEFAULT VALUES', 'default values'],
    ['UPDATE t SET a = 1 FROM u', 'from'], ['UPDATE t SET a = 1 RETURNING a', 'returning'], ['DELETE FROM t ORDER BY a LIMIT 1', 'order'], ['UPDATE t SET a = 1 LIMIT 2', 'limit'],
    ['DELETE FROM main.t', 'main.']];
  for (const [text, detail] of cases) assert.deepEqual(parseWrite(text), { problem: 'unsupported', detail }, text);
});

test('une requête mal formée est refusée avec son problème, une parenthèse qui manque comprise', () => {
  for (const text of ['UPDATE t a = 1', 'UPDATE t SET a', 'UPDATE t SET = 1', 'UPDATE t SET a = 1 WHERE', 'DELETE t', 'DELETE FROM t foo', 'INSERT t VALUES (1)', 'INSERT INTO t (a, ) VALUES (1)',
    'INSERT INTO t (a) VALUES ()', 'INSERT INTO t (a) VALUES 1', 'UPDATE t SET (a, b) = (1, 2)', 'UPDATE t SET a = (1', 'UPDATE t SET a = 1)']) {
    assert.equal(parseWrite(text).problem, 'syntax', text);
  }
  assert.equal(parseWrite('UPDATE t SET a = 1; DELETE FROM t').problem, 'several');
  assert.equal(parseWrite("UPDATE t SET a = 'x").problem, 'unterminated');
  assert.equal(tokens('select (1'), null);
});

test('les noms se trouvent sans tenir compte de la casse et s\'écrivent comme Grist les nomme ; ce qui ne s\'écrit pas est refusé', () => {
  const found = target(parseWrite('update PERSONNES set age = 1, "ville nom" = 2'), SCHEMA);
  assert.equal(found.table.name, 'Personnes');
  assert.deepEqual(found.columns.map(column => column.name), ['Age', 'Ville Nom']);
  const refuse = text => { const r = target(parseWrite(text), SCHEMA); return [r.problem, r.detail]; };
  assert.deepEqual(refuse('delete from GFS_Files'), ['protected', 'GFS_Files']);
  assert.deepEqual(refuse('delete from _grist_Tables'), ['protected', '_grist_Tables']);
  assert.deepEqual(refuse('delete from Inconnue'), ['notable', 'Inconnue']);
  assert.deepEqual(refuse('update Personnes set Total = 1'), ['formula', 'Total']);
  assert.deepEqual(refuse('update Personnes set id = 1'), ['idcolumn', 'id']);
  assert.deepEqual(refuse('update Personnes set manualSort = 1'), ['idcolumn', 'manualSort']);
  assert.deepEqual(refuse('update Personnes set Zut = 1'), ['column', 'Zut']);
  assert.deepEqual(refuse('update Personnes set Age = 1, age = 2'), ['duplicate', 'Age']);
  assert.deepEqual(refuse('insert into Personnes values (1)'), ['nocolumns', 'Personnes']);
});

test('la lecture bâtie : une expression se ferme par un retour à la ligne, les noms sont ceux de Grist, la requête reste une lecture que la garde laisse partir', () => {
  const update = parseWrite('UPDATE personnes SET age = age -- un an\n + 1\nWHERE Nom LIKE \'A%\'');
  const found = target(update, SCHEMA);
  const query = readQuery(update, found);
  assert.equal(query, 'SELECT id AS "__id", "Age" AS "__o0", (age -- un an\n + 1\n) AS "__n0"\nFROM "Personnes"\nWHERE Nom LIKE \'A%\'');
  assert.deepEqual(check(query), { problem: null });
  const del = parseWrite('delete from Personnes');
  const delFound = target(del, SCHEMA);
  assert.equal(readQuery(del, delFound), 'SELECT id AS "__id", manualSort AS "__m", "Nom" AS "__c0", "Age" AS "__c1", "Actif" AS "__c2", "Tags" AS "__c3", "Ville Nom" AS "__c4"\nFROM "Personnes"');
  const ins = parseWrite("insert into Personnes (Nom, Age) values ('a', 1), ('b', 2)");
  assert.equal(readQuery(ins, target(ins, SCHEMA)), "SELECT * FROM (VALUES ('a'\n, 1\n), ('b'\n, 2\n))");
  const sel = parseWrite('insert into Personnes (Nom) select Nom from Personnes');
  assert.equal(readQuery(sel, target(sel, SCHEMA)), 'SELECT * FROM (\nselect Nom from Personnes\n)');
});

test('une table interdite à la lecture ne passe pas par une modification : la garde juge la lecture bâtie', () => {
  const sneaky = parseWrite('update Personnes set Nom = (select name from _grist_Shares limit 1)');
  const query = readQuery(sneaky, target(sneaky, SCHEMA));
  assert.deepEqual(check(query), { problem: 'table', table: '_grist_Shares' });
});

test('les valeurs de SQLite deviennent celles de Grist selon le type de la colonne', () => {
  assert.equal(toCell('Bool', 1), true);
  assert.equal(toCell('Bool', 0), false);
  assert.equal(toCell('Bool', 'true'), true);
  assert.equal(toCell('Bool', null), null);
  assert.equal(toCell('Int', '3'), 3);
  assert.equal(toCell('Date', '1704153600'), 1704153600);
  assert.equal(toCell('DateTime:Europe/Paris', 1704153600.5), 1704153600.5);
  assert.equal(toCell('Ref:Personnes', '12'), 12);
  assert.equal(toCell('Int', 'abc'), 'abc');
  assert.equal(toCell('Text', '3'), '3');
  assert.deepEqual(toCell('ChoiceList', '["a","b"]'), ['L', 'a', 'b']);
  assert.deepEqual(toCell('RefList:Personnes', '[1,2]'), ['L', 1, 2]);
  assert.equal(toCell('ChoiceList', ''), null);
  assert.equal(toCell('ChoiceList', 'tel quel'), 'tel quel');
  assert.equal(sameCell(['L', 'a'], ['L', 'a']), true);
  assert.equal(sameCell(undefined, null), true);
  assert.equal(sameCell(1, '1'), false);
});

const record = (id, extra) => ({ __id: id, ...extra });

test('un UPDATE ne garde que les lignes qui changent vraiment, avec de quoi revenir, et traduit les booléens et les listes', () => {
  const parsed = parseWrite('update Personnes set Actif = 1, Tags = \'["x"]\' where Age > 1');
  const found = target(parsed, SCHEMA);
  const plan = buildPlan(parsed, found, [record(1, { __o0: 0, __n0: 1, __o1: '[]', __n1: '["x"]' }), record(2, { __o0: 1, __n0: 1, __o1: '["x"]', __n1: '["x"]' }),
    record(3, { __o0: 1, __n0: 1, __o1: null, __n1: '["x"]' })]);
  assert.equal(plan.count, 2);
  assert.equal(plan.matched, 3);
  assert.deepEqual(plan.actions, [['BulkUpdateRecord', 'Personnes', [1, 3], { Actif: [true, true], Tags: [['L', 'x'], ['L', 'x']] }]]);
  assert.deepEqual(plan.undo.before, { Actif: [false, true], Tags: [['L'], null] });
  assert.deepEqual(plan.undo.ids, [1, 3]);
  assert.deepEqual(plan.rows[0], [1, false, true, '[]', '["x"]']);
  assert.deepEqual(plan.head.map(cell => cell.id || `${cell.column}/${cell.side}`), [true, 'Actif/before', 'Actif/after', 'Tags/before', 'Tags/after']);
});

test('un DELETE garde la ligne entière et son rang, un INSERT compte ses lignes et refuse celles qui n\'ont pas autant de valeurs que de colonnes', () => {
  const del = parseWrite('delete from Personnes');
  const delFound = target(del, SCHEMA);
  const planDel = buildPlan(del, delFound, [record(7, { __m: 7.5, __c0: 'A', __c1: 3, __c2: 1, __c3: '["x"]', __c4: null })]);
  assert.deepEqual(planDel.actions, [['BulkRemoveRecord', 'Personnes', [7]]]);
  assert.deepEqual(planDel.undo.values, { Nom: ['A'], Age: [3], Actif: [true], Tags: [['L', 'x']], 'Ville Nom': [null] });
  assert.deepEqual(planDel.undo.order, [7.5]);
  const ins = parseWrite("insert into Personnes (Nom, Actif) values ('a', 1), ('b', 0)");
  const planIns = buildPlan(ins, target(ins, SCHEMA), [{ column1: 'a', column2: 1 }, { column1: 'b', column2: 0 }]);
  assert.deepEqual(planIns.actions, [['BulkAddRecord', 'Personnes', [null, null], { Nom: ['a', 'b'], Actif: [true, false] }]]);
  assert.equal(planIns.count, 2);
  assert.deepEqual(buildPlan(ins, target(ins, SCHEMA), [{ column1: 'a' }]), { problem: 'arity', detail: '2' });
});

test('au-delà du plafond rien ne se prépare, et une requête qui n\'atteint aucune ligne n\'a aucune action', () => {
  const del = parseWrite('delete from Personnes');
  const found = target(del, SCHEMA);
  const many = Array.from({ length: WRITE_MAX + 1 }, (_, at) => record(at + 1, { __m: at, __c0: 'x', __c1: 1, __c2: 0, __c3: null, __c4: null }));
  assert.deepEqual(buildPlan(del, found, many), { problem: 'ceiling', detail: String(WRITE_MAX) });
  const none = buildPlan(del, found, []);
  assert.equal(none.count, 0);
  assert.deepEqual(none.actions, []);
});

// Un faux Grist : une table en mémoire que la lecture bâtie interroge par les alias `__id`, `__o0`, `__n0`, `__cN`, `__m`, `column1…`, et que les actions modifient.
function fakeGrist(rows) {
  const data = new Map(rows.map(row => [row.id, { ...row }]));
  const calls = [];
  const cell = (row, name) => row[name];
  return {
    data, calls,
    schema: async () => SCHEMA,
    denied: async () => false,
    sql: async query => {
      calls.push(query);
      assert.match(query, /^SELECT /, 'rien d\'autre qu\'une lecture ne part');
      const ids = /WHERE id IN \(([\d, ]*)\)/.exec(query);
      const picks = [...query.matchAll(/(?:"([\w ]+)"|(manualSort|id)) AS "(__\w+)"/g)].map(m => ({ col: m[1] || m[2], alias: m[3] }));
      const news = [...query.matchAll(/\(\w+[^)]*\n\) AS "(__n\d)"/g)].map(m => m[1]);
      for (const alias of news) picks.push({ col: picks.find(p => p.alias === alias.replace('__n', '__o')).col, alias });
      if (/FROM \(VALUES/.test(query)) {
        const groups = [...query.matchAll(/\(('[^']*'|\d+)\n, ('[^']*'|\d+)\n\)/g)];
        return groups.map(g => ({ column1: g[1].replace(/'/g, ''), column2: Number(g[2]) }));
      }
      const chosen = ids ? ids[1].split(',').map(Number).filter(Boolean) : [...data.keys()];
      return chosen.filter(id => data.has(id)).map(id => Object.fromEntries(picks.map(p => [p.alias, p.alias.startsWith('__n') ? cell(data.get(id), p.col) + 1 : cell(data.get(id), p.col)])));
    },
    apply: async actions => {
      calls.push(actions);
      const [name, , idsOrNull, values] = actions[0].length === 4 ? actions[0] : [...actions[0], undefined];
      if (name === 'BulkUpdateRecord') idsOrNull.forEach((id, at) => Object.assign(data.get(id), Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v[at]]))));
      if (name === 'BulkRemoveRecord') idsOrNull.forEach(id => data.delete(id));
      if (name === 'BulkAddRecord') {
        const made = idsOrNull.map((id, at) => { const next = id || Math.max(0, ...data.keys()) + 1; data.set(next, { id: next, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v[at]])) }); return next; });
        return { retValues: [made] };
      }
      return { retValues: [null] };
    },
  };
}

test('l\'aperçu n\'écrit rien : il lit, et dit les lignes qui changeraient', async () => {
  const grist = fakeGrist([{ id: 1, Age: 10 }, { id: 2, Age: 20 }]);
  const result = await previewWrite('UPDATE Personnes SET Age = Age + 1', grist);
  assert.equal(result.ok, true);
  assert.equal(result.plan.count, 2);
  assert.ok(grist.calls.every(call => typeof call === 'string'), 'aucune action envoyée');
  assert.deepEqual([...grist.data.values()].map(row => row.Age), [10, 20]);
});

test('une valeur écrite d\'avance (SET Age = 50) a quand même une empreinte qui change quand l\'avant change : l\'aperçu périmé se reconnaît', () => {
  const parsed = parseWrite("update Personnes set Age = 50 where Nom = 'x'");
  const found = target(parsed, SCHEMA);
  const seen = buildPlan(parsed, found, [record(1, { __o0: 24, __n0: 50 })]);
  const now = buildPlan(parsed, found, [record(1, { __o0: 99, __n0: 50 })]);
  assert.deepEqual(seen.actions, now.actions, 'ce qui s\'écrirait est pareil');
  assert.notEqual(seen.fingerprint, now.fingerprint);
});

test('appliquer relit, refuse si les lignes ont changé depuis l\'aperçu, puis écrit en une seule action et rend l\'entrée du journal', async () => {
  const grist = fakeGrist([{ id: 1, Age: 10 }, { id: 2, Age: 20 }]);
  const preview = (await previewWrite('UPDATE Personnes SET Age = Age + 1', grist)).plan;
  grist.data.get(2).Age = 99;
  const stale = await applyWrite('UPDATE Personnes SET Age = Age + 1', preview, grist);
  assert.deepEqual([stale.ok, stale.problem], [false, 'stale']);
  assert.deepEqual([...grist.data.values()].map(row => row.Age), [10, 99]);
  const again = (await previewWrite('UPDATE Personnes SET Age = Age + 1', grist)).plan;
  const done = await applyWrite('UPDATE Personnes SET Age = Age + 1', again, { ...grist, now: () => 5 });
  assert.equal(done.ok, true);
  assert.deepEqual([done.entry.kind, done.entry.table, done.entry.count, done.entry.at, done.entry.state], ['update', 'Personnes', 2, 5, 'done']);
  assert.deepEqual([...grist.data.values()].map(row => row.Age), [11, 100]);
  assert.equal(grist.calls.filter(call => typeof call !== 'string').length, 1, 'une seule application');
});

test('Grist qui refuse l\'écriture : rien n\'est noté, sa phrase est dite', async () => {
  const grist = fakeGrist([{ id: 1, Age: 10 }]);
  const preview = (await previewWrite('UPDATE Personnes SET Age = 5', grist)).plan;
  const refused = await applyWrite('UPDATE Personnes SET Age = 5', preview, { ...grist, apply: async () => { throw new Error('Blocked by table update access rules'); } });
  assert.deepEqual([refused.ok, refused.problem, refused.detail], [false, 'rejected', 'Blocked by table update access rules']);
});

test('annuler un UPDATE rend les valeurs d\'avant ; une ligne retouchée depuis n\'est jamais écrasée', async () => {
  const grist = fakeGrist([{ id: 1, Age: 10 }, { id: 2, Age: 20 }]);
  const text = 'UPDATE Personnes SET Age = Age + 1';
  const { entry } = await applyWrite(text, (await previewWrite(text, grist)).plan, grist);
  grist.data.get(1).Age = 500;
  const blocked = await undoWrite(entry, grist);
  assert.deepEqual([blocked.ok, blocked.problem, blocked.detail], [false, 'changed', '1']);
  assert.deepEqual([...grist.data.values()].map(row => row.Age), [500, 21]);
  grist.data.get(1).Age = 11;
  const back = await undoWrite(entry, grist);
  assert.deepEqual([back.ok, back.count], [true, 2]);
  assert.deepEqual([...grist.data.values()].map(row => row.Age), [10, 20]);
});

test('annuler un DELETE remet les lignes sous leur numéro et leur rang ; annuler un INSERT retire seulement les lignes que la console a ajoutées', async () => {
  const grist = fakeGrist([{ id: 1, Nom: 'A', Age: 3, Actif: 1, Tags: null, 'Ville Nom': null, manualSort: 1 }, { id: 2, Nom: 'B', Age: 4, Actif: 0, Tags: null, 'Ville Nom': null, manualSort: 2 }]);
  const del = 'DELETE FROM Personnes WHERE Age > 3';
  const deleted = await applyWrite(del, (await previewWrite(del, grist)).plan, grist);
  assert.equal(deleted.ok, true);
  assert.equal(grist.data.size, 0, 'la doublure ne filtre pas le WHERE : les deux lignes partent');
  const back = await undoWrite(deleted.entry, grist);
  assert.equal(back.ok, true);
  assert.deepEqual([...grist.data.keys()], [1, 2]);
  assert.equal(grist.data.get(2).manualSort, 2);
  assert.equal(grist.data.get(1).Actif, true);
  const taken = await undoWrite({ ...deleted.entry }, grist);
  assert.deepEqual([taken.ok, taken.problem], [false, 'exists']);
  const ins = "INSERT INTO Personnes (Nom, Age) VALUES ('c', 7)";
  const added = await applyWrite(ins, (await previewWrite(ins, grist)).plan, grist);
  assert.deepEqual(added.entry.undo.ids, [3]);
  grist.data.get(3).Nom = 'touché';
  assert.equal((await undoWrite(added.entry, grist)).problem, 'changed');
  grist.data.get(3).Nom = 'c';
  assert.equal((await undoWrite(added.entry, grist)).ok, true);
  assert.deepEqual([...grist.data.keys()], [1, 2]);
});

test('une entrée sans de quoi revenir (Grist n\'a pas dit les numéros ajoutés) se dit « nodata »', async () => {
  assert.deepEqual(await undoWrite({ undo: null }, {}), { ok: false, problem: 'nodata', detail: '' });
  const grist = fakeGrist([]);
  const ins = "INSERT INTO Personnes (Nom, Age) VALUES ('c', 7)";
  const added = await applyWrite(ins, (await previewWrite(ins, grist)).plan, { ...grist, apply: async () => ({ retValues: [] }) });
  assert.equal(added.ok, true);
  assert.equal(added.entry.undo, null);
});

test('les refus de l\'analyse et des noms sortent de l\'aperçu sans lire ni écrire', async () => {
  const grist = fakeGrist([]);
  for (const [text, problem] of [['DELETE FROM GFS_Files', 'protected'], ['UPDATE Personnes SET Total = 1', 'formula'], ['UPDATE Personnes SET Age = 1 FROM x', 'unsupported'],
    ['DELETE FROM Fantome', 'notable'], ['UPDATE Personnes SET Nom = (SELECT x FROM _grist_Shares)', 'table']]) {
    const result = await previewWrite(text, grist);
    assert.deepEqual([result.ok, result.problem], [false, problem], text);
  }
  assert.equal(grist.calls.length, 0);
});

test('le journal garde les modifications dans l\'ordre, n\'offre l\'annulation qu\'à la plus récente, et survit à un rechargement sans les lignes d\'avant', () => {
  const storage = new Map();
  const win = { sessionStorage: { getItem: key => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } };
  const journal = new Journal(win);
  assert.equal(journal.undoable(), null);
  const a = journal.add({ kind: 'update', table: 'P', count: 2, statement: 'UPDATE P SET a = 1', at: 1, undo: { ids: [1, 2] }, state: 'done' });
  const b = journal.add({ kind: 'delete', table: 'P', count: 1, statement: 'DELETE FROM P', at: 2, undo: { ids: [3] }, state: 'done' });
  assert.deepEqual(journal.all().map(one => one.id), [b.id, a.id]);
  assert.equal(journal.undoable().id, b.id);
  journal.markUndone(b.id);
  assert.equal(journal.undoable().id, a.id);
  const after = new Journal(win);
  assert.equal(after.size, 2);
  assert.equal(after.undoable(), null, 'rechargée, la page n\'a plus de quoi annuler');
  assert.equal(after.add({ kind: 'insert', table: 'P', count: 1, statement: 'x', at: 3, undo: { ids: [9] }, state: 'done' }).id, b.id + 1);
  assert.ok(storage.has(JOURNAL_KEY));
});

// Ce qu'un script Python propose, de l'aperçu à l'écriture (js/console/console-python-plan.js, console-python-*.js ; contrats 6.4 point 52) : le texte que le cadre
// rend est contrôlé, fondu, relu dans le document tel qu'il est, montré en plans du SQL qui modifie, écrit d'UN envoi après une relecture, et défait en un seul
// geste. Les lignes que Grist rend sont des doublures (labo/run-console-python.mjs rejoue tout dans un vrai Grist avec le vrai Pyodide).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChanges, mergeChanges, planPython, applyPython } from '../js/console/console-python-plan.js';
import { undoWrite } from '../js/console/console-write.js';
import { WRITE_MAX } from '../js/console/console-write-plan.js';
import { readTable, schemaText, cellOf } from '../js/console/python-read.js';

const SCHEMA = [
  { name: 'Personnes', columns: [{ name: 'Nom', type: 'Text', formula: false }, { name: 'Age', type: 'Int', formula: false }, { name: 'Actif', type: 'Bool', formula: false },
    { name: 'Tags', type: 'ChoiceList', formula: false }, { name: 'Total', type: 'Numeric', formula: true }] },
  { name: 'GFS_Files', columns: [{ name: 'name', type: 'Text', formula: false }] },
];

// Un faux Grist : une table en mémoire que les lectures bâties interrogent (`__id`, `__m`, `__oN`, `__nN`, `__cN`, `SELECT *`) et que les actions modifient.
function fakeGrist() {
  const data = new Map([[1, { id: 1, Nom: 'Ada', Age: 10, Actif: 1, Tags: '["a"]', Total: 1, manualSort: 1 }], [2, { id: 2, Nom: 'Bob', Age: 20, Actif: 0, Tags: null, Total: 2,
    manualSort: 2 }], [3, { id: 3, Nom: 'Cy', Age: 30, Actif: 1, Tags: null, Total: 3, manualSort: 3 }]]);
  const writes = [];
  return {
    data, writes, schema: async () => SCHEMA, denied: async () => false,
    sql: async query => {
      assert.match(query, /^SELECT /, 'rien d\'autre qu\'une lecture ne part');
      if (/^SELECT \* FROM "Personnes"$/.test(query)) return [...data.values()];
      const ids = /WHERE id IN \(([\d, ]*)\)/.exec(query);
      const picks = [...query.matchAll(/(?:"([^"]+)"|\b(manualSort|id))\s*\)?\s*AS "(__\w+)"/g)].map(m => ({ col: m[1] || m[2], alias: m[3] }));
      return ids[1].split(',').map(Number).filter(id => data.has(id)).map(id => Object.fromEntries(picks.map(pick => [pick.alias, data.get(id)[pick.col]])));
    },
    apply: async actions => {
      writes.push(actions);
      const out = [];
      for (const [kind, , ids, cols] of actions) {
        if (kind === 'BulkUpdateRecord') ids.forEach((id, at) => Object.entries(cols).forEach(([name, values]) => { data.get(id)[name] = values[at]; }));
        if (kind === 'BulkAddRecord') {
          const made = ids.map((given, at) => { const id = given || Math.max(0, ...data.keys()) + 1; data.set(id, { id, manualSort: id, ...Object.fromEntries(Object.entries(cols).map(([n, v]) => [n, v[at]])) }); return id; });
          out.push(made);
          continue;
        }
        if (kind === 'BulkRemoveRecord') ids.forEach(id => data.delete(id));
        out.push(null);
      }
      return { retValues: out };
    },
  };
}

const json = changes => JSON.stringify(changes);

test('le texte du cadre est contrôlé : ce que le module gfs n\'écrit pas est refusé, et plus de lignes que le plafond aussi', () => {
  const good = [{ kind: 'update', table: 'T', rows: [{ id: 1, values: { a: 1, b: 'x', c: ['u', 'v'], d: null, e: true } }] }, { kind: 'insert', table: 'T', rows: [{ a: 2 }] },
    { kind: 'delete', table: 'T', ids: [3] }];
  assert.deepEqual(parseChanges(json(good)), { ok: true, changes: good });
  for (const bad of ['', 'pas du json', '{}', json([{ kind: 'drop', table: 'T' }]), json([{ kind: 'update', table: '', rows: [] }]),
    json([{ kind: 'update', table: 'T', rows: [{ id: 0, values: { a: 1 } }] }]), json([{ kind: 'update', table: 'T', rows: [{ id: 1, values: {} }] }]),
    json([{ kind: 'update', table: 'T', rows: [{ id: 1, values: { a: { x: 1 } } }] }]), json([{ kind: 'delete', table: 'T', ids: ['1'] }]),
    json([{ kind: 'insert', table: 'T', rows: [{ a: [[1]] }] }]), json(Array.from({ length: 501 }, () => ({ kind: 'delete', table: 'T', ids: [1] })))]) {
    assert.deepEqual(parseChanges(bad), { ok: false, problem: 'bad' }, bad);
  }
  const many = [{ kind: 'delete', table: 'T', ids: Array.from({ length: WRITE_MAX + 1 }, (_, at) => at + 1) }];
  assert.deepEqual(parseChanges(json(many)), { ok: false, problem: 'ceiling', detail: String(WRITE_MAX) });
});

test('la fusion : une ligne modifiée deux fois garde la dernière valeur, une ligne supprimée n\'est plus modifiée, les noms de table se rejoignent', () => {
  const merged = mergeChanges([{ kind: 'update', table: 'Personnes', rows: [{ id: 1, values: { Age: 1, Nom: 'a' } }, { id: 2, values: { Age: 2 } }] },
    { kind: 'update', table: 'personnes', rows: [{ id: 1, values: { Age: 9 } }] }, { kind: 'delete', table: 'PERSONNES', ids: [2, 2, 1] }, { kind: 'insert', table: 'Personnes', rows: [{ Nom: 'z' }] }]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].deletes, [1, 2]);
  assert.equal(merged[0].updates.size, 0);
  assert.deepEqual(merged[0].inserts, [{ Nom: 'z' }]);
  const two = mergeChanges([{ kind: 'update', table: 'P', rows: [{ id: 1, values: { A: 1 } }] }, { kind: 'update', table: 'P', rows: [{ id: 1, values: { A: 2, B: 3 } }] }]);
  assert.deepEqual([...two[0].updates], [[1, { A: 2, B: 3 }]]);
});

test('l\'aperçu relit le document : les lignes inchangées s\'écartent, chaque groupe de colonnes a son pas, tout se traduit comme Grist le veut', async () => {
  const grist = fakeGrist();
  const result = await planPython(json([
    { kind: 'update', table: 'Personnes', rows: [{ id: 1, values: { Age: 11 } }, { id: 2, values: { Age: 20 } }, { id: 3, values: { Nom: 'Cyrus', Actif: false, Tags: ['x', 'y'] } }] },
    { kind: 'insert', table: 'Personnes', rows: [{ Nom: 'Dan', Age: 5 }, { Nom: 'Eve', Age: 6 }] }, { kind: 'delete', table: 'Personnes', ids: [2] }]), grist);
  assert.equal(result.ok, true, JSON.stringify(result));
  const { plan } = result;
  assert.deepEqual(plan.steps.map(step => [step.kind, step.count]), [['update', 1], ['update', 1], ['delete', 1], ['insert', 2]]);
  assert.equal(plan.count, 5);
  assert.equal(plan.table, 'Personnes');
  assert.deepEqual(plan.actions, [['BulkUpdateRecord', 'Personnes', [1], { Age: [11] }],
    ['BulkUpdateRecord', 'Personnes', [3], { Nom: ['Cyrus'], Actif: [false], Tags: [['L', 'x', 'y']] }], ['BulkRemoveRecord', 'Personnes', [2]],
    ['BulkAddRecord', 'Personnes', [null, null], { Nom: ['Dan', 'Eve'], Age: [5, 6] }]]);
  assert.equal(plan.undo.kind, 'multi');
  assert.equal(plan.undo.steps.length, 4);
  assert.equal(grist.writes.length, 0, 'un aperçu n\'écrit rien');
  assert.equal(typeof plan.fingerprint, 'string');
});

test('une ligne que le script a lue et qui n\'existe plus est écartée et comptée', async () => {
  const result = await planPython(json([{ kind: 'update', table: 'Personnes', rows: [{ id: 1, values: { Age: 11 } }, { id: 99, values: { Age: 1 } }] }, { kind: 'delete', table: 'Personnes', ids: [98] }]),
    fakeGrist());
  assert.equal(result.ok, true);
  assert.equal(result.plan.count, 1);
  assert.equal(result.plan.missing, 2);
});

test('ce qu\'un script n\'écrit jamais est refusé avec son mot : table de Grist ou de GFS, colonne à formule, id, colonne ou table inconnue', async () => {
  const refuse = async changes => { const r = await planPython(json(changes), fakeGrist()); return [r.problem, r.detail]; };
  const up = (table, values) => [{ kind: 'update', table, rows: [{ id: 1, values }] }];
  assert.deepEqual(await refuse(up('GFS_Files', { name: 'x' })), ['protected', 'GFS_Files']);
  assert.deepEqual(await refuse([{ kind: 'delete', table: '_grist_Tables', ids: [1] }]), ['protected', '_grist_Tables']);
  assert.deepEqual(await refuse(up('Personnes', { Total: 4 })), ['formula', 'Total']);
  assert.deepEqual(await refuse(up('Personnes', { id: 4 })), ['idcolumn', 'id']);
  assert.deepEqual(await refuse(up('Personnes', { manualSort: 4 })), ['idcolumn', 'manualSort']);
  assert.deepEqual(await refuse(up('Personnes', { Zut: 4 })), ['column', 'Zut']);
  assert.deepEqual(await refuse(up('Nulle', { Age: 4 })), ['notable', 'Nulle']);
  assert.deepEqual(await refuse([{ kind: 'insert', table: 'Personnes', rows: [{ Total: 1 }] }]), ['formula', 'Total']);
});

test('l\'écriture relit, refuse si les lignes ont changé depuis l\'aperçu, et part en UN envoi sinon', async () => {
  const grist = fakeGrist();
  const text = json([{ kind: 'update', table: 'Personnes', rows: [{ id: 1, values: { Age: 11 } }] }, { kind: 'insert', table: 'Personnes', rows: [{ Nom: 'Dan' }] }]);
  const preview = (await planPython(text, grist)).plan;
  grist.data.get(1).Age = 15; // quelqu'un modifie le document entre l'aperçu et le clic
  assert.deepEqual(await applyPython(text, 'code', preview, grist), { ok: false, problem: 'stale', detail: '' });
  assert.equal(grist.writes.length, 0);
  grist.data.get(1).Age = 10;
  const done = await applyPython(text, 'print(1)', preview, { ...grist, now: () => 5 });
  assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(grist.writes.length, 1, 'un seul envoi');
  assert.equal(grist.writes[0].length, 2);
  assert.equal(done.entry.kind, 'python');
  assert.equal(done.entry.count, 2);
  assert.equal(done.entry.statement, 'print(1)');
  assert.equal(done.entry.at, 5);
  assert.deepEqual(done.entry.undo.steps[1].ids, [4], 'le numéro que Grist a donné à la ligne ajoutée');
  assert.equal(grist.data.get(1).Age, 11);
  assert.equal(grist.data.get(4).Nom, 'Dan');
});

test('Grist qui refuse laisse tout comme avant, et sans les numéros des lignes ajoutées le retour en arrière se déclare perdu', async () => {
  const grist = fakeGrist();
  const text = json([{ kind: 'delete', table: 'Personnes', ids: [3] }]);
  const preview = (await planPython(text, grist)).plan;
  const refused = await applyPython(text, 'x', preview, { ...grist, apply: async () => { throw new Error('ACL denied'); } });
  assert.deepEqual(refused, { ok: false, problem: 'rejected', detail: 'ACL denied' });
  const addText = json([{ kind: 'insert', table: 'Personnes', rows: [{ Nom: 'Dan' }] }]);
  const addPreview = (await planPython(addText, grist)).plan;
  const done = await applyPython(addText, 'x', addPreview, { ...grist, apply: async () => ({ retValues: [] }) });
  assert.equal(done.ok, true);
  assert.equal(done.entry.undo, null);
  assert.deepEqual(await applyPython(json([]), 'x', addPreview, grist), { ok: false, problem: 'stale', detail: '' });
});

test('le retour en arrière défait tous les pas d\'un script d\'un seul envoi, et ne touche à rien si une ligne a été retouchée depuis', async () => {
  const grist = fakeGrist();
  const before = JSON.stringify([...grist.data]);
  const text = json([{ kind: 'update', table: 'Personnes', rows: [{ id: 1, values: { Age: 11 } }] }, { kind: 'insert', table: 'Personnes', rows: [{ Nom: 'Dan', Age: 1 }] },
    { kind: 'delete', table: 'Personnes', ids: [2] }]);
  const done = await applyPython(text, 'x', (await planPython(text, grist)).plan, grist);
  assert.equal(done.ok, true);
  assert.equal(grist.data.has(2), false);
  grist.data.get(4).Age = 7; // la ligne ajoutée a été retouchée
  const refused = await undoWrite(done.entry, grist);
  assert.deepEqual([refused.ok, refused.problem], [false, 'changed']);
  assert.equal(grist.writes.length, 1, 'rien n\'est écrit tant qu\'un pas se refuse');
  grist.data.get(4).Age = 1;
  const undone = await undoWrite(done.entry, grist);
  assert.equal(undone.ok, true, JSON.stringify(undone));
  assert.equal(grist.writes.length, 2, 'un seul envoi pour tout défaire');
  assert.equal(grist.data.has(4), false);
  assert.equal(grist.data.get(1).Age, 10);
  assert.equal(grist.data.get(2).Nom, 'Bob');
  const rows = data => JSON.stringify([...data].map(([id, row]) => [id, row.Nom, row.Age]).sort((a, b) => a[0] - b[0]));
  assert.equal(rows(grist.data), rows(new Map(JSON.parse(before))));
});

test('un script qui supprime puis ajoute reprend les numéros libérés (Grist ajoute au plus grand numéro + 1) : le retour en arrière retire d\'abord les ajoutées, puis rend les supprimées', async () => {
  const grist = fakeGrist();
  const before = JSON.stringify([...grist.data]);
  const text = json([{ kind: 'insert', table: 'Personnes', rows: [{ Nom: 'Dan', Age: 1 }] }, { kind: 'delete', table: 'Personnes', ids: [3] }]);
  const done = await applyPython(text, 'x', (await planPython(text, grist)).plan, grist);
  assert.equal(done.ok, true);
  assert.equal(grist.data.get(3).Nom, 'Dan', 'la ligne ajoutée a repris le numéro 3 de la ligne supprimée');
  const undone = await undoWrite(done.entry, grist);
  assert.equal(undone.ok, true, JSON.stringify(undone));
  const rows = data => JSON.stringify([...data].map(([id, row]) => [id, row.Nom, row.Age]).sort((a, b) => a[0] - b[0]));
  assert.equal(rows(grist.data), rows(new Map(JSON.parse(before))), 'Cy est revenue sous le numéro 3, Dan est parti');
});

test('ce que le script lit : les valeurs de Grist (booléens, listes en tableaux), toutes les colonnes de la table, une phrase claire sinon', async () => {
  const grist = fakeGrist();
  const t = (key, vars) => `${key}:${JSON.stringify(vars || {})}`;
  const text = JSON.parse(await readTable('Personnes', { ...grist, schema: async () => SCHEMA, t }));
  assert.deepEqual(text.ids, [1, 2, 3]);
  assert.deepEqual(text.cols.Actif, [true, false, true]);
  assert.deepEqual(text.cols.Tags, [['a'], null, null]);
  assert.deepEqual(Object.keys(text.cols), ['Nom', 'Age', 'Actif', 'Tags', 'Total']);
  await assert.rejects(readTable('Nulle', { ...grist, schema: async () => SCHEMA, t }), /cs\.py\.err\.table/);
  assert.deepEqual(cellOf('ChoiceList', '["x","y"]'), ['x', 'y']);
  assert.equal(cellOf('Bool', 1), true);
  assert.deepEqual(JSON.parse(schemaText(SCHEMA))[0].columns[0], { name: 'Nom', type: 'Text' });
});

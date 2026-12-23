// Les scripts Python enregistrés (console, lot 3 du 23/12) : la table `GFS_Scripts` que GFS crée avec l'accord de la personne, lire sans rien créer,
// enregistrer, un script qui n'est plus là, un texte trop long, et le script comme fichier à télécharger (« .py »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScriptStore, TableDeclined, ScriptTooLong, ScriptReadOnly } from '../js/console/script-store.js';
import { scriptFile, scriptTable, scriptsOf } from '../js/files/script-table.js';
import { SCRIPTS_MANIFEST, SCRIPT_MAX, freeScriptName, cleanScriptName, scriptKey, SCRIPTS_APP } from '../js/files/script-files.js';
import { recipeOf } from '../js/files/gfs-trash.js';
import { copyRecipeOf } from '../js/files/gfs-copy.js';

// Un petit Grist : des tables en colonnes, `AddTable`, `AddRecord`, `UpdateRecord`, et ses tables internes (comme les lit `OwnTable`).
function grist() {
  const state = { tables: {}, writes: [], next: {}, refuse: null };
  const internals = () => {
    const names = Object.keys(state.tables);
    return {
      _grist_Tables: { id: names.map((_, i) => i + 1), tableId: names },
      _grist_Tables_column: (() => {
        const out = { id: [], parentId: [], colId: [], isFormula: [], type: [] };
        names.forEach((name, t) => Object.keys(state.tables[name]).filter(col => col !== 'id').forEach(col => {
          out.id.push(out.id.length + 1); out.parentId.push(t + 1); out.colId.push(col); out.isFormula.push(false); out.type.push('Text');
        }));
        return out;
      })(),
    };
  };
  const doc = {
    listTables: async () => Object.keys(state.tables),
    fetchTable: async name => {
      const found = state.tables[name] || internals()[name];
      if (!found) throw new Error(`table absente : ${name}`);
      return JSON.parse(JSON.stringify(found));
    },
    applyUserActions: async actions => {
      state.writes.push(JSON.parse(JSON.stringify(actions)));
      const retValues = [];
      for (const [verb, table, ...rest] of actions) {
        if (verb === 'AddTable') {
          state.tables[table] = { id: [], manualSort: [], ...Object.fromEntries(rest[0].map(column => [column.id, []])) };
          retValues.push({ table_id: table });
        } else if (verb === 'AddRecord') {
          const data = state.tables[table];
          const id = Math.max(0, ...data.id) + 1;
          data.id.push(id);
          data.manualSort.push(id);
          for (const column of Object.keys(data)) if (!['id', 'manualSort'].includes(column)) data[column].push(rest[1][column] ?? null);
          for (const column of Object.keys(rest[1])) if (!(column in data)) throw new Error(`colonne absente : ${column}`);
          retValues.push(id);
        } else if (verb === 'UpdateRecord') {
          if (state.refuse) throw new Error(state.refuse);
          const data = state.tables[table];
          const at = data.id.indexOf(rest[0]);
          if (at < 0) throw new Error('ligne absente');
          for (const [column, value] of Object.entries(rest[1])) data[column][at] = value;
          retValues.push(null);
        } else throw new Error(`verbe inconnu : ${verb}`);
      }
      return { retValues };
    },
  };
  return { state, port: { doc } };
}
const store = (fake, answer = true, asked = []) => new ScriptStore({ port: fake.port, now: () => 1766500000000,
  consent: async () => { asked.push(1); return answer; } });

test('lire ne crée rien : sans la table, la liste est vide et personne n\'est interrogé', async () => {
  const fake = grist();
  const asked = [];
  assert.deepEqual(await store(fake, true, asked).list(), []);
  assert.deepEqual(await store(fake, true, asked).read(1), null);
  assert.deepEqual([asked.length, Object.keys(fake.state.tables)], [0, []]);
});

test('le premier script demande l\'accord, crée la table et écrit la ligne ; le second ne demande plus', async () => {
  const fake = grist();
  const asked = [];
  const scripts = store(fake, true, asked);
  const first = await scripts.create('Majuscules', 'print(1)');
  const second = await scripts.create('Totaux', 'print(2)');
  assert.deepEqual([first, second, asked.length], [1, 2, 1]);
  assert.deepEqual(fake.state.tables.GFS_Scripts.Name, ['Majuscules', 'Totaux']);
  assert.deepEqual(fake.state.tables.GFS_Scripts.Code, ['print(1)', 'print(2)']);
  assert.deepEqual(fake.state.tables.GFS_Scripts.Date, [1766500000, 1766500000]);
  assert.deepEqual((await scripts.list()).map(each => [each.row, each.name]), [[1, 'Majuscules'], [2, 'Totaux']]);
});

test('un refus ne crée ni table ni ligne', async () => {
  const fake = grist();
  await assert.rejects(store(fake, false).create('A', 'x'), TableDeclined);
  assert.deepEqual(Object.keys(fake.state.tables), []);
});

test('enregistrer remplace le texte et la date ; un script qui n\'est plus là rend faux sans rien écrire', async () => {
  const fake = grist();
  let now = 1766500000000;
  const scripts = new ScriptStore({ port: fake.port, now: () => now, consent: async () => true });
  const row = await scripts.create('A', 'avant');
  now += 5000;
  assert.equal(await scripts.save(row, 'après'), true);
  assert.deepEqual([fake.state.tables.GFS_Scripts.Code[0], fake.state.tables.GFS_Scripts.Date[0]], ['après', 1766500005]);
  const writes = fake.state.writes.length;
  assert.equal(await scripts.save(99, 'perdu'), false);
  assert.equal(fake.state.writes.length, writes);
  assert.equal(await store(grist()).save(1, 'x'), false, 'sans table : rien à enregistrer, rien de créé');
});

test('un texte trop long n\'est jamais écrit', async () => {
  const fake = grist();
  const scripts = store(fake);
  await assert.rejects(scripts.create('A', 'x'.repeat(SCRIPT_MAX + 1)), ScriptTooLong);
  assert.deepEqual(Object.keys(fake.state.tables), []);
  const row = await scripts.create('A', 'x');
  await assert.rejects(scripts.save(row, 'x'.repeat(SCRIPT_MAX + 1)), ScriptTooLong);
  assert.equal(fake.state.tables.GFS_Scripts.Code[0], 'x');
});

test('deux enregistrements qui partent ensemble s\'écrivent l\'un après l\'autre', async () => {
  const fake = grist();
  const scripts = store(fake);
  const row = await scripts.create('A', '0');
  await Promise.all([scripts.save(row, '1'), scripts.save(row, '2')]);
  assert.equal(fake.state.tables.GFS_Scripts.Code[0], '2');
});

test('les noms : le premier libre, un nom pris (casse et blancs ignorés), le « .py » qu\'on retire', async () => {
  const fake = grist();
  const scripts = store(fake);
  await scripts.create('Script', 'a');
  await scripts.create('Script (2)', 'b');
  assert.equal(await scripts.freeName('Script'), 'Script (3)');
  assert.equal(await scripts.taken('  SCRIPT '), true);
  assert.equal(await scripts.taken('script', 1), false, 'le script lui-même ne compte pas');
  assert.equal(freeScriptName('', []), 'Script');
  assert.equal(cleanScriptName('  rapport.PY '), 'rapport');
  assert.equal(cleanScriptName('.py'), '');
});

test('le script comme fichier à télécharger : son texte en UTF-8 sous l\'extension « .py »', async () => {
  const fake = grist();
  const scripts = store(fake);
  const row = await scripts.create('Accents', 'print("été")');
  const own = scriptTable({ port: fake.port });
  const made = await scriptFile(own, { id: String(row), name: 'Accents' });
  assert.equal(made.extension, 'py');
  assert.equal(await made.blob.text(), 'print("été")');
  assert.equal((await scriptFile(own, { id: String(row), name: 'Accents.py' })).extension, undefined, 'le nom porte déjà son extension');
  await assert.rejects(scriptFile(own, { id: '99', name: 'Perdu' }), /n’existe plus/);
});

test('le manifeste : un fichier de l\'explorateur que la corbeille et la copie savent ranger', () => {
  const spec = SCRIPTS_MANIFEST.fichiers[0];
  assert.deepEqual([SCRIPTS_MANIFEST.id, SCRIPTS_MANIFEST.integre, spec.table], [SCRIPTS_APP, true, 'GFS_Scripts']);
  assert.ok(recipeOf(spec), 'une ligne qu\'on met à la corbeille et qu\'on remet');
  assert.ok(copyRecipeOf(spec), 'une ligne qu\'on copie');
  assert.equal(spec.types[0].icone, 'terminal');
  assert.equal(scriptKey(7), 'gfs-scripts:7');
  assert.deepEqual(scriptsOf({ id: [1], Name: ['a'], Code: ['b'], Date: [5] }), [{ row: 1, name: 'a', code: 'b', date: 5 }]);
  assert.deepEqual(scriptsOf(null), []);
});

test('la table naît avec l\'auteur que Grist écrit lui-même (`GFS_Author`, user.Email) : un script a son auteur dès le premier enregistrement', async () => {
  const fake = grist();
  await store(fake).create('A', 'x');
  const added = fake.state.writes[0].find(action => action[0] === 'AddTable');
  const stamp = added[2].find(column => column.id === 'GFS_Author');
  assert.deepEqual([stamp.type, stamp.isFormula, stamp.formula, stamp.recalcWhen], ['Text', false, 'user.Email', 0]);
  assert.deepEqual(added[2].map(column => column.id), ['Name', 'Code', 'Date', 'GFS_Author']);
  // une table d'avant (sans la colonne) se lit et s'écrit sans que GFS y ajoute rien : l'auteur vient avec le partage
  const old = grist();
  old.state.tables.GFS_Scripts = { id: [1], manualSort: [1], Name: ['Avant'], Code: ['x'], Date: [1] };
  const scripts = store(old);
  assert.equal(await scripts.save(1, 'y'), true);
  assert.deepEqual(Object.keys(old.state.tables.GFS_Scripts), ['id', 'manualSort', 'Name', 'Code', 'Date']);
});

test('un script partagé en lecture seule : la règle d\'accès de Grist refuse l\'écriture, le store le dit (ScriptReadOnly) et rien ne change', async () => {
  const fake = grist();
  const scripts = store(fake);
  const row = await scripts.create('A', 'avant');
  fake.state.refuse = 'Blocked by table update access rules';
  await assert.rejects(scripts.save(row, 'après'), error => error instanceof ScriptReadOnly && error.row === row);
  assert.equal(fake.state.tables.GFS_Scripts.Code[0], 'avant');
  fake.state.refuse = 'le réseau est tombé';
  await assert.rejects(scripts.save(row, 'après'), error => !(error instanceof ScriptReadOnly) && /réseau/.test(error.message), 'une autre erreur reste une autre erreur');
});

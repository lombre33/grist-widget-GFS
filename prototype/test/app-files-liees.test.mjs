// « Supprimer définitivement » emporte les lignes liées du fichier (`suppression.liees`, js/files/gfs-purge.js ; décidé par le porteur le 23/12, Board+ : « tout part avec
// lui, mais par le système de la corbeille »), avec un faux Grist (test/fake-grist.mjs : un lot est atomique). Mis à la corbeille, un tableau laisse ses notes et ses images
// dans le document ; supprimé pour de bon, il les emporte, dans le même lot que son entrée. Ce que le vrai Grist en fait se mesure dans labo/run-board-app.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppFiles } from '../js/files/app-files.js';
import { loadFiles } from '../js/explorer/explorer-data.js';
import { BIN_TABLE } from '../js/files/gfs-trash.js';
import { purgedWith, purgeActions, keptKey } from '../js/files/gfs-purge.js';
import { validateManifest } from '../js/apps/manifest.js';
import { createI18n } from '../js/i18n/i18n.js';
import { fakeGrist } from './fake-grist.mjs';
import { board, publipostage } from './helpers.mjs';

const FR = createI18n('fr');
const manifest = board();
// Publipostage+ déclare désormais ses versions (23/12) : pour « une app qui ne déclare rien », la même sans sa liste de tables liées.
const withoutLiees = () => { const copy = publipostage(); delete copy.fichiers[0].suppression.liees; return copy; };
const NOW = 1762000000000;
const BOARD_COLUMNS = ['Name', 'Key', 'BoardType', 'Folder', 'ModifiedAt', 'ModifiedBy', 'Settings'];
const BOARD_DATA = BOARD_COLUMNS.map(id => ({ id, type: 'Text' }));
const linked = extra => ({ columns: ['id', 'Board', 'BoardKey', ...extra], rows: [] });

const tableau = (id, key, over = {}) => ({ id, Name: `Tableau ${id}`, Key: key, BoardType: 'tableau', Folder: '', ModifiedAt: 100 * id, ModifiedBy: '', Settings: '', ...over });

// Deux tableaux (a, b) et leurs lignes : des notes, une image lourde, un commentaire. `Board_Answers` n'existe pas (table facultative de Board+).
function setup({ over = {}, tables = {} } = {}) {
  const fake = fakeGrist({
    Board_Boards: { columns: ['id', ...BOARD_COLUMNS], rows: [tableau(1, 'ka'), tableau(2, 'kb')] },
    Board_Elements: { ...linked(['Key', 'Text']), rows: [
      { id: 1, Board: 1, BoardKey: 'ka', Key: 'e1', Text: 'a' }, { id: 2, Board: 1, BoardKey: 'ka', Key: 'e2', Text: 'a2' },
      { id: 3, Board: 2, BoardKey: 'kb', Key: 'e3', Text: 'b' }, { id: 4, Board: 0, BoardKey: '', Key: 'e4', Text: 'sans clé' }] },
    Board_Images: { ...linked(['Key', 'Name', 'Data']), rows: [{ id: 1, Board: 1, BoardKey: 'ka', Key: 'i1', Name: 'x.png', Data: 'AAAA' },
      { id: 2, Board: 2, BoardKey: 'kb', Key: 'i2', Name: 'y.png', Data: 'BBBB' }] },
    Board_Comments: { ...linked(['Key', 'Text']), rows: [{ id: 1, Board: 1, BoardKey: 'ka', Key: 'c1', Text: 'bien' }] },
    Board_Votes: { ...linked(['Element', 'Voter']), rows: [{ id: 1, Board: 2, BoardKey: 'kb', Element: 'e3', Voter: 'ana' }] },
    Board_Live: linked(['Client']),
    ...tables,
  });
  const reads = [];
  const trash = new AppFiles({
    port: fake.port, apps: () => [{ manifest }], consent: async () => true, identity: () => 'ana@exemple.fr', now: () => NOW, readonly: () => false,
    fullAccess: () => true, t: FR.t, columnsOf: async () => BOARD_DATA, ...over,
    ...(over.read === undefined ? {} : { read: async (table, columns) => { reads.push([table, columns]); return over.read(table, columns); } }),
  });
  const load = () => loadFiles(fake.port, [{ manifest }], '');
  const rowsOf = name => fake.tables[name].rows.map(row => row.id);
  return { ...fake, trash, load, reads, rowsOf };
}

async function trashed(run, id) {
  const { files } = await run.load();
  assert.equal(await run.trash.trash(files.find(file => file.id === String(id))), true);
  return (await run.load()).trash.find(file => file.id === String(id));
}

test('Board+ déclare ce qui part avec un tableau : sept tables liées par la clé (dont ses versions nommées), et GFS valide la déclaration', () => {
  const [spec] = manifest.fichiers;
  assert.deepEqual(purgedWith(spec).map(link => link.table),
    ['Board_Elements', 'Board_Images', 'Board_Comments', 'Board_Votes', 'Board_Answers', 'Board_Live', 'Board_Versions']);
  assert.ok(purgedWith(spec).every(link => link.colonne === 'BoardKey' && link.fichier === 'Key'));
  assert.deepEqual(validateManifest(manifest, [publipostage()]), { ok: true, errors: [] });
  assert.deepEqual(purgedWith(withoutLiees().fichiers[0]), [], 'une app qui ne déclare rien : rien ne part avec ses fichiers');
});

test('une déclaration mal formée est refusée avec son manifeste', () => {
  const broken = structuredClone(manifest);
  broken.fichiers[0].suppression.liees = [{ table: 'Board_Elements', colonne: 'BoardKey' }, { table: 'Autre', colonne: 'k', fichier: 'Key' }];
  const { ok, errors } = validateManifest(broken, [publipostage()]);
  assert.equal(ok, false);
  assert.ok(errors.includes('fichiers[].suppression.liees : { table, colonne, fichier } attendu'));
  assert.ok(errors.includes('fichiers[].suppression.liees[].table hors du préfixe'));
  broken.fichiers[0].suppression.liees = 'oui';
  assert.ok(validateManifest(broken, [publipostage()]).errors.includes('fichiers[].suppression.liees : liste attendue'));
});

test('mis à la corbeille, le tableau laisse son contenu dans le document : le restaurer le rend entier', async () => {
  const run = setup();
  const entry = await trashed(run, 1);
  assert.deepEqual(run.rowsOf('Board_Elements'), [1, 2, 3, 4]);
  assert.deepEqual(run.rowsOf('Board_Images'), [1, 2]);
  assert.deepEqual(run.rowsOf('Board_Comments'), [1]);
  assert.deepEqual(run.rowsOf('Board_Boards'), [2], 'le tableau, lui, a quitté la liste');
  assert.deepEqual(await run.trash.restore(entry), { name: 'Tableau 1', renamed: false });
  assert.deepEqual(run.rowsOf('Board_Boards').sort(), [1, 2]);
});

test('supprimé pour de bon, le tableau emporte ses lignes liées, dans le même lot que son entrée de la corbeille ; celles des autres tableaux restent', async () => {
  const run = setup();
  const entry = await trashed(run, 1);
  run.batches.length = 0;
  assert.equal(await run.trash.empty([entry]), 1);
  assert.equal(run.batches.length, 1, 'un seul lot : tout ou rien');
  assert.deepEqual(run.batches[0].map(action => action[0]), ['BulkRemoveRecord', 'BulkRemoveRecord', 'BulkRemoveRecord', 'RemoveRecord']);
  assert.deepEqual(run.batches[0].map(action => action[1]), ['Board_Elements', 'Board_Images', 'Board_Comments', BIN_TABLE]);
  assert.deepEqual(run.rowsOf('Board_Elements'), [3, 4], 'la note d\'un autre tableau et celle qui n\'a pas de clé restent');
  assert.deepEqual(run.rowsOf('Board_Images'), [2]);
  assert.deepEqual(run.rowsOf('Board_Comments'), []);
  assert.deepEqual(run.rowsOf('Board_Votes'), [1], 'les votes du tableau b');
  assert.deepEqual(run.rowsOf(BIN_TABLE), []);
});

test('plusieurs tableaux d\'un coup : chaque table liée est lue une fois et retire les lignes de tous', async () => {
  const run = setup({ over: { read: async () => null } });
  const first = await trashed(run, 1);
  const second = await trashed(run, 2);
  run.reads.length = 0;
  run.batches.length = 0;
  assert.equal(await run.trash.empty([first, second]), 2);
  assert.equal(run.batches.length, 1);
  assert.deepEqual(run.rowsOf('Board_Elements'), [4]);
  assert.deepEqual(run.rowsOf('Board_Images'), []);
  assert.deepEqual(run.rowsOf('Board_Votes'), []);
  const tables = run.reads.map(([table]) => table);
  assert.equal(tables.filter(table => table === 'Board_Elements').length, 1, 'une lecture par table liée');
  assert.equal(tables.filter(table => table === 'Board_Boards').length, 1, 'et une de la table des tableaux, pour les clés encore portées');
});

test('la lecture légère rend les clés sans les images : la table entière n\'est pas relue quand elle sert', async () => {
  let full = 0;
  const run = setup({ over: { read: async (table, columns) => ({ id: run.tables[table].rows.map(row => row.id), [columns[0]]: run.tables[table].rows.map(row => row[columns[0]]) }) } });
  const wrapped = run.port.doc.fetchTable;
  run.port.doc.fetchTable = async name => { if (name === 'Board_Images') full += 1; return wrapped(name); };
  const entry = await trashed(run, 1);
  const before = full;
  assert.equal(await run.trash.empty([entry]), 1);
  assert.equal(full, before, 'Board_Images n\'est pas relue en entier pour retirer ses lignes');
  assert.deepEqual(run.rowsOf('Board_Images'), [2]);
  assert.ok(run.reads.some(([table, columns]) => table === 'Board_Images' && columns.join() === 'BoardKey'));
});

test('une clé que la table des tableaux porte encore n\'est jamais vidée : le contenu est à un tableau vivant', async () => {
  const run = setup();
  const entry = await trashed(run, 1);
  await run.port.doc.applyUserActions([['AddRecord', 'Board_Boards', null, tableau(9, 'ka', { Name: 'Recréé sous la même clé' })]]);
  assert.equal(await run.trash.empty([entry]), 1);
  assert.deepEqual(run.rowsOf('Board_Elements'), [1, 2, 3, 4], 'rien ne part : un tableau vivant porte la clé');
  assert.deepEqual(run.rowsOf(BIN_TABLE), []);
});

test('une table liée absente du document, ou sans la colonne, n\'est pas un échec', async () => {
  const run = setup({ tables: { Board_Votes: { columns: ['id', 'Board', 'Element'], rows: [{ id: 1, Board: 2, Element: 'e3' }] } } });
  const entry = await trashed(run, 2);
  assert.equal(await run.trash.empty([entry]), 1);
  assert.deepEqual(run.rowsOf('Board_Elements'), [1, 2, 4]);
  assert.deepEqual(run.rowsOf('Board_Votes'), [1], 'sans colonne BoardKey : rien à retirer');
});

test('une lecture qui échoue fait échouer le geste entier : l\'entrée reste à la corbeille, aucune ligne ne part', async () => {
  const run = setup({ over: { read: async () => { throw new Error('Grist ne répond pas'); } } });
  const entry = await trashed(run, 1);
  await assert.rejects(run.trash.empty([entry]), { message: 'Grist ne répond pas' });
  assert.equal(run.rowsOf(BIN_TABLE).length, 1);
  assert.deepEqual(run.rowsOf('Board_Elements'), [1, 2, 3, 4]);
});

test('sans clé gardée (copie illisible, colonne absente), rien ne s\'y rattache : seule l\'entrée part', async () => {
  const run = setup();
  const entry = await trashed(run, 1);
  run.tables[BIN_TABLE].rows[0].Snapshot = 'abîmé';
  assert.equal(await run.trash.empty([entry]), 1);
  assert.deepEqual(run.rowsOf('Board_Elements'), [1, 2, 3, 4]);
  assert.equal(keptKey({ valeurs: { Key: 12 } }, 'Key'), '');
  assert.equal(keptKey(null, 'Key'), '');
  assert.equal(keptKey({ valeurs: { Key: 'abc' } }, 'Key'), 'abc');
  assert.deepEqual(await purgeActions({ spec: manifest.fichiers[0], snapshots: [], tables: [], read: async () => null }), []);
});

test('une app sans `liees` garde ses fichiers vides comme avant : seule l\'entrée part', async () => {
  const fake = fakeGrist({ Publipostage_Modeles: { columns: ['id', 'Nom', 'Contenu', 'TypeModele', 'DateModif', 'ModifiePar', 'EstParDefaut', 'Jeton', 'Pieces'],
    rows: [{ id: 1, Nom: 'Convocation', Contenu: '<p></p>', TypeModele: 'document', DateModif: 100, ModifiePar: '', EstParDefaut: false, Jeton: 'j1', Pieces: null }] } });
  let listed = 0;
  const wrapped = fake.port.doc.listTables;
  fake.port.doc.listTables = async () => { listed += 1; return wrapped(); };
  const trash = new AppFiles({ port: fake.port, apps: () => [{ manifest: withoutLiees() }], consent: async () => true, now: () => NOW, readonly: () => false,
    fullAccess: () => true, t: FR.t, columnsOf: async () => ['Nom', 'Contenu', 'TypeModele', 'DateModif', 'ModifiePar', 'EstParDefaut', 'Jeton'].map(id => ({ id, type: 'Text' })) });
  const { files } = await loadFiles(fake.port, [{ manifest: withoutLiees() }], '');
  assert.equal(await trash.trash(files[0]), true);
  const { trash: bin } = await loadFiles(fake.port, [{ manifest: withoutLiees() }], '');
  listed = 0;
  assert.equal(await trash.empty([bin[0]]), 1);
  assert.deepEqual(fake.batches.at(-1).map(action => action[0]), ['RemoveRecord']);
  assert.equal(listed, 1, 'la seule liste des tables est celle de la corbeille : rien de plus quand la recette ne dit rien de lié');
});

test('Publipostage+ : « Supprimer définitivement » un modèle emporte ses versions (clé `Jeton`, 23/12), dans le même lot que son entrée ; celles des autres modèles restent', async () => {
  const columns = ['Nom', 'Contenu', 'TypeModele', 'DateModif', 'ModifiePar', 'EstParDefaut', 'Jeton'];
  const model = (id, Jeton) => ({ id, Nom: `Modèle ${id}`, Contenu: '<p></p>', TypeModele: 'document', DateModif: 100 * id, ModifiePar: '', EstParDefaut: false, Jeton, Pieces: null });
  const fake = fakeGrist({
    Publipostage_Modeles: { columns: ['id', ...columns, 'Pieces'], rows: [model(1, 'j1'), model(2, 'j2')] },
    Publipostage_Versions: { columns: ['id', 'Jeton', 'Auteur', 'Nom', 'Genre', 'Donnees'], rows: [
      { id: 1, Jeton: 'j1', Auteur: 'a', Nom: '', Genre: '', Donnees: 'x' }, { id: 2, Jeton: 'j1', Auteur: 'a', Nom: '', Genre: '', Donnees: 'y' },
      { id: 3, Jeton: 'j2', Auteur: 'a', Nom: '', Genre: '', Donnees: 'z' }, { id: 4, Jeton: '', Auteur: 'a', Nom: '', Genre: '', Donnees: 'sans clé' }] } });
  const apps = [{ manifest: publipostage() }];
  const trash = new AppFiles({ port: fake.port, apps: () => apps, consent: async () => true, now: () => NOW, readonly: () => false, fullAccess: () => true, t: FR.t,
    columnsOf: async () => columns.map(id => ({ id, type: 'Text' })) });
  const { files } = await loadFiles(fake.port, apps, '');
  assert.equal(await trash.trash(files.find(file => file.name === 'Modèle 1')), true);
  assert.deepEqual(fake.tables.Publipostage_Versions.rows.map(row => row.id), [1, 2, 3, 4], 'à la corbeille, les versions restent : restaurer rend tout');
  const { trash: bin } = await loadFiles(fake.port, apps, '');
  fake.batches.length = 0;
  assert.equal(await trash.empty(bin), 1);
  assert.equal(fake.batches.length, 1, 'un seul lot : tout ou rien');
  assert.deepEqual(fake.batches[0].map(action => action[1]), ['Publipostage_Versions', BIN_TABLE]);
  assert.deepEqual(fake.tables.Publipostage_Versions.rows.map(row => row.id), [3, 4], 'les versions de l\'autre modèle et celle sans clé restent');
});

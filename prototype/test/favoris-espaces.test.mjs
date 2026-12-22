// Les espaces et leurs dossiers en favori (demande du porteur, 27/11 ; étude favoris-dossiers-espaces-27-11, lot 2 ; contrats 6.4, point 11) : une ligne du rangement de la
// personne (`App` = `gfs-espaces`, `File` = la clé de l'espace ou `<clé>//<dossier>`, `Value` = { name }) se lit, se range, s'écrit, se défait et se montre dans « Favoris »,
// grisée quand l'espace n'est plus lu. Le faux Grist en mémoire (fake-grist.mjs) et des doublures remplacent Grist ; ce que Grist fait vraiment de ces écritures et ce que la
// personne voit se mesurent dans un vrai Grist, à la vraie souris (labo/run-favoris-espaces.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { existingPinned, favoriteFolders, listItems, lostReason, readGfsFolders, readGfsPinnedFolders, rowKey } from '../js/explorer/explorer-model.js';
import { SPACE_PIN_APP, pinFile, readSpacePinPaths, readSpacePins, spacePinActions, spacePinPaths } from '../js/files/space-pins.js';
import { locate, readSpaces, splitWrites, touchesSpaces } from '../js/sharing/spaces-filing.js';
import { Rangement, TABLE } from '../js/files/rangement.js';
import { Filing } from '../js/explorer/filing.js';
import { Pending } from '../js/explorer/pending.js';
import { OpenAs } from '../js/explorer/explorer-open.js';
import { loadFiles } from '../js/explorer/explorer-data.js';
import { lostHint, lostKind, lostSentence } from '../js/explorer/explorer-lost.js';
import { createI18n } from '../js/i18n/i18n.js';
import { fakeGrist } from './fake-grist.mjs';
import { publipostage } from './helpers.mjs';

installFakeDocument();
const { folderRow, tile, infoBar } = await import('../js/explorer/explorer-view.js');
const { rowItems } = await import('../js/explorer/explorer-menus.js');

const { t } = createI18n('fr');
const { t: en } = createI18n('en');
const ANA = 'ana@exemple.org';
const BEN = 'ben@exemple.org';

// Les espaces que la personne lit : « Achats » (avec un dossier « Contrats » et « Contrats/2026 ») et « Ventes » ; « Direction » n'y est pas.
const spaceInfo = (names = { achats: 'Achats', ventes: 'Ventes' }) => readSpaces(
  { id: Object.keys(names).map((key, at) => at + 1), Key: Object.keys(names), Name: Object.values(names) },
  { id: [1, 2], Target: ['', ''], Space: ['achats', 'achats'], Folder: ['Contrats', 'Contrats/2026'], Link: ['', ''] });

// La table du rangement telle que `fetchTable` la rend, d'après des lignes { User, App, File, Folder, Favorite, Value }.
const COLUMNS = ['User', 'App', 'File', 'Favorite', 'Folder', 'Value'];
const table = lines => {
  const data = { id: [], ...Object.fromEntries(COLUMNS.map(column => [column, []])) };
  lines.forEach((line, at) => {
    const row = { User: ANA, App: SPACE_PIN_APP, File: '', Favorite: true, Folder: '', Value: '', ...line };
    data.id.push(at + 1);
    for (const column of COLUMNS) data[column].push(row[column]);
  });
  return data;
};
const named = name => JSON.stringify({ name });

// ---------- lire ----------

test('lire : les épingles d\'espace de la personne, avec la clé, le dossier et le dernier nom connu ; ni les autres personnes, ni une ligne sans clé, ni une ligne à « Favori » faux', () => {
  const data = table([
    { File: 'achats', Value: named('Achats') },
    { File: 'achats//Contrats/2026', Value: named('Achats') },
    { File: 'direction', Value: named('Direction') },
    { File: 'ventes' },
    { File: 'achats//Archives', Value: 'pas du JSON' },
    { File: 'achats', Favorite: false },
    { File: '', Value: named('Vide') },
    { User: BEN, File: 'ventes', Value: named('Ventes') },
    { App: 'publipostage', File: 'achats' },
    { User: '@document', File: 'achats' },
    { File: ' achats // Contrats / Vieux/ ', Value: named('Achats') },
  ]);
  assert.deepEqual(readSpacePins(data, ANA).map(({ row, key, folder, name }) => [row, key, folder, name]), [
    [1, 'achats', '', 'Achats'], [2, 'achats', 'Contrats/2026', 'Achats'], [3, 'direction', '', 'Direction'], [4, 'ventes', '', ''],
    [5, 'achats', 'Archives', ''], [11, 'achats', 'Contrats/Vieux', 'Achats']]);
  assert.deepEqual(readSpacePins(data, BEN).map(pin => pin.key), ['ventes']);
  assert.deepEqual(readSpacePins(data, ''), [], 'sans adresse : les lignes sans personne, aucune ici');
  assert.deepEqual(readSpacePins(null, ANA), []);
});

test('les chemins d\'aujourd\'hui : le nom que l\'espace porte maintenant (renommé, le favori suit : la clé ne change pas) ; un espace qu\'on ne lit plus garde son dernier nom, sinon sa clé', () => {
  const pins = readSpacePins(table([{ File: 'achats', Value: named('Achats') }, { File: 'achats//Contrats', Value: named('Achats') }, { File: 'direction', Value: named('Direction') },
    { File: 'direction//Budget', Value: named('Direction') }, { File: 'secret' }]), ANA);
  assert.deepEqual(spacePinPaths(pins, spaceInfo()), ['Espaces/Achats', 'Espaces/Achats/Contrats', 'Espaces/Direction', 'Espaces/Direction/Budget', 'Espaces/secret']);
  assert.deepEqual(spacePinPaths(pins, spaceInfo({ achats: 'Achats 2026' })).slice(0, 2), ['Espaces/Achats 2026', 'Espaces/Achats 2026/Contrats'], 'l\'espace a été renommé');
  assert.deepEqual(spacePinPaths(pins, null).slice(0, 2), ['Espaces/Achats', 'Espaces/Achats/Contrats'], 'sans espaces lus : le dernier nom connu');
});

test('les lignes d\'épingle d\'espace ne sont ni un dossier gardé, ni un dossier de « Moi » en favori, ni le rangement d\'un fichier', () => {
  const data = table([{ File: 'achats', Value: named('Achats') }, { User: ANA, App: '', File: '', Folder: 'Contrats', Favorite: true, Value: '' }]);
  assert.deepEqual(readGfsPinnedFolders(data, ANA), ['Contrats']);
  assert.deepEqual(readGfsFolders(data, ANA), ['Contrats']);
});

test('la lecture des fichiers rend les espaces épinglés avec leur chemin d\'aujourd\'hui, ceux qu\'on ne lit plus avec leur dernier nom ; sans espaces lus, rien ne se perd', async () => {
  const manifest = publipostage();
  const columns = ['id', ...COLUMNS];
  const filingRows = [
    { id: 1, User: ANA, App: '', File: '', Favorite: true, Folder: 'Contrats', Value: '' },
    { id: 2, User: ANA, App: SPACE_PIN_APP, File: 'achats', Favorite: true, Folder: '', Value: named('Achats') },
    { id: 3, User: ANA, App: SPACE_PIN_APP, File: 'achats//Contrats', Favorite: true, Folder: '', Value: named('Achats') },
    { id: 4, User: ANA, App: SPACE_PIN_APP, File: 'direction', Favorite: true, Folder: '', Value: named('Direction') },
    { id: 5, User: BEN, App: SPACE_PIN_APP, File: 'ventes', Favorite: true, Folder: '', Value: named('Ventes') }];
  const withSpaces = { GFS_Filing: { columns, rows: filingRows },
    GFS_Spaces: { columns: ['id', 'Key', 'Name'], rows: [{ id: 1, Key: 'achats', Name: 'Achats' }, { id: 2, Key: 'ventes', Name: 'Ventes' }] },
    GFS_Placement: { columns: ['id', 'Target', 'Space', 'Folder', 'Link', 'Shares'], rows: [{ id: 1, Target: '', Space: 'achats', Folder: 'Contrats', Link: '', Shares: '' }] } };
  const mine = await loadFiles(fakeGrist(withSpaces).port, [{ manifest }], ANA);
  assert.deepEqual(mine.pinned, ['Contrats', 'Espaces/Achats', 'Espaces/Achats/Contrats', 'Espaces/Direction']);
  assert.deepEqual((await loadFiles(fakeGrist(withSpaces).port, [{ manifest }], BEN)).pinned, ['Espaces/Ventes']);
  const alone = await loadFiles(fakeGrist({ GFS_Filing: { columns, rows: filingRows } }).port, [{ manifest }], ANA);
  assert.deepEqual(alone.pinned, ['Contrats', 'Espaces/Achats', 'Espaces/Achats/Contrats', 'Espaces/Direction'], 'les espaces illisibles : les lignes restent, grisées par la liste');
});

// ---------- le modèle de la liste ----------

const file = (id, folder, extra = {}) => ({ key: `publipostage:${id}`, app: 'publipostage', id: String(id), name: `Modèle ${id}`, type: 'document', folder, pinned: false, ts: 1000 + id,
  weight: 100 * id, pieces: [], search: `modele ${id} ${folder}`.toLowerCase(), ...extra });
const FILES = [file(1, 'Espaces/Achats/Contrats'), file(2, 'Espaces/Achats'), file(3, 'Archives', { pinned: true })];
// Ce que la liste connaît des espaces : « Achats » et son dossier « Contrats » (par un fichier), « Ventes », « Achats/Vide » (par une ligne de placement).
const SPARE = ['Espaces/Achats', 'Espaces/Ventes', 'Espaces/Achats/Vide'];
const PINS = ['Espaces/Achats/Contrats', 'Espaces/Ventes', 'Espaces/Direction', 'Espaces/Achats/Budget', 'Espaces/Achats/Vide', 'Archives', 'Disparu'];
const state = (extra = {}) => ({ view: 'fav', path: '', q: '', type: 'all', sort: { key: 'name', dir: 1 }, ...extra });
const OPTIONS = { locale: 'fr', typeLabel: item => item.type };

test('pourquoi une épingle est grisée : l\'espace n\'est plus lu, ou l\'espace est là et le dossier n\'existe plus ; jamais pour un dossier de « Moi » ni pour « Espaces » seul', () => {
  assert.equal(lostReason(FILES, SPARE, 'Espaces/Direction'), 'space');
  assert.equal(lostReason(FILES, SPARE, 'Espaces/Direction/Budget'), 'space');
  assert.equal(lostReason(FILES, SPARE, 'Espaces/Achats/Budget'), 'folder');
  for (const path of ['Espaces/Achats', 'Espaces/Achats/Contrats', 'Espaces/Achats/Vide', 'Archives', 'Disparu', 'Espaces']) assert.equal(lostReason(FILES, SPARE, path), null, path);
});

test('Favoris : un dossier d\'espace qui existe se montre comme un autre ; une épingle d\'espace qui n\'existe plus se montre grisée (avec sa raison), un dossier de « Moi » qui n\'existe plus, pas', () => {
  assert.deepEqual(existingPinned(FILES, PINS, SPARE), ['Espaces/Achats/Contrats', 'Espaces/Ventes', 'Espaces/Achats/Vide', 'Archives'], 'sans « withLost » : seulement ce qui existe');
  assert.deepEqual(existingPinned(FILES, PINS, SPARE, true), ['Espaces/Achats/Contrats', 'Espaces/Ventes', 'Espaces/Direction', 'Espaces/Achats/Budget', 'Espaces/Achats/Vide', 'Archives'],
    'les espaces perdus restent ; « Disparu » (un dossier de « Moi ») s\'en va');
  const rows = favoriteFolders(FILES, PINS, SPARE, true);
  assert.deepEqual(rows.map(row => [row.path, row.lost]), [['Espaces/Achats/Contrats', null], ['Espaces/Ventes', null], ['Espaces/Direction', 'space'], ['Espaces/Achats/Budget', 'folder'],
    ['Espaces/Achats/Vide', null], ['Archives', null]]);
  const lost = rows.find(row => row.path === 'Espaces/Direction');
  assert.deepEqual([lost.name, lost.parent, lost.count, lost.weight, lost.ts, lost.files, lost.pinned], ['Direction', 'Espaces', 0, 0, null, [], true]);
  assert.equal(rowKey(lost), 'lost:Espaces/Direction', 'sa clé n\'est pas celle d\'un dossier : ni renommée, ni déplacée, ni supprimée, ni glissée');
  assert.equal(rowKey(rows[0]), 'dir:Espaces/Achats/Contrats');
});

test('Favoris : les épingles grisées se listent avec les autres (par nom), se trouvent par leur nom, se cachent derrière un filtre de type, et ne sont pas montrées pendant un choix de fichier', () => {
  const names = result => result.rows.map(row => (row.kind === 'folder' ? `${row.lost ? 'grisé' : 'dossier'} ${row.path}` : row.file.name));
  const options = { ...OPTIONS, spare: SPARE, pinned: PINS, lost: true };
  assert.deepEqual(names(listItems(FILES, state(), options)), ['dossier Archives', 'grisé Espaces/Achats/Budget', 'dossier Espaces/Achats/Contrats', 'grisé Espaces/Direction',
    'dossier Espaces/Ventes', 'dossier Espaces/Achats/Vide', 'Modèle 3'], 'par nom : « Archives », « Budget », « Contrats », « Direction », « Ventes », « Vide »');
  assert.deepEqual(names(listItems(FILES, state({ q: 'direction' }), options)), ['grisé Espaces/Direction']);
  assert.deepEqual(names(listItems(FILES, state({ type: 'document' }), options)), ['Modèle 3'], 'un dossier n\'a pas de type, une épingle grisée non plus');
  assert.equal(names(listItems(FILES, state(), { ...OPTIONS, spare: [], pinned: PINS, lost: false })).some(name => name.startsWith('grisé')), false, 'pendant un choix de fichier : aucune ligne grisée');
  assert.equal(names(listItems(FILES, state(), { ...OPTIONS, spare: SPARE, pinned: PINS })).some(name => name.startsWith('grisé')), false, 'par défaut : aucune');
});

test('dans « Espaces », la ligne d\'un espace dit s\'il est en favori (l\'épingle s\'allume)', () => {
  const rows = listItems([], state({ view: 'folder', path: 'Espaces' }), { ...OPTIONS, spare: SPARE, pinned: ['Espaces/Ventes'] }).rows.filter(row => row.kind === 'folder');
  assert.deepEqual(rows.map(row => [row.path, row.pinned]), [['Espaces/Achats', false], ['Espaces/Ventes', true]]);
});

// ---------- écrire : les lignes ----------

const row = (id, extra) => ({ id, User: ANA, App: SPACE_PIN_APP, File: 'achats', Favorite: true, Folder: '', Collapsed: false, Value: named('Achats'), Address: '', ...extra });
const full = ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Value', 'Address'];
const context = rows => ({ data: { id: rows.map(line => line.id), ...Object.fromEntries(COLUMNS.map(column => [column, rows.map(line => line[column])])) }, tableId: TABLE, identity: ANA });

test('épingler : une ligne naît (la clé, le nom du jour, « Favori » vrai, aucun dossier) ; une ligne qui existe déjà garde son numéro et prend le nom du jour', () => {
  const born = spacePinActions(context([]), { pin: [{ file: pinFile('achats', 'Contrats'), name: 'Achats' }] });
  assert.deepEqual(born, [['AddRecord', TABLE, null, { User: ANA, App: SPACE_PIN_APP, File: 'achats//Contrats', Favorite: true, Folder: '', Value: named('Achats') }]]);
  const again = spacePinActions(context([row(7, { File: 'achats//Contrats', Value: named('Ancien') })]), { pin: [{ file: 'achats//Contrats', name: 'Achats' }] });
  assert.deepEqual(again, [['UpdateRecord', TABLE, 7, { Favorite: true, Folder: '', Value: named('Achats') }]]);
  const other = spacePinActions(context([row(7, { User: BEN, File: 'achats' })]), { pin: [{ file: 'achats', name: 'Achats' }] });
  assert.deepEqual(other.map(action => action[0]), ['AddRecord'], 'la ligne de Ben n\'est pas la mienne');
});

test('retirer : les lignes de la clé s\'en vont, toutes (deux onglets en ont écrit deux) ; une épingle grisée se retire par son chemin ; les autres lignes ne bougent pas', () => {
  const rows = [row(1), row(2), row(3, { File: 'achats//Contrats' }), row(4, { File: 'direction', Value: named('Direction') }), row(5, { User: BEN }), row(6, { File: 'direction//Budget',
    Value: named('Direction') })];
  const removed = actions => actions.map(action => [action[0], action[2]]);
  assert.deepEqual(removed(spacePinActions(context(rows), { unpin: [{ file: 'achats', path: 'Espaces/Achats' }] })), [['RemoveRecord', 1], ['RemoveRecord', 2]]);
  assert.deepEqual(removed(spacePinActions(context(rows), { unpin: [{ file: '', path: 'Espaces/Direction' }] })), [['RemoveRecord', 4]], 'sa clé n\'est plus lue : le dernier nom connu la retrouve');
  assert.deepEqual(removed(spacePinActions(context(rows), { unpin: [{ file: '', path: 'Espaces/Direction/Budget' }] })), [['RemoveRecord', 6]], 'et son dossier');
  assert.deepEqual(spacePinActions(context(rows), { unpin: [{ file: 'inconnu', path: 'Espaces/Inconnu' }] }), []);
  assert.deepEqual(removed(spacePinActions(context(rows), { unpin: [{ file: 'achats', path: 'Espaces/Achats' }], pin: [{ file: 'achats', name: 'Achats' }] })).map(item => item[0]),
    ['RemoveRecord', 'RemoveRecord', 'UpdateRecord'], 'un lot qui retire et épingle la même clé reste cohérent');
});

test('le lot du rangement porte les épingles d\'espace : la colonne des valeurs est demandée, « Favori » des dossiers de « Moi » n\'est pas touché, un seul appel à Grist', async () => {
  const grist = fakeGrist({ [TABLE]: { columns: ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Address'], rows: [] } }, { email: ANA });
  const rangement = new Rangement({ port: grist.port, consent: async () => true });
  assert.equal(await rangement.setFiling([], { spacePin: [{ file: 'achats', name: 'Achats' }] }), true);
  const added = grist.actions.filter(action => action[0] === 'AddColumn').map(action => action[2]);
  assert.deepEqual(added.filter(column => column !== 'Name'), ['Value'], 'seule la colonne des valeurs est demandée par le lot');
  assert.ok(added.length <= 2 && added.every(column => ['Value', 'Name'].includes(column)), '`Name` est celle de la ligne-sonde (22/12), jamais une autre');
  const lines = grist.tables[TABLE].rows.filter(line => line.App === SPACE_PIN_APP);
  assert.deepEqual(lines.map(line => [line.User, line.File, line.Favorite, line.Folder, line.Value]), [[ANA, 'achats', true, '', named('Achats')]]);
  assert.equal(await new Rangement({ port: fakeGrist().port, consent: () => assert.fail('aucune question'), canWrite: () => false }).setFiling([], { spacePin: [], spaceUnpin: [] }), false,
    'rien à écrire : rien n\'est demandé');
});

// ---------- répartir un lot ----------

test('répartir : un espace et ses dossiers vont au rangement de la personne (`spacePin`, `spaceUnpin`), jamais au placement ; un dossier de « Moi » reste dans `pin`', () => {
  const info = spaceInfo();
  const plan = splitWrites([], { pin: ['Archives', 'Espaces/Achats/Contrats', 'Espaces/Ventes'], unpin: ['Contrats', 'Espaces/Achats', 'Espaces/Direction/Budget'] }, [], info);
  assert.deepEqual(plan.folders.pin, ['Archives']);
  assert.deepEqual(plan.folders.unpin, ['Contrats']);
  assert.deepEqual(plan.folders.spacePin, [{ file: 'achats//Contrats', name: 'Achats' }, { file: 'ventes', name: 'Ventes' }]);
  assert.deepEqual(plan.folders.spaceUnpin, [{ file: 'achats', path: 'Espaces/Achats' }, { file: '', path: 'Espaces/Direction/Budget' }], 'un espace qu\'on ne lit plus : pas de clé, le chemin seul');
  assert.equal(touchesSpaces(plan), false, 'aucune écriture dans l\'espace : un éditeur, un lecteur épinglent comme un propriétaire');
  assert.equal(splitWrites([], { pin: ['Espaces'] }, [], info).error, 'ex.favRoot');
  assert.equal(splitWrites([], { pin: ['Espaces/Direction'] }, [], info).error, 'ex.favRoot', 'on n\'épingle pas ce qu\'on ne lit pas');
  assert.deepEqual(locate('Espaces/Achats/Contrats/2026', info).folder, 'Contrats/2026');
});

// ---------- le geste (Filing) ----------

// Une doublure de ce que le contrôleur donne : le rangement double note les lots et applique les épingles à la liste, comme la table.
function harness({ pinned = [], pending = null, spaces = spaceInfo(), block = null, owner = false } = {}) {
  const log = { writes: [], notices: [], refreshes: 0, ownerAsked: 0 };
  let pins = [...pinned];
  const rangement = { ...(pending ? { known: true } : {}), setFiling: async (entries, folders = {}) => {
    log.writes.push({ entries, folders });
    const lit = (folders.spacePin || []).map(item => `Espaces/${item.name}${item.file.includes('//') ? `/${item.file.split('//')[1]}` : ''}`);
    pins = [...new Set([...pins, ...(folders.pin || []), ...lit])].filter(path => !(folders.unpin || []).includes(path) && !(folders.spaceUnpin || []).some(item => item.path === path));
  } };
  const shown = () => (pending ? pending.apply({ files: [], folders: [], pinned: pins }) : { files: [], folders: [], pinned: pins });
  const filing = new Filing({ port: { doc: {} }, rangement, t, locale: () => 'fr', files: () => [], folders: () => [], pinnedFolders: () => shown().pinned, pending, here: () => '',
    specOf: () => null, appName: () => 'Publipostage+', writeBlock: () => block, notice: text => log.notices.push(text), refresh: async () => { log.refreshes += 1; },
    windows: { name: async () => null, folder: async () => null }, spaces: spaces && { info: () => spaces, owner: async () => { log.ownerAsked += 1; return owner; } } });
  return { filing, log, pins: () => pins, shown };
}

test('épingler un espace ou un de ses dossiers : un lot « spacePin » vers le rangement, la liste est relue, personne n\'a besoin d\'être propriétaire ; un second geste le retire', async () => {
  const { filing, log, pins } = harness();
  assert.equal(await filing.togglePinFolder('Espaces/Achats/Contrats'), true);
  assert.equal(log.writes.length, 1);
  const { folders } = log.writes[0];
  assert.deepEqual([folders.pin, folders.unpin, folders.spacePin, folders.spaceUnpin], [[], [], [{ file: 'achats//Contrats', name: 'Achats' }], []]);
  assert.deepEqual([pins(), log.refreshes, log.ownerAsked], [['Espaces/Achats/Contrats'], 1, 0], 'personne n\'est interrogé : une épingle ne touche pas à l\'espace');
  await filing.togglePinFolder('Espaces/Achats/Contrats');
  assert.deepEqual(log.writes.at(-1).folders.spaceUnpin, [{ file: 'achats//Contrats', path: 'Espaces/Achats/Contrats' }]);
  assert.deepEqual(pins(), []);
});

test('« Espaces » seul et un espace qu\'on ne lit pas ne s\'épinglent pas : rien n\'est écrit, la personne lit pourquoi', async () => {
  const { filing, log } = harness();
  assert.equal(await filing.togglePinFolder('Espaces'), false);
  assert.equal(await filing.togglePinFolder('Espaces/Direction'), false);
  assert.deepEqual(log.notices, Array(2).fill(t('ex.favRoot')));
  assert.deepEqual([log.writes, log.refreshes], [[], 0]);
  const blind = harness({ spaces: null });
  assert.equal(await blind.filing.togglePinFolder('Espaces/Achats'), false);
  assert.deepEqual(blind.log.notices, [t('ex.favRoot')]);
});

test('l\'épingle d\'un espace s\'affiche d\'avance ; Ctrl+Z l\'éteint, Ctrl+Y la rallume (les deux phrases disent le nom du dossier)', async () => {
  const pending = new Pending();
  const { filing, log, shown } = harness({ pending });
  await filing.togglePinFolder('Espaces/Achats');
  assert.deepEqual(shown().pinned, ['Espaces/Achats']);
  await filing.settled();
  assert.equal(await filing.undoStack.undo(), true);
  await filing.settled();
  assert.deepEqual([shown().pinned, log.writes.at(-1).folders.spaceUnpin], [[], [{ file: 'achats', path: 'Espaces/Achats' }]]);
  assert.equal(log.notices.at(-1), t('undo.unpinned', { name: 'Achats' }));
  assert.equal(await filing.undoStack.redo(), true);
  await filing.settled();
  assert.deepEqual(shown().pinned, ['Espaces/Achats']);
  assert.equal(log.notices.at(-1), t('redo.pinned', { name: 'Achats' }));
});

test('retirer l\'épingle grisée d\'un espace qu\'on ne lit plus : elle part, par son chemin ; rien à défaire (sa clé n\'est plus lue), Ctrl+Z ne remet rien', async () => {
  const { filing, log, pins } = harness({ pinned: ['Espaces/Direction', 'Archives'] });
  assert.equal(await filing.togglePinFolder('Espaces/Direction'), true);
  assert.deepEqual(log.writes.at(-1).folders.spaceUnpin, [{ file: '', path: 'Espaces/Direction' }]);
  assert.deepEqual(pins(), ['Archives']);
  assert.equal(await filing.undoStack.undo(), false, 'aucune annulation déposée');
});

test('rien ne s\'enregistre (lecture seule) : l\'épingle d\'espace ne part pas, la phrase est dite', async () => {
  const { filing, log } = harness({ block: t('mod.readonly') });
  await filing.togglePinFolder('Espaces/Achats');
  assert.deepEqual([log.notices, log.writes], [[t('mod.readonly')], []]);
});

// ---------- la ligne grisée à l'écran ----------

const ctx = (view, extra = {}) => ({ t, locale: 'fr', now: new Date('2026-12-09T10:00:00Z'), state: { view, sel: null }, ...extra });
const find = (node, test) => (typeof node === 'string' ? [] : [...(test(node) ? [node] : []), ...node.children.flatMap(child => find(child, test))]);
const lost = (path, reason = 'space') => ({ kind: 'folder', lost: reason, path, name: path.split('/').pop(), parent: path.split('/').slice(0, -1).join('/'), count: 0, weight: 0, ts: null,
  pinned: true, files: [], search: '' });

test('la ligne d\'une épingle grisée : cadenas à la place du dossier, « Indisponible », aucun poids ni date, la phrase entière au survol, son épingle (allumée) pour la retirer', () => {
  const view = folderRow(ctx('fav'), lost('Espaces/Direction'));
  assert.ok(view.className.split(' ').includes('lk'), 'grisée comme un fichier dont un geste est grisé');
  assert.equal(view.dataset.key, 'lost:Espaces/Direction');
  assert.equal(view.attrs.title, t('ex.lost.space', { name: 'Direction' }));
  assert.equal(find(view, node => node.className === 'pill')[0].textContent, t('ex.lost.pill'));
  assert.deepEqual(find(view, node => node.className === 'wt' || node.className === 'md').map(node => node.textContent), ['—', '—']);
  assert.deepEqual(find(view, node => node.className === 'hint').map(node => node.textContent), [t('ex.spaces')], 'le dossier du dessus : « Espaces », dans la langue de la personne');
  const icons = find(view, node => node.tag === 'use' || node.attrs.href).map(node => node.attrs.href || node.attrs['xlink:href']);
  assert.ok(icons.some(href => String(href).includes('lock')) && !icons.some(href => String(href).includes('folder')), String(icons));
  const [pin] = find(view, node => node.className.includes('rb pin'));
  assert.deepEqual([pin.dataset.pin, pin.attrs['aria-pressed'], pin.attrs.title], ['lost:Espaces/Direction', 'true', t('ex.unpin')]);
  const fr = folderRow(ctx('fav'), lost('Espaces/Achats/Budget', 'folder'));
  assert.equal(fr.attrs.title, t('ex.lost.folder', { name: 'Budget', space: 'Achats' }));
  const english = folderRow(ctx('fav', { t: en }), lost('Espaces/Direction'));
  assert.equal(find(english, node => node.className === 'hint')[0].textContent, 'Spaces');
});

test('le dossier d\'un espace épinglé qui existe : une ligne ordinaire, avec « Espaces » ou l\'espace à côté du nom', () => {
  const live = { ...lost('Espaces/Achats/Contrats'), lost: null, count: 3 };
  const view = folderRow(ctx('fav'), live);
  assert.equal(view.className.includes('lk'), false);
  assert.equal(view.dataset.key, 'dir:Espaces/Achats/Contrats');
  assert.deepEqual(find(view, node => node.className === 'hint').map(node => node.textContent), ['Achats']);
});

test('en vignettes : la vignette grisée porte le cadenas et « Indisponible »', () => {
  const view = tile(ctx('fav'), lost('Espaces/Direction'));
  assert.ok(view.className.includes('lk'));
  assert.equal(view.dataset.key, 'lost:Espaces/Direction');
  assert.ok(find(view, node => node.className === 'tt').some(node => node.textContent.includes(t('ex.lost.pill'))));
});

test('la barre du bas dit ce qu\'était la ligne et pourquoi elle est grisée ; « Ouvrir » est grisé', () => {
  const bar = (selected, extra = {}) => infoBar(ctx('fav', { selected, multi: null, personal: true, ...extra })).textContent.replace(/\s+/g, ' ');
  assert.equal(bar(lost('Espaces/Direction')), `Direction· Espace · indisponible${t('ex.lost.hintSpace')}`);
  assert.equal(bar(lost('Espaces/Achats/Budget', 'folder')), `Budget· Dossier d’un espace · indisponible${t('ex.lost.hintFolder', { space: 'Achats' })}`);
  const open = new OpenAs({ t, view: () => 'fav', choice: () => false, kept: () => ({ has: () => false }), shared: () => ({ openAs: () => null }), targetOf: () => null, pjReader: () => null,
    appName: () => '' });
  assert.deepEqual(open.openAs(lost('Espaces/Direction')), { label: t('ex.open'), icon: 'open', greyed: true });
});

test('les phrases d\'une ligne grisée : l\'espace n\'est plus lu, ou le dossier n\'existe plus dans l\'espace ; une ligne que la liste ne connaît plus ne dit rien', () => {
  assert.equal(lostSentence(t, lost('Espaces/Direction')), 'L’espace « Direction » n’est plus visible pour vous : il a été supprimé, ou votre accès a été retiré.');
  assert.equal(lostSentence(t, lost('Espaces/Direction/Budget')), 'L’espace « Direction » n’est plus visible pour vous : il a été supprimé, ou votre accès a été retiré.');
  assert.equal(lostSentence(t, lost('Espaces/Achats/Budget', 'folder')), 'Le dossier « Budget » n’existe plus dans l’espace « Achats ».');
  assert.equal(lostSentence(en, lost('Espaces/Direction')), 'The space “Direction” is no longer visible to you: it was deleted, or your access was removed.');
  assert.deepEqual([lostHint(t, lost('Espaces/Direction')), lostKind(t, lost('Espaces/Direction')), lostKind(t, lost('Espaces/Direction/Budget'))],
    ['Supprimé, ou votre accès a été retiré.', 'Espace', 'Dossier d’un espace']);
  assert.equal(lostSentence(t, undefined), '');
});

test('le menu d\'une ligne grisée est celui de js/explorer/explorer-menus.js : une clé « lost: » ne passe jamais par les articles d\'un dossier (ni renommer, ni déplacer, ni supprimer)', () => {
  const x = { t, opts: { notice() {}, filing: { togglePinFolder() {} } }, rows: [lost('Espaces/Direction')], view: 'fav', choice: false, act: {} };
  const items = rowItems(x, 'lost:Espaces/Direction').filter(entry => entry !== '-');
  assert.deepEqual(items.map(entry => entry.label), [t('ex.openFolder'), t('ex.unpin'), t('ex.rename'), t('share.menu')]);
  assert.equal(items.some(entry => [t('ex.move'), t('ex.deleteFolder')].includes(entry.label)), false);
});

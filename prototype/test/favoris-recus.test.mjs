// Les dossiers reçus d'un autre document en favori (lot 3 de l'étude des favoris, décidé par le porteur le 09/12 ; contrats 6.4, point 11) : une ligne du rangement de la personne
// (`App` = `gfs-dossiers-recus`, `File` = l'identifiant du dossier reçu, `Value` = { name }) se lit, s'écrit, se défait et se montre dans « Favoris », grisée quand le dossier n'est plus reçu
// (l'envoyeur l'a renommé ou retiré, tous ses fichiers sont refusés). Faux Grist en mémoire et doublures ; ce que Grist fait vraiment se mesure dans un vrai Grist
// (labo/run-favoris-recus.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { existingPinned, favoriteFolders, listItems, lostReason, pinPathOf, pinPathOfKey, rowKey } from '../js/explorer/explorer-model.js';
import { RECEIVED_PIN_APP, readReceivedPinPaths, readReceivedPins, receivedPinActions } from '../js/files/received-pins.js';
import { SPACE_PIN_APP } from '../js/files/space-pins.js';
import { RECEIVED_PREFIX, folderId, isReceivedPin, receivedName, receivedPinId, receivedPinPath } from '../js/sharing/received-folders.js';
import { PENDING, ACCEPTED, REFUSED } from '../js/sharing/received-state.js';
import { Rangement, TABLE } from '../js/files/rangement.js';
import { Filing } from '../js/explorer/filing.js';
import { Pending } from '../js/explorer/pending.js';
import { lostHint, lostKind, lostSentence } from '../js/explorer/explorer-lost.js';
import { createI18n } from '../js/i18n/i18n.js';
import { fakeGrist } from './fake-grist.mjs';

installFakeDocument();
const { folderRow, infoBar } = await import('../js/explorer/explorer-view.js');
const { rowItems } = await import('../js/explorer/explorer-menus.js');

const { t } = createI18n('fr');
const { t: en } = createI18n('en');
const ANA = 'ana@exemple.org';
const BEN = 'ben@exemple.org';
const CONTRATS = folderId('GFS_Received', 'Contrats');
const DEVIS = folderId('GFS_Received', 'Devis');

// Une arrivée d'un autre document : le dossier que l'envoyeur lui a donné, son état.
const arrival = (folder, state = ACCEPTED, extra = {}) => ({ key: `a-${folder}-${extra.n || 0}`, name: `${folder || 'sans'}.pdf`, ts: 100, weight: 10, by: 'compta@exemple.fr', folder: '',
  received: { table: 'GFS_Received', folder, state }, ...extra });
const ARRIVALS = [arrival('Contrats', ACCEPTED, { n: 1 }), arrival('Contrats', PENDING, { n: 2 }), arrival('Devis'), arrival('Refus', REFUSED), arrival('')];
const SHOWN = ARRIVALS.filter(file => file.received.state !== REFUSED);

const COLUMNS = ['User', 'App', 'File', 'Favorite', 'Folder', 'Value'];
const table = lines => {
  const data = { id: [], ...Object.fromEntries(COLUMNS.map(column => [column, []])) };
  lines.forEach((line, at) => {
    const row = { User: ANA, App: RECEIVED_PIN_APP, File: '', Favorite: true, Folder: '', Value: '', ...line };
    data.id.push(at + 1);
    for (const column of COLUMNS) data[column].push(row[column]);
  });
  return data;
};
const named = name => JSON.stringify({ name });

// ---------- l'identité ----------

test('le chemin d\'un dossier reçu dans la liste des favoris est « grp:<id> » ; le nom est ce qui suit le premier « : »', () => {
  assert.equal(RECEIVED_PREFIX, 'grp:');
  assert.equal(receivedPinPath(CONTRATS), 'grp:GFS_Received:Contrats');
  assert.equal(receivedPinId('grp:GFS_Received:Contrats'), CONTRATS);
  assert.equal(receivedName(folderId('GFS_Received', 'Plans: 2026')), 'Plans: 2026', 'un nom qui porte un « : » reste entier');
  assert.deepEqual(['grp:x', 'Archives', 'Espaces/Achats', '', undefined].map(isReceivedPin), [true, false, false, false, false]);
});

// ---------- lire ----------

test('lire : les épingles de dossiers reçus de la personne ; ni les autres personnes, ni une ligne sans identifiant, ni « Favori » faux, ni les épingles d\'espace', () => {
  const data = table([
    { File: CONTRATS, Value: named('Contrats') },
    { File: `  ${DEVIS}  `, Value: 'pas du JSON' },
    { File: CONTRATS, Favorite: false },
    { File: '' },
    { User: BEN, File: DEVIS, Value: named('Devis') },
    { App: SPACE_PIN_APP, File: 'achats' },
    { App: 'publipostage', File: CONTRATS },
  ]);
  assert.deepEqual(readReceivedPins(data, ANA), [{ row: 1, id: CONTRATS, name: 'Contrats' }, { row: 2, id: DEVIS, name: '' }]);
  assert.deepEqual(readReceivedPinPaths(data, ANA), [`grp:${CONTRATS}`, `grp:${DEVIS}`]);
  assert.deepEqual(readReceivedPins(null, ANA), []);
  assert.deepEqual(readReceivedPins(data, 'inconnu@exemple.org'), []);
});

// ---------- écrire ----------

test('épingler : une ligne naît (l\'identifiant, le nom, « Favori » vrai) ; une ligne qui existe déjà garde son numéro ; retirer efface les lignes de l\'identifiant, jamais celles d\'un autre', () => {
  const context = lines => ({ data: table(lines), tableId: TABLE, identity: ANA });
  assert.deepEqual(receivedPinActions(context([]), { pin: [{ id: CONTRATS, name: 'Contrats' }] }),
    [['AddRecord', TABLE, null, { User: ANA, App: RECEIVED_PIN_APP, File: CONTRATS, Favorite: true, Folder: '', Value: named('Contrats') }]]);
  assert.deepEqual(receivedPinActions(context([{ File: CONTRATS, Value: named('Ancien') }]), { pin: [{ id: CONTRATS, name: 'Contrats' }] }),
    [['UpdateRecord', TABLE, 1, { Favorite: true, Folder: '', Value: named('Contrats') }]]);
  const rows = [{ File: CONTRATS }, { File: CONTRATS }, { File: DEVIS }, { User: BEN, File: CONTRATS }];
  assert.deepEqual(receivedPinActions(context(rows), { unpin: [CONTRATS] }), [['RemoveRecord', TABLE, 1], ['RemoveRecord', TABLE, 2]], 'deux onglets en ont écrit deux : toutes partent');
  assert.deepEqual(receivedPinActions(context(rows), { unpin: ['inconnu'] }), []);
});

test('le lot du rangement : « grp:<id> » dans `pin` va à une ligne `gfs-dossiers-recus`, jamais à une ligne d\'état ; un dossier de « Moi » du même lot reste une ligne d\'état', async () => {
  const grist = fakeGrist({ [TABLE]: { columns: ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Address'], rows: [] } }, { email: ANA });
  const rangement = new Rangement({ port: grist.port, consent: async () => true });
  assert.equal(await rangement.setFiling([], { pin: [`grp:${CONTRATS}`, 'Archives'] }), true);
  const lines = grist.tables[TABLE].rows.map(line => [line.User, line.App, line.File, line.Favorite, line.Folder, line.Value || '']);
  assert.deepEqual(lines.find(line => line[1] === RECEIVED_PIN_APP), [ANA, RECEIVED_PIN_APP, CONTRATS, true, '', named('Contrats')]);
  assert.deepEqual(lines.filter(line => !line[1]).map(line => [line[3], line[4]]), [[true, 'Archives']], 'la ligne d\'état de « Archives », et elle seule');
  assert.equal(lines.some(line => String(line[4]).startsWith('grp:')), false, 'aucune ligne d\'état au nom d\'un dossier reçu');
  assert.equal(await rangement.setFiling([], { unpin: [`grp:${CONTRATS}`] }), true);
  assert.equal(grist.tables[TABLE].rows.some(line => line.App === RECEIVED_PIN_APP), false, 'retirée : la ligne est effacée');
  assert.equal(await new Rangement({ port: fakeGrist().port, consent: () => assert.fail('aucune question'), canWrite: () => false }).setFiling([], { pin: [], unpin: [] }), false);
});

// ---------- Favoris ----------

test('pourquoi une épingle de dossier reçu est grisée : plus aucune arrivée de ce nom (renommé, retiré, tout refusé) ; une arrivée à accepter compte', () => {
  assert.equal(lostReason([], [], `grp:${CONTRATS}`, SHOWN), null);
  assert.equal(lostReason([], [], `grp:${DEVIS}`, SHOWN), null);
  assert.equal(lostReason([], [], `grp:${folderId('GFS_Received', 'Refus')}`, SHOWN), 'received', 'tous ses fichiers sont refusés : il n\'est plus montré');
  assert.equal(lostReason([], [], `grp:${folderId('GFS_Received', 'Renomme')}`, SHOWN), 'received');
  assert.equal(lostReason([], [], `grp:${folderId('GFS_Received_2', 'Contrats')}`, SHOWN), 'received', 'une autre table d\'arrivée est un autre dossier');
});

test('Favoris : un dossier reçu épinglé est une ligne de « Partagés avec moi » ; celui qui n\'est plus reçu est grisé (avec son nom d\'avant), sans compte ni poids', () => {
  const pinned = [`grp:${CONTRATS}`, `grp:${folderId('GFS_Received', 'Renomme')}`, 'Archives'];
  assert.deepEqual(existingPinned([], pinned, ['Archives'], false, SHOWN), [`grp:${CONTRATS}`, 'Archives'], 'sans « withLost » : seulement ce qui existe');
  assert.deepEqual(existingPinned([], pinned, ['Archives'], true, SHOWN), pinned);
  const rows = favoriteFolders([], pinned, ['Archives'], true, SHOWN);
  const [live, gone] = rows;
  assert.deepEqual([live.path, live.name, live.shared, live.pinned, live.lost, live.count, live.pending, live.weight, live.parent], [CONTRATS, 'Contrats', true, true, null, 2, 1, 20, '']);
  assert.deepEqual([gone.path, gone.name, gone.shared, gone.pinned, gone.lost, gone.count, gone.weight, gone.ts], [folderId('GFS_Received', 'Renomme'), 'Renomme', true, true, 'received', 0, 0, null]);
  assert.equal(rowKey(live), `grp:${CONTRATS}`);
  assert.equal(rowKey(gone), `lost:${gone.path}`, 'sa clé n\'est pas celle d\'un dossier reçu qui s\'ouvre');
  assert.deepEqual(rows.map(row => pinPathOf(row)), [`grp:${CONTRATS}`, `grp:${gone.path}`, 'Archives']);
});

test('les chemins d\'épingle d\'après la clé d\'une ligne : un dossier reçu (même grisé) rend « grp:<id> », un dossier et un espace (même grisé) leur chemin', () => {
  assert.equal(pinPathOfKey(`grp:${CONTRATS}`), `grp:${CONTRATS}`);
  assert.equal(pinPathOfKey(`lost:${CONTRATS}`), `grp:${CONTRATS}`);
  assert.equal(pinPathOfKey('lost:Espaces/Direction'), 'Espaces/Direction');
  assert.equal(pinPathOfKey('dir:Archives/2026'), 'Archives/2026');
  assert.equal(pinPathOfKey('dir:Espaces/Achats/Contrats'), 'Espaces/Achats/Contrats');
});

test('Favoris et « Partagés avec moi » : la liste mêle les dossiers reçus aux autres, et leur épingle s\'allume dans « Partagés avec moi »', () => {
  const state = (extra = {}) => ({ view: 'fav', path: '', q: '', type: 'all', sort: { key: 'name', dir: 1 }, group: null, open: new Set(), ...extra });
  const options = { locale: 'fr', typeLabel: () => '', spare: ['Archives'], pinned: [`grp:${CONTRATS}`, 'Archives', `grp:${folderId('GFS_Received', 'Renomme')}`], lost: true, arrivals: SHOWN };
  const fav = listItems([], state(), options).rows;
  assert.deepEqual(fav.map(row => (row.kind === 'folder' ? [rowKey(row), row.name] : null)).filter(Boolean), [[`grp:${CONTRATS}`, 'Contrats'], ['dir:Archives', 'Archives'],
    [`lost:${folderId('GFS_Received', 'Renomme')}`, 'Renomme']].sort((a, b) => a[1].localeCompare(b[1], 'fr')));
  const shared = listItems(SHOWN, state({ view: 'shared' }), { ...options, arrivals: [] }).rows;
  const groups = shared.filter(row => row.kind === 'folder');
  assert.deepEqual(groups.map(row => [row.name, row.pinned]), [['Contrats', true], ['Devis', false]], 'l\'épingle de « Contrats » est allumée, celle de « Devis » éteinte');
  const noLost = listItems([], state(), { ...options, lost: false, arrivals: [] }).rows;
  assert.deepEqual(noLost.filter(row => row.kind === 'folder').map(row => row.name), ['Archives'], 'sans arrivées (choix d\'un fichier) : aucune ligne de dossier reçu');
});

// ---------- le geste (Filing) ----------

function harness({ pinned = [], pending = null } = {}) {
  const log = { writes: [], notices: [] };
  let pins = [...pinned];
  const rangement = { ...(pending ? { known: true } : {}), setFiling: async (entries, folders = {}) => {
    log.writes.push({ entries, folders });
    pins = [...new Set([...pins, ...(folders.pin || [])])].filter(path => !(folders.unpin || []).includes(path));
  } };
  const shown = () => (pending ? pending.apply({ files: [], folders: [], pinned: pins }) : { files: [], folders: [], pinned: pins });
  const filing = new Filing({ port: { doc: {} }, rangement, t, locale: () => 'fr', files: () => [], folders: () => [], pinnedFolders: () => shown().pinned, pending, here: () => '',
    specOf: () => null, appName: () => 'Publipostage+', writeBlock: () => null, notice: text => log.notices.push(text), refresh: async () => {},
    windows: { name: async () => null, folder: async () => null }, spaces: null });
  return { filing, log, pins: () => pins, shown };
}

test('épingler un dossier reçu : le lot porte « grp:<id> » dans `pin` (sans espaces, sans propriétaire à interroger) ; un second geste le retire', async () => {
  const { filing, log, pins } = harness();
  assert.equal(await filing.togglePinFolder(`grp:${CONTRATS}`), true);
  assert.deepEqual([log.writes[0].folders.pin, log.writes[0].folders.unpin || []], [[`grp:${CONTRATS}`], []]);
  assert.deepEqual(pins(), [`grp:${CONTRATS}`]);
  assert.equal(await filing.togglePinFolder(`grp:${CONTRATS}`), true);
  assert.deepEqual(log.writes.at(-1).folders.unpin, [`grp:${CONTRATS}`]);
  assert.deepEqual(pins(), []);
});

test('l\'épingle d\'un dossier reçu s\'affiche d\'avance ; Ctrl+Z l\'éteint, Ctrl+Y la rallume, et les phrases disent le nom du dossier (pas son identifiant)', async () => {
  const pending = new Pending();
  const { filing, log, shown } = harness({ pending });
  await filing.togglePinFolder(`grp:${CONTRATS}`);
  assert.deepEqual(shown().pinned, [`grp:${CONTRATS}`]);
  await filing.settled();
  assert.equal(await filing.undoStack.undo(), true);
  await filing.settled();
  assert.deepEqual(shown().pinned, []);
  assert.equal(log.notices.at(-1), t('undo.unpinned', { name: 'Contrats' }));
  assert.equal(await filing.undoStack.redo(), true);
  await filing.settled();
  assert.deepEqual(shown().pinned, [`grp:${CONTRATS}`]);
  assert.equal(log.notices.at(-1), t('redo.pinned', { name: 'Contrats' }));
});

test('retirer l\'épingle grisée d\'un dossier reçu : sa ligne part, et Ctrl+Z la remet (l\'identifiant est connu, même quand il n\'est plus reçu)', async () => {
  const gone = `grp:${folderId('GFS_Received', 'Renomme')}`;
  const { filing, log, pins } = harness({ pinned: [gone, 'Archives'] });
  assert.equal(await filing.togglePinFolder(gone), true);
  assert.deepEqual([log.writes.at(-1).folders.unpin, pins()], [[gone], ['Archives']]);
  assert.equal(await filing.undoStack.undo(), true, 'une annulation est déposée');
  assert.deepEqual(log.writes.at(-1).folders.pin, [gone]);
});

// ---------- à l'écran ----------

const ctx = (view, extra = {}) => ({ t, locale: 'fr', now: new Date('2026-12-09T10:00:00Z'), state: { view, sel: null }, ...extra });
const find = (node, test) => (typeof node === 'string' ? [] : [...(test(node) ? [node] : []), ...node.children.flatMap(child => find(child, test))]);
const lostRow = () => favoriteFolders([], [`grp:${folderId('GFS_Received', 'Renomme')}`], [], true, SHOWN)[0];
const liveRow = () => favoriteFolders([], [`grp:${CONTRATS}`], [], true, SHOWN)[0];

test('la ligne d\'un dossier reçu : son épingle est là (allumée si épinglé), « Partagés avec moi » à côté du nom dans « Favoris », « À accepter » tant que des fichiers attendent', () => {
  const view = folderRow(ctx('fav'), liveRow());
  assert.equal(view.dataset.key, `grp:${CONTRATS}`);
  const [pin] = find(view, node => node.className.includes('rb pin'));
  assert.deepEqual([pin.dataset.pin, pin.attrs['aria-pressed']], [`grp:${CONTRATS}`, 'true']);
  assert.deepEqual(find(view, node => node.className === 'hint').map(node => node.textContent), [t('rx.view')]);
  assert.equal(find(view, node => node.className === 'pill')[0].textContent, t('rx.folder.pending', { n: 1 }));
  const inShared = folderRow(ctx('shared'), { ...liveRow(), pinned: false });
  assert.equal(find(inShared, node => node.className.includes('rb pin'))[0].attrs['aria-pressed'], 'false', 'dans « Partagés avec moi » aussi, éteinte');
  assert.deepEqual(find(inShared, node => node.className === 'hint'), [], 'le mot n\'est dit que dans « Favoris »');
});

test('la ligne grisée d\'un dossier reçu : cadenas, « Indisponible », la phrase entière, la clé « lost: » ; la barre du bas dit ce qu\'il était', () => {
  const row = lostRow();
  const view = folderRow(ctx('fav'), row);
  assert.deepEqual([view.dataset.key, view.attrs.title], [`lost:${row.path}`, t('ex.lost.received', { name: 'Renomme' })]);
  assert.ok(view.className.split(' ').includes('lk'));
  assert.equal(find(view, node => node.className === 'pill')[0].textContent, t('ex.lost.pill'));
  assert.equal(find(view, node => node.className.includes('rb pin'))[0].dataset.pin, `lost:${row.path}`);
  const bar = infoBar(ctx('fav', { selected: row, multi: null, personal: true })).textContent.replace(/\s+/g, ' ');
  assert.equal(bar, `Renomme· Dossier reçu · indisponible${t('ex.lost.hintReceived')}`);
});

test('les phrases d\'un dossier reçu qui n\'est plus reçu, en français et en anglais', () => {
  const row = lostRow();
  assert.equal(lostSentence(t, row), 'Le dossier « Renomme » n’est plus reçu : l’envoyeur l’a renommé ou retiré, ou tous ses fichiers sont refusés.');
  assert.equal(lostSentence(en, row), 'The folder “Renomme” is no longer received: the sender renamed or removed it, or all its files are refused.');
  assert.deepEqual([lostHint(t, row), lostKind(t, row), lostHint(en, row), lostKind(en, row)], ['N’est plus reçu : renommé ou retiré par l’envoyeur, ou refusé.', 'Dossier reçu',
    'No longer received: renamed or removed by the sender, or refused.', 'Received folder']);
});

test('les menus : un dossier reçu propose « Épingler en favori » (ou « Retirer… ») après « Ouvrir le dossier » ; le grisé garde « Retirer des favoris » seul actif', () => {
  const calls = [];
  const opts = { notice: text => calls.push(['notice', text]), filing: { togglePinFolder: path => calls.push(['pin', path]) } };
  const live = { ...liveRow(), pinned: false };
  const x = { t, opts, rows: [live], view: 'shared', choice: false, act: { activate() {} }, shared: { askFolder() {} } };
  const items = rowItems(x, `grp:${CONTRATS}`).filter(entry => entry !== '-');
  assert.deepEqual(items.map(entry => entry.label), [t('ex.openFolder'), t('ex.pin'), t('rx.folder.answer')]);
  items[1].run();
  assert.deepEqual(calls.at(-1), ['pin', `grp:${CONTRATS}`]);
  const row = lostRow();
  const lostItems = rowItems({ ...x, rows: [row] }, `lost:${row.path}`).filter(entry => entry !== '-');
  assert.deepEqual(lostItems.map(entry => [entry.label, Boolean(entry.greyed)]), [[t('ex.openFolder'), true], [t('ex.unpin'), false], [t('ex.rename'), true], [t('share.menu'), true]]);
  lostItems[1].run();
  assert.deepEqual(calls.at(-1), ['pin', `grp:${row.path}`], 'le retrait passe par « grp:<id> », pas par l\'identifiant nu');
  lostItems[0].run();
  assert.deepEqual(calls.at(-1), ['notice', t('ex.lost.received', { name: 'Renomme' })]);
});

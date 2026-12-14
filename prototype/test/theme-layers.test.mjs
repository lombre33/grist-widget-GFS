// Le thème par défaut de l'administrateur (décision du porteur, 14/12 : « défaut de l'admin, modifiable ; le choix de chacun est rangé dans Grist, pas dans le navigateur ;
// la même règle pour toutes les apps ») : les couches (le choix de la personne, puis le thème du document, puis l'origine), ce que la fenêtre peut faire (reprendre
// celui du document, le poser quand on est propriétaire), la lecture et l'écriture de la ligne réservée, le démarrage. Les vrais Grist et la fenêtre : labo/run-theme-document.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ThemeSetting } from '../js/theme/theme.js';
import { ThemeLayers, THEME_SPACE, NO_COLOR, DOCUMENT_ROW, readDocumentTheme, documentValue } from '../js/theme/theme-layers.js';
import { ThemeSync, DOCUMENT_FILE } from '../js/theme/theme-sync.js';
import { Rangement, TABLE } from '../js/files/rangement.js';
import { fakeGrist } from './fake-grist.mjs';

const themed = (document = null, own = {}) => {
  const layers = new ThemeLayers();
  if (document) layers.setDocument(document);
  layers.connect({ read: () => ({ ...own }), write: (key, value) => { if (value === null) delete own[key]; else own[key] = value; return true; } });
  return { layers, own, setting: new ThemeSetting({ ...layers.stores(), layers }) };
};

test('le thème du document se lit de sa ligne : une ambiance qui existe, une couleur `#rrggbb` facultative, sinon rien', () => {
  assert.deepEqual(readDocumentTheme({ ambiance: 'pop' }), { ambiance: 'pop', color: null });
  assert.deepEqual(readDocumentTheme({ ambiance: 'brut', couleur: '#D6336C' }), { ambiance: 'brut', color: '#d6336c' });
  assert.deepEqual(readDocumentTheme({ ambiance: 'papier', couleur: 'rose' }), { ambiance: 'papier', color: null }, 'une couleur illisible : celle de l\'ambiance');
  for (const bad of [null, undefined, 'pop', [], {}, { ambiance: 'enseigne' }, { ambiance: 'POP' }, { couleur: '#d6336c' }]) assert.equal(readDocumentTheme(bad), null, JSON.stringify(bad));
  assert.deepEqual(documentValue({ ambiance: 'pop', color: null }), { ambiance: 'pop' });
  assert.deepEqual(documentValue({ ambiance: 'pop', color: '#d6336c' }), { ambiance: 'pop', couleur: '#d6336c' });
  assert.deepEqual(DOCUMENT_ROW, { User: '@document', App: 'gfs', File: 'theme' });
});

test('précédence : le choix de la personne, puis le thème du document, puis l\'origine', () => {
  const none = themed();
  assert.equal(none.setting.ambiance, 'defaut');
  assert.equal(none.setting.isOrigin, true);
  const doc = themed({ ambiance: 'pop', color: '#0f766e' });
  assert.deepEqual([doc.setting.ambiance, doc.setting.color], ['pop', '#0f766e'], 'sans choix : le thème du document');
  assert.equal(doc.setting.followsDocument, true);
  assert.equal(doc.setting.matchesDocument, true);
  const own = themed({ ambiance: 'pop', color: '#0f766e' }, { theme: 'brut' });
  assert.equal(own.setting.ambiance, 'brut', 'l\'ambiance choisie prime');
  assert.equal(own.setting.color, '#0f766e', 'la couleur, non choisie, vient du document');
  assert.equal(own.setting.followsDocument, false);
  const explicit = themed({ ambiance: 'pop', color: '#0f766e' }, { theme: 'defaut', couleur: NO_COLOR });
  assert.deepEqual([explicit.setting.ambiance, explicit.setting.color], ['defaut', null], 'l\'origine choisie à dessein prime sur le document');
  const odd = themed({ ambiance: 'pop' }, { theme: 'enseigne', couleur: 'rose' });
  assert.deepEqual([odd.setting.ambiance, odd.setting.color], ['defaut', null], 'un choix illisible vaut l\'origine, jamais une erreur');
});

test('l\'accessibilité renforcée est un besoin : elle reste à la personne, jamais dans le thème du document ni touchée par lui', () => {
  const { setting, own, layers } = themed({ ambiance: 'pop' });
  assert.equal(setting.access, false);
  setting.chooseAccess(true);
  assert.equal(own.acces, 'renforcee');
  layers.setDocument({ ambiance: 'brut', color: null });
  assert.equal(setting.access, true, 'un autre thème du document ne l\'éteint pas');
  setting.useDocument();
  assert.equal(own.acces, 'renforcee', 'reprendre le thème du document non plus');
  setting.chooseAccess(false);
  assert.equal('acces' in own, false, 'éteinte : la clé s\'en va');
});

test('un choix s\'écrit en toutes lettres : l\'origine et « la couleur de l\'ambiance » aussi, pour qu\'ils tiennent contre le thème du document', () => {
  const { setting, own } = themed({ ambiance: 'pop', color: '#0f766e' });
  setting.choose('defaut');
  setting.chooseColor(null);
  assert.deepEqual(own, { theme: 'defaut', couleur: NO_COLOR });
  assert.deepEqual([setting.ambiance, setting.color, setting.isOrigin], ['defaut', null, true]);
  setting.chooseColor('#d6336c');
  assert.equal(own.couleur, '#d6336c');
  setting.reset();
  assert.deepEqual(own, { theme: 'defaut', couleur: NO_COLOR }, 'revenir à l\'origine s\'écrit aussi : c\'est un choix');
});

test('reprendre le thème du document efface l\'ambiance et la couleur de la personne, en un seul avertissement', () => {
  const { setting, own } = themed({ ambiance: 'pop', color: '#0f766e' }, { theme: 'brut', couleur: '#d6336c', acces: 'renforcee' });
  const heard = [];
  setting.onChange(event => heard.push(event));
  assert.equal(setting.followsDocument, false);
  assert.equal(setting.useDocument(), true);
  assert.deepEqual(own, { acces: 'renforcee' });
  assert.deepEqual(heard, [{ ambiance: 'pop', color: '#0f766e', access: true }]);
  assert.equal(setting.followsDocument, true);
  setting.useDocument();
  assert.equal(heard.length, 1, 'déjà celui du document : rien à dire');
});

test('le thème du document change sous la page : les écrans le savent, la page seulement quand ce qu\'elle montre change', () => {
  const { setting, layers } = themed(null, { theme: 'brut' });
  const page = [];
  const screens = [];
  setting.onChange(event => page.push(event));
  setting.onLayers(() => screens.push(1));
  layers.setDocument({ ambiance: 'pop', color: null });
  assert.equal(setting.documentTheme.ambiance, 'pop');
  assert.equal(page.length, 0, 'la personne a son choix : la page ne bouge pas');
  assert.equal(screens.length, 1, 'la fenêtre se redessine');
  layers.setDocument({ ambiance: 'pop', color: null });
  assert.equal(screens.length, 1, 'le même thème : rien');
  setting.useDocument();
  assert.equal(page.length, 1);
  layers.setDocument(null);
  assert.deepEqual([setting.ambiance, setting.documentTheme, page.length], ['defaut', null, 2], 'le thème retiré : retour à l\'origine');
});

test('avant le branchement sur le document, les choix restent en mémoire ; au branchement ils passent dans l\'espace de la personne', () => {
  const layers = new ThemeLayers();
  const setting = new ThemeSetting({ ...layers.stores(), layers });
  assert.equal(setting.choose('papier'), true);
  assert.equal(setting.ambiance, 'papier');
  const written = [];
  layers.connect({ read: () => ({ theme: 'papier' }), write: (key, value) => { written.push([key, value]); return true; } });
  assert.deepEqual(written, [['theme', 'papier']]);
  assert.equal(setting.ambiance, 'papier');
});

test('un document qui refuse l\'écriture : `choose` le dit tout de suite, le choix vaut pour la page', () => {
  const layers = new ThemeLayers();
  layers.connect({ read: () => ({}), write: () => false });
  const setting = new ThemeSetting({ ...layers.stores(), layers });
  assert.equal(setting.choose('pop'), false);
  assert.equal(setting.ambiance, 'pop');
});

// --- la lecture et l'écriture de la ligne réservée ---

const full = ['id', 'User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Value', 'Address'];
const row = (id, extra) => ({ id, User: '', App: '', File: '', Favorite: false, Folder: '', Collapsed: false, Value: '', Address: '', ...extra });
const accept = () => async () => true;
const noProbe = { canWrite: () => false };
const themeRow = (id, value) => row(id, { ...DOCUMENT_ROW, Value: typeof value === 'string' ? value : JSON.stringify(value) });

test('Rangement.readReserved : la valeur de la ligne `@document`/`gfs`/`theme`, null sans table, sans ligne ou si elle est illisible ; rien ne s\'écrit', async () => {
  const none = fakeGrist();
  assert.equal(await new Rangement({ port: none.port, consent: () => assert.fail('aucune question'), ...noProbe }).readReserved('theme'), null);
  const there = fakeGrist({ [TABLE]: { columns: full, rows: [row(1, { User: '@document', App: 'gfs', File: 'apps', Value: '{"a":1}' }), themeRow(2, { ambiance: 'pop' })] } });
  const store = new Rangement({ port: there.port, consent: () => assert.fail('aucune question'), ...noProbe });
  assert.deepEqual(await store.readReserved('theme'), { ambiance: 'pop' });
  assert.equal(await store.readReserved('autre'), null);
  const broken = fakeGrist({ [TABLE]: { columns: full, rows: [themeRow(2, '{pas du json')] } });
  assert.equal(await new Rangement({ port: broken.port, consent: () => assert.fail('aucune question'), ...noProbe }).readReserved('theme'), null);
  assert.deepEqual([there.actions, broken.actions], [[], []], 'lire n\'écrit rien');
});

test('Rangement.writeReserved : crée la ligne, la met à jour, la retire ; la table se crée avec l\'accord', async () => {
  const fresh = fakeGrist({ [TABLE]: { columns: full, rows: [] } });
  const store = new Rangement({ port: fresh.port, consent: accept(), ...noProbe });
  assert.equal(await store.writeReserved('theme', { ambiance: 'pop' }), true);
  const added = fresh.tables[TABLE].rows.find(line => line.File === 'theme');
  assert.deepEqual([added.User, added.App, added.Value], ['@document', 'gfs', '{"ambiance":"pop"}']);
  assert.equal(await store.writeReserved('theme', { ambiance: 'brut', couleur: '#d6336c' }), true);
  assert.equal(fresh.tables[TABLE].rows.filter(line => line.File === 'theme').length, 1, 'une seule ligne');
  assert.equal(fresh.tables[TABLE].rows.find(line => line.File === 'theme').Value, '{"ambiance":"brut","couleur":"#d6336c"}');
  assert.equal(await store.writeReserved('theme', null), true);
  assert.equal(fresh.tables[TABLE].rows.some(line => line.File === 'theme'), false);
  assert.equal(await store.writeReserved('theme', null), false, 'rien à retirer : rien ne part');
  const missing = fakeGrist();
  assert.equal(await new Rangement({ port: missing.port, consent: accept(), ...noProbe }).writeReserved('theme', { ambiance: 'pop' }), true, 'sans table : l\'accord, puis elle se crée');
  assert.ok(missing.tables[TABLE].rows.some(line => line.File === 'theme'));
  const declined = fakeGrist();
  await assert.rejects(new Rangement({ port: declined.port, consent: async () => false, ...noProbe }).writeReserved('theme', { ambiance: 'pop' }));
  assert.deepEqual(declined.actions, [], 'refusé : rien ne s\'écrit');
});

// --- le démarrage et les gestes du propriétaire ---

function syncOf({ canRead = true, canWrite = true, owner = true, rows = [], persist = async () => true } = {}) {
  const { port, tables, actions } = fakeGrist({ [TABLE]: { columns: full, rows } });
  const rangement = new Rangement({ port, consent: accept(), ...noProbe });
  const storage = new Map();
  const space = { read: () => Object.fromEntries(storage), write: (_id, key, value) => { if (value === null) storage.delete(key); else storage.set(key, value); } };
  const persisted = [];
  const loads = [];
  const sync = { load: async () => { loads.push(1); storage.set('theme', 'papier'); }, persist: async (app, key) => { persisted.push([app, key]); return persist(); } };
  const layers = new ThemeLayers();
  const setting = new ThemeSetting({ ...layers.stores(), layers });
  const warned = [];
  const sink = new ThemeSync({ layers, rangement, storage: { read: id => (id === THEME_SPACE ? space.read() : {}), write: space.write }, sync: () => sync,
    canRead: () => canRead, canWrite: () => canWrite, isOwner: async () => owner, warn: (...args) => warned.push(args), timeout: 50 });
  return { sink, layers, setting, tables, actions, persisted, loads, warned, storage };
}

test('démarrage : le thème du document et le choix de la personne sont lus avant que la page se montre ; la personne garde son choix', async () => {
  const run = syncOf({ rows: [themeRow(1, { ambiance: 'pop', couleur: '#0f766e' })] });
  await run.sink.start();
  assert.equal(run.loads.length, 1);
  assert.deepEqual(run.setting.documentTheme, { ambiance: 'pop', color: '#0f766e' });
  assert.equal(run.setting.ambiance, 'papier', 'le choix de la personne (rangé dans le document) prime');
  assert.equal(run.setting.color, '#0f766e', 'la couleur, non choisie, est celle du document');
  assert.deepEqual(run.actions, [], 'lire n\'écrit rien');
});

test('démarrage sans accès complet (un widget qui vient d\'être ajouté) : rien n\'est lu, aucun avertissement, la page garde l\'aspect d\'origine', async () => {
  const run = syncOf({ canRead: false, rows: [themeRow(1, { ambiance: 'pop' })] });
  await run.sink.start();
  assert.deepEqual(run.warned, [], 'Grist refuserait la lecture (accès « none ») : GFS ne la tente pas');
  assert.equal(run.loads.length, 0);
  assert.equal(run.setting.documentTheme, null);
  assert.equal(run.setting.ambiance, 'defaut');
});

test('démarrage sans droit d\'écrire : le thème du document seul ; la personne n\'a pas de ligne, son choix vaut pour la page', async () => {
  const run = syncOf({ canWrite: false, rows: [themeRow(1, { ambiance: 'pop' })] });
  await run.sink.start();
  assert.equal(run.loads.length, 0, 'aucune lecture des choix : la personne ne se reconnaît que par une écriture');
  assert.equal(run.setting.ambiance, 'pop');
  assert.equal(run.setting.choose('brut'), false, 'le choix vaut pour la page seulement, et la fenêtre le dit');
  assert.equal(run.setting.ambiance, 'brut');
  assert.deepEqual(run.persisted, []);
});

test('un choix de la personne part dans son espace du document, une clé à la fois ; un refus plus tard est dit', async () => {
  const run = syncOf();
  await run.sink.start();
  const unsaved = [];
  run.setting.onUnsaved(() => unsaved.push(1));
  assert.equal(run.setting.choose('brut'), true);
  assert.equal(run.setting.chooseColor('#d6336c'), true);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(run.persisted, [[THEME_SPACE, 'theme'], [THEME_SPACE, 'couleur']]);
  assert.equal(unsaved.length, 0);
  const refused = syncOf({ persist: async () => false });
  await refused.sink.start();
  const told = [];
  refused.setting.onUnsaved(() => told.push(1));
  refused.setting.choose('pop');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(told.length, 1, 'le document ne l\'a pas gardé : la fenêtre passe à « cette page seulement »');
});

test('le propriétaire pose le thème du document : la ligne est écrite, il le suit ensuite ; un autre propriétaire en change, il le reçoit', async () => {
  const run = syncOf();
  await run.sink.start();
  run.setting.choose('brut');
  run.setting.chooseColor('#d6336c');
  assert.equal(await run.sink.isOwner(), true);
  assert.equal(await run.sink.setDocument({ ambiance: run.setting.ambiance, color: run.setting.color }), true);
  const line = run.tables[TABLE].rows.find(entry => entry.File === DOCUMENT_FILE);
  assert.equal(line.Value, '{"ambiance":"brut","couleur":"#d6336c"}');
  assert.deepEqual(run.setting.documentTheme, { ambiance: 'brut', color: '#d6336c' });
  assert.equal(run.setting.followsDocument, true, 'son choix personnel s\'est effacé : il suit le document');
  assert.equal(run.storage.has('theme'), false);
  assert.equal(await run.sink.setDocument(null), true);
  assert.equal(run.setting.documentTheme, null);
  assert.equal(run.tables[TABLE].rows.some(entry => entry.File === DOCUMENT_FILE), false);
});

test('une personne qui n\'est pas propriétaire, ou un document en lecture seule : rien ne s\'écrit pour le document', async () => {
  const editor = syncOf({ owner: false });
  await editor.sink.start();
  assert.equal(await editor.sink.isOwner(), false);
  assert.equal(await editor.sink.setDocument({ ambiance: 'pop', color: null }), false);
  const readonly = syncOf({ canWrite: false });
  await readonly.sink.start();
  assert.equal(await readonly.sink.setDocument({ ambiance: 'pop', color: null }), false);
  assert.deepEqual([editor.actions, readonly.actions], [[], []]);
  assert.equal(editor.setting.documentTheme, null);
});

test('le démarrage ne retient jamais GFS : une lecture qui échoue ou qui traîne laisse la page à ce qu\'elle a, avec un avertissement', async () => {
  const run = syncOf();
  run.sink = new ThemeSync({ layers: run.layers, rangement: { readReserved: async () => { throw new Error('Grist refuse'); } }, storage: { read: () => ({}), write() {} },
    sync: () => ({ load: () => new Promise(() => {}) }), canWrite: () => true, warn: (...args) => run.warned.push(args), timeout: 30 });
  const before = Date.now();
  await run.sink.start();
  assert.ok(Date.now() - before < 1000, 'au plus le délai');
  assert.equal(run.setting.isOrigin, true);
  assert.equal(run.warned.length, 1);
});

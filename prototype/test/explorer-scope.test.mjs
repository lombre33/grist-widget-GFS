// « Ce dossier, ou partout » (js/explorer/explorer-scope.js, explorer-model.js `searchesHere`, demande du porteur du 08/12) : le bouton « Partout », le fil d'Ariane d'une
// recherche, la phrase d'une liste vide, et la lecture de toutes les tables des pièces jointes. La règle de la liste est dans explorer-model.test.mjs ; la vue à la vraie
// souris se mesure dans un vrai Grist (labo/run-recherche-dossier.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { paintScope, widen, folderName, ScopeControl } = await import('../js/explorer/explorer-scope.js');
const { crumbs, buildShell } = await import('../js/explorer/explorer-view.js');
const { emptyFacts, emptyAction } = await import('../js/explorer/explorer-empty.js');
const { listItems, placeKey } = await import('../js/explorer/explorer-model.js');
const { PjFolder, readEntries } = await import('../js/explorer/pj-folder.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const { t: en } = createI18n('en');
const state = (extra = {}) => ({ view: 'folder', path: '', q: '', type: 'all', sort: { key: 'name', dir: 1 }, wide: null, ...extra });
const ctxOf = (extra = {}, tr = t) => { const s = state(extra); return { t: tr, state: s, filtering: s.q.length > 0 || s.type !== 'all' }; };
const text = nodes => nodes.map(node => node.textContent).join('|');
const button = () => buildShell({ t }).refs.scope;

test('le bouton « Partout » : caché sans recherche et à la racine, montré dans un dossier pendant une recherche, enfoncé quand la recherche est partout', () => {
  const scope = button();
  assert.notEqual(scope.getAttribute('hidden'), null, 'caché au départ');
  paintScope(scope, ctxOf({ path: 'Formation' }));
  assert.equal(scope.hidden, true, 'pas de recherche');
  paintScope(scope, ctxOf({ path: '', q: 'a' }));
  assert.equal(scope.hidden, true, 'à la racine, tout est déjà cherché');
  paintScope(scope, ctxOf({ view: 'recent', path: 'Formation', q: 'a' }));
  assert.equal(scope.hidden, true, 'Récents est déjà une liste à plat');
  paintScope(scope, ctxOf({ path: 'Formation/Sessions', q: 'a' }));
  assert.equal(scope.hidden, false);
  assert.equal(scope.textContent, 'Partout');
  assert.equal(scope.getAttribute('aria-pressed'), 'false');
  assert.equal(scope.title, 'Chercher aussi hors de « Sessions »', 'le titre dit le dossier cherché');
  const here = state({ path: 'Formation/Sessions', q: 'a' });
  widen(here, true);
  assert.equal(here.wide, placeKey(here));
  paintScope(scope, { t, state: here, filtering: true });
  assert.equal(scope.getAttribute('aria-pressed'), 'true');
  assert.equal(scope.title, 'Chercher seulement dans ce dossier');
  widen(here, false);
  assert.equal(here.wide, null);
  paintScope(scope, ctxOf({ path: 'Formation', type: 'pdf' }, en));
  assert.equal(scope.textContent, 'Everywhere', 'le filtre de type aussi, et en anglais');
});

test('le fil d\'Ariane d\'une recherche : le dossier cherché puis « Résultats » ; partout, « Moi › Résultats » ; sans recherche, comme avant', () => {
  assert.equal(text(crumbs(ctxOf({ path: 'Formation/Sessions' }))), 'Moi||Formation||Sessions', 'sans recherche : le dossier est la page où l\'on est');
  const searching = ctxOf({ path: 'Formation/Sessions', q: 'a' });
  assert.equal(text(crumbs(searching)), 'Moi||Formation||Sessions||Résultats');
  assert.equal(crumbs(searching).filter(node => node.dataset && node.dataset.path !== undefined).length, 3, 'chaque étage ramène à son dossier, « Sessions » aussi');
  assert.equal(text(crumbs(ctxOf({ path: 'Formation/Sessions', q: 'a', wide: 'folder|Formation/Sessions' }))), 'Moi||Résultats');
  assert.equal(text(crumbs(ctxOf({ path: '', q: 'a' }))), 'Moi||Résultats', 'à la racine : comme avant');
  assert.equal(text(crumbs(ctxOf({ path: 'Formation', q: 'a' }, en))), 'Me||Formation||Results');
});

test('une recherche sans résultat dans un dossier : le titre dit le dossier et un bouton cherche partout (jamais une impasse) ; partout, le bouton efface la recherche', () => {
  const none = ctxOf({ path: 'Formation/Sessions', q: 'zzz' });
  assert.deepEqual(emptyFacts(none), { glyph: 'search', title: 'Aucun fichier de « Sessions » ne correspond', action: 'everywhere' });
  let clicks = 0;
  const all = emptyAction(none.t, 'everywhere', { everywhere: () => { clicks += 1; } });
  assert.equal(all.textContent, 'Chercher partout');
  all.listeners.click[0]();
  assert.equal(clicks, 1);
  const wide = emptyFacts(ctxOf({ path: 'Formation/Sessions', q: 'zzz', wide: 'folder|Formation/Sessions' }));
  assert.deepEqual([wide.title, wide.action], ['Aucun fichier ne correspond', 'clear'], 'déjà partout : le bouton efface la recherche');
  assert.equal(emptyFacts(ctxOf({ path: '', q: 'zzz' })).action, 'clear');
  assert.equal(emptyFacts(ctxOf({ path: 'Formation', q: 'zzz' }, en)).title, 'No file in “Formation” matches');
  assert.deepEqual(emptyFacts({ ...none, pjf: { sweeping: true } }), { glyph: 'clock', title: 'Lecture des pièces jointes de toutes les tables…' },
    'les pièces jointes se lisent encore : la liste n\'est pas complète, aucun bouton');
  assert.equal(folderName(t, ''), '');
});

test('« Effacer la recherche » : les mots, le type et « Partout » repartent de rien, tout se redessine une fois', () => {
  const state = { view: 'folder', path: 'Formation', q: 'zzz', type: 'pdf', wide: 'folder|Formation', sel: 'a' };
  let drawn = 0;
  new ScopeControl({ state: () => state, reset: () => { drawn += 1; } }).clear();
  assert.deepEqual([state, drawn], [{ view: 'folder', path: 'Formation', q: '', type: 'all', wide: null, sel: null }, 1]);
});

// ---------- les pièces jointes ----------

const SCHEMA = { Contacts: { columns: [{ id: 'Nom', genre: 'text' }, { id: 'Docs', genre: 'file' }] }, Factures: { columns: [{ id: 'Scan', genre: 'file' }] },
  Devis: { columns: [{ id: 'Fichier', genre: 'file' }] } };
const TABLES = { Contacts: { id: [1], Nom: ['Dupont'], Docs: [['L', 11]] }, Factures: { id: [1], Scan: [['L', 12]] }, Devis: { id: [1], Fichier: [['L', 13]] } };
const META = { id: [11, 12, 13], fileName: ['contrat.pdf', 'facture.pdf', 'devis.pdf'], fileSize: [1, 1, 1], timeUploaded: [1, 1, 1], timeDeleted: [null, null, null] };

function bench({ failing = [] } = {}) {
  const reads = [];
  const notices = [];
  const folder = new PjFolder({ t, schema: async () => SCHEMA, restricted: () => false, notice: text => notices.push(text), changed: () => {}, deliver: () => {},
    download: async () => new Blob([]), reader: () => null, unlock: async () => {}, readIn: async () => true,
    fetchTable: async name => { reads.push(name); if (failing.includes(name)) throw new Error('refusée'); return name === '_grist_Attachments' ? META : TABLES[name]; } });
  return { folder, reads, notices };
}

test('« Partout » dans les pièces jointes lit les tables qui ne l\'étaient pas, une fois chacune, et la recherche les couvre ; le dossier ouvert reste dans « ce dossier »', async () => {
  const b = bench();
  await b.folder.enter();
  await b.folder.visit('Contacts');
  const names = extra => listItems(b.folder.files(), { view: 'pj', path: 'Contacts/Docs', q: 'pdf', type: 'all', sort: { key: 'name', dir: 1 }, wide: null, ...extra },
    { locale: 'fr', typeLabel: file => file.type, spare: b.folder.folders() }).rows.map(row => row.file.name);
  assert.deepEqual(names(), ['contrat.pdf'], 'dans ce dossier : une seule pièce, seules les tables lues comptent');
  assert.deepEqual(names({ wide: 'pj|Contacts/Docs' }), ['contrat.pdf'], 'partout, mais les autres tables ne sont pas encore lues');
  const during = b.folder.readAll();
  assert.equal(b.folder.facts().sweeping, true, 'la phrase « Lecture… » tient la place du « Aucun fichier »');
  await during;
  assert.equal(b.folder.facts().sweeping, false);
  assert.deepEqual(names({ wide: 'pj|Contacts/Docs' }), ['contrat.pdf', 'devis.pdf', 'facture.pdf']);
  assert.deepEqual(names(), ['contrat.pdf'], 'sans « Partout », le dossier ouvert reste le seul cherché');
  assert.deepEqual(b.reads.filter(name => name === 'Contacts'), ['Contacts'], 'la table déjà lue n\'est pas relue');
  assert.deepEqual(b.reads.filter(name => name === 'Factures' || name === 'Devis'), ['Factures', 'Devis'], 'chacune est lue une fois');
  await b.folder.readAll();
  assert.deepEqual(b.reads.filter(name => name === 'Factures'), ['Factures'], 'rappuyer sur « Partout » ne relit rien');
  assert.equal(b.notices.length, 0, 'tout s\'est lu : aucune phrase');
});

test('une table des pièces jointes qui ne se lit pas est dite : la recherche ne la couvre pas', async () => {
  const b = bench({ failing: ['Factures'] });
  await b.folder.enter();
  await b.folder.readAll();
  assert.deepEqual(b.folder.files().map(file => file.name).sort(), ['contrat.pdf', 'devis.pdf']);
  assert.equal(b.notices.at(-1), '1 table ne se lit pas : la recherche ne la couvre pas.');
  assert.match(en('pj.sweepFailed', { n: 2 }), /2 tables cannot be read: the search does not cover them\./);
  const noFolder = (await import('../js/explorer/pj-folder.js')).NO_PJ;
  await noFolder.readAll();
  assert.equal(noFolder.facts().sweeping, false);
  void readEntries;
});

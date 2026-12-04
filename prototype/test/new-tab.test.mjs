// « Ouvrir dans un onglet du navigateur » (js/broker/new-tab.js ; demande du porteur, 04/12 : un clic molette ou un Ctrl+clic sur un fichier ou un dossier) : l'adresse
// de la page de Grist, le souvenir qui passe d'un onglet à l'autre, et l'arrivée du nouvel onglet (js/broker/resume.js). Un faux contrôleur et un faux navigateur ; le
// vrai onglet, dans un vrai Grist, est dans labo/run-nouvel-onglet.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NewTab, pageAddress, readHandoff, takeHandoff, handoffKey, HANDOFF_MAX_AGE_MS } from '../js/broker/new-tab.js';
import { isNewTabClick } from '../js/ui/new-tab-click.js';
import { Resume, ENABLED_KEY } from '../js/broker/resume.js';
import { MEMORY_PREFIX, serializeMemory } from '../js/broker/resume-place.js';

const WHO = 'essai@example.com';
const BASE = 'https://grist.example.org/o/docs/api/docs/Abc123def456';
const ADDRESS = 'https://grist.example.org/o/docs/doc/Abc123def456/p/7';
const FILE = { key: 'publipostage:16', app: 'publipostage', id: '16', type: 'document', name: 'Contrat de prestation' };

test('le geste : un clic molette (bouton 1) ou un Ctrl+clic (⌘ sur Mac) ; Alt, Maj, un autre bouton et un clic simple n\'en sont pas', () => {
  const click = (extra = {}) => ({ type: 'click', button: 0, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });
  assert.equal(isNewTabClick({ type: 'auxclick', button: 1 }), true);
  assert.equal(isNewTabClick({ type: 'auxclick', button: 2 }), false, 'le bouton droit ouvre le menu, pas un onglet');
  assert.equal(isNewTabClick(click({ ctrlKey: true })), true);
  assert.equal(isNewTabClick(click({ metaKey: true })), true);
  assert.equal(isNewTabClick(click()), false);
  assert.equal(isNewTabClick(click({ ctrlKey: true, shiftKey: true })), false);
  assert.equal(isNewTabClick(click({ ctrlKey: true, altKey: true })), false);
  assert.equal(isNewTabClick(click({ ctrlKey: true, button: 1 })), false);
  assert.equal(isNewTabClick({ type: 'mousedown', button: 1 }), false);
});

test('pageAddress : l\'adresse REST du jeton devient la page de la vue, sans requête ni ancre ; une adresse inattendue ne donne rien', () => {
  assert.equal(pageAddress(BASE, 7), ADDRESS);
  assert.equal(pageAddress(`${BASE}/?x=1#y`, 12), 'https://grist.example.org/o/docs/doc/Abc123def456/p/12');
  assert.equal(pageAddress('https://docs.getgrist.com/api/docs/Abc123def456', 2), 'https://docs.getgrist.com/doc/Abc123def456/p/2', 'sans équipe dans l\'adresse');
  assert.equal(pageAddress('http://localhost:8484/o/docs/api/docs/Abc123def456', 3), 'http://localhost:8484/o/docs/doc/Abc123def456/p/3');
  for (const view of [0, -1, 1.5, '7', null, undefined, NaN]) assert.equal(pageAddress(BASE, view), null, `page ${view}`);
  for (const base of [null, undefined, '', 'pas une adresse', 'javascript:alert(1)', 'ftp://grist.example.org/api/docs/Abc', 'https://grist.example.org/o/docs/doc/Abc123def456',
    'https://grist.example.org/api/docs/']) assert.equal(pageAddress(base, 7), null, String(base));
});

test('readHandoff : un souvenir de moins d\'une minute (un fichier ou une place) ; trop vieux, du futur, sans heure, d\'une app seule ou mal formé : rien', () => {
  const now = 1_000_000;
  const record = extra => serializeMemory({ v: 1, who: WHO, lieu: 'fichier', key: FILE.key, name: FILE.name, at: now - 2000, ...extra });
  assert.equal(readHandoff(record(), now).key, FILE.key);
  assert.equal(readHandoff(record({ at: now - HANDOFF_MAX_AGE_MS }), now).key, FILE.key, 'pile à une minute : encore valable');
  assert.equal(readHandoff(record({ at: now - HANDOFF_MAX_AGE_MS - 1 }), now), null, 'une minute et une milliseconde : refusé');
  assert.equal(readHandoff(record({ at: now + 3000 }), now).key, FILE.key, 'quelques secondes d\'écart d\'horloge : toléré');
  assert.equal(readHandoff(record({ at: now + 60000 }), now), null, 'du futur');
  assert.equal(readHandoff(record({ at: undefined }), now), null, 'sans heure');
  assert.equal(readHandoff(record({ at: 'hier' }), now), null);
  assert.equal(readHandoff(serializeMemory({ v: 1, who: WHO, lieu: 'app', at: now }), now), null, 'une app sans fichier n\'a rien à rouvrir');
  assert.equal(readHandoff('pas du json', now), null);
  assert.equal(readHandoff(null, now), null);
  assert.deepEqual(readHandoff(serializeMemory({ v: 1, who: WHO, lieu: 'explorateur', view: 'folder', path: 'Contrats', at: now }), now).path, 'Contrats');
});

test('takeHandoff : le souvenir est lu puis jeté, une seule fois ; un souvenir trop vieux est jeté aussi, sans être rendu', () => {
  let stored = serializeMemory({ v: 1, who: WHO, lieu: 'fichier', key: FILE.key, name: FILE.name, at: 100 });
  const store = { read: () => stored, write: value => { stored = value; return true; } };
  assert.equal(takeHandoff(store, 500).key, FILE.key);
  assert.equal(stored, null, 'jeté dès qu\'il est lu');
  assert.equal(takeHandoff(store, 500), null, 'une seconde lecture ne trouve rien');
  stored = serializeMemory({ v: 1, who: WHO, lieu: 'fichier', key: FILE.key, name: FILE.name, at: 100 });
  assert.equal(takeHandoff(store, 100 + HANDOFF_MAX_AGE_MS + 5000), null);
  assert.equal(stored, null, 'même trop vieux, il ne doit pas attendre une autre arrivée');
});

test('handoffKey : la clé suit le document et la table, avec son propre préfixe ; un document ou une table inconnus n\'en ont pas', () => {
  assert.equal(handoffKey('Abc123', 'Clients'), 'gfs.ouvrir.Abc123.Clients');
  assert.notEqual(handoffKey('Abc123', 'Clients'), `${MEMORY_PREFIX}Abc123.Clients`);
  assert.equal(handoffKey(null, 'Clients'), null);
  assert.equal(handoffKey('Abc123', 'a b'), null);
});

// Un navigateur de poche : ce qui s'ouvre, le stockage qui peut refuser, une horloge qu'on avance.
function setup(options = {}) {
  const { stores = true, fullAccess = true, section = 5, base = BASE, parent = 7, lock = null, refuses = false, openThrows = false, whoIdentity = WHO } = options;
  const data = {};
  const notices = [];
  const opened = [];
  let clock = 1_000_000;
  let reads = 0;
  const store = { read: () => data.slot ?? null, write: value => { if (refuses) return false; if (value === null) delete data.slot; else data.slot = value; return true; } };
  const c = {
    fullAccess, identity: whoIdentity, t: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key), notice: text => notices.push(text),
    lockOf: () => lock, unlock: async item => { notices.push(`unlock ${item.text}`); },
    resume: { handoff: async () => (stores ? store : null) },
    viewOptions: { locate: async () => ({ id: section }) },
    port: { doc: { fetchTable: async () => { reads++; return { id: [3, 5], parentId: [1, parent] }; } } },
    transfer: { baseUrl: async () => base },
  };
  const win = { open: (...args) => { if (openThrows) throw new Error('refusé'); opened.push(args); return null; } };
  const tab = new NewTab(c, win, () => clock);
  return { tab, c, data, notices, opened, advance: ms => { clock += ms; }, reads: () => reads };
}

test('un fichier : le souvenir est écrit avec le fichier, la personne et l\'heure, puis l\'onglet s\'ouvre sans lien avec celui-ci (noopener) à l\'adresse de la page de GFS', async () => {
  const x = setup();
  assert.equal(await x.tab.openFile(FILE), true);
  assert.deepEqual(x.opened, [[ADDRESS, '_blank', 'noopener']]);
  assert.deepEqual(JSON.parse(x.data.slot), { v: 1, who: WHO, lieu: 'fichier', key: FILE.key, name: FILE.name, app: 'publipostage', id: '16', type: 'document', at: 1_000_000 });
  assert.deepEqual(x.notices, ['otab.done {"name":"Contrat de prestation"}']);
});

test('un dossier : le souvenir est une place de l\'explorateur, avec la vue et le chemin', async () => {
  const x = setup();
  assert.equal(await x.tab.openPlace({ view: 'folder', path: 'Formation/Archives 2025' }, 'Archives 2025'), true);
  assert.deepEqual(JSON.parse(x.data.slot), { v: 1, who: WHO, lieu: 'explorateur', view: 'folder', path: 'Formation/Archives 2025', at: 1_000_000 });
  assert.deepEqual(x.opened, [[ADDRESS, '_blank', 'noopener']]);
  await x.tab.openPlace({ view: 'recent', path: '' }, 'Récents');
  assert.equal(JSON.parse(x.data.slot).view, 'recent');
});

test('le premier geste attend la lecture de l\'adresse, les suivants ouvrent tout de suite, dans le geste de la personne (le navigateur refuse sinon) ; dix minutes plus tard, on relit', async () => {
  const x = setup();
  const first = x.tab.openFile(FILE);
  assert.ok(first instanceof Promise, 'la première ouverture lit la page');
  await first;
  assert.equal(x.reads(), 1);
  const second = x.tab.openFile({ ...FILE, key: 'publipostage:17', id: '17', name: 'Quittance' });
  assert.equal(second, true, 'les suivants rendent `true` sur le champ : l\'onglet est déjà ouvert quand le geste finit');
  assert.equal(x.opened.length, 2);
  assert.equal(x.reads(), 1, 'rien n\'est relu');
  x.advance(10 * 60 * 1000 + 1);
  assert.ok(x.tab.openFile(FILE) instanceof Promise, 'l\'adresse a vieilli : elle se relit');
});

test('un fichier verrouillé (app absente, extension éteinte, accès insuffisant) ne s\'ouvre pas : la phrase de son verrou, aucun onglet', async () => {
  const x = setup({ lock: { text: 'Extension éteinte' } });
  assert.equal(await x.tab.openFile(FILE), false);
  assert.deepEqual(x.opened, []);
  assert.equal(x.data.slot, undefined);
  assert.deepEqual(x.notices, ['unlock Extension éteinte']);
});

test('sans accès complet : la phrase d\'accès, rien ne s\'ouvre ni ne s\'écrit', async () => {
  const x = setup({ fullAccess: false });
  assert.equal(await x.tab.openFile(FILE), false);
  assert.deepEqual([x.opened, x.data.slot, x.notices], [[], undefined, ['gfs.needsFullAccess']]);
});

test('le navigateur refuse le stockage, ou GFS ne sait pas où le garder : rien ne s\'ouvre, la phrase le dit', async () => {
  const refused = setup({ refuses: true });
  assert.equal(await refused.tab.openFile(FILE), false);
  assert.deepEqual([refused.opened, refused.notices], [[], ['otab.noStorage']]);
  const none = setup({ stores: false });
  assert.equal(await none.tab.openFile(FILE), false);
  assert.deepEqual([none.opened, none.notices], [[], ['otab.noStorage']]);
});

test('la page de GFS est introuvable (section inconnue, adresse du jeton inattendue, lecture qui échoue) : rien ne s\'ouvre, la phrase le dit', async () => {
  const unknown = setup({ section: 99 });
  assert.equal(await unknown.tab.openFile(FILE), false);
  assert.deepEqual([unknown.opened, unknown.notices, unknown.data.slot], [[], ['otab.noPage'], undefined]);
  const odd = setup({ base: 'https://grist.example.org/autre' });
  assert.equal(await odd.tab.openFile(FILE), false);
  assert.deepEqual(odd.notices, ['otab.noPage']);
  const broken = setup();
  broken.c.transfer.baseUrl = async () => { throw new Error('jeton refusé'); };
  assert.equal(await broken.tab.openFile(FILE), false);
  assert.deepEqual(broken.notices, ['otab.noAddress']);
});

test('le navigateur lève une erreur à l\'ouverture : le souvenir est retiré (il ne doit pas rouvrir un fichier au hasard d\'un onglet ouvert plus tard) et la phrase le dit', async () => {
  const x = setup({ openThrows: true });
  assert.equal(await x.tab.openFile(FILE), false);
  assert.equal(x.data.slot, undefined);
  assert.deepEqual(x.notices, ['otab.blocked']);
});

// Le nouvel onglet : l'arrivée de la reprise lit le souvenir laissé avant tout autre départ.
function arrival(options = {}) {
  const { handoff = null, memory = null, rouvrir = 'oui', explorerFiles = [FILE] } = options;
  const data = { local: {}, session: {} };
  if (rouvrir === 'non') data.local[ENABLED_KEY] = 'non';
  if (handoff) data.local[handoffKey('doc1', 'Clients')] = typeof handoff === 'string' ? handoff : serializeMemory(handoff);
  if (memory) data.session[`${MEMORY_PREFIX}doc1.Clients`] = serializeMemory(memory);
  const store = area => ({
    getItem: key => (key in data[area] ? data[area][key] : null), setItem(key, value) { data[area][key] = String(value); }, removeItem(key) { delete data[area][key]; },
  });
  const win = { localStorage: store('local'), sessionStorage: store('session'), addEventListener() {}, removeEventListener() {} };
  const calls = { opened: [], goTo: [], notices: [], shown: 0 };
  const c = {
    identity: WHO, fullAccess: true, locale: 'fr', session: null, docId: async () => 'doc1', state: { whenTable: async () => ({ tableId: 'Clients' }) },
    opened: { onChange() {}, shown: () => null, keys: () => [] },
    explorer: { files: explorerFiles, folders: [], state: { view: 'folder', path: '', open: new Set() }, isOpen: false, goTo: place => calls.goTo.push(place) },
    lockOf: () => null, refreshFiles: async () => {},
    openings: { openFile: async file => { calls.opened.push(file.key); return true; } },
    showExplorer() { calls.shown++; }, notice: text => calls.notices.push(text), t: key => key,
  };
  return { c, win, data, calls, resume: new Resume(c, win) };
}

const left = (extra = {}) => ({ v: 1, who: WHO, lieu: 'fichier', key: FILE.key, name: FILE.name, at: Date.now() - 1500, ...extra });

test('l\'arrivée d\'un onglet ouvert par un clic molette : le fichier laissé s\'ouvre, et le souvenir est jeté', async () => {
  const x = arrival({ handoff: left() });
  assert.equal(await x.resume.arrive(Promise.resolve(WHO)), 'file');
  assert.deepEqual(x.calls.opened, [FILE.key]);
  assert.equal(handoffKey('doc1', 'Clients') in x.data.local, false, 'jeté : un rechargement de cet onglet ne rouvre pas deux fois');
});

test('l\'arrivée par un dossier : l\'explorateur s\'ouvre dans le dossier laissé', async () => {
  const x = arrival({ handoff: { v: 1, who: WHO, lieu: 'explorateur', view: 'recent', path: '', at: Date.now() - 500 } });
  assert.equal(await x.resume.arrive(Promise.resolve(WHO)), 'explorer');
  assert.deepEqual(x.calls.goTo, [{ view: 'recent', path: '' }]);
  assert.equal(x.calls.shown, 1);
});

test('« Rouvrir au rechargement » coupé : le clic molette marche quand même (la personne vient de le demander) ; sans souvenir laissé, rien ne se rouvre', async () => {
  const off = arrival({ handoff: left(), rouvrir: 'non' });
  assert.equal(await off.resume.arrive(Promise.resolve(WHO)), 'file');
  const none = arrival({ rouvrir: 'non', memory: { v: 1, who: WHO, lieu: 'fichier', key: FILE.key, name: FILE.name } });
  assert.equal(await none.resume.arrive(Promise.resolve(WHO)), null, 'coupé, le souvenir de l\'onglet ne sert pas');
});

test('le souvenir laissé passe avant celui de l\'onglet, et un souvenir périmé, d\'une autre personne ou mal formé ne rouvre rien', async () => {
  const other = { ...FILE, key: 'publipostage:99', id: '99', name: 'Autre' };
  const both = arrival({ handoff: left(), memory: { v: 1, who: WHO, lieu: 'fichier', key: other.key, name: other.name }, explorerFiles: [FILE, other] });
  assert.equal(await both.resume.arrive(Promise.resolve(WHO)), 'file');
  assert.deepEqual(both.calls.opened, [FILE.key], 'celui de l\'onglet n\'a pas été lu à sa place');
  const old = arrival({ handoff: left({ at: Date.now() - HANDOFF_MAX_AGE_MS - 5000 }) });
  assert.equal(await old.resume.arrive(Promise.resolve(WHO)), null);
  assert.equal(handoffKey('doc1', 'Clients') in old.data.local, false, 'et il est jeté');
  const stranger = arrival({ handoff: left({ who: 'autre@example.com' }) });
  assert.equal(await stranger.resume.arrive(Promise.resolve(WHO)), null, 'un autre compte, dans le même navigateur, ne reçoit pas le fichier de l\'autre');
  const garbage = arrival({ handoff: 'ceci n\'est pas du json' });
  assert.equal(await garbage.resume.arrive(Promise.resolve(WHO)), null);
  assert.deepEqual([stranger.calls.opened, garbage.calls.opened, old.calls.opened], [[], [], []]);
});

// « Ouvrir dans un onglet du navigateur » dans l'explorateur (js/explorer/explorer-newtab.js) : ce que chaque ligne ouvre, les raisons d'un grisé, les gestes à la
// souris, l'article du menu et Ctrl+Entrée. Du code pur, avec des nœuds de poche ; le vrai clic molette, à la vraie souris, est dans labo/run-nouvel-onglet.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NewTabGestures, targetOf, treeTarget } from '../js/explorer/explorer-newtab.js';
import { rowItems } from '../js/explorer/explorer-menus.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const file = (extra = {}) => ({ key: 'publipostage:7', name: 'Convocation', app: 'publipostage', ...extra });
const CTX = (extra = {}) => ({ files: [file(), file({ key: 'publipostage:8', name: 'Raccourci', shortcut: true }), file({ key: 'publipostage:9', name: 'Reçu', received: true })],
  view: 'folder', targetOf: () => file(), ...extra });

test('targetOf : un fichier s\'ouvre, un dossier aussi (l\'explorateur s\'y place), un raccourci ouvre son fichier visé', () => {
  assert.deepEqual(targetOf('publipostage:7', CTX()), { file: file() });
  assert.deepEqual(targetOf('dir:Contrats/2026', CTX()), { place: { view: 'folder', path: 'Contrats/2026' } });
  assert.deepEqual(targetOf('publipostage:8', CTX({ targetOf: () => file({ key: 'publipostage:1', name: 'Visé' }) })), { file: file({ key: 'publipostage:1', name: 'Visé' }) });
});

test('targetOf : ce qui ne s\'ouvre pas dit pourquoi (reçu d\'un autre document, corbeille, raccourci cassé, fichier disparu)', () => {
  assert.deepEqual(targetOf('grp:Compta:Q3', CTX()), { why: 'received' });
  assert.deepEqual(targetOf('publipostage:9', CTX()), { why: 'received' });
  assert.deepEqual(targetOf('publipostage:7', CTX({ view: 'trash' })), { why: 'trash' });
  assert.deepEqual(targetOf('publipostage:8', CTX({ targetOf: () => null })), { why: 'missing' });
  assert.deepEqual(targetOf('publipostage:8', CTX({ targetOf: () => file({ received: true }) })), { why: 'received' }, 'un raccourci vers un fichier reçu');
  assert.deepEqual(targetOf('publipostage:404', CTX()), { why: 'gone' });
});

test('treeTarget : les vues du volet de gauche et ses dossiers s\'ouvrent ; « Ouverts » n\'existe que dans cet onglet', () => {
  assert.deepEqual(treeTarget({ view: 'recent' }), { place: { view: 'recent', path: '' } });
  assert.deepEqual(treeTarget({ view: 'fav' }), { place: { view: 'fav', path: '' } });
  assert.deepEqual(treeTarget({ view: 'shared' }), { place: { view: 'shared', path: '' } });
  assert.deepEqual(treeTarget({ view: 'trash' }), { place: { view: 'trash', path: '' } });
  assert.deepEqual(treeTarget({ view: 'opened' }), { why: 'opened' });
  assert.deepEqual(treeTarget({ path: 'Formation/Archives' }), { place: { view: 'folder', path: 'Formation/Archives' } });
  assert.deepEqual(treeTarget({}), { place: { view: 'folder', path: '' } }, 'la racine (« Moi »)');
});

// Des nœuds de poche : les écouteurs posés, et un `closest` qui répond selon les sélecteurs que la ligne cliquée porte.
function node(matches = {}) {
  const listeners = {};
  return {
    listeners, dataset: matches.dataset || {},
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    closest: selector => (selector in matches ? (matches[selector] === true ? node(matches) : matches[selector]) : null),
  };
}
function setup(over = {}) {
  const log = []; const notices = [];
  const files = [file(), file({ key: 'publipostage:9', name: 'Reçu', received: true })];
  const opts = { i18n: { t }, lockOf: () => null, notice: text => notices.push(text), onNewTab: target => log.push(target), ...over.opts };
  const gestures = new NewTabGestures({ files: () => files, view: () => 'folder', shortcutTarget: () => null, choice: () => over.choice || false, opts: () => opts });
  const list = node(); const tree = node();
  gestures.bind(list, tree);
  return { gestures, list, tree, log, notices };
}
const ev = (target, extra = {}) => ({ type: 'click', button: 0, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target, calls: [],
  preventDefault() { this.calls.push('prevent'); }, stopPropagation() { this.calls.push('stop'); }, ...extra });
const row = key => ({ dataset: { key }, closest: selector => (selector === '[data-key]' ? row(key) : null), calls: [] });
const fire = (host, type, event) => (host.listeners[type] || []).forEach(fn => fn(event));

test('clic molette sur une ligne de fichier : l\'onglet s\'ouvre, le clic n\'est pas rendu à la ligne, le défilement automatique est retenu au bouton enfoncé', () => {
  const x = setup();
  const target = Object.assign(row('publipostage:7'), { closest: selector => (selector === '[data-key]' ? { dataset: { key: 'publipostage:7' } } : null) });
  const down = ev(target, { type: 'mousedown', button: 1 });
  fire(x.list, 'mousedown', down);
  assert.deepEqual(down.calls, ['prevent']);
  const aux = ev(target, { type: 'auxclick', button: 1 });
  fire(x.list, 'auxclick', aux);
  assert.deepEqual(x.log, [{ file: file() }]);
  assert.deepEqual(aux.calls, ['prevent', 'stop'], 'le clic ne continue pas vers la ligne (ouvrir ici)');
});

test('clic molette sur une ligne de dossier : l\'onglet s\'ouvre sur ce dossier, avec son nom pour la phrase ; Ctrl+clic, Maj+clic et clic simple n\'ouvrent plus rien (Ctrl+clic choisit plusieurs lignes, 08/12)', () => {
  const x = setup();
  const target = { closest: selector => (selector === '[data-key]' ? { dataset: { key: 'dir:Contrats/2026' } } : null) };
  for (const extra of [{}, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { shiftKey: true, ctrlKey: true }]) {
    const click = ev(target, extra);
    fire(x.list, 'click', click);
    assert.deepEqual(click.calls, [], 'le clic continue vers la ligne, qui le lit (js/explorer/explorer-pick.js)');
  }
  assert.deepEqual(x.log, []);
  const aux = ev(target, { type: 'auxclick', button: 1 });
  fire(x.list, 'auxclick', aux);
  assert.deepEqual(x.log, [{ place: { view: 'folder', path: 'Contrats/2026' }, name: '2026' }]);
  assert.deepEqual(aux.calls, ['prevent', 'stop']);
});

test('un bouton de la ligne (☆, ⋯, rétablir) et la flèche d\'un dossier du volet gardent leur sens : le Ctrl+clic ne les détourne pas', () => {
  const x = setup();
  const star = { closest: selector => (selector === '[data-key]' ? { dataset: { key: 'publipostage:7' } } : (selector === 'button:not(.tr-row)' ? {} : null)) };
  fire(x.list, 'click', ev(star, { ctrlKey: true }));
  fire(x.list, 'auxclick', ev(star, { type: 'auxclick', button: 1 }));
  const arrow = { closest: selector => (selector === '.tr-row' ? { dataset: { path: 'Contrats' } } : (selector === '[data-toggle]' ? {} : null)) };
  fire(x.tree, 'click', ev(arrow, { ctrlKey: true }));
  assert.deepEqual(x.log, []);
});

test('le volet des dossiers : un Ctrl+clic ou un clic molette sur un dossier ou sur « Récents » ouvre l\'onglet à cet endroit ; « Ouverts » dit pourquoi non', () => {
  const x = setup();
  const on = dataset => ({ closest: selector => (selector === '.tr-row' ? { dataset } : null) });
  fire(x.tree, 'click', ev(on({ path: 'Formation/Archives' }), { ctrlKey: true }));
  fire(x.tree, 'auxclick', ev(on({ view: 'recent' }), { type: 'auxclick', button: 1 }));
  fire(x.tree, 'click', ev(on({ view: 'opened' }), { ctrlKey: true }));
  assert.deepEqual(x.log, [{ place: { view: 'folder', path: 'Formation/Archives' }, name: 'Archives' }, { place: { view: 'recent', path: '' }, name: t('ex.recent') }]);
  assert.deepEqual(x.notices, [t('otab.why.opened')]);
});

test('une ligne qui ne s\'ouvre pas ainsi : la phrase, pas d\'onglet (reçu, disparu, verrou, choix de fichier en cours)', () => {
  const x = setup();
  x.gestures.open('publipostage:9');
  x.gestures.open('publipostage:404');
  assert.deepEqual(x.log, []);
  assert.deepEqual(x.notices, [t('otab.why.received'), t('otab.why.gone')]);
  const locked = setup({ opts: { lockOf: () => ({ text: 'Extension éteinte' }) } });
  locked.gestures.open('publipostage:7');
  assert.deepEqual([locked.log, locked.notices], [[], ['Extension éteinte']]);
  const choosing = setup({ choice: true });
  choosing.gestures.open('publipostage:7');
  assert.deepEqual([choosing.log, choosing.notices], [[], [t('ex.choose.newOff')]]);
  assert.equal(choosing.gestures.why('dir:Contrats'), t('ex.choose.newOff'), 'un dossier aussi : le choix d\'un fichier ne change pas d\'onglet');
  assert.equal(x.gestures.why('publipostage:7'), null);
});

test('sans onglet possible (l\'explorateur seul, sans GFS autour) : le geste n\'existe pas et rien n\'est retenu', () => {
  const x = setup({ opts: { onNewTab: undefined } });
  assert.equal(x.gestures.available, false);
  const target = { closest: selector => (selector === '[data-key]' ? { dataset: { key: 'publipostage:7' } } : null) };
  const down = ev(target, { type: 'mousedown', button: 1 });
  fire(x.list, 'mousedown', down);
  const click = ev(target, { ctrlKey: true });
  fire(x.list, 'click', click);
  assert.deepEqual([down.calls, click.calls, x.log], [[], [], []], 'le navigateur garde ses gestes');
});

function menuContext(newTab, extra = {}) {
  const calls = []; const notices = [];
  return {
    calls, notices, t, view: 'folder', choice: false, rows: [], shown: [file()], newTab,
    opts: { notice: text => notices.push(text), appName: id => id, filing: { togglePin() {}, togglePinFolder() {}, rename() {}, moveFile() {}, renameFolder() {}, moveFolder() {} },
      sharing: { whyNot: () => null, whyNotFolder: () => null, open() {}, folderFile: () => ({}) } },
    kept: { has: () => false, extras: () => [] }, bin: { handles: () => true }, copying: { handles: () => true }, shared: { menu: () => null },
    openAs: () => ({ label: t('ex.open'), icon: 'open', greyed: false }),
    act: { activate: key => calls.push(['activate', key]), deleteFolder() {}, restore() {}, purge() {}, trashKey() {}, duplicate() {}, dropOpened() {} },
    ...extra,
  };
}

test('le menu d\'une ligne : « Ouvrir dans un onglet du navigateur » vient après « Déplacer… », avec Ctrl+Entrée ; un clic ouvre l\'onglet, le menu d\'un dossier l\'a aussi', () => {
  const opened = [];
  const newTab = { available: true, why: () => null, open: key => opened.push(key) };
  const x = menuContext(newTab);
  for (const key of ['publipostage:7', 'dir:Contrats']) {
    const items = rowItems(x, key);
    const at = items.findIndex(entry => entry.label === t('otab.menu'));
    assert.equal(items[at - 1].label, t('ex.move'), key);
    assert.deepEqual([items[at].icon, items[at].hint, items[at].greyed], ['tab-open', t('key.ctrlEnter'), false]);
    items[at].run();
  }
  assert.deepEqual(opened, ['publipostage:7', 'dir:Contrats']);
});

test('le menu d\'une ligne : l\'article est grisé quand la ligne ne s\'ouvre pas ainsi, le clic dit pourquoi ; sans geste possible, il n\'y est pas', () => {
  const opened = [];
  const grey = menuContext({ available: true, why: () => 'Parce que.', open: key => opened.push(key) });
  const item = rowItems(grey, 'publipostage:7').find(entry => entry.label === t('otab.menu'));
  assert.equal(item.greyed, true);
  item.run();
  assert.deepEqual([opened, grey.notices], [[], ['Parce que.']]);
  const without = menuContext({ available: false, why: () => null, open() {} });
  assert.equal(rowItems(without, 'publipostage:7').some(entry => entry && entry.label === t('otab.menu')), false);
  assert.equal(rowItems(menuContext(undefined), 'dir:Contrats').some(entry => entry && entry.label === t('otab.menu')), false);
});

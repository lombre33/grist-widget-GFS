// Le dépôt d'un fichier de l'ordinateur dans l'explorateur (js/explorer/explorer-drop.js) : ce qui s'accepte, ce qui s'éclaire, ce qui est importé et où. Des doublures du DOM : ce que le
// vrai navigateur fait d'un fichier venu du système (les événements, `Files`, le nom lu au dépôt) se mesure dans le labo, à la vraie entrée du navigateur
// (labo/run-depot-fichier.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FileDrop, carriesFiles, importersOf, droppedOf } from '../js/explorer/explorer-drop.js';
import { Dragging } from '../js/explorer/explorer-drag.js';
import { FILES_APP } from '../js/files/gfs-files.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const EXCEL = { app: 'publipostage', label: 'Excel', extensions: ['.xlsx', '.xlsm'], greyed: false };
const MARKDOWN = { app: 'publipostage', label: 'Markdown', extensions: ['.md', '.txt'], greyed: false };
const PDF = { app: FILES_APP, label: 'PDF', extensions: ['.pdf'], greyed: false };
const RECEIVE = { action: 'receive', label: 'D\'un autre document Grist…' };
const ENTRIES = [EXCEL, MARKDOWN, PDF, RECEIVE];

// Un élément : des classes, des données, `closest` qui rend l'élément quand il est de la bonne sorte (un dossier de la liste, du volet ou du fil d'Ariane).
const element = (kind, data = {}) => {
  const classes = new Set();
  const el = { dataset: data, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) }, has: c => classes.has(c),
    closest: selector => ((kind === 'folder' && selector.includes('data-key')) || (kind === 'tree' && selector.includes('data-path')) ? el : null), contains: other => other === el };
  return el;
};
const folderRow = path => element('folder', { key: `dir:${path}` });
const treeRow = path => element('tree', { path });
const plain = () => ({ closest: () => null, contains: () => false });

function setup({ may = true, here = 'Contrats' } = {}) {
  const handlers = {};
  const root = { addEventListener: (type, fn) => { handlers[type] = fn; }, contains: node => Boolean(node && node.inside) };
  const zone = Object.assign(element('zone'), { dataset: {} });
  const log = { drops: [] };
  const drop = new FileDrop({
    root, zone, may: () => may, here: () => here, entries: () => ENTRIES, t,
    onDrop: (planned, folder) => log.drops.push([planned.map(item => [item.file.name, item.entry ? item.entry.label : null, item.reason || null]), folder]),
  });
  const files = names => names.map(name => ({ name }));
  // Un glissement venu de l'ordinateur : `types` dit « Files » ; au dépôt, les fichiers et la nature de chaque élément (dossier ou fichier).
  const transfer = ({ names = [], directories = [], types = ['Files'] } = {}) => ({
    types, dropEffect: '', files: files(names),
    items: names.map(name => ({ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: directories.includes(name) }) })),
  });
  const event = (target, dataTransfer, extra = {}) => ({ target, dataTransfer, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra });
  return { handlers, zone, log, drop, transfer, event };
}

test('importersOf : par l\'extension (la casse ne compte pas), jamais « d\'un autre document Grist », jamais un format sans extension', () => {
  assert.deepEqual(importersOf(ENTRIES, 'Budget.XLSX'), [EXCEL]);
  assert.deepEqual(importersOf(ENTRIES, 'notes.txt'), [MARKDOWN]);
  assert.deepEqual(importersOf(ENTRIES, 'facture.pdf'), [PDF]);
  assert.deepEqual(importersOf(ENTRIES, 'archive.zip'), []);
  assert.deepEqual(importersOf(ENTRIES, 'xlsx'), [], 'un nom sans point n\'est pas une extension');
  assert.deepEqual(importersOf([{ label: 'x' }, { label: 'y', extensions: null }], 'a.md'), []);
});

test('un glissement de l\'ordinateur porte « Files » ; une ligne de l\'explorateur, un texte ou rien n\'en sont pas', () => {
  assert.equal(carriesFiles({ dataTransfer: { types: ['Files'] } }), true);
  assert.equal(carriesFiles({ dataTransfer: { types: ['text/plain', 'Files'] } }), true);
  assert.equal(carriesFiles({ dataTransfer: { types: ['application/x-gfs-ligne'] } }), false, 'une ligne de l\'explorateur est celle du glisser-déposer interne');
  assert.equal(carriesFiles({ dataTransfer: { types: ['text/plain'] } }), false);
  assert.equal(carriesFiles({ dataTransfer: { types: null } }), false);
  assert.equal(carriesFiles({}), false);
});

test('droppedOf : les fichiers dans l\'ordre, un dossier reconnu à son entrée, un navigateur sans `webkitGetAsEntry` ne voit que des fichiers', () => {
  const { transfer } = setup();
  assert.deepEqual(droppedOf(transfer({ names: ['a.md', 'Dossier'], directories: ['Dossier'] })).map(item => [item.file.name, item.directory]), [['a.md', false], ['Dossier', true]]);
  const bare = { files: [{ name: 'a.md' }], items: [{ kind: 'file' }] };
  assert.deepEqual(droppedOf(bare).map(item => item.directory), [false]);
  assert.deepEqual(droppedOf({}), []);
  const mixed = { files: [{ name: 'a.md' }], items: [{ kind: 'string' }, { kind: 'file', webkitGetAsEntry: () => ({ isDirectory: true }) }] };
  assert.deepEqual(droppedOf(mixed).map(item => item.directory), [true], 'un texte glissé avec le fichier ne décale pas la lecture');
});

test('survol sur la liste : le dépôt est permis, le curseur dit « copier », toute la liste est cernée et dit où le fichier ira', () => {
  const { handlers, zone, transfer, event } = setup();
  const data = transfer();
  const over = event(plain(), data);
  handlers.dragenter(over);
  assert.equal(over.defaultPrevented, true, 'sans cela le navigateur ouvrirait le fichier à la place de la page');
  assert.equal(data.dropEffect, 'copy');
  assert.equal(zone.has('is-drop'), true);
  assert.equal(zone.dataset.drop, t('ex.drop.into', { folder: 'Contrats' }));
});

test('à la racine, la phrase dit « Moi »', () => {
  const { handlers, zone, transfer, event } = setup({ here: '' });
  handlers.dragover(event(plain(), transfer()));
  assert.equal(zone.dataset.drop, t('ex.drop.into', { folder: t('ex.me') }));
});

test('survol d\'un dossier (liste, vignette, volet, fil d\'Ariane) : lui seul s\'éclaire, la liste n\'est plus cernée, la phrase nomme ce dossier ; en partir l\'éteint', () => {
  const { handlers, zone, transfer, event } = setup();
  const one = folderRow('Archives');
  handlers.dragover(event(one, transfer()));
  assert.equal(one.has('is-drop'), true);
  assert.equal(zone.has('is-drop'), false);
  assert.equal(zone.dataset.drop, t('ex.drop.into', { folder: 'Archives' }));
  const other = treeRow('Archives/2025');
  handlers.dragover(event(other, transfer()));
  assert.equal(one.has('is-drop'), false, 'l\'ancienne cible est éteinte');
  assert.equal(other.has('is-drop'), true);
  assert.equal(zone.dataset.drop, t('ex.drop.into', { folder: '2025' }));
  handlers.dragover(event(plain(), transfer()));
  assert.equal(other.has('is-drop'), false);
  assert.equal(zone.has('is-drop'), true, 'hors d\'un dossier, la liste est de nouveau cernée');
});

test('ce que la page n\'accepte pas (corbeille, partagés, choix) : rien ne s\'éclaire, le curseur dit « interdit », le navigateur n\'ouvre pas le fichier', () => {
  const { handlers, zone, transfer, event, log } = setup({ may: false });
  const data = transfer({ names: ['a.md'] });
  const over = event(folderRow('Archives'), data);
  handlers.dragover(over);
  assert.equal(over.defaultPrevented, true);
  assert.equal(data.dropEffect, 'none');
  assert.equal(zone.has('is-drop'), false);
  assert.equal(zone.dataset.drop, undefined);
  const dropped = event(plain(), data);
  handlers.drop(dropped);
  assert.equal(dropped.defaultPrevented, true, 'un dépôt refusé n\'ouvre pas le fichier non plus');
  assert.deepEqual(log.drops, []);
});

test('un glissement qui n\'est pas de l\'ordinateur (une ligne de l\'explorateur) n\'est pas touché : ni preventDefault, ni éclairage, ni import', () => {
  const { handlers, zone, transfer, event, log } = setup();
  const own = transfer({ names: [], types: ['application/x-gfs-ligne'] });
  for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) {
    const move = event(folderRow('Archives'), own, { relatedTarget: null });
    handlers[type](move);
    assert.equal(move.defaultPrevented, false, type);
  }
  assert.equal(zone.has('is-drop'), false);
  assert.deepEqual(log.drops, []);
});

test('sortir de l\'explorateur éteint tout ; passer d\'un élément à un autre de l\'explorateur ne l\'éteint pas', () => {
  const { handlers, zone, transfer, event } = setup();
  const target = folderRow('Archives');
  handlers.dragover(event(target, transfer()));
  handlers.dragleave(event(target, transfer(), { relatedTarget: { inside: true } }));
  assert.equal(target.has('is-drop'), true, 'le curseur est encore dans l\'explorateur');
  handlers.dragleave(event(target, transfer(), { relatedTarget: null }));
  assert.equal(target.has('is-drop'), false);
  assert.equal(zone.dataset.drop, undefined);
  assert.equal(zone.has('is-drop'), false);
});

test('un PDF déposé sur la liste entre dans la liste d\'import, pour le dossier ouvert, avec l\'article d\'import que son extension désigne', () => {
  const { handlers, transfer, event, log, zone } = setup();
  const data = transfer({ names: ['Facture.PDF'] });
  const drop = event(plain(), data);
  handlers.dragover(event(plain(), data));
  handlers.drop(drop);
  assert.equal(drop.defaultPrevented, true);
  assert.deepEqual(log.drops, [[[['Facture.PDF', 'PDF', null]], 'Contrats']]);
  assert.equal(zone.has('is-drop'), false, 'le dépôt éteint la liste');
  assert.equal(zone.dataset.drop, undefined);
});

test('un fichier déposé sur un dossier (liste, volet, fil d\'Ariane) va dans ce dossier, pas dans le dossier ouvert', () => {
  const { handlers, transfer, event, log } = setup();
  handlers.drop(event(folderRow('Archives'), transfer({ names: ['a.pdf'] })));
  handlers.drop(event(treeRow('Archives/2025'), transfer({ names: ['b.pdf'] })));
  handlers.drop(event(treeRow(''), transfer({ names: ['c.pdf'] })));
  assert.deepEqual(log.drops.map(([, folder]) => folder), ['Archives', 'Archives/2025', '']);
});

test('plusieurs fichiers : une ligne pour chacun, dans l\'ordre du dépôt, avec sa phrase quand il est refusé d\'avance (dossier, format inconnu, format d\'app)', () => {
  const { handlers, transfer, event, log } = setup();
  handlers.drop(event(plain(), transfer({ names: ['a.pdf', 'archive.zip', 'Photos', 'Budget.xlsx', 'b.pdf'], directories: ['Photos'] })));
  assert.deepEqual(log.drops, [[[
    ['a.pdf', 'PDF', null],
    ['archive.zip', null, t('ex.drop.unknown', { name: 'archive.zip' })],
    ['Photos', null, t('ex.drop.folder', { name: 'Photos' })],
    ['Budget.xlsx', null, t('ex.drop.later', { name: 'Budget.xlsx' })],
    ['b.pdf', 'PDF', null]], 'Contrats']]);
});

test('un format d\'app (Excel, Markdown) n\'est jamais ouvert au dépôt : la liste le refuse avec sa phrase, quelle que soit l\'app', () => {
  const { handlers, transfer, event, log } = setup();
  handlers.drop(event(plain(), transfer({ names: ['notes.md', 'Budget.xlsm'] })));
  assert.deepEqual(log.drops[0][0].map(([, entry]) => entry), [null, null]);
});

test('le PDF que GFS garde est grisé (document en lecture seule, pas d\'accès complet) : la ligne porte la même phrase que le menu « Importer »', () => {
  const handlers = {};
  const log = [];
  const entries = [{ ...PDF, greyed: true, reason: 'document en lecture seule' }];
  void new FileDrop({ root: { addEventListener: (type, fn) => { handlers[type] = fn; }, contains: () => false }, zone: element('zone'), may: () => true, here: () => '',
    entries: () => entries, t, onDrop: planned => log.push(planned.map(item => [item.entry || null, item.reason])) });
  handlers.drop({ target: plain(), dataTransfer: { types: ['Files'], files: [{ name: 'a.pdf' }], items: [] }, preventDefault() {} });
  assert.deepEqual(log, [[[null, 'document en lecture seule']]]);
});

test('le glisser-déposer des lignes et celui des fichiers écoutent la même racine sans se croiser : une ligne tenue déposée n\'importe rien, un fichier déposé ne déplace rien', () => {
  const handlers = {};
  const root = { addEventListener: (type, fn) => { (handlers[type] ||= []).push(fn); }, contains: () => false, querySelectorAll: () => [] };
  const moves = [];
  const imports = [];
  void new Dragging({ root, may: () => true, file: key => ({ key, folder: '' }), moveTo: (key, path) => moves.push([key, path]), expand: () => {}, later: () => 1, cancel: () => {} });
  void new FileDrop({ root, zone: element('zone'), may: () => true, here: () => '', entries: () => ENTRIES, t,
    onDrop: (planned, folder) => imports.push([planned.map(item => item.file.name), folder]) });
  const fire = (type, event) => handlers[type].forEach(fn => fn(event));
  const ev = (target, dataTransfer) => ({ target, dataTransfer, preventDefault() { this.defaultPrevented = true; } });
  const line = element('folder');
  line.closest = selector => (selector.includes('data-key') ? { dataset: { key: 'a:1' } } : null);
  const own = { types: [], setData(type) { this.types = [type]; }, effectAllowed: '' };
  fire('dragstart', ev(line, own));
  fire('drop', ev(folderRow('Autre'), { ...own, files: [], items: [] }));
  assert.deepEqual(moves, [['a:1', 'Autre']]);
  assert.deepEqual(imports, [], 'une ligne déposée n\'importe rien');
  fire('drop', ev(folderRow('Autre'), { types: ['Files'], files: [{ name: 'a.pdf' }], items: [] }));
  assert.deepEqual(moves, [['a:1', 'Autre']], 'un fichier déposé ne déplace rien');
  assert.deepEqual(imports, [[['a.pdf'], 'Autre']]);
});

// Une app qui déclare `enCoulisse` (contrats 2.7) : son format déposé part vers elle, qui en fait un modèle sans rien ouvrir (js/broker/quiet-import.js).
function dropOnto(entries, names) {
  const handlers = {};
  const log = [];
  void new FileDrop({ root: { addEventListener: (type, fn) => { handlers[type] = fn; }, contains: () => false }, zone: element('zone'), may: () => true, here: () => '',
    entries: () => entries, t, onDrop: planned => log.push(planned.map(item => [item.file.name, item.entry ? `${item.entry.app}:${item.entry.label}` : null, item.reason || null])) });
  handlers.drop({ target: plain(), dataTransfer: { types: ['Files'], files: names.map(name => ({ name })), items: [] }, preventDefault() {} });
  return log[0];
}

test('un format d\'app qui déclare l\'import en coulisse entre dans la liste, vers cette app ; celui qui ne le déclare pas reste refusé avec sa phrase', () => {
  const quietExcel = { ...EXCEL, quiet: true };
  assert.deepEqual(dropOnto([quietExcel, MARKDOWN, PDF], ['Budget.xlsx', 'notes.md', 'a.pdf']), [
    ['Budget.xlsx', 'publipostage:Excel', null],
    ['notes.md', null, t('ex.drop.later', { name: 'notes.md' })],
    ['a.pdf', `${FILES_APP}:PDF`, null]]);
});

test('deux apps lisent le même format : celle que GFS garde (PDF) passe d\'abord, puis la première qui s\'en charge sans être grisée ; si toutes sont grisées, la raison de la première', () => {
  const [one, two] = [{ app: 'un', label: 'Un', extensions: ['.md'], quiet: true, greyed: true, reason: 'document en lecture seule' }, { app: 'deux', label: 'Deux', extensions: ['.md'], quiet: true }];
  assert.deepEqual(dropOnto([one, two], ['a.md']), [['a.md', 'deux:Deux', null]], 'la grisée est laissée à l\'autre');
  assert.deepEqual(dropOnto([one], ['a.md']), [['a.md', null, 'document en lecture seule']], 'sans autre choix, la raison du grisé est dite');
  assert.deepEqual(dropOnto([{ app: FILES_APP, label: 'PDF', extensions: ['.pdf'], quiet: true }, { app: 'deux', label: 'Deux', extensions: ['.pdf'], quiet: true }], ['a.pdf']),
    [['a.pdf', `${FILES_APP}:PDF`, null]]);
});

// Le dépôt avec Word (en coulisse) et Excel (menu seulement), comme Publipostage+ les déclare, et ce que `onDrop`, `onImport` et le sélecteur reçoivent.
const EXCEL_MENU = { ...EXCEL, valeur: 'excel' }; // l'article d'un manifeste porte sa `valeur` : c'est elle qui relie un ancien nom au format d'aujourd'hui
function withWord({ entries } = {}) {
  const WORD = { app: 'publipostage', valeur: 'word', label: 'Word', extensions: ['.docx', '.docm', '.dotx', '.dotm'], quiet: true, greyed: false };
  const handlers = {};
  const log = { drops: [], imports: [], pickers: [] };
  const doc = { appended: [], body: { append: node => doc.appended.push(node) } };
  doc.createElement = () => Object.assign(new EventTarget(), { remove() {}, click() { log.pickers.push(this.accept); } });
  const zone = Object.assign(element('zone'), { ownerDocument: doc });
  const drop = new FileDrop({ root: { addEventListener: (type, fn) => { handlers[type] = fn; }, contains: () => false }, zone, may: () => true, here: () => 'Contrats',
    entries: () => entries || [WORD, EXCEL_MENU, PDF, RECEIVE], t, onDrop: (planned, folder) => log.drops.push([planned, folder]), onImport: entry => log.imports.push(entry) });
  const dropNames = names => handlers.drop({ target: plain(), dataTransfer: { types: ['Files'], files: names.map(name => ({ name })), items: [] }, preventDefault() {} });
  return { WORD, drop, log, doc, dropNames };
}

test('un `.doc` déposé part vers l\'article Word, marqué ancien format (la liste lit ses premiers octets) : plus de « n\'est pas un format que GFS sait importer »', () => {
  const { WORD, log, dropNames } = withWord();
  dropNames(['Avenant.doc', 'modele.DOT', 'a.docx']);
  const [planned] = log.drops[0];
  assert.deepEqual(planned.map(item => [item.file.name, item.entry && item.entry.label, item.legacy ? item.legacy.format : null, item.reason || null]),
    [['Avenant.doc', 'Word', 'Word', null], ['modele.DOT', 'Word', 'Word', null], ['a.docx', 'Word', null, null]]);
  assert.equal(planned[0].entry, WORD);
});

test('un ancien format dont le logiciel n\'a aucun article (pas de Publipostage+ pour Excel) garde la phrase « format inconnu » et un bouton, jamais une phrase seule', () => {
  const { log, dropNames } = withWord({ entries: [{ app: 'publipostage', valeur: 'word', label: 'Word', extensions: ['.docx'], quiet: true }, PDF] });
  dropNames(['Budget.xls']);
  const [item] = log.drops[0][0];
  assert.equal(item.reason, t('ex.drop.unknown', { name: 'Budget.xls' }));
  assert.deepEqual(item.help, { label: 'ex.imp.pickOther', accept: '.docx,.pdf' });
  assert.equal(item.entry, undefined);
});

test('un format d\'app que la liste ne garde pas (Excel sans import en coulisse) renvoie au menu « Importer » par un bouton ; l\'ancien .xls qui le précède fait de même', () => {
  const { log, dropNames } = withWord();
  dropNames(['Budget.xlsx', 'Vieux.xls']);
  const [first, second] = log.drops[0][0];
  assert.equal(first.reason, t('ex.drop.later', { name: 'Budget.xlsx' }));
  assert.deepEqual(first.help, { label: 'ex.imp.viaMenu', entry: EXCEL_MENU });
  assert.equal(second.reason, t('ex.drop.later', { name: 'Vieux.xls' }));
  assert.deepEqual(second.help, { label: 'ex.imp.viaMenu', entry: EXCEL_MENU });
});

test('un format inconnu et un dossier portent le bouton « Choisir un autre fichier… » sur toutes les extensions que « Importer » reçoit', () => {
  const { log, dropNames } = withWord();
  dropNames(['donnees.csv']);
  const [item] = log.drops[0][0];
  assert.equal(item.reason, t('ex.drop.unknown', { name: 'donnees.csv' }));
  assert.deepEqual(item.help, { label: 'ex.imp.pickOther', accept: '.docx,.docm,.dotx,.dotm,.xlsx,.xlsm,.pdf' });
});

test('le bouton d\'une ligne échouée : un autre fichier passe par le sélecteur (cliqué dans le geste) puis suit la voie d\'un dépôt dans le même dossier ; un article du menu s\'ouvre', async () => {
  const { drop, log, doc } = withWord();
  const picking = drop.pick('Archives', '.docx,.pdf');
  assert.deepEqual(log.pickers, ['.docx,.pdf'], 'le sélecteur s\'ouvre dans l\'appel même, avec les extensions de la ligne');
  doc.appended[0].files = [{ name: 'Avenant.docx' }];
  doc.appended[0].dispatchEvent(new Event('change'));
  await picking;
  assert.deepEqual(log.drops.map(([planned, folder]) => [planned.map(item => [item.file.name, item.entry.label]), folder]), [[[['Avenant.docx', 'Word']], 'Archives']]);
  drop.help({ folder: 'Archives', help: { label: 'ex.imp.viaMenu', entry: EXCEL_MENU } });
  assert.deepEqual(log.imports, [EXCEL_MENU]);
  drop.help({ folder: 'Contrats', help: { label: 'ex.imp.pickOther', accept: '.pdf' } });
  assert.equal(log.pickers.length, 2);
});

test('annuler le sélecteur d\'un autre fichier ne dépose rien', async () => {
  const { drop, log, doc } = withWord();
  const picking = drop.pick('', '.pdf');
  doc.appended[0].dispatchEvent(new Event('cancel'));
  await picking;
  assert.deepEqual(log.drops, []);
});

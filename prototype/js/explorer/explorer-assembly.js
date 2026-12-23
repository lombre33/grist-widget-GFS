// L'explorateur et ce qu'il appelle, montés pour le contrôleur (js/controller.js) : les gardiens des fichiers (les PDF de GFS, les fichiers des apps), le
// rangement (épingler, renommer, déplacer), « Partagés avec moi », la corbeille, la copie et l'explorateur lui-même. Sortis du contrôleur pour qu'il reste sous
// les 600 lignes de code de l'outil d'audit. Comme js/broker/entries.js, ce module reçoit le contrôleur et lui pose ce qu'il monte (`kept`, `filing`,
// `received`, `explorer`) ; il n'appelle que ce que le contrôleur donne en public.

import { Explorer } from './explorer.js';
import { loadAttachments } from './explorer-data.js';
import { PjFolder } from './pj-folder.js';
import { DocTools } from '../files/doc-tools.js';
import { saveText } from '../apps/dependencies-export.js';
import { Filing } from './filing.js';
import { ShortcutGestures } from './shortcut-gestures.js';
import { WatchGestures } from './watch-gestures.js';
import { LookGestures } from './look-gestures.js';
import { buildDownloads } from './download-assembly.js';
import { askLook } from './look-window.js';
import { askName, chooseFolder } from './filing-window.js';
import { folderPaths } from './explorer-model.js';
import { writeLockOf } from './explorer-write-lock.js';
import { notifyPlace } from './explorer-door.js';
import { FolderShares } from '../sharing/folder-shares.js';
import { FILES_APP, cleanName } from '../files/gfs-files.js';
import { isTable } from '../apps/doc-names.js';
import { buildAppFiles, buildKept } from '../files/file-managers.js';
import { Trash } from '../files/trash.js';
import { ImportQueue } from '../files/import-queue.js';
import { Copying } from '../files/copying.js';
import { ReceivedControl } from '../sharing/received-control.js';
import { removeShares } from '../sharing/file-shares.js';
import { settingsItems } from '../shell/settings-menu.js';
import { openAbout } from '../shell/about.js';
import { openAnnuaire } from '../shell/annuaire-entry.js';
import { openAtelier } from '../shell/atelier-entry.js';
import { openAsDocument } from '../shell/document-entry.js';
import { openGuide } from '../shell/guide-entry.js';
import { openConsole } from '../shell/console-entry.js';
import { openAddressesFor } from '../apps/addresses-control.js';
import { redirect } from '../ui/redirect.js';
import { importWork } from './import-work.js';

// Dupliquer ou mettre à la corbeille, quand seule l'app sait le faire (jamais d'impasse) : la phrase, et le bouton « Ouvrir le fichier » qui ouvre le fichier
// dans son app.
const offerToOpen = (c, file, text) => redirect({ ask: opts => c.ask(opts), t: c.t, title: c.t('imp.open.title'), message: text, label: c.t('imp.open.label'),
  go: () => c.openings.openFile(file) });

// Le propriétaire du document ? (la sonde du courtier : `GET /webhooks`, js/broker/transfer.js ; ce qu'elle ne sait pas dire compte comme « non ».)
const ownerOf = c => async () => (await c.transfer.isOwner()) === true;

// Épingler, renommer, déplacer depuis l'explorateur (js/explorer/filing.js) : les fenêtres du widget par-dessus l'explorateur, et la liste relue après chaque
// geste.
// Le dossier « Pièces jointes de Grist » (js/explorer/pj-folder.js) : il lit le schéma et les tables du document avec les interfaces de GFS, télécharge une
// pièce par
// le cadre d'envoi (le serveur refuse ce que la personne ne peut pas lire), la remet à l'ordinateur ou la donne à l'app qui lit les PDF ; l'explorateur
// redessine la vue à chaque lecture.
function buildPj(c) {
  return new PjFolder({ t: c.t, schema: () => new DocTools(c.port).schema(), fetchTable: name => c.port.doc.fetchTable(name),
    download: id => c.transfer.download(id),
    deliver: (name, blob) => saveText(c.doc, name, blob, blob.type || 'application/octet-stream'), restricted: () => !c.fullAccess,
    notice: text => c.notice(text), changed: () => { if (c.explorer) c.explorer.pjChanged(); },
    // « Lire » : l'app qui lit les PDF (js/broker/entries.js), ce qui la débloque, et l'ouverture (js/broker/openings.js)
    reader: () => c.readerOf({ type: 'pdf' }), unlock: lock => c.unlock(lock), readIn: (reader, attachment, file) =>
      c.openings.readPiece(reader, attachment, file) });
}

export function buildFiling(c) {
  const layer = opts => ({ ...opts, t: c.t, container: c.$('stage'), inertTargets: c.inertTargets });
  return new Filing({
    port: c.port, rangement: c.rangement, t: c.t, locale: () => c.locale, files: () => (c.explorer ? c.explorer.files : []),
      folders: () => c.explorer.folders, looks: () => c.explorer.looks, pinnedFolders: () => c.explorer.pinnedFolders, appName: c.appName,
    spaces: { info: () => c.spaces, owner: ownerOf(c) },
    folderShares: new FolderShares({ port: c.port, rangement: c.rangement, identity: () => c.identity, owner: ownerOf(c) }),
    here: () => (c.explorer.state.view === 'folder' ? c.explorer.state.path : ''), writeBlock: () => c.writeBlock(), notice: text => c.notice(text),
    specOf: file => ((c.manifestOf(file.app) || {}).fichiers || []).find(spec => isTable(spec, file.table)) || null,
    cleanName: file => (file.app === FILES_APP ? cleanName : undefined),
    refresh: opts => c.refreshFiles(opts), pending: c.pending, windows: { name: opts => askName(layer(opts)), folder: opts => chooseFolder(layer(opts)) },
  });
}

// Les raccourcis de fichiers : les fenêtres du widget par-dessus l'explorateur, les écritures dans la file du rangement (derrière celles qui sont parties) et
// la pile d'annulation du rangement.
const layerOf = c => opts => ({ ...opts, t: c.t, container: c.$('stage'), inertTargets: c.inertTargets });

function buildShortcuts(c, filing) {
  const layer = layerOf(c);
  return new ShortcutGestures({
    rangement: c.rangement, t: c.t, notice: text => c.notice(text), writeBlock: () => c.writeBlock(), files: () => (c.explorer ? c.explorer.files : []),
    folders: () => (c.explorer ? c.explorer.folders : []), locale: () => c.locale,
      here: () => (c.explorer.state.view === 'folder' ? c.explorer.state.path : ''),
    windows: { name: opts => askName(layer(opts)), folder: opts => chooseFolder(layer(opts)) }, queue: task => filing.queued(task), undoStack: filing.undoStack,
    refresh: opts => c.refreshFiles(opts),
  });
}

// Suivre un fichier (js/explorer/watch-gestures.js) : l'écriture dans la file du rangement et la pile d'annulation du rangement ; la cloche dit si ses
// notifications s'écrivent (js/sharing/notice-store.js).
function buildWatching(c, filing) {
  return new WatchGestures({
    rangement: c.rangement, t: c.t, notice: text => c.notice(text), writeBlock: () => c.writeBlock(), ready: () => c.notices.ready,
    comments: file => c.notices.commentsOf(file), queue: task => filing.queued(task), undoStack: filing.undoStack, refresh: opts => c.refreshFiles(opts),
  });
}

// L'apparence des dossiers de « Moi » et des espaces (js/explorer/look-gestures.js) : la fenêtre « Apparence du dossier » par-dessus l'explorateur, l'écriture
// dans la file du rangement et la pile d'annulation du rangement.
function buildLooks(c, filing) {
  const layer = layerOf(c);
  return new LookGestures({
    rangement: c.rangement, t: c.t, notice: text => c.notice(text), writeBlock: () => c.writeBlock(), looks: () => (c.explorer ? c.explorer.looks : new Map()),
    exists: path => folderPaths(c.explorer ? c.explorer.files : [], c.locale, c.explorer ? c.explorer.folders : []).includes(path),
    spaces: { info: () => c.spaces, owner: ownerOf(c) }, port: c.port, consent: () => c.ask({ title: c.t('lk.col.title'), message: c.t('lk.col.text'),
      confirmLabel: c.t('lk.col.ok'), cancelLabel: c.t('table.cancel') }),
    windows: { look: opts => askLook(layer(opts)) }, queue: task => filing.queued(task), undoStack: filing.undoStack, pending: c.pending,
      refresh: opts => c.refreshFiles(opts),
  });
}

// Les articles du menu « Réglages » (js/shell/settings-menu.js) : la langue, le thème, LanguageTool, la barre, les droits et « À propos ». Le même menu
// s'ouvre du bouton « Réglages » de l'explorateur et de celui de la barre posée sur une app (`c.settingsMenu`, js/shell/dock-assembly.js).
const settingsOf = c => () => settingsItems({
  t: c.t, language: () => ({ choice: c.language.choice, grist: c.language.grist }), onLanguage: choice => c.chooseLanguage(choice),
    onTheme: () => c.openTheme(),
  langtool: () => ({ shown: c.correcteurs.state.shown, toggle: () => c.langtool.choose() }),
  reopen: () => ({ on: c.resume.enabled, toggle: () => c.resume.toggle() }),
  place: () => c.dock.placeRow(), onAbout: () => openAbout({ t: c.t, ask: opts => c.ask(opts), whiteLabel: c.whiteLabel }),
  security: () => ({ count: c.securityCount, open: () => c.openSecurity() }),
  onAddresses: () => void openAddressesFor(c),
  manage: () => ({ why: c.rights.manage.whyNot(), open: () => void c.rights.manage.open(), notice: text => c.notice(text) }),
  index: () => ({ why: c.rights.index.why(), open: () => void c.rights.index.open(), notice: text => c.notice(text) }),
});

export function buildExplorer(c) {
  const askFor = opts => c.ask(opts);
  c.settingsMenu = settingsOf(c);
  c.kept = buildKept(c, { ask: askFor, hideNotice: () => c.hideNotice() });
  // les gardiens des fichiers : les PDF de GFS, les fichiers des apps (la corbeille et la copie les interrogent)
  c.appFiles = buildAppFiles(c, { ask: askFor });
  // la liste d'import : les fichiers déposés dans l'explorateur partent un par un (js/files/import-queue.js), la liste se relit après chacun
  c.imports = new ImportQueue({ run: importWork(c) });
  const managers = [c.kept, c.appFiles];
  const gestures = { t: c.t, notice: text => c.notice(text), refresh: () => c.refreshFiles() };
  c.filing = buildFiling(c);
  const { filing } = c;
  // la corbeille qui s'affiche d'avance (js/files/trash.js) : la liste des changements en attente, la file des écritures de rangement, les dossiers que le
  // fichier laisse
  const later = { pending: c.pending, queue: task => filing.queued(task), left: file => filing.foldersLeftBy(file), keep: file => filing.keepFoldersNow(file),
    refresh: opts => c.refreshFiles(opts) };
  // « Partagés avec moi » (js/sharing/received-control.js) : les fichiers reçus d'un autre document, grisés tant qu'ils ne sont pas acceptés.
  c.received = new ReceivedControl({
    port: c.port, t: c.t, locale: () => c.locale, container: c.$('stage'), inertTargets: c.inertTargets, typeLabel: c.typeLabel,
      notice: text => c.notice(text),
    blocked: () => c.writeBlock(), refresh: () => c.refreshFiles(), open: file => c.openings.openFile(file),
  });
  // les raccourcis de fichiers dans « Moi » (js/explorer/shortcut-gestures.js) : créés depuis le menu de toute ligne de fichier
  c.shortcuts = buildShortcuts(c, filing);
  c.watching = buildWatching(c, filing);
  c.lookGestures = buildLooks(c, filing);
  c.pjFolder = buildPj(c);
  c.downloads = buildDownloads(c, (file, text) => offerToOpen(c, file, text));
  const labelOf = file => (file.received ? c.received.typeLabel(file) : c.typeLabel(file));
  c.explorer = new Explorer({
    container: c.$('stage'), i18n: c.i18n, locale: c.locale, now: () => new Date(), appName: c.appName, received: c.received, notices: c.notices,
    typeLabel: file => (file.shortcut ? c.shortcuts.typeLabel(file, labelOf) : labelOf(file)),
      lockOf: file => (file.pj ? null : (file.shortcut ? c.shortcuts.lockOf(file) : (file.received ? c.received.lockOf(file) : c.lockOf(file)))),
    newTypes: c.newTypes, importTypes: c.importTypes, canClose: () => Boolean(c.session), notice: text => c.notice(text),
    writeLock: () => writeLockOf({ t: c.t, fullAccess: c.fullAccess, blocked: c.writeBlock() }),
    opened: { keys: () => c.opened.keys(), shown: () => c.opened.shown(c.session), remove: key => c.opened.remove(key) },
    settings: c.settingsMenu, onPlace: () => { c.resume.sync(); notifyPlace(c); },
    sharing: c.rights.sharing, links: c.rights.links, onWeight: estimate => void c.weight.open(estimate),
      alerts: ctx => [...c.weight.alerts(ctx), ...c.indexOffer.alerts()],
    onOpen: file => c.openings.openFile(file), offerOpen: (file, text) => offerToOpen(c, file, text), onNew: entry => c.openings.openNew(entry),
      onNewTab: target => (target.file ? c.newTab.openFile(target.file) : c.newTab.openPlace(target.place, target.name)),
      onImport: entry => void c.openings.importFile(entry), onDrop: (planned, folder) => c.imports.add(planned, folder), imports: c.imports,
      onTemplates: () => void c.templates.open(),
      onClose: () => c.hideExplorer(), onApps: () => void c.openModules(), onAnnuaire: () => void openAnnuaire(c), onGuide: () => void openGuide(c),
        onConsole: () => void openConsole(c),
      onAtelier: file => void openAtelier(c, file), onDocument: file => void openAsDocument(c, file),
    personal: () => Boolean(c.identity), filing, shortcuts: c.shortcuts, watching: c.watching, lookGestures: c.lookGestures, pending: c.pending, kept: c.kept,
      downloads: c.downloads.control, downloadJobs: c.downloads.jobs,
      attachments: () => loadAttachments(c.port), pj: c.pjFolder,
    trash: new Trash({ managers, ask: opts => c.ask(opts), keepFolders: file => filing.keepFoldersOf(file),
      forgetShares: file => removeShares({ port: c.port, key: file.key }), later, ...gestures }),
    copying: new Copying({ managers, file: (app, id, folder) => filing.rangeNew([{ app, file: id, pinned: false, folder }]), ...gestures }),
  });
  c.pending.onChange = () => c.explorer.repaint(); // un geste de rangement s'affiche (ou s'en va, refusé) sans attendre la lecture des fichiers
}

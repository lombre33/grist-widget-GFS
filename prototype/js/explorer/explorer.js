// L'explorateur de fichiers (cahier 4.4, 6.3) : le cadre qu'ouvre GFS pour choisir un fichier de n'importe quelle app. Il n'écrit rien lui-même. Il remplace le
// cadre (défaut 6.7, point 1) ; « Fermer » ou Échap ramène à l'app, restée vivante et cachée. Il ne connaît pas les apps : le contrôleur lui donne les
// fichiers, les noms, le grisé et ce qu'on peut créer, et reçoit « ouvrir », « nouveau » et « fermer ». Épingler, renommer et déplacer passent à `filing`
// (js/explorer/filing.js) ; supprimer, restaurer et vider la corbeille à `trash` (js/files/trash.js) ; dupliquer à `copying` (js/files/copying.js), grisé pour
// un fichier qu'aucun gardien ne copie. Les touches sont décrites dans js/explorer/explorer-keys.js, le presse-papiers (Ctrl+C, Ctrl+X, Ctrl+V) dans
// js/explorer/explorer-clipboard.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { listItems, treeRows, typeChoices, rowKey, existingPinned, pinPathOfKey } from './explorer-model.js';
import { treeFavorites, goFavorite } from './explorer-tree-favorites.js';
import { shownReceived, pendingOf, NO_RECEIVED } from '../sharing/received-files.js';
import { receivedFolders } from '../sharing/received-folders.js';
import { directFiles } from '../sharing/direct-shares.js';
import { NO_OPENED } from './opened-files.js';
import { words } from '../ui/search.js';
import { buildShell, relabel, paintBell, crumbs, tree, listHead, fileRow, folderRow, tile, emptyMessage, infoBar, trashBar, groupBar, totalBar,
  pjBox, emptyNewButton } from './explorer-view.js';
import { sumWeights } from '../weight/weight.js';
import { PiecesBox } from './explorer-pj.js';
import { NO_PJ } from './pj-folder.js';
import { pjBar } from './explorer-pj-view.js';
import { paintScope, emptyAllButton, wantsAllButton, ScopeControl } from './explorer-scope.js';
import { Removal } from './explorer-removal.js';
import { PickControl } from './explorer-pick.js';
import { Batch } from './explorer-batch.js';
import { OpenAs } from './explorer-open.js';
import { parentPath } from './explorer-keys.js';
import { Keyboard } from './explorer-keyboard.js';
import { NewTabGestures } from './explorer-newtab.js';
import { applyGroup, applyPlace } from './explorer-place.js';
import { lostSentence } from './explorer-lost.js';
import { arrivePj } from './explorer-pj-place.js';
import { UndoStack } from '../files/undo-stack.js';
import { undoable } from './explorer-undo.js';
import { Clipboard } from './explorer-clipboard.js';
import { Dragging } from './explorer-drag.js';
import { mountImports } from './explorer-drop.js';
import { RowWindow, WINDOW_FROM } from './explorer-window.js';
import { rowItems, newItems } from './explorer-menus.js';
import { blankPoint } from './explorer-context.js';
import { openBellMenu } from './explorer-bell.js';
import { openTypeMenu } from './explorer-type-menu.js';
import { shortcutTarget, showOrigin } from './explorer-origin.js';
import { openMenu, closeMenu } from '../ui/menu.js';

// Sans fichiers que GFS garde lui-même (les essais de l'explorateur seul) : aucun fichier n'est de ceux-là.
const NO_KEPT = Object.freeze({ has: () => false, extras: () => [] });
// Sans corbeille (les essais de l'explorateur seul) : aucun fichier ne peut y aller.
const NO_TRASH = Object.freeze({ handles: () => false });
// Sans copie (les essais de l'explorateur seul) : aucun fichier ne peut se copier.
const NO_COPYING = Object.freeze({ handles: () => false, copy: async () => null });

export class Explorer {
  #opts;
  #kept;
  #bin;
  #copying;
  #clipboard;
  #undo;
  #drag;
  #fileDrop; // l'import des fichiers de l'ordinateur déposés, avec la liste d'import (js/explorer/explorer-drop.js)
  #win; // la liste fenêtrée quand elle est longue (js/explorer/explorer-window.js)
  #refs;
  #files = [];
  // les fichiers et les dossiers tels que la lecture les a rendus : `#files`, `#folders`, `#pinned` et `#looks` y ajoutent les changements en attente
  #raw = { files: [], folders: [], pinned: [], looks: new Map() };
  #received = []; // les arrivées d'un autre document, telles que la lecture les a rendues
  #trashed = []; // les fichiers à la corbeille (la vue « Corbeille »)
  #notices = { items: [], unread: 0 }; // ce qu'on a donné à la personne dans le document (js/sharing/notice-store.js), pour la cloche
  #arrivals = []; // les fichiers reçus d'un autre document, refusés exceptés (la vue « Partagés avec moi », js/sharing/received-files.js)
  #folders = []; // les dossiers que la personne garde sans fichier (js/explorer/explorer-data.js)
  #pinned = []; // ceux de ses dossiers qu'elle a mis en favori (la colonne « Favori » de leur ligne d'état)
  #looks = new Map(); // l'apparence des dossiers : chemin -> { color, glyph, emoji } (js/files/folder-looks.js)
  #rows = [];
  // la clé de chaque ligne de la liste, dans l'ordre : le clavier et la sélection lisent ceci, non le DOM (une liste longue n'en construit qu'une part)
  #keys = [];
  #total = 0; // ce que pèse ce que la liste couvre, en octets (le total du pied de fenêtre)
  // La case « + pièces jointes » (js/explorer/explorer-pj.js) : son état et ses lectures.
  #pieces = new PiecesBox({
    t: (key, vars) => this.#opts.i18n.t(key, vars), hasSource: () => Boolean(this.#opts.attachments), load: () => this.#opts.attachments(),
      restricted: () => this.#restricted,
    files: () => this.#files, trashed: () => this.#trashed, changed: () => this.#renderTotal(),
  });
  // Les gestes qui font partir une ligne : corbeille, dossier supprimé, restauration (js/explorer/explorer-removal.js).
  #removal = new Removal({
    opts: () => this.#opts, view: () => this.state.view, choice: () => this.#choice, files: () => this.#files, trashed: () => this.#trashed,
      bin: () => this.#bin, keys: () => this.#keys, isOpen: () => this.isOpen,
    select: (key, focus) => this.#select(key, focus),
  });
  // Le choix d'une ou de plusieurs lignes (js/explorer/explorer-pick.js) : `state.sel` en est la ligne du clavier ; les gestes sur plusieurs lignes sont à
  // js/explorer/explorer-batch.js.
  #pick = new PickControl({ keys: () => this.#keys, rows: () => this.#rows, list: () => this.#refs.list, rowFor: key => this.#rowFor(key),
    choice: () => this.#choice !== null, notice: text => this.#opts.notice(text), t: (key, vars) => this.#opts.i18n.t(key, vars),
      info: () => this.#renderInfo() });
  #batch = new Batch({ opts: () => this.#opts, view: () => this.state.view, choice: () => this.#choice !== null, files: () => this.#files,
    trashed: () => this.#trashed, fileFor: key => this.#fileFor(key), kept: () => this.#kept,
    rows: () => this.#rows, keys: () => this.#keys, bin: () => this.#bin, copying: () => this.#copying, undo: () => this.#undo,
      clipboard: () => this.#clipboard,
    isOpen: () => this.isOpen, select: (key, focus) => this.#select(key, focus), host: () => this.root });
  // Ce que « Ouvrir » fait de chaque ligne (js/explorer/explorer-open.js).
  #opener = new OpenAs({ t: (key, vars) => this.#opts.i18n.t(key, vars), appName: id => this.#opts.appName(id), view: () => this.state.view,
    choice: () => this.#choice !== null, kept: () => this.#kept, shared: () => this.#shared, pjReader: file => this.#pjf.reader(file),
      targetOf: file => this.#targetOf(file) });
  // « Ce dossier, ou partout » (js/explorer/explorer-scope.js)
  #scope = new ScopeControl({ state: () => this.state, pj: () => this.#pjf, redraw: () => { this.#renderCrumbs(); this.#renderList(); } });
  #loading = false;
  #problems = [];
  #restricted = false;
  #choice = null; // le mode choix (enterChoice) : { title, accept(file), onPick(file), onCancel() }, ou null
  #beforeChoice = null; // où la personne en était avant le mode choix
  // Trois tris : celui des dossiers et des favoris (par nom), ceux de Récents et de la corbeille (par date, la plus récente d'abord : le fichier qu'on vient de
  // supprimer est en haut).
  state = {
    view: 'folder', path: '', group: null, open: new Set(), display: 'list', sort: { key: 'name', dir: 1 }, recentSort: { key: 'mod', dir: -1 },
      trashSort: { key: 'mod', dir: -1 }, sharedSort: { key: 'mod', dir: -1 }, type: 'all', q: '', sel: null,
  };

  // Les touches (js/explorer/explorer-keyboard.js) : ce que chacune fait de la ligne choisie.
  #keyboard = new Keyboard({
    root: () => this.root, state: () => this.state, search: () => this.#refs.search, list: () => this.#refs.list, filtering: () => this.#filtering,
    keys: () => this.#keys, choice: () => this.#choice, opts: () => this.#opts, undo: () => this.#undo, clipboard: () => this.#clipboard,
      removal: () => this.#removal,
    select: (key, focus) => this.#select(key, focus), rowFor: key => this.#rowFor(key), activate: key => this.#activate(key),
      rename: key => this.#renameKey(key), newTab: key => this.#newTab.open(key), pick: () => this.#pick, batch: () => this.#batch,
    rowMenu: (key, anchor) => this.#rowMenu(key, anchor), goParent: event => this.#goParent(event),
    searched: () => { this.#renderCrumbs(); this.#renderList(); }, requestClose: () => this.#requestClose(),
  });

  // « Ouvrir dans un nouvel onglet » : le clic molette, Ctrl+clic, Ctrl+Entrée et l'article du menu (js/explorer/explorer-newtab.js).
  #newTab = new NewTabGestures({ files: () => this.#files, view: () => this.state.view, shortcutTarget: file => this.#targetOf(file),
    choice: () => Boolean(this.#choice),
    opts: () => this.#opts });

  // opts : { container, i18n, locale, now(), appName(id), typeLabel(file), lockOf(file), newTypes(), importTypes(), onOpen(file), onNew(entry),
  //   onImport(entry), onDrop(planned, folder) (des fichiers de l'ordinateur déposés : js/explorer/explorer-drop.js), imports (la liste d'import :
  //   js/files/import-queue.js), onTemplates(), onClose(), onApps(), onAnnuaire(), onGuide(), onAtelier(file | null) (le fichier choisi dans la liste, ou
  //   rien), canClose(), notice(text),
  //          settings() → les articles du menu « Réglages » (js/shell/settings-menu.js : langue, thème, position de la barre, « À propos »),
  //          alerts({ detail }) → [élément] (le bandeau d'erreur du poids du document, rien sous la limite ; `detail()` ouvre le poids exact),
  //          onWeight({ list, pj }) (le total du pied ouvre la fenêtre « Poids du document » : la liste en octets et, case cochée et lue, les pièces jointes),
  //          personal() → le rangement est-il à la personne seule ?,
  //          filing: { togglePin(file), togglePinFolder(path), rename(file), moveFile(file), renameFolder(path), moveFolder(path), moveFileTo(file, dossier),
  //          moveFolderTo(path, dossier) },
  //          shortcuts?: les raccourcis de fichiers (js/explorer/shortcut-gestures.js) : { whyNot(file), create(file), rename(file), remove(file) },
  //          lookGestures?: l'apparence des dossiers (js/explorer/look-gestures.js) : { whyNot(path) -> phrase | null, change(path) },
  //          kept?: les fichiers que GFS garde lui-même (js/files/kept-files.js) : { has(file), openAs(file) -> { label, icon, greyed }, opensIn(file),
  //          extras(file)
  //          -> [article de menu] },
  //          trash?: la corbeille (js/files/trash.js) : { handles(file), appLockOf?(file) -> { text } | null (l'app doit être ouverte), move(file),
  //          restore(file),
  //          purge(file), empty(files) } (chaque geste rend une promesse, vraie quand il a abouti),
  //          copying?: la copie (js/files/copying.js) : { handles(file), appLockOf?(file) -> { text } | null, copy(file, dossier) -> Promise<{ key, name } |
  //          null> }
  //          },
  //          pending?: les gestes de rangement affichés avant d'être écrits (js/explorer/pending.js : `apply({ files, folders })`), posés sur ce que la lecture
  //          a rendu,
  //          attachments?() -> Promise<{ data } | { error }> : la table des pièces jointes de Grist (js/explorer/explorer-data.js, `loadAttachments`), lue
  //          quand la case
  //          « + pièces jointes » est cochée ; sans elle, la case est grisée }
  constructor(opts) {
    this.#opts = opts;
    // `state.sel` est la ligne du clavier du choix : lire donne cette ligne, écrire la choisit seule (une clé) ou vide le choix (null).
    Object.defineProperty(this.state, 'sel', { get: () => this.#pick.picks.cursor, set: key => this.#pick.picks.choose(key), enumerable: true });
    this.#kept = opts.kept || NO_KEPT;
    // Ctrl+Z (js/files/undo-stack.js) : la pile du rangement (js/explorer/filing.js), ou la sienne ; la corbeille et la copie y déposent de quoi se défaire
    // (js/explorer/explorer-undo.js).
    this.#undo = (opts.filing && opts.filing.undoStack) || new UndoStack({ t: opts.i18n.t, notice: text => opts.notice(text) });
    const guarded = undoable({
      stack: this.#undo, bin: opts.trash || NO_TRASH, copying: opts.copying || NO_COPYING, trashed: () => this.#trashed, live: () => this.#files,
        t: opts.i18n.t, appName: id => opts.appName(id), reveal: key => this.#reveal(key),
    });
    this.#bin = opts.trash ? guarded.bin : NO_TRASH;
    this.#copying = opts.copying ? guarded.copying : NO_COPYING;
    this.#clipboard = new Clipboard({
      t: opts.i18n.t, notice: text => opts.notice(text), appName: id => opts.appName(id), file: key => this.#files.find(item => item.key === key),
        offerOpen: opts.offerOpen ? (file, text) => opts.offerOpen(file, text) : undefined,
        where: () => ({ view: this.state.view, path: this.state.path }),
      reveal: key => this.#reveal(key), copying: this.#copying, filing: opts.filing, undo: this.#undo, revealMany: keys => this.#pick.revealMany(keys),
    });
    const { root, refs } = buildShell(opts.i18n);
    this.root = root;
    this.#refs = refs;
    opts.container.append(root);
    // Le glisser-déposer (js/explorer/explorer-drag.js) : une ligne se dépose sur un dossier du volet, du fil d'Ariane ou de la liste ; hors corbeille et hors
    // choix.
    this.#drag = new Dragging({ root, may: () => this.#listMoves,
      file: key => this.#files.find(item => item.key === key), moveTo: (key, path) => this.#clipboard.moveTo(key, path),
      picked: key => this.#pick.rowKeys(key), moveMany: (keys, path) => this.#clipboard.moveMany(keys, path),
      label: n => opts.i18n.t('multi.info', { n }), expand: path => { this.state.open.add(path); this.#renderTree(); } });
    // Un fichier de l'ordinateur déposé entre dans la liste d'import (js/explorer/explorer-drop.js), au même endroit : mêmes vues, mêmes cibles.
    this.#fileDrop = mountImports({ root, refs, opts, may: () => this.#listMoves, here: () => (this.state.view === 'folder' ? this.state.path : ''),
      list: refs.list });
    this.#win = new RowWindow({ scroll: refs.scroll, list: refs.list, held: () => this.#drag.holding,
      onPaint: () => { this.#roving(); this.#drag.mark(refs.list); } });
    this.#bind();
    this.render();
  }

  get isOpen() { return !this.root.hidden; }

  // La liste reçoit un glissement (une ligne qu'on déplace, un fichier qu'on importe) : pas à la corbeille, ni dans « Partagés avec moi », ni pendant un choix.
  get #listMoves() { return !this.#choice && !['trash', 'shared', 'pj'].includes(this.state.view); }

  // Va à l'endroit que la reprise après un rechargement a retenu (js/explorer/explorer-place.js, js/broker/resume.js). `key` : la ligne qui prend ensuite le
  // clavier (l'appel `montrer` d'une app, contrats 5.4, point 26).
  goTo(place, key = null) {
    applyPlace(this.state, place);
    this.#refs.search.value = '';
    this.render();
    if (key) this.#reveal(key);
    if (this.state.view === 'pj') void arrivePj({ pjf: this.#pjf, state: this.state, changed: () => this.pjChanged() });
  }

  get files() { return this.#files; }

  get folders() { return this.#folders; }

  get pinnedFolders() { return this.#pinned; }

  // L'apparence des dossiers telle que la vue la montre (chemin -> { color, glyph, emoji }) : celle que la lecture a rendue, avec les gestes en attente.
  get looks() { return this.#looks; }

  // Les fichiers que la liste peut montrer : tous, ou, en mode choix, ceux que la demande de l'app laisse passer.
  // Les arrivées d'un autre document que « Favoris » et le volet peuvent montrer : aucune pendant le choix d'un fichier par une app.
  get #favArrivals() { return this.#choice ? [] : this.#arrivals; }
  get #pool() { return this.#choice ? this.#files.filter(this.#choice.accept) : this.#files; }

  // Les dossiers sans fichier que la liste montre : tous, sauf en mode choix (il n'y a rien à y choisir).
  get #spare() { return this.#choice ? [] : this.#folders; }

  // « Partagés avec moi » : ce que la vue demande pour les arrivées d'un autre document (js/sharing/received-control.js), ou rien pour les essais de
  // l'explorateur seul.
  get #shared() { return this.#opts.received || NO_RECEIVED; }

  // « Ouverts » : ce que la vue demande (js/explorer/opened-files.js : `keys()`, `shown()` le fichier que l'app affiche, `remove(key)`), ou rien pour les
  // essais de l'explorateur seul ; les fichiers vivants qui y sont, à jour.
  // « Pièces jointes de Grist » (js/explorer/pj-folder.js) : ce que la vue lit dans les cellules du document, ou rien pour les essais de l'explorateur seul.
  get #pjf() { return this.#opts.pj || NO_PJ; }

  get #openedSource() { return this.#opts.opened || NO_OPENED; }

  get #opened() { const keys = new Set(this.#openedSource.keys()); return this.#pool.filter(file => keys.has(file.key)); }

  // Ce que la vue montre : les fichiers de la corbeille dans la corbeille, les arrivées d'un autre document dans « Partagés avec moi », les fichiers ouverts
  // dans « Ouverts », sinon les fichiers vivants.
  get #shown() {
    const { view } = this.state;
    return view === 'trash' ? this.#trashed : view === 'shared' ? [...this.#arrivals, ...directFiles(this.#pool)] : view === 'opened' ? this.#opened :
      view === 'pj' ? this.#pjf.files() : this.#pool;
  }

  // `files` : les fichiers vivants ; `trashed` : ceux qui sont à la corbeille ; `folders` : les dossiers gardés sans fichier ; `received` : les arrivées d'un
  //   autre document, tous états (js/explorer/explorer-data.js) ; `looks` : l'apparence des dossiers, `pinned` : les dossiers en favori (ceux d'avant quand la
  //   lecture n'en dit rien).
  setFiles(files, trashed = [], folders = [], received = [], looks = this.#raw.looks, pinned = this.#raw.pinned) {
    this.#show(files, trashed, folders, received, looks, pinned);
    this.#pieces.filesChanged();
    if (this.isOpen) {
      this.render();
      this.#pieces.reread(); // cochée de départ : lue derrière la liste, et seulement quand l'explorateur se voit (`open` relit à son ouverture)
    }
  }

  // Les listes que la vue montre : celles que la lecture a rendues, avec par-dessus les gestes de rangement qui s'affichent avant d'être écrits
  // (js/explorer/pending.js).
  #show(files, trashed, folders, received, looks = new Map(), pinned = []) {
    this.#raw = { files, folders, looks, pinned };
    this.#received = received;
    const shown = this.#opts.pending ? this.#opts.pending.apply(this.#raw) : this.#raw;
    this.#files = shown.files;
    this.#trashed = trashed;
    this.#folders = shown.folders;
    this.#pinned = shown.pinned || [];
    this.#looks = shown.looks;
    this.#arrivals = shownReceived(received);
    // le dossier reçu n'a plus de fichier montré (tous refusés)
    if (this.state.group && !receivedFolders(this.#arrivals).folders.some(folder => folder.id === this.state.group)) this.state.group = null;
  }

  // Les arrivées d'un autre document ont changé pendant que l'explorateur est ouvert (js/sharing/sync-service.js, `whenReceived`) : seule leur liste se
  // remplace, le reste ne bouge pas.
  setReceived(received) { this.setFiles(this.#raw.files, this.#trashed, this.#raw.folders, received, this.#raw.looks, this.#raw.pinned); }

  // Ce qu'on a donné à la personne a changé (js/sharing/notice-store.js) : la pastille de la cloche suit, rien d'autre ne bouge.
  setNotices(state) {
    this.#notices = state;
    if (this.isOpen) paintBell(this.#refs, this.#opts.i18n.t, this.#bellCount(), this.#choice !== null);
  }

  #bellCount() { return pendingOf(this.#arrivals).length + this.#notices.unread; }

  // Un changement de rangement s'affiche ou s'en va avant qu'une lecture n'arrive (js/explorer/pending.js) : la liste se redessine d'après la dernière lecture.
  repaint() {
    this.#show(this.#raw.files, this.#trashed, this.#raw.folders, this.#received, this.#raw.looks, this.#raw.pinned);
    if (this.isOpen) this.render();
  }

  // `restricted` : GFS n'a pas l'accès complet, la liste est vide pour cette raison et non parce qu'il n'y a aucun fichier.
  setStatus({ loading = false, problems = [], restricted = false }) {
    this.#loading = loading;
    this.#problems = problems;
    this.#restricted = restricted;
    if (this.isOpen) this.#renderList();
  }

  open() {
    this.root.hidden = false;
    this.render();
    this.#pieces.reread();
    const row = this.#refs.list.querySelector('[tabindex="0"]');
    (row || this.#refs.search).focus({ preventScroll: true });
  }

  close() {
    closeMenu();
    this.#clipboard.clear();
    this.#drag.reset();
    this.#fileDrop.reset();
    this.root.hidden = true;
  }

  // Le mode choix (contrats 5.4, point 2) : une app a demandé à la personne de désigner un fichier. L'explorateur ne montre que ceux que `accept` laisse
  // passer, « Ouvrir » devient « Choisir », « Fermer » « Annuler » et « Nouveau » est grisé ; `onPick(file)` reçoit le fichier désigné (double-clic, Entrée,
  // « Choisir »), `onCancel()` l'abandon (Annuler, Échap). `exitChoice` rend l'explorateur comme la personne l'avait laissé.
  enterChoice(choice) {
    if (!this.#choice) this.#beforeChoice = this.#place();
    this.#choice = choice;
    Object.assign(this.state, { view: 'folder', path: '', q: '', type: 'all', sel: null });
    this.#refs.search.value = '';
    this.root.classList.add('ex--choose');
    this.#labelChoice();
    if (this.isOpen) this.render();
  }

  exitChoice() {
    if (!this.#choice) return;
    this.#choice = null;
    Object.assign(this.state, this.#beforeChoice);
    this.#refs.search.value = this.state.q;
    this.root.classList.remove('ex--choose');
    const { openBtn, newBtn } = this.#refs;
    openBtn.classList.remove('primary');
    newBtn.removeAttribute('aria-disabled');
    newBtn.removeAttribute('title');
    relabel(this.#refs, this.#opts.i18n);
    if (this.isOpen) this.render();
  }

  #place() {
    const { view, path, q, type, sel } = this.state;
    return { view, path, q, type, sel };
  }

  #labelChoice() {
    const { t } = this.#opts.i18n;
    const { title, openBtn, closeBtn, newBtn } = this.#refs;
    title.replaceChildren(icon('link'), this.#choice.title || t('ex.choose.title'));
    openBtn.textContent = t('ex.choose.pick');
    openBtn.classList.add('primary');
    closeBtn.textContent = t('ex.choose.cancel');
    newBtn.setAttribute('aria-disabled', 'true');
    newBtn.title = t('ex.choose.newOff');
  }

  // La langue de GFS a changé : les textes du cadre fixe se réécrivent, et tout le reste se redessine dans la nouvelle langue (dates comprises).
  relocalize({ i18n, locale }) {
    this.#opts = { ...this.#opts, i18n, locale };
    closeMenu();
    relabel(this.#refs, i18n);
    if (this.#choice) this.#labelChoice();
    if (this.isOpen) this.render();
  }

  // ---------- état ----------

  #sort() { return ({ recent: this.state.recentSort, trash: this.state.trashSort, shared: this.state.sharedSort })[this.state.view] || this.state.sort; }

  get #filtering() { return words(this.state.q).length > 0 || this.state.type !== 'all'; }

  #ctx(extra = {}) {
    const { state } = this;
    return {
      t: this.#opts.i18n.t, state, locale: this.#opts.locale, now: this.#opts.now(), appName: this.#opts.appName, typeLabel: this.#opts.typeLabel,
      lockOf: this.#opts.lockOf, lookOf: path => this.#looks.get(path) || null, opensIn: file => this.#opener.opensIn(file), sort: this.#sort(),
        filtering: this.#filtering,
        favCount: this.#pool.filter(file => file.pinned && !file.shortcut).length + existingPinned(this.#pool, this.#pinned, this.#spare, !this.#choice,
          this.#favArrivals).length,
        totalFiles: this.#pool.filter(file => !file.shortcut).length,
      openedCount: this.#opened.length, shownKey: this.#openedSource.shown(), trashCount: this.#trashed.length, sharedPending: pendingOf(this.#arrivals).length,
        selected: this.#pick.soleRow(), picks: this.#pick.picks, multi: this.#pick.facts(), personal: this.#opts.personal(), choosing: this.#choice !== null,
          total: this.#total, pj: this.#pieces.facts(), pjf: this.#pjf.facts(),
          ...extra,
    };
  }

  // ---------- dessin ----------

  render() {
    this.#renderHead();
    this.#renderCrumbs();
    this.#renderTree();
    this.#renderList();
    if (this.#opts.onPlace) this.#opts.onPlace(); // la reprise retient l'endroit (elle n'écrit que ce qui change)
  }

  #renderHead() {
    const { state } = this;
    const { t } = this.#opts.i18n;
    const { viewList, viewTiles, typeBtn, closeBtn } = this.#refs;
    for (const [button, mode] of [[viewList, 'list'], [viewTiles, 'tiles']]) {
      const on = state.display === mode;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
    const choice = state.type === 'all' ? null : this.#types().find(item => item.value === state.type);
    typeBtn.replaceChildren(...(choice ? [h('span', { class: 'tyi', 'data-fam': choice.known ? choice.family : null }, icon(choice.icon))] : []),
      choice ? choice.label : t('ex.allTypes'), icon('chev-down'));
    // « Fermer » ramène à l'app ouverte, « Annuler » (un choix de fichier) à celle qui l'attendait ; sans l'une ni l'autre il ne ferait rien : il se cache
    // (décidé le 12/11). Échap garde son explication.
    closeBtn.hidden = !this.#choice && !this.#opts.canClose();
    paintBell(this.#refs, t, this.#bellCount(), this.#choice !== null);
  }

  #renderCrumbs() { const ctx = this.#ctx(); this.#refs.crumbs.replaceChildren(...crumbs(ctx)); paintScope(this.#refs.scope, ctx); }

  #renderTree() {
    const top = this.#refs.tree.scrollTop;
    const favRows = treeFavorites(this.#pool, this.#pinned, this.#spare, !this.#choice, this.#favArrivals, this.#opts.locale);
    this.#refs.tree.replaceChildren(...tree(this.#ctx({ favRows, treeRows: treeRows(this.#pool, this.state.open, this.#opts.locale, this.#spare) })));
    this.#refs.tree.scrollTop = top;
  }

  #renderList() {
    const { list, scroll, empty, notices } = this.#refs;
    const top = scroll.scrollTop;
    const focused = this.#focusedKey();
    const result = listItems(this.#shown, { ...this.state, sort: this.#sort() },
      { locale: this.#opts.locale, typeLabel: this.#opts.typeLabel, spare: this.state.view === 'pj' ? this.#pjf.folders() : this.#spare,
        pinned: this.#pinned, lost: !this.#choice, arrivals: this.#favArrivals });
    this.#rows = result.rows;
    this.#total = sumWeights(result.covered);
    this.#keys = this.#rows.map(rowKey);
    this.#pick.reconcile(); // ce que la liste ne montre plus sort du choix
    const ctx = this.#ctx();
    const tiles = this.state.display === 'tiles';
    list.classList.toggle('is-tiles', tiles);
    this.#paintRows(ctx, tiles, result.flat);
    // le poids du document dépasse la limite (js/weight/weight-alert.js)
    const alerts = this.#opts.alerts ? this.#opts.alerts({ detail: () => this.#openWeight() }) : [];
    notices.replaceChildren(...alerts, ...this.#problems.map(text => h('div', { class: 'banner', role: 'alert' }, icon('warning'), text)), ...this.#bars(ctx));
    const message = this.#loading ? this.#opts.i18n.t('ex.loading') : (this.#rows.length ? '' :
      (this.#restricted ? this.#opts.i18n.t('ex.emptyNoAccess') : emptyMessage(ctx)));
    empty.textContent = message;
    empty.hidden = !message;
    if (message && !this.#choice && message === this.#opts.i18n.t('ex.emptyAll')) empty.append(' ', emptyNewButton(this.#opts.i18n.t, () => this.#newMenu()));
    else if (message && !this.#loading && !this.#restricted && wantsAllButton(ctx)) empty.append(' ', emptyAllButton(ctx, () => this.#scope.set(true)));
    scroll.scrollTop = top;
    this.#win.paint();
    this.#roving();
    this.#renderInfo();
    this.#renderTotal();
    if (focused) this.#focusKey(focused);
  }

  // Les lignes (ou les vignettes) de la liste : toutes, ou, quand elles sont nombreuses, seulement celles qu'on voit (js/explorer/explorer-window.js).
  #paintRows(ctx, tiles, flat) {
    const { list } = this.#refs;
    const rows = this.#rows;
    const one = row => (tiles ? tile(ctx, row) : (row.kind === 'folder' ? folderRow(ctx, row) : fileRow(ctx, row.file, flat)));
    if (rows.length > WINDOW_FROM) {
      this.#win.mount({ body: tiles ? h('div', { class: 'th-grid is-windowed' }) : h('div', { class: 'ex-rows', role: 'rowgroup' }), count: rows.length,
        build: index => one(rows[index]), head: tiles ? null : listHead(ctx), rowIndexFrom: tiles ? null : 2 });
      return;
    }
    this.#win.release();
    const cards = rows.map(one);
    list.replaceChildren(...(tiles ? [h('div', { class: 'th-grid' }, ...cards)] : [listHead(ctx), ...cards]));
    this.#drag.mark(list);
  }

  // La ligne `key` en élément, construite et amenée à l'écran quand la liste est fenêtrée ; null si la liste ne l'a pas.
  #rowFor(key) {
    const index = this.#keys.indexOf(key);
    return (index >= 0 && this.#win.reveal(index)) || [...this.#refs.list.querySelectorAll('[data-key]')].find(row => row.dataset.key === key) || null;
  }

  // Redessiner la liste ne doit pas faire perdre la ligne où se trouve le clavier, ni celle dont un bouton l'a (l'étoile, « Plus d'actions »).
  #focusedKey() {
    const active = this.root.ownerDocument.activeElement;
    const row = active && this.#refs.list.contains(active) ? active.closest('[data-key]') : null;
    return row ? row.dataset.key : null;
  }

  #focusKey(key) {
    const row = [...this.#refs.list.querySelectorAll('[data-key]')].find(item => item.dataset.key === key) || this.#refs.list.querySelector('[tabindex="0"]');
    // Une liste sans ligne (un dossier vide) garde le clavier : Retour arrière y ramène au dossier parent.
    (row || this.#refs.list).focus({ preventScroll: true });
  }

  #renderInfo() {
    const ctx = this.#ctx();
    this.#refs.info.replaceChildren(infoBar(ctx));
    const open = this.#opener.openAs(ctx.selected && (ctx.selected.file || (ctx.selected.lost && ctx.selected)));
    // Grisé mais cliquable : sans fichier choisi le clic ne fait rien, devant un PDF dont l'app n'est pas prête il dit ce qui la débloque, devant plusieurs
    // lignes il dit d'en choisir une (à la corbeille, il les restaure toutes).
    this.#refs.openBtn.setAttribute('aria-disabled', String(ctx.selected ? open.greyed : !(ctx.multi && this.state.view === 'trash')));
    // « Ouvrir » devient « Lire » ou « Télécharger » devant un fichier que GFS garde ; en mode choix, le bouton garde son mot (« Choisir »).
    if (!this.#choice) this.#refs.openBtn.textContent = open.label;
  }

  // Une seule ligne dans l'ordre de tabulation : la ligne choisie, sinon la première.
  #roving() {
    const rows = [...this.#refs.list.querySelectorAll('[data-key]')];
    const chosen = rows.find(row => row.dataset.key === this.state.sel) || rows[0];
    for (const row of rows) row.tabIndex = row === chosen ? 0 : -1;
  }

  #types() { return typeChoices(this.#shown.filter(file => !file.shortcut), this.#opts.typeLabel); }

  // ---------- la case « + pièces jointes » ----------

  // Un clic sur le total : la fenêtre « Poids du document » (js/weight/weight-window.js), avec ce que le total montre à cet instant, et de quoi lire le poids
  // de toutes les pièces jointes (`attachments`, pour sa ligne « Pièces jointes »).
  #openWeight() {
    const pj = this.#pieces.facts();
    const estimate = { list: this.#total, pj: pj.on && pj.ready ? { bytes: pj.bytes, count: pj.count } : null, attachments: () => this.#pieces.totals() };
    if (this.#opts.onWeight) this.#opts.onWeight(estimate);
  }

  #renderTotal() {
    const ctx = this.#ctx();
    this.#refs.total.replaceChildren(...totalBar(ctx));
    pjBox(this.#refs, ctx);
  }

  // Un clic sur la case : grisée, il dit pourquoi ; sinon il coche ou décoche.
  #onPj(event) {
    const grey = this.#pieces.toggle(this.#refs.pjInput.checked);
    if (grey) { event.preventDefault(); this.#opts.notice(grey); }
  }

  // ---------- gestes ----------

  #bind() {
    const { search, viewList, viewTiles, typeBtn, newBtn, openBtn, closeBtn, appsBtn, settingsBtn, pjInput, crumbs: crumbsNav, tree: treeNav, list,
      scroll, notices } = this.#refs;
    search.addEventListener('input', () => this.#scope.typed(search.value));
    this.#refs.scope.addEventListener('click', () => this.#scope.toggle());
    appsBtn.addEventListener('click', () => this.#opts.onApps());
    this.#refs.annuaireBtn.addEventListener('click', () => this.#opts.onAnnuaire());
    this.#refs.guideBtn.addEventListener('click', () => this.#opts.onGuide());
    this.#refs.atelierBtn.addEventListener('click', () => this.#opts.onAtelier(this.#pick.atelierFiles(key => this.#fileFor(key))));
    settingsBtn.addEventListener('click', () => this.#settingsMenu());
    this.#refs.bellBtn.addEventListener('click', () => this.#bellMenu());
    this.#refs.total.addEventListener('click', () => this.#openWeight());
    this.#pick.bind(this.#refs.info, this.#refs.scroll);
    pjInput.addEventListener('click', event => this.#onPj(event));
    viewList.addEventListener('click', () => this.#setDisplay('list'));
    viewTiles.addEventListener('click', () => this.#setDisplay('tiles'));
    typeBtn.addEventListener('click', () => this.#typeMenu());
    newBtn.addEventListener('click', () => this.#newMenu());
    openBtn.addEventListener('click', () => this.#openSelected());
    closeBtn.addEventListener('click', () => this.#requestClose());
    crumbsNav.addEventListener('click', event => {
      const link = event.target.closest('[data-path], [data-view], [data-pj]'); if (link && link.dataset.view) this.#goView(link.dataset.view);
      else if (link && link.dataset.pj !== undefined) this.#goView('pj', link.dataset.pj);
      else if (link) this.#goFolder(link.dataset.path); });
    treeNav.addEventListener('click', event => this.#onTree(event));
    this.#newTab.bind(list, treeNav);
    list.addEventListener('click', event => this.#onList(event));
    list.addEventListener('dblclick', event => {
      const row = event.target.closest('[data-key]');
      if (row && !event.target.closest('button') && !(event.ctrlKey || event.metaKey || event.shiftKey)) this.#activate(row.dataset.key);
    });
    list.addEventListener('keydown', event => this.#keyboard.onList(event));
    scroll.addEventListener('contextmenu', event => this.#onContext(event));
    this.root.addEventListener('dragend', () => this.#win.settle());
    notices.addEventListener('click', event => {
      if (event.target.closest('[data-empty-trash]')) void this.#removal.emptyTrash();
      else if (event.target.closest('[data-pj-retry]')) void this.#pjf.retry(this.state.path);
      else if (event.target.closest('[data-answer-folder]')) void this.#askFolder(this.state.group); });
    // Échap sur le document : il ferme aussi quand le focus est tombé sur le fond (clic dans une zone vide, liste redessinée). Un menu ou une
    // fenêtre qui l'a pris pour lui (preventDefault, stopPropagation) passe avant.
    this.root.ownerDocument.addEventListener('keydown', event => { if (this.isOpen) this.#keyboard.onDocument(event); });
  }

  #setDisplay(mode) { this.state.display = mode; this.#renderHead(); this.#renderList(); }

  #goFolder(path) {
    applyPlace(this.state, { view: 'folder', path });
    this.#refs.search.value = '';
    this.render();
  }

  // Les barres sous le fil d'Ariane : la corbeille (« Vider »), un dossier reçu qui a des fichiers à accepter (« Accepter le dossier »).
  #bars(ctx) {
    if (this.state.view === 'pj') return pjBar(ctx);
    if (this.state.view === 'trash' && this.#trashed.length) return [trashBar(ctx)];
    const folder = this.state.view === 'shared' && this.state.group ? receivedFolders(this.#arrivals).folders.find(each => each.id === this.state.group) : null;
    return folder && folder.pending ? [groupBar(ctx, folder)] : [];
  }

  // Entrer dans un dossier reçu d'un autre document (« Partagés avec moi ») : ses fichiers seuls, le fil d'Ariane le dit.
  #goGroup(id) {
    applyGroup(this.state, id);
    this.#refs.search.value = '';
    this.render();
  }

  // La question d'un dossier reçu : un oui ou un non pour tous ses fichiers à accepter (js/sharing/received-control.js).
  async #askFolder(id) {
    const folder = receivedFolders(this.#arrivals).folders.find(each => each.id === id);
    if (!folder || !(await this.#shared.askFolder(folder))) return;
    this.#refs.list.querySelector('[data-key][tabindex="0"]')?.focus(); // la barre et son bouton ont disparu avec la réponse : le clavier reprend dans la liste
  }

  // `path` ne vaut que dans « Pièces jointes de Grist » (js/explorer/pj-folder.js) : le dossier qu'on ouvre depuis cette vue. Sans lui (le volet, le premier
  // étage du fil d'Ariane) on entre : le schéma se lit, jamais les données ; ouvrir un dossier lit la table qu'il nomme, une seule ; remonter à la racine ne
  // relit rien.
  #goView(view, path = null) {
    if (['trash', 'shared', 'pj'].includes(view) && this.#choice) { this.#opts.notice(this.#opts.i18n.t('ex.choose.newOff')); return; }
    Object.assign(this.state, { view, group: null, q: '', type: 'all', sel: null }, view === 'pj' ? { path: path ?? '' } : {});
    this.#refs.search.value = '';
    this.render();
    if (view === 'pj' && path !== '') void (path ? this.#pjf.visit(path) : this.#pjf.enter());
  }

  // Une lecture du dossier « Pièces jointes de Grist » a fini : la vue se redessine, si c'est elle qu'on regarde.
  pjChanged() { if (this.isOpen && this.state.view === 'pj') this.render(); }

  // Le fichier d'une ligne (un fichier vivant, ou une pièce jointe de Grist), pour « Atelier PDF » ; null pour un dossier.
  #fileFor(key) {
    return this.#files.find(item => item.key === key) || (this.state.view === 'pj' ? this.#pjf.files().find(item => item.key === key) : null) || null;
  }

  #onTree(event) {
    const toggle = event.target.closest('[data-toggle]');
    if (toggle) {
      const path = toggle.dataset.toggle;
      if (this.state.open.has(path)) this.state.open.delete(path); else this.state.open.add(path);
      this.#renderTree();
      return;
    }
    const row = event.target.closest('.tr-row');
    if (!row) return;
    if (row.dataset.view) this.#goView(row.dataset.view);
    else if (row.dataset.fav !== undefined) goFavorite(row.dataset.fav, row.title,
      { folder: path => this.#goFolder(path), group: id => this.#goGroup(id), notice: this.#opts.notice });
    else this.#goFolder(row.dataset.path);
  }

  #onList(event) {
    const sort = event.target.closest('[data-sort]');
    const pin = event.target.closest('[data-pin]');
    const restore = event.target.closest('[data-restore]');
    const more = event.target.closest('[data-menu]');
    const row = event.target.closest('[data-key]');
    if (sort) this.#setSort(sort.dataset.sort);
    else if (pin) this.#togglePin(pin.dataset.pin);
    else if (restore) void this.#removal.restore(restore.dataset.restore);
    else if (more) this.#rowMenu(more.dataset.menu, more);
    else if (row) this.#pick.click(event, row.dataset.key);
  }

  #setSort(key) {
    const sort = this.#sort();
    if (sort.key === key) sort.dir = -sort.dir;
    else { sort.key = key; sort.dir = key === 'mod' || key === 'poids' ? -1 : 1; } // la date et le poids : le plus récent, le plus lourd d'abord
    this.#renderList();
  }

  // Choisir une ligne sans redessiner la liste : un double-clic a besoin de ses deux clics sur la même ligne.
  #select(key, focus) { this.#pick.choose(key, focus); }

  // Retour arrière : le dossier parent ; depuis Récents, Favoris ou la corbeille, la racine ; à la racine, rien.
  #goParent(event) {
    const { view, path, group } = this.state;
    if (view === 'folder' && path === '') return;
    event.preventDefault();
    if (view === 'pj' && path) { this.#goView('pj', parentPath(path)); return; }
    if (view === 'shared' && group) this.#goView('shared');
    else this.#goFolder(view === 'folder' ? parentPath(path) : '');
  }

  // Le clic droit : le menu de la ligne, comme « ⋯ » (le clavier le demande par Maj+F10 ou la touche Menu : js/explorer/explorer-keyboard.js) ; dans le vide
  // de la liste (js/explorer/explorer-context.js), le menu « Nouveau », sous le pointeur.
  #onContext(event) {
    const row = event.target.closest('[data-key]');
    const point = row ? null : blankPoint(event, this.#refs.scroll);
    if (!row && !point) return;
    event.preventDefault();
    if (row) this.#rowMenu(row.dataset.key, row.querySelector('[data-menu]') || row); else this.#newMenu(point);
  }

  // La ligne `key` prend le clavier, quand la liste la montre (le fichier qu'on vient de copier ou de déplacer).
  #reveal(key) {
    if (this.isOpen && this.#keys.includes(key)) this.#select(key, true);
  }

  #requestClose() {
    if (this.#choice) this.#choice.onCancel();
    else if (this.#opts.canClose()) this.#opts.onClose();
    else this.#opts.notice(this.#opts.i18n.t('ex.closeNone'));
  }

  // Le bouton « Ouvrir » : la ligne choisie ; plusieurs lignes, il restaure celles de la corbeille, sinon il dit d'en choisir une.
  #openSelected() {
    const keys = this.#pick.actors();
    if (keys.length > 1) void this.#batch.activate(keys);
    else if (keys.length) this.#activate(keys[0]);
  }

  // Un fichier s'ouvre dans son app, ou, en mode choix, est désigné à l'app qui le demandait.
  #activate(key) {
    if (key.startsWith('dir:')) { if (this.state.view === 'pj') this.#goView('pj', key.slice(4)); else this.#goFolder(key.slice(4)); return; }
    if (key.startsWith('lost:')) { this.#opts.notice(lostSentence(this.#opts.i18n.t, this.#rows.find(row => rowKey(row) === key))); return; }
    if (key.startsWith('grp:')) { this.#goGroup(key.slice(4)); return; }
    if (this.state.view === 'trash') { void this.#removal.restore(key); return; }
    if (this.state.view === 'pj') { const piece = this.#pjf.files().find(item => item.key === key); if (piece) void this.#pjf.open(piece); return; }
    if (this.state.view === 'shared') {
      const arrival = this.#arrivals.find(item => item.key === key); if (arrival) { this.#shared.activate(arrival); return; } }
    const file = this.#files.find(item => item.key === key);
    if (!file) return;
    const real = file.shortcut ? this.#targetOf(file) : file;
    if (!real) { this.#opts.notice(this.#opts.i18n.t('sc.missing')); return; }
    if (this.#choice) this.#choice.onPick(real); else this.#opts.onOpen(real);
  }

  // Le fichier que vise un raccourci (js/explorer/explorer-origin.js), tel que la liste le montre ; rien quand la cible n'est plus lue.
  #targetOf(file) { return shortcutTarget(file, this.#files, this.#arrivals); }

  // « Aller au fichier d'origine » : la liste s'ouvre sur le dossier de la cible (ou sur « Partagés avec moi »), et la ligne prend le clavier.
  #showOrigin(file) {
    showOrigin({ target: this.#targetOf(file), notice: this.#opts.notice, t: this.#opts.i18n.t, goView: view => this.#goView(view),
      goFolder: path => this.#goFolder(path),
      reveal: key => this.#reveal(key) });
  }

  // L'épingle d'une ligne : un fichier, ou un dossier de « Moi » (la clé « dir:<chemin> »).
  #togglePin(key) {
    if (/^(dir|lost|grp):/.test(key)) { void this.#opts.filing.togglePinFolder(pinPathOfKey(key)); return; }
    const file = this.#files.find(item => item.key === key);
    if (file) void this.#opts.filing.togglePin(file);
  }

  // ---------- menus ----------

  #typeMenu() {
    openTypeMenu({ opts: this.#opts, type: this.state.type, types: this.#types(), setType: value => this.#setType(value), anchor: this.#refs.typeBtn,
      host: this.root });
  }

  #setType(value) { this.state.type = value; this.state.sel = null; this.render(); }

  // La cloche (js/explorer/explorer-bell.js) : les arrivées qui attendent une réponse ; pendant un choix, elle est grisée et le clic le dit.
  #bellMenu() {
    openBellMenu({ opts: this.#opts, choice: Boolean(this.#choice), arrivals: this.#arrivals, shared: this.#shared, notices: this.#notices, files: this.#files,
      anchor: this.#refs.bellBtn, host: this.root, goView: view => this.#goView(view), goFolder: path => this.#goFolder(path) });
  }

  // Le menu « Réglages » : ses articles sont ceux du contrôleur (js/shell/settings-menu.js : la langue, le thème, la position de la barre, « À propos »). Le
  // choix d'une langue est rendu au contrôleur, qui le retient et le fait suivre aux apps.
  #settingsMenu() {
    const { t } = this.#opts.i18n;
    openMenu(this.#refs.settingsBtn, this.#opts.settings(), { host: this.root, align: 'right', label: t('set.menu') });
  }

  // Le menu « Nouveau » (ses articles : js/explorer/explorer-menus.js), sous le bouton ; au clic droit dans le vide de la liste (`point`), sous le pointeur,
  // avec les mêmes articles, au dossier ouvert. Pendant un choix de fichier pour une app il est grisé, et le clic le dit.
  #newMenu(point = null) {
    const { t } = this.#opts.i18n;
    if (this.#choice) { this.#opts.notice(t('ex.choose.newOff')); return; }
    const items = newItems({ t, opts: this.#opts, newFolder: () => void this.#newFolder() });
    openMenu(point ? this.#refs.list : this.#refs.newBtn, items, { host: this.root, align: 'right', label: t('ex.new'), point });
  }

  // Le menu d'une ligne (js/explorer/explorer-menus.js). Dupliquer copie le fichier quand un gardien sait le copier (js/files/copying.js) ; sinon il est grisé
  // et dit où le faire. Supprimer passe par la corbeille : un fichier qu'aucun gardien ne connaît (js/files/trash.js) grise l'article et dit pourquoi ; un
  // dossier se supprime quand plus aucun fichier n'est dedans, sinon son article est grisé et le dit. À la corbeille : « Restaurer » et « Supprimer
  // définitivement… ».
  #rowMenu(key, anchor) {
    const keys = this.#pick.rowKeys(key); // le menu d'une ligne du choix est celui de tout le choix
    if (keys.length > 1) { this.#batch.menu(keys, anchor); return; }
    const items = rowItems({
      t: this.#opts.i18n.t, opts: this.#opts, view: this.state.view, choice: Boolean(this.#choice), rows: this.#rows, shown: this.#shown, kept: this.#kept,
        bin: this.#bin, copying: this.#copying, shared: this.#shared,
      openAs: file => this.#opener.openAs(file), pjReader: file => this.#pjf.reader(file),
      act: { pjDownload: file => void this.#pjf.download(file), activate: at => this.#activate(at), deleteFolder: at => this.#removal.deleteFolder(at),
        restore: at => this.#removal.restore(at),
        purge: at => this.#removal.purge(at), trashKey: at => this.#removal.trash(at), duplicate: file => this.#clipboard.duplicate(file),
        dropOpened: at => this.#dropOpened(at), showOrigin: file => this.#showOrigin(file) },
      newTab: this.#newTab,
    }, key);
    if (items) openMenu(anchor, items, { host: this.root, align: 'right', label: this.#opts.i18n.t('ex.more') });
  }

  // « Retirer des ouverts » : la ligne sort de la liste, le fichier reste où il est et l'app garde ce qu'elle affiche ; la ligne suivante prend le clavier.
  async #dropOpened(key) {
    await this.#removal.leaving(key, () => { this.#openedSource.remove(key); this.render(); return true; });
  }

  // ---------- dossiers et noms ----------

  // « Nouveau dossier » : dans le dossier ouvert (à la racine quand la vue n'en est pas un). La personne y est conduite et le dossier créé prend le clavier,
  // prêt à être renommé (F2) ou ouvert (Entrée).
  async #newFolder() {
    const path = await this.#opts.filing.newFolder();
    if (!path) return;
    this.#goFolder(parentPath(path));
    this.#reveal(`dir:${path}`);
  }

  // F2 : renommer le dossier ou le fichier. À la corbeille, un fichier se restaure d'abord.
  #renameKey(key) {
    if (this.state.view === 'trash') return;
    if (this.state.view === 'pj') { this.#opts.notice(this.#opts.i18n.t(key.startsWith('dir:') ? 'pj.folderReadOnly' : 'pj.readOnly')); return; }
    const { filing } = this.#opts;
    if (key.startsWith('dir:')) { void filing.renameFolder(key.slice(4)); return; }
    const file = this.#files.find(item => item.key === key);
    if (file) void (file.shortcut ? this.#opts.shortcuts.rename(file) : filing.rename(file));
  }
}

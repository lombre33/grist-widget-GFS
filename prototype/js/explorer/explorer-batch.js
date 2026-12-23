// Les gestes de l'explorateur sur plusieurs lignes choisies (demande du porteur, 08/12 : choisir plusieurs fichiers avec Ctrl+clic, Maj+clic, Ctrl+A ;
// périmètre choisi sur carte : « Ranger »). Mettre à la corbeille, restaurer, supprimer pour de bon, dupliquer, épingler et déplacer, et le menu qu'ouvre un
// clic droit sur le choix. Chaque geste est UNE entrée de la pile d'annulation (js/files/undo-stack.js, `grouped`) : un seul Ctrl+Z défait tout, et UNE phrase
// dit ce qui s'est passé (combien sont partis, combien restent en place et pourquoi). Un fichier que le geste ne sait pas faire (un dossier qui n'est pas vide,
// un fichier que seule son app sait supprimer) reste en place ; il n'arrête pas les autres. Copier et couper sont au presse-papiers
// (js/explorer/explorer-clipboard.js). Ce que fait une seule ligne reste à js/explorer/explorer-removal.js et au menu de js/explorer/explorer-menus.js : ce
// module ne sert que pour deux lignes ou plus. Rien ne s'y garde : l'explorateur donne, par des fonctions, ce qu'il montre à l'instant du geste.
//
// x : { opts() (i18n, notice, filing, shortcuts), view(), choice(), files(), trashed(), rows() (les lignes de la liste), keys() (leurs clés, dans l'ordre),
//   bin()
//   (la corbeille avec sa pile : js/explorer/explorer-undo.js), undo() (la pile), clipboard(), isOpen(), select(clé, focus), host() (le cadre des menus),
//   fileFor(clé) (le fichier d'une ligne, ou null), kept() (les fichiers que GFS garde : de quoi savoir lesquels sont des PDF) }

import { openMenu } from '../ui/menu.js';
import { SPACES_ROOT } from '../sharing/spaces-filing.js';
import { atelierItems } from './explorer-atelier.js';

const isFolder = key => key.startsWith('dir:');

export class Batch {
  #x;

  constructor(x) { this.#x = x; }

  get #t() { return this.#x.opts().i18n.t; }

  #say(text) { this.#x.opts().notice(text); }

  // Pourquoi rien ne se fait en lot ici : pendant un choix de fichier pour une app, ou dans une vue qui se lit seulement (« Partagés avec moi », les pièces
  // jointes de Grist) : une phrase, ou null.
  why() {
    const x = this.#x;
    if (x.choice()) return this.#t('ex.choose.newOff');
    return ['shared', 'pj'].includes(x.view()) ? this.#t('multi.viewOne') : null;
  }

  // La ligne qui prendra le clavier quand `keys` sera parti : celle qui suit la dernière, sinon celle qui précède la première.
  #nextAfter(keys) {
    const all = this.#x.keys();
    const gone = new Set(keys);
    const last = Math.max(...keys.map(key => all.indexOf(key)));
    return all.slice(last + 1).find(key => !gone.has(key)) || all.slice(0, Math.max(last, 0)).reverse().find(key => !gone.has(key)) || null;
  }

  #after(next) {
    const x = this.#x;
    if (next && x.isOpen() && x.keys().includes(next)) x.select(next, true);
  }

  // La phrase d'un geste : chaque compte non nul dit sa part, dans l'ordre. `parts` : [[clé de phrase, nombre]].
  #sentence(parts) {
    this.#say(parts.filter(([, n]) => n > 0).map(([key, n]) => this.#t(key, { n })).join(' '));
  }

  // ---------- Suppr : à la corbeille ----------

  // Ce que chaque ligne devient : un fichier part à la corbeille ; un raccourci est retiré (le fichier n'est pas touché) ; un dossier se supprime quand plus
  // rien n'y est ; le reste (un fichier que seule son app sait supprimer, une ligne qui n'est plus là) reste en place.
  #plan(keys) {
    const x = this.#x;
    const plan = { files: [], shortcuts: [], folders: [], stay: 0 };
    for (const key of keys) {
      const file = isFolder(key) ? null : x.files().find(item => item.key === key);
      const waits = file && typeof x.bin().appLockOf === 'function' && x.bin().appLockOf(file);
      if (isFolder(key)) plan.folders.push(key.slice(4));
      else if (file && file.shortcut) plan.shortcuts.push(file);
      else if (file && x.bin().handles(file) && !waits) plan.files.push(file);
      else plan.stay++;
    }
    return plan;
  }

  // Suppr sur plusieurs lignes : à la corbeille (pas de question : rien ne s'efface) ; dans la corbeille, supprimer pour de bon.
  async trash(keys) {
    const x = this.#x;
    const why = this.why();
    if (why) { this.#say(why); return; }
    if (x.view() === 'trash') { await this.purge(keys); return; }
    const plan = this.#plan(keys);
    const next = this.#nextAfter(keys);
    const done = { files: 0, shortcuts: 0, folders: 0 };
    await x.undo().grouped(async () => {
      await x.bin().moveMany(plan.files, () => { done.files++; }); // une lecture et une écriture pour tout le lot, pas un tour complet par fichier (fait 311)
      for (const file of plan.shortcuts) if (await x.opts().shortcuts.remove(file)) done.shortcuts++;
      // les fichiers sont déjà partis de la liste (affichés d'avance) : un dossier qui n'avait plus qu'eux est vide, et se supprime
      if (plan.folders.length && typeof x.opts().filing.settled === 'function') await x.opts().filing.settled();
      for (const path of plan.folders) if (await x.opts().filing.deleteFolder(path)) done.folders++;
    });
    const failed = plan.files.length + plan.shortcuts.length - done.files - done.shortcuts;
    this.#sentence([['multi.trashed', done.files], ['multi.shortcutsRemoved', done.shortcuts], ['multi.foldersDeleted', done.folders],
      ['multi.stay', plan.stay + plan.folders.length - done.folders], ['multi.failed', failed]]);
    this.#after(next);
  }

  // ---------- la corbeille ----------

  // Restaurer plusieurs fichiers : chacun sort de la corbeille à son tour ; un seul Ctrl+Z les y remet tous.
  async restore(keys) {
    const x = this.#x;
    const next = this.#nextAfter(keys);
    let done = 0;
    await x.undo().grouped(async () => {
      for (const key of keys) {
        const file = x.trashed().find(item => item.key === key);
        if (file && await x.bin().restore(file)) done++;
      }
    });
    this.#sentence([['multi.restored', done], ['multi.failed', keys.length - done]]);
    this.#after(next);
  }

  // Supprimer pour de bon plusieurs fichiers : UNE question pour tous (la fenêtre donne le clavier à « Annuler »), et rien ne s'annule.
  async purge(keys) {
    const x = this.#x;
    const t = this.#t;
    const files = keys.map(key => x.trashed().find(item => item.key === key)).filter(Boolean);
    if (!files.length) return;
    const next = this.#nextAfter(keys);
    const words = { title: t('multi.purgeTitle', { n: files.length }), message: t('trash.purge.text'), confirm: t('trash.purge.confirm'),
      done: n => t('multi.purged', { n }) };
    if (await x.bin().empty(files, words)) this.#after(next);
  }

  // Entrée sur plusieurs lignes : à la corbeille, elles se restaurent ; ailleurs, un fichier s'ouvre seul (une app à la fois).
  activate(keys) {
    if (this.#x.view() === 'trash') return this.restore(keys);
    this.#say(this.#t('multi.one'));
    return undefined;
  }

  // ---------- copier, couper, dupliquer, déplacer ----------

  // Ctrl+C, Ctrl+X, Ctrl+D sur plusieurs lignes (le presse-papiers : js/explorer/explorer-clipboard.js).
  take(keys, mode) {
    const x = this.#x;
    const why = this.why();
    if (why) { this.#say(why); return undefined; }
    if (mode !== 'duplicate') return x.clipboard().takeMany(keys, mode);
    const files = keys.map(key => (isFolder(key) ? null : x.files().find(item => item.key === key))).filter(file => file && !file.shortcut &&
      x.copying().handles(file));
    return x.clipboard().copyMany(files, found => found.folder, keys.length - files.length);
  }

  // « Déplacer… » : le dossier se choisit une fois, dans la fenêtre des dossiers, puis chaque ligne y va.
  async move(keys) {
    const x = this.#x;
    const why = this.why();
    if (why) { this.#say(why); return; }
    const files = keys.map(key => (isFolder(key) ? null : x.files().find(item => item.key === key))).filter(Boolean);
    const target = await x.opts().filing.chooseTargetFor(files, keys.filter(isFolder).map(key => key.slice(4)));
    if (target !== undefined) await x.clipboard().moveMany(keys, target);
  }

  // ---------- favoris ----------

  // Les lignes qui peuvent être favorites, et ce que le geste en fait : si l'une ne l'est pas encore, toutes le deviennent ; sinon plus aucune ne l'est.
  #pinPlan(keys) {
    const x = this.#x;
    const { filing } = x.opts();
    const targets = [];
    for (const key of keys) {
      const row = isFolder(key) ? x.rows().find(entry => entry.kind === 'folder' && `dir:${entry.path}` === key) : null;
      const file = isFolder(key) ? null : x.files().find(item => item.key === key);
      if (row && row.path !== SPACES_ROOT) targets.push({ pinned: Boolean(row.pinned), run: () => filing.togglePinFolder(row.path) });
      else if (file && !file.shortcut) targets.push({ pinned: Boolean(file.pinned), run: () => filing.togglePin(file) });
    }
    const on = targets.some(target => !target.pinned);
    return { on, todo: targets.filter(target => target.pinned !== on) };
  }

  async pin(keys) {
    const why = this.why();
    if (why) { this.#say(why); return; }
    const { on, todo } = this.#pinPlan(keys);
    if (!todo.length) { this.#say(this.#t('multi.noPin')); return; }
    await this.#x.undo().grouped(async () => { for (const target of todo) await target.run(); });
    this.#sentence([[on ? 'multi.pinned' : 'multi.unpinned', todo.length]]);
  }

  // ---------- le menu du choix ----------

  // Le clic droit sur une ligne du choix : les gestes qui se font sur plusieurs lignes, avec leur nombre ; ceux d'un seul fichier (ouvrir, renommer, partager)
  // restent là, grisés, et le clic dit de n'en choisir qu'un (grisé, jamais masqué).
  menu(keys, anchor) {
    const x = this.#x;
    openMenu(anchor, this.items(keys), { host: x.host(), align: 'right', label: this.#t('ex.more') });
  }

  // « Atelier PDF (n) » : les PDF du choix s'assemblent dans l'atelier (js/shell/atelier-entry.js). Il se fait aussi dans une vue qui se lit seulement (les
  // pièces jointes de Grist) : lire ne change rien. Grisé quand aucun fichier du choix n'est un PDF, et le clic le dit ; absent des essais de l'explorateur
  // seul (sans la porte de l'atelier).
  #atelierItem(keys) {
    const x = this.#x;
    const { onAtelier } = x.opts();
    if (!onAtelier || x.choice()) return [];
    const files = keys.map(key => x.fileFor(key)).filter(Boolean);
    const none = atelierItems(x.kept(), files).items.length === 0;
    return [{ label: this.#t('multi.counted', { label: this.#t('at.menu'), n: keys.length }), icon: 'atelier', greyed: none,
      run: () => (none ? this.#say(this.#t('at.merged.none')) : void onAtelier(files)) }];
  }

  // « Télécharger en ZIP (n) » : les fichiers du choix, et ceux de ses dossiers, dans un ZIP (js/explorer/download-control.js). Il se fait aussi dans les
  // pièces jointes de Grist (lire ne change rien) ; grisé dans « Partagés avec moi » et pendant un choix de fichier, le clic le dit ; absent des essais de
  // l'explorateur seul (sans le contrôle).
  #downloadItem(keys) {
    const x = this.#x;
    const { downloads } = x.opts();
    if (!downloads) return [];
    const why = x.view() === 'shared' ? this.#t('multi.viewOne') : null; // les pièces jointes de Grist se lisent : un ZIP n'y change rien
    const roots = downloads.rootsOf(keys, key => x.fileFor(key));
    const item = downloads.item({ roots, label: this.#t('multi.counted', { label: this.#t('zip.menu.choice'), n: keys.length }), choice: x.choice() });
    return [why ? { ...item, greyed: true, run: () => this.#say(why) } : item];
  }

  // Les articles du menu (des objets simples, dessinés par js/ui/menu.js).
  items(keys) {
    const x = this.#x;
    const t = this.#t;
    const why = this.why();
    const gesture = (label, glyph, run, hint) => ({ label: t('multi.counted', { label, n: keys.length }), icon: glyph, hint, greyed: why !== null,
      run: () => (why ? this.#say(why) : void run()) });
    if (x.view() === 'trash') {
      return [gesture(t('trash.restore'), 'restore', () => this.restore(keys), t('key.enter')), '-',
        gesture(t('trash.purge'), 'trash', () => this.purge(keys), t('key.delete'))];
    }
    const single = (label, glyph) => ({ label, icon: glyph, greyed: true, run: () => this.#say(why || t('multi.one')) });
    // Le même ordre que le menu d'un seul fichier (js/explorer/explorer-menus.js).
    return [single(t('ex.open'), 'open'), ...this.#downloadItem(keys), ...this.#atelierItem(keys), single(t('share.menu'), 'user'),
      gesture(this.#pinPlan(keys).on ? t('ex.pin') : t('ex.unpin'), 'pin', () => this.pin(keys)), single(t('ex.rename'), 'edit'),
      gesture(t('ex.move'), 'move', () => this.move(keys), 'Ctrl+X, V'), gesture(t('ex.duplicate'), 'copy', () => this.take(keys, 'duplicate'), 'Ctrl+D'),
      single(t('otab.menu'), 'tab-open'), '-', gesture(t('trash.move'), 'trash', () => this.trash(keys), t('key.delete'))];
  }
}

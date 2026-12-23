// Les gestes de la souris et des boutons de l'explorateur (js/explorer/explorer.js) : ce que fait chaque clic (barre, fil d'Ariane, arbre, liste, case des
// pièces jointes, clic droit) et la pose des écouteurs. Sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit (audit du 15/12,
// défaut n° 23 ; coupe du 17/12, corps inchangés). Même esprit que `explorer-keyboard.js` : rien ne s'y garde, l'explorateur donne par des fonctions ce qu'il
// montre à l'instant du geste.
//
// x : { root(), state(), isOpen(), refs() (les éléments de la fenêtre), opts(), scope(), pick(), pjf(), removal(), keyboard(), newTab(), win() (ce
//   que l'explorateur
//   tient), settingsMenu(), bellMenu(), openWeight(), setDisplay(mode), typeMenu(), newMenu(point), openSelected(), requestClose(), goView(view, chemin),
//   goFolder(chemin),
//   goGroup(id), fileFor(clé), renderTree(), activate(clé), askFolder(id), setSort(clé), togglePin(clé), rowMenu(clé, ancre) (ce qu'il fait d'un geste) }

import { goFavorite } from './explorer-tree-favorites.js';
import { parentPath } from './explorer-keys.js';
import { blankPoint } from './explorer-context.js';

export class Events {
  #x;

  constructor(x) { this.#x = x; }

  bind() {
    const x = this.#x;
    const { search, viewList, viewTiles, typeBtn, newBtn, openBtn, closeBtn, appsBtn, settingsBtn, crumbs: crumbsNav, tree: treeNav, list,
      scroll, notices } = x.refs();
    search.addEventListener('input', () => x.scope().typed(search.value));
    x.refs().scope.addEventListener('click', () => x.scope().toggle());
    // « Fichiers » : on y est, ou on y revient depuis un module posé à la place de la liste (js/explorer/explorer-module.js) ; le clic rend le clavier à la
    // liste.
    x.refs().filesBtn.addEventListener('click', () => { x.module().leave(); list.focus(); });
    appsBtn.addEventListener('click', () => x.opts().onApps());
    x.refs().annuaireBtn.addEventListener('click', () => x.opts().onAnnuaire());
    x.refs().guideBtn.addEventListener('click', () => x.opts().onGuide());
    x.refs().atelierBtn.addEventListener('click', () => x.opts().onAtelier(x.pick().atelierFiles(key => x.fileFor(key))));
    x.refs().consoleBtn.addEventListener('click', () => x.opts().onConsole());
    settingsBtn.addEventListener('click', () => x.settingsMenu());
    x.refs().bellBtn.addEventListener('click', () => x.bellMenu());
    x.refs().total.addEventListener('click', () => x.openWeight());
    x.pick().bind(x.refs().info, x.refs().scroll);
    viewList.addEventListener('click', () => x.setDisplay('list'));
    viewTiles.addEventListener('click', () => x.setDisplay('tiles'));
    typeBtn.addEventListener('click', () => x.typeMenu());
    newBtn.addEventListener('click', () => x.newMenu());
    openBtn.addEventListener('click', () => x.openSelected());
    closeBtn.addEventListener('click', () => x.requestClose());
    crumbsNav.addEventListener('click', event => {
      const link = event.target.closest('[data-path], [data-view], [data-pj]'); if (link && link.dataset.view) x.goView(link.dataset.view);
      else if (link && link.dataset.pj !== undefined) x.goView('pj', link.dataset.pj);
      else if (link) x.goFolder(link.dataset.path); });
    treeNav.addEventListener('click', event => this.onTree(event));
    x.newTab().bind(list, treeNav);
    list.addEventListener('click', event => this.onList(event));
    list.addEventListener('dblclick', event => {
      const row = event.target.closest('[data-key]');
      if (row && !event.target.closest('button') && !(event.ctrlKey || event.metaKey || event.shiftKey)) x.activate(row.dataset.key);
    });
    list.addEventListener('keydown', event => x.keyboard().onList(event));
    scroll.addEventListener('contextmenu', event => this.onContext(event));
    x.root().addEventListener('dragend', () => x.win().settle());
    notices.addEventListener('click', event => {
      if (event.target.closest('[data-empty-trash]')) void x.removal().emptyTrash();
      else if (event.target.closest('[data-pj-retry]')) void x.pjf().retry(x.state().path);
      else if (event.target.closest('[data-answer-folder]')) void x.askFolder(x.state().group); });
    // Échap sur le document : il ferme aussi quand le focus est tombé sur le fond (clic dans une zone vide, liste redessinée). Un menu ou une
    // fenêtre qui l'a pris pour lui (preventDefault, stopPropagation) passe avant.
    // Un module posé à la place de la liste a ses propres touches : celles des fichiers (« / », Ctrl+V, Suppr, Échap) ne valent pas tant qu'il est là.
    x.root().ownerDocument.addEventListener('keydown', event => { if (x.isOpen() && !x.module().id) x.keyboard().onDocument(event); });
  }

  onTree(event) {
    const x = this.#x;
    const toggle = event.target.closest('[data-toggle]');
    if (toggle) {
      const path = toggle.dataset.toggle;
      if (x.state().open.has(path)) x.state().open.delete(path); else x.state().open.add(path);
      x.renderTree();
      return;
    }
    const row = event.target.closest('.tr-row');
    if (!row) return;
    if (row.dataset.view) x.goView(row.dataset.view);
    else if (row.dataset.fav !== undefined) goFavorite(row.dataset.fav, row.title,
      { folder: path => x.goFolder(path), group: id => x.goGroup(id), notice: x.opts().notice });
    else x.goFolder(row.dataset.path);
  }

  onList(event) {
    const x = this.#x;
    const sort = event.target.closest('[data-sort]');
    const pin = event.target.closest('[data-pin]');
    const restore = event.target.closest('[data-restore]');
    const more = event.target.closest('[data-menu]');
    const row = event.target.closest('[data-key]');
    if (sort) x.setSort(sort.dataset.sort);
    else if (pin) x.togglePin(pin.dataset.pin);
    else if (restore) void x.removal().restore(restore.dataset.restore);
    else if (more) x.rowMenu(more.dataset.menu, more);
    else if (row) x.pick().click(event, row.dataset.key);
  }

  // Retour arrière : le dossier parent ; depuis Récents, Favoris ou la corbeille, la racine ; à la racine, rien.
  goParent(event) {
    const x = this.#x;
    const { view, path, group } = x.state();
    if (view === 'folder' && path === '') return;
    event.preventDefault();
    if (view === 'pj' && path) { x.goView('pj', parentPath(path)); return; }
    if (view === 'shared' && group) x.goView('shared');
    else x.goFolder(view === 'folder' ? parentPath(path) : '');
  }

  // Le clic droit : le menu de la ligne, comme « ⋯ » (le clavier le demande par Maj+F10 ou la touche Menu : js/explorer/explorer-keyboard.js) ; dans le vide
  // de la liste (js/explorer/explorer-context.js), le menu « Nouveau », sous le pointeur.
  onContext(event) {
    const x = this.#x;
    const row = event.target.closest('[data-key]');
    const point = row ? null : blankPoint(event, x.refs().scroll);
    if (!row && !point) return;
    event.preventDefault();
    if (row) x.rowMenu(row.dataset.key, row.querySelector('[data-menu]') || row); else x.newMenu(point);
  }
}

// Ce que l'explorateur fait des touches (js/explorer/explorer.js) : celles de la liste (flèches, Début, Fin, Entrée, F2, Suppr, Retour arrière, la touche Menu,
// Maj+flèche pour étendre le choix), celles du document (« / » pour la recherche, Échap) et le presse-papiers (Ctrl+C, X, V, D, Z, Y, A). La table des touches
// est dans js/explorer/explorer-keys.js ; ici, ce que chaque geste fait de la ligne choisie. Sorti de l'explorateur pour qu'il reste sous les 600 lignes de
// code de l'outil d'audit. Rien ne s'y garde : l'explorateur donne, par des fonctions, ce qu'il montre à l'instant de la touche.
//
// x : { root(), state(), search() (le champ de recherche), list() (le conteneur des lignes), filtering(), keys() (la clé de chaque ligne, dans l'ordre),
//   choice() (un
//   mode choix est ouvert), opts() (i18n, notice), undo(), clipboard(), removal(), select(clé, focus), rowFor(clé), activate(clé), rename(clé), rowMenu(clé,
//   ancre), newTab(clé) (Ctrl+Entrée : dans un nouvel onglet du navigateur), pick() (le choix de plusieurs lignes : js/explorer/explorer-pick.js), batch() (les
//   gestes sur plusieurs lignes : js/explorer/explorer-batch.js),
//   goParent(event), searched() (la recherche a changé : fil d'Ariane et liste se redessinent), requestClose() }

import { listAction, extendAction, spaceAction, moveTarget, isSearchKey, clipboardAction } from './explorer-keys.js';
import { menuIsOpen } from '../ui/menu.js';

// Les gestes d'une ligne qu'un clavier posé sur ☆ ou ⋯ (ou ailleurs dans la ligne) fait aussi ; les flèches et Entrée restent aux boutons.
const FROM_BUTTONS = new Set(['rename', 'delete', 'menu', 'parent']);

export class Keyboard {
  #x;

  constructor(x) { this.#x = x; }

  // Les touches de la liste. La ligne visée par un geste est la ligne choisie, sinon celle où est le clavier : à l'ouverture, le clavier est sur la première
  // ligne sans qu'aucune soit choisie, et Entrée, F2 ou Suppr doivent y répondre.
  onList(event) {
    const x = this.#x;
    const extend = event.target.closest('button') ? null : extendAction(event, { display: x.state().display });
    if (extend) { this.#extend(event, extend); return; }
    const space = event.target.closest('button') ? null : spaceAction(event);
    if (space) { this.#space(event, space); return; }
    const action = listAction(event, { display: x.state().display, filtering: x.filtering() });
    if (!action || (event.target.closest('button') && !FROM_BUTTONS.has(action))) return;
    const keys = x.keys();
    if (!keys.length) { if (action === 'parent') x.goParent(event); return; }
    const at = keys.indexOf(x.state().sel);
    const to = moveTarget(action, at, keys.length, () => this.#columns());
    if (to !== null) this.#move(event, to);
    else if (action === 'parent') x.goParent(event);
    else this.#onRow(event, action, at >= 0 ? x.rowFor(keys[at]) : event.target.closest('[data-key]'));
  }

  // Les touches du document : l'explorateur est ouvert, le clavier n'est pas forcément dans la liste (clic dans une zone vide, liste redessinée). Un menu ou
  // une fenêtre qui a pris la touche pour lui (preventDefault) passe avant.
  onDocument(event) {
    const x = this.#x;
    if (event.defaultPrevented) return;
    const search = x.search();
    if (isSearchKey(event) && x.root().contains(event.target) && !menuIsOpen()) {
      event.preventDefault();
      search.focus();
      search.select();
      return;
    }
    const clip = clipboardAction(event);
    if (clip && this.#ours(event.target) && !menuIsOpen() && !(['copy', 'cut'].includes(clip) && this.#hasTextSelected())) {
      event.preventDefault();
      this.#onClipboard(clip, event);
      return;
    }
    if (event.key !== 'Escape') return;
    if (event.target === search && search.value) {
      search.value = '';
      x.state().q = '';
      x.searched();
    } else if (!x.pick().deselect()) { // Échap vide d'abord un choix de plusieurs lignes ; avec une seule ligne ou aucune, il ferme
      x.requestClose();
    }
    event.preventDefault();
  }

  // Maj+flèche, Maj+Début, Maj+Fin : le choix s'étend de la ligne de départ jusqu'à la ligne visée.
  #extend(event, action) {
    const x = this.#x;
    const keys = x.keys();
    event.preventDefault();
    const to = keys.length ? moveTarget(action, keys.indexOf(x.state().sel), keys.length, () => this.#columns()) : null;
    if (to !== null) x.pick().extend(to);
  }

  // Espace, Ctrl+Espace, Maj+Espace sur la ligne où est le clavier (une liste sans ligne n'y répond pas) : choisir comme un clic, ajouter ou retirer, choisir
  // jusqu'à.
  #space(event, how) {
    const row = event.target.closest('[data-key]');
    if (!row) return;
    event.preventDefault();
    this.#x.pick().press(how, row.dataset.key);
  }

  // Le choix va à la ligne d'index `to` (tenu dans la liste).
  #move(event, to) {
    const keys = this.#x.keys();
    event.preventDefault();
    this.#x.select(keys[Math.min(Math.max(to, 0), keys.length - 1)], true);
  }

  // Un geste sur les lignes choisies, ou sur celle où est le focus (`here`) ; rien quand il n'y en a pas, ni quand la personne vient de vider le choix. À
  // plusieurs lignes, Suppr, Entrée (à la corbeille) et le menu se font sur toutes (js/explorer/explorer-batch.js) ; ouvrir, renommer, l'onglet : un seul
  // fichier.
  #onRow(event, action, here) {
    if (!here) return;
    event.preventDefault();
    const x = this.#x;
    const keys = x.pick().actors(here.dataset.key);
    if (keys.length > 1) { this.#onMany(action, keys, here); return; }
    const [key] = keys;
    if (!key) return;
    if (action === 'activate') x.activate(key);
    else if (action === 'newtab') x.newTab(key);
    else if (action === 'rename') x.rename(key);
    else if (action === 'delete') { x.select(key, false); void x.removal().trash(key); }
    else if (action === 'menu') x.rowMenu(key, (key === here.dataset.key ? here : x.rowFor(key) || here).querySelector('[data-menu]') || here);
  }

  #onMany(action, keys, here) {
    const x = this.#x;
    if (action === 'delete') void x.batch().trash(keys);
    else if (action === 'activate') void x.batch().activate(keys);
    else if (action === 'menu') x.batch().menu(keys, here.querySelector('[data-menu]') || here);
    else x.opts().notice(x.opts().i18n.t('multi.one'));
  }

  // Le nombre de vignettes par rangée : celles qui sont à la hauteur de la première.
  #columns() {
    const rows = [...this.#x.list().querySelectorAll('[data-key]')];
    return rows.filter(row => row.offsetTop === rows[0].offsetTop).length;
  }

  // Les touches du presse-papiers sont à l'explorateur quand le clavier est chez lui, ou nulle part (le corps de la page : la liste vient d'être redessinée, la
  // ligne qui l'avait n'existe plus) ; pas quand une fenêtre, un menu ou un autre panneau l'a.
  #ours(target) {
    const root = this.#x.root();
    const doc = root.ownerDocument;
    return root.contains(target) || target === doc.body || target === doc.documentElement;
  }

  // Du texte est choisi dans la page (la personne en a surligné) : Ctrl+C et Ctrl+X le copient, comme partout.
  #hasTextSelected() {
    const selection = this.#x.root().ownerDocument.getSelection();
    return Boolean(selection && !selection.isCollapsed && String(selection).trim());
  }

  // Le presse-papiers et Ctrl+D (js/explorer/explorer-clipboard.js), l'annulation (Ctrl+Z : le dernier geste revient) et le rétablissement (Ctrl+Y ou
  // Ctrl+Maj+Z : on le refait ; js/files/undo-stack.js). Copier, couper et dupliquer visent les lignes choisies, sinon celle où est le clavier ; coller n'a
  //   besoin d'aucune ligne (un dossier vide se colle). Pendant un choix de fichier pour une app, rien de tout cela : comme « Nouveau » et la corbeille, il est
  //   grisé ; Ctrl+A y dit de n'en choisir qu'un (js/explorer/explorer-pick.js).
  #onClipboard(action, event) {
    const x = this.#x;
    if (action === 'selectall') { x.pick().all(); return; }
    if (x.choice()) { x.opts().notice(x.opts().i18n.t('ex.choose.newOff')); return; }
    if (action === 'undo' || action === 'redo') { void x.undo()[action](); return; }
    if (action === 'paste') { void x.clipboard().paste(); return; }
    if (action === 'duplicate' && event.repeat) return; // la touche tenue enfoncée ne fait qu'une copie
    const keys = this.#actors(event);
    if (keys.length > 1) void x.batch().take(keys, action);
    else if (keys.length) void x.clipboard().take(keys[0], action);
  }

  // Les lignes que vise un geste du presse-papiers : le choix, sinon celle où est le clavier (à l'ouverture, le clavier est sur la première ligne sans
  // qu'aucune soit choisie) ; aucune quand la personne vient de vider le choix.
  #actors(event) {
    const here = event.target && typeof event.target.closest === 'function' ? event.target.closest('[data-key]') : null;
    return this.#x.pick().actors(here ? here.dataset.key : null);
  }
}

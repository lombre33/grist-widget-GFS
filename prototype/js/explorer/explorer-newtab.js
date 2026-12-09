// « Ouvrir dans un nouvel onglet du navigateur » dans l'explorateur (demande du porteur, 04/12 : un clic molette ou un Ctrl+clic sur un fichier ou un dossier,
// comme sur un lien ; faits vérifiés 249). Depuis le 08/12 (carte « Ctrl+clic choisit »), Ctrl+clic sur la liste choisit plusieurs lignes : l'onglet y reste au
// clic molette, à Ctrl+Entrée et à l'article du menu (le Ctrl+clic ne vaut plus que dans le volet des dossiers). Ce que chaque ligne ouvre, les gestes et les
// raisons d'un article grisé. L'ouverture elle-même (l'adresse de la page de Grist, le souvenir qui passe d'un onglet à l'autre) est à js/broker/new-tab.js ;
// sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit. Rien ne s'y garde.
//
// Une ligne ouvre : un fichier vivant (un raccourci, son fichier visé), un dossier (l'explorateur s'y place), ou une vue du volet de gauche (Récents, Favoris,
// Partagés avec moi, la corbeille). Pas ceux qui n'existent que dans cet onglet ou chez un autre document : la corbeille ne s'ouvre pas fichier par fichier, un
// fichier ou un dossier reçu d'un autre document s'ouvre depuis « Partagés avec moi », la liste « Ouverts » est celle de cet onglet.

import { isNewTabClick } from '../ui/new-tab-click.js';
import { PLACE_VIEWS } from './explorer-place.js';

// Ce que la ligne `key` ouvre : { file }, { place: { view, path } } ou { why } (`trash`, `received`, `missing`, `gone`, `lost`).
// ctx : { files, view, targetOf(file) (le fichier que vise un raccourci, ou null) }.
export function targetOf(key, ctx) {
  if (key.startsWith('grp:')) return { why: 'received' };
  if (key.startsWith('lost:')) return { why: 'lost' }; // l'épingle grisée d'un dossier qu'on ne lit plus (js/explorer/explorer-lost.js)
  if (ctx.view === 'pj') return { why: 'pj' }; // les pièces jointes de Grist se lisent ici
  if (key.startsWith('dir:')) return { place: { view: 'folder', path: key.slice(4) } };
  if (ctx.view === 'trash') return { why: 'trash' };
  const file = ctx.files.find(item => item.key === key);
  if (!file) return { why: 'gone' };
  const real = file.shortcut ? ctx.targetOf(file) : file;
  if (!real) return { why: 'missing' };
  return real.received ? { why: 'received' } : { file: real };
}

// Ce que la ligne du volet de gauche ouvre : `data-view` (une vue), `data-fav` (un dossier en favori : la clé de sa ligne), sinon `data-path` (un dossier) ;
// « Ouverts » n'existe que dans cet onglet.
export function treeTarget(dataset) {
  if (dataset.fav !== undefined) return dataset.fav.startsWith('dir:') ? { place: { view: 'folder', path: dataset.fav.slice(4) } } :
    { why: dataset.fav.startsWith('grp:') ? 'received' : 'lost' };
  if (dataset.view === 'pj') return { why: 'pj' };
  if (dataset.view) return PLACE_VIEWS.includes(dataset.view) ? { place: { view: dataset.view, path: '' } } : { why: 'opened' };
  return { place: { view: 'folder', path: dataset.path || '' } };
}

// Le nom d'un endroit, pour la phrase « s'ouvre dans un nouvel onglet ».
const VIEW_NAMES = { recent: 'ex.recent', fav: 'ex.fav', shared: 'rx.view', trash: 'trash.view' };
const placeName = (place, t) => (place.view === 'folder' ? (place.path.split('/').pop() || t('ex.me')) : t(VIEW_NAMES[place.view]));

export class NewTabGestures {
  #x;

  // x : { files(), view(), shortcutTarget(file) (le fichier que vise un raccourci), choice() (un mode choix est ouvert), opts() (i18n, lockOf(file),
  //   notice(text),
  //   onNewTab({ file } | { place, name }) : absent aux essais de l'explorateur seul) }
  constructor(x) { this.#x = x; }

  // Le geste existe-t-il ici ?
  get available() { return typeof this.#x.opts().onNewTab === 'function'; }

  #target(key) {
    const x = this.#x;
    return targetOf(key, { files: x.files(), view: x.view(), targetOf: file => x.shortcutTarget(file) });
  }

  // Pourquoi cette cible ne s'ouvre pas dans un nouvel onglet : une phrase, ou `null`.
  #whyNot(target) {
    const { choice, opts } = this.#x;
    const { i18n, lockOf } = opts();
    if (choice()) return i18n.t('ex.choose.newOff');
    if (target.why) return target.why === 'missing' ? i18n.t('sc.missing') : i18n.t(`otab.why.${target.why}`);
    const lock = target.file ? lockOf(target.file) : null;
    return lock ? lock.text : null;
  }

  // Pourquoi la ligne `key` ne s'ouvre pas dans un nouvel onglet : une phrase, ou `null`.
  why(key) { return this.#whyNot(this.#target(key)); }

  // Ouvre la ligne `key` dans un nouvel onglet, ou dit pourquoi elle ne s'ouvre pas.
  open(key) { this.#run(this.#target(key)); }

  #run(target) {
    const { notice, onNewTab, i18n } = this.#x.opts();
    const why = this.#whyNot(target);
    if (why) { notice(why); return; }
    onNewTab(target.place ? { place: target.place, name: placeName(target.place, i18n.t) } : { file: target.file });
  }

  // Les gestes à la souris sur la liste (le clic molette) et sur le volet des dossiers (le clic molette et le Ctrl+clic). Le bouton du milieu enfoncé est
  // retenu pour que le navigateur n'y mette pas son défilement automatique (Windows). Un clic sur un bouton de la ligne (☆, ⋯, rétablir, la flèche d'un
  // dossier) garde son sens.
  bind(list, tree) {
    const inside = (event, selector) => {
      const row = event.target.closest(selector);
      return row && !event.target.closest('button:not(.tr-row)') && !event.target.closest('[data-toggle]') ? row : null;
    };
    // La liste : le clic molette seulement. Ctrl+clic y choisit plusieurs lignes (08/12, js/explorer/explorer-pick.js) ; l'onglet reste à Ctrl+Entrée et au
    // menu.
    this.#listen(list, event => { const row = inside(event, '[data-key]'); return row ? () => this.open(row.dataset.key) : null; }, false);
    this.#listen(tree, event => { const row = inside(event, '.tr-row'); return row ? () => this.#run(treeTarget(row.dataset)) : null; });
  }

  #listen(node, pick, ctrlClick = true) {
    node.addEventListener('mousedown', event => { if (event.button === 1 && this.available && pick(event)) event.preventDefault(); }, true);
    const onClick = event => {
      const run = isNewTabClick(event) && this.available ? pick(event) : null;
      if (!run) return;
      event.preventDefault();
      event.stopPropagation();
      run();
    };
    node.addEventListener('auxclick', onClick, true);
    if (ctrlClick) node.addEventListener('click', onClick, true);
  }
}

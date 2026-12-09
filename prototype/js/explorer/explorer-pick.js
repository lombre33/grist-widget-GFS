// Choisir une ou plusieurs lignes de l'explorateur (demande du porteur, 08/12 : Ctrl+clic, Maj+clic, Maj+flèches, Ctrl+A ; carte : « Ctrl+clic choisit »). Le
// modèle du choix (qui est choisi, d'où part une plage) est dans js/explorer/explorer-selection.js ; ici, ce que l'explorateur en fait : un clic à la souris
// (avec Ctrl, ⌘ ou Maj), une flèche tenue avec Maj, Ctrl+A, Échap, la peinture des lignes (`aria-selected`), le poids du choix pour le pied de fenêtre. Sorti
// de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit. Rien ne s'y écrit : un choix ne change aucun document.
//
// x : { keys() (la clé de chaque ligne, dans l'ordre), rows() (les lignes de la liste), list() (le conteneur des lignes), rowFor(clé) (l'élément d'une ligne,
//   construit
//   et amené à l'écran quand la liste est fenêtrée, ou null), choice() (un choix de fichier pour une app : une seule ligne), notice(texte), t, info() (la barre
//   d'information se redessine) }

import { Picks, pickedFiles } from './explorer-selection.js';
import { Lasso } from './explorer-lasso.js';
import { rowKey } from './explorer-model.js';
import { sumWeights } from '../weight/weight.js';

export class PickControl {
  #x;
  picks = new Picks();

  constructor(x) { this.#x = x; }

  // Une ligne, et elle seule : un clic, une flèche, une ligne qu'on vient de ranger (`focus` : le clavier y va et la liste la montre).
  choose(key, focus) {
    this.picks.choose(key);
    this.#paint(focus ? key : null);
  }

  // Un clic sur la ligne `key` : seul, il la choisit ; avec Ctrl (⌘ sur Mac) il l'ajoute au choix ou l'en retire ; avec Maj il choisit de la ligne de départ à
  // celle-ci (avec Ctrl en plus, il ajoute cette plage). Pendant un choix de fichier pour une app, une seule ligne : la phrase le dit.
  click(event, key) {
    const toggle = event.ctrlKey || event.metaKey;
    if (!toggle && !event.shiftKey) { this.choose(key, false); return; }
    if (this.#x.choice()) { this.choose(key, false); this.#x.notice(this.#x.t('multi.choiceOne')); return; }
    if (event.shiftKey) this.picks.range(this.#x.keys(), key, toggle); else this.picks.toggle(key);
    this.#paint(null);
  }

  // Espace sur la ligne `key` (`spaceAction`, js/explorer/explorer-keys.js) : le geste du clic qui a les mêmes touches (Ctrl ou ⌘ ajoute ou retire, Maj choisit
  // jusqu'à elle). Le clavier y est déjà : rien d'autre ne bouge.
  press(how, key) {
    this.click({ ctrlKey: how === 'toggle' || how === 'rangeadd', metaKey: false, shiftKey: how === 'range' || how === 'rangeadd' }, key);
  }

  // « Vider le choix » du pied (un bouton `data-fk="clear-choice"`, posé à chaque fois que la barre est redessinée : un seul écouteur sur la barre) : le choix
  // se vide, et le clavier revient à la ligne qui l'avait.
  // `scroll` : la liste qui défile, où le rectangle tiré à la souris se pose (js/explorer/explorer-lasso.js).
  bind(info, scroll) {
    info.addEventListener('click', event => {
      if (!event.target.closest('[data-fk="clear-choice"]') || !this.deselect()) return;
      const row = this.#x.rowFor(this.picks.cursor);
      if (row) row.focus({ preventScroll: true });
    });
    if (!scroll) return;
    const x = this.#x;
    new Lasso({ scroll: () => scroll, list: x.list, keys: x.keys, choice: x.choice, notice: x.notice, t: x.t, current: () => this.picks.ordered(x.keys()),
      apply: (hit, base) => this.lasso(hit, base) }).bind(scroll);
  }

  // Le rectangle tiré à la souris : ce qu'il touche (`hit`, dans l'ordre de la liste), plus le choix d'avant quand une touche l'a gardé (`base`) ; rien de
  // touché et rien gardé, le choix se vide. Le clavier va à la dernière ligne touchée, sinon il reste où il était.
  lasso(hit, base = []) {
    const all = new Set([...base, ...hit]);
    this.picks.set(this.#x.keys().filter(key => all.has(key)), hit.length ? hit[hit.length - 1] : this.picks.cursor);
    this.#paint(null);
  }

  // Maj+flèche, Maj+Début, Maj+Fin : le choix s'étend jusqu'à la ligne d'index `to` (tenu dans la liste), et le clavier y va.
  extend(to) {
    const keys = this.#x.keys();
    if (!keys.length) return;
    if (this.#x.choice()) { this.#x.notice(this.#x.t('multi.choiceOne')); return; }
    const key = keys[Math.min(Math.max(to, 0), keys.length - 1)];
    if (this.picks.cursor === null) this.picks.choose(key); // sans clavier nulle part, la plage part de la ligne visée
    this.picks.range(keys, key);
    this.#paint(key);
  }

  // Ctrl+A : tout ce que la liste montre.
  all() {
    if (this.#x.choice()) { this.#x.notice(this.#x.t('multi.choiceOne')); return; }
    this.picks.all(this.#x.keys());
    this.#paint(null);
  }

  // Échap : le choix se vide, quand il compte plusieurs lignes (rend vrai : l'Échap a servi). Avec une seule ligne, Échap garde son sens (fermer).
  deselect() {
    if (this.picks.size < 2) return false;
    this.picks.deselect();
    this.#paint(null);
    return true;
  }

  // Ces lignes, et elles seules, prennent le choix ; la dernière (ou `cursor`) le clavier.
  chooseMany(keys, cursor) {
    this.picks.set(keys, cursor);
    this.#paint(this.picks.cursor);
  }

  // Ce qu'un geste vient de ranger (des copies, des fichiers collés) prend le choix, pour ce que la liste en montre ; rien d'autre ne bouge.
  revealMany(keys) {
    const shown = new Set(this.#x.keys());
    const here = keys.filter(key => shown.has(key));
    if (here.length) this.chooseMany(here);
  }

  // La liste a changé (relue, filtrée, triée) : ce qui n'y est plus sort du choix. Les lignes sont redessinées juste après par l'explorateur : rien n'est peint
  // ici.
  reconcile() { this.picks.prune(this.#x.keys()); }

  // Sur quelles lignes agit un geste du clavier : le choix, sinon la ligne du clavier (`fallback`), sauf si la personne vient de vider le choix.
  actors(fallback = this.picks.cursor) { return this.picks.actors(this.#x.keys(), fallback); }

  // Sur quelles lignes agit un geste de la ligne `key` (son menu, un glissement) : tout le choix quand la ligne en fait partie et qu'il en compte plusieurs,
  // sinon elle seule, qui devient alors le choix.
  rowKeys(key) {
    const keys = this.picks.forRow(this.#x.keys(), key);
    if (keys.length < 2) this.choose(key, false);
    return keys;
  }

  // Les lignes choisies et ce qu'elles pèsent, quand elles sont plusieurs ; rien pour une seule ou aucune (la barre dit alors la ligne).
  facts() {
    if (this.picks.size < 2) return null;
    const rows = this.#x.rows().filter(row => this.picks.has(rowKey(row)));
    return { count: rows.length, bytes: sumWeights(pickedFiles(rows)) };
  }

  // Les fichiers que le bouton « Atelier PDF » prend dans le choix (`fileFor` : la clé d'une ligne → son fichier, ou null pour un dossier) : le fichier seul,
  // ou la liste des fichiers dans l'ordre de la liste quand le choix en compte plusieurs.
  atelierFiles(fileFor) {
    const files = this.picks.ordered(this.#x.keys()).map(fileFor).filter(Boolean);
    return files.length > 1 ? files : files[0] || null;
  }

  // La ligne seule choisie, en ligne de la liste, ou null (aucune, ou plusieurs).
  soleRow() {
    const key = this.picks.only;
    return key === null ? null : this.#x.rows().find(row => rowKey(row) === key) || null;
  }

  // Les lignes choisies sont peintes (`aria-selected`) et la ligne du clavier est la seule dans l'ordre de tabulation ; `focus` : le clavier va à cette ligne.
  #paint(focus) {
    const list = this.#x.list();
    list.setAttribute('aria-multiselectable', String(!this.#x.choice()));
    for (const row of list.querySelectorAll('[data-key]')) {
      row.setAttribute('aria-selected', String(this.picks.has(row.dataset.key)));
      row.tabIndex = row.dataset.key === this.picks.cursor ? 0 : -1;
    }
    const target = focus ? this.#x.rowFor(focus) : null;
    if (target) { target.tabIndex = 0; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest' }); }
    this.#x.info();
  }
}

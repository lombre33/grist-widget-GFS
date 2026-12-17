// Les gestes des filtres de la fenêtre de l'annuaire (js/annuaire/annuaire-window.js) : le bouton « Filtres », la barre, les cases, les groupes de valeurs,
// l'interrupteur, « Un créneau précis… », « Plus de valeurs ». Sorti de la fenêtre pour qu'elle reste sous les 600 lignes de code de l'outil d'audit (audit du
// 15/12, défaut n° 23 ; coupe du 17/12, corps inchangés). La fenêtre garde les filtres choisis : un geste lui donne les nouveaux (`refilter`), elle les écrit
// et redessine. `data-act` y arrive par `annuaire-actions.js` (`window_.filterGestures`).
//
// x : { menu() (le bouton « Filtres » et son panneau), filters() (les filtres choisis, lus), refilter(filtres) (les nouveaux : la fenêtre se redessine),
//   clearNote(), focus(clé, repli),
//   show(), scope(), o() (les options de la fenêtre) }

import { toggledMany } from './annuaire-value-groups.js';
import { optionsOf } from './annuaire-model.js';
import { AVAILABLE_KEY, slotsIn, withSlot } from './annuaire-occupation.js';

export class FilterGestures {
  #x;

  constructor(x) { this.#x = x; }

  // Le bouton « Filtres » : ouvre ou ferme le panneau, posé sous lui.
  toggleFilters() { this.#x.menu().toggle(); }

  // Un bouton de la barre des filtres : ouvre ou ferme le menu de ses valeurs.
  toggleFilterMenu(col) { this.#x.menu().toggle(col); }

  // Un filtre qu'on replie ou déplie dans le panneau.
  toggleFilterSection(col) { this.#x.menu().toggleSection(col); }

  // Le bouton « Réinitialiser » du pied : plus aucune valeur choisie.
  resetFilters() {
    const x = this.#x;
    const open = x.menu().isOpen; // un panneau ouvert garde le clavier
    x.clearNote();
    x.refilter({});
    if (!open) x.focus('filters', 'search');
  }

  toggleFilter(col, value) {
    const x = this.#x;
    const set = new Set(x.filters()[col] || []);
    if (!set.delete(value)) set.add(value);
    x.refilter({ ...x.filters(), [col]: set });
    x.focus(`fl:${col}:${value}`);
  }

  // Un groupe de valeurs d'un filtre (14/12) : sa case coche ou décoche toutes les valeurs dessous ; sa flèche l'ouvre ou le replie.
  toggleFilterGroup(col, path, values) {
    const x = this.#x;
    x.refilter({ ...x.filters(), [col]: toggledMany(x.filters()[col], values) });
    x.focus(`fg:${col}:${path}`);
  }

  toggleGroupOpen(col, path) { this.#x.menu().toggleGroup(col, path); }

  // Un segment d'un interrupteur à deux valeurs (lot 3) : il choisit sa valeur et retire l'autre ; un clic sur le seul segment choisi le retire.
  switchFilter(col, value) {
    const x = this.#x;
    const only = x.filters()[col] && x.filters()[col].size === 1 && x.filters()[col].has(value);
    x.refilter({ ...x.filters(), [col]: only ? new Set() : new Set([value]) });
    x.focus(`fw:${col}:${value}`);
  }

  // « Un créneau précis… » du filtre « Libre … » : la fenêtre du créneau, puis le filtre (un créneau à la fois : le nouveau remplace l'ancien).
  pickSlot() {
    const x = this.#x;
    x.menu().close();
    void x.o().onSlot(slotsIn(x.filters()[AVAILABLE_KEY])[0] || null).then(slot => { if (slot) x.refilter(withSlot(x.filters(), slot)); });
  }

  // Les valeurs d'un filtre au-delà des pastilles : la liste avec recherche (js/ui/pick-window.js), ouverte par le contrôle.
  moreFilter(col) {
    const x = this.#x;
    const { current, data } = x.show();
    const option = optionsOf(x.scope().base, data, current.table, x.o().t, x.filters()[AVAILABLE_KEY]).find(each => each.col === col);
    x.menu().close();
    if (option) void x.o().onFilterMore(col, option).then(value => { if (value !== null) this.toggleFilter(col, value); });
  }
}

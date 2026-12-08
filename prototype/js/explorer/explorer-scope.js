// « Ce dossier, ou partout » : dans un dossier, la recherche et le filtre de type restent dans ce dossier et ses sous-dossiers ; le bouton « Partout » du fil
// d'Ariane les étend à tout le document (demande du porteur du 08/12 : « le bouton pour chercher par nom ne tient pas compte du dossier »). La règle est dans
// js/explorer/explorer-model.js (`searchesHere`) ; ce module dessine le bouton, la phrase d'une liste vide et la bascule.
//
// ctx : { t, state, filtering } (js/explorer/explorer.js) ; `state.wide` : l'endroit où la personne a dit « Partout » (`placeKey`).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { hasScope, placeKey, searchesHere, pathParts } from './explorer-model.js';
import { folderLabel } from '../sharing/spaces-filing.js';

// Le bouton « Partout » : visible quand une recherche ou un filtre est en cours dans un dossier (à la racine, tout est déjà cherché), enfoncé quand la
// recherche est partout. Grisé n'a pas de sens ici : il n'existe que quand il peut servir.
export function paintScope(button, ctx) {
  const { t, state } = ctx;
  const shown = ctx.filtering && hasScope(state);
  button.hidden = !shown;
  if (!shown) return;
  const wide = state.wide === placeKey(state);
  button.textContent = t('ex.scope.all');
  button.setAttribute('aria-pressed', String(wide));
  button.title = wide ? t('ex.scope.backHint') : t('ex.scope.allHint', { folder: folderName(t, state.path) });
}

// Le dossier ouvert, comme le fil d'Ariane le dit.
export function folderName(t, path) {
  const last = pathParts(path).at(-1);
  return last ? folderLabel(t, last.path, last.name) : '';
}

// L'endroit où la personne dit « Partout » (ou revient à « ce dossier ») : le même geste pour le bouton du fil d'Ariane et pour celui d'une liste vide.
export function widen(state, on) { state.wide = on ? placeKey(state) : null; }

// Une recherche sans résultat dans ce dossier (jamais une impasse) : la phrase (`emptyMessage`) dit le dossier, ce bouton cherche partout. Pas pendant que les
// pièces jointes de toutes les tables se lisent : la liste n'est pas encore complète.
export const wantsAllButton = ctx => ctx.filtering && searchesHere(ctx.state) && !(ctx.pjf && ctx.pjf.sweeping);

export function emptyAllButton(ctx, onAll) {
  const button = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'empty-scope' } }, icon('search'), ctx.t('ex.scope.searchAll'));
  button.addEventListener('click', onAll);
  return button;
}

// Le geste de « Partout » et de la frappe dans le champ, sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit.
// deps : { state() (l'état de l'explorateur), pj() (js/explorer/pj-folder.js), redraw() (le fil d'Ariane et la liste se redessinent) }
export class ScopeControl {
  #d;

  constructor(deps) { this.#d = deps; }

  // « Partout » (ou le retour à « ce dossier ») : dans les pièces jointes, les tables pas encore lues se lisent d'abord.
  set(on) {
    const state = this.#d.state();
    widen(state, on);
    state.sel = null;
    if (on && state.view === 'pj') void this.#d.pj().readAll();
    this.#d.redraw();
  }

  // Le bouton du fil d'Ariane : enfoncé, il revient à « ce dossier » ; sinon il sort du dossier.
  toggle() {
    const state = this.#d.state();
    this.set(state.wide !== placeKey(state));
  }

  // Un mot de plus dans le champ : la liste se redessine. La recherche finie (champ vide, aucun type), la suivante repart de « ce dossier ».
  typed(value) {
    const state = this.#d.state();
    state.q = value;
    state.sel = null;
    if (!value && state.type === 'all') state.wide = null;
    this.#d.redraw();
  }
}

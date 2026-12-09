// L'endroit de l'explorateur, pour la reprise après un rechargement de la page (js/broker/resume.js) : la vue où la personne est et, dans un dossier, son
// chemin. Du code sans effet de bord sur la page : il lit et pose l'état de l'explorateur (`state`), comme le font `#goFolder` et `#goView` de
// js/explorer/explorer.js, qui dessine ensuite. La recherche, le filtre de type, le tri et la ligne choisie ne se retrouvent pas : un rechargement repart
// d'une liste entière, la personne retrouve l'endroit, pas la manière dont elle le regardait.

import { pathParts } from './explorer-model.js';

// Les vues qu'un rechargement retrouve : un dossier, « Récents », « Favoris », « Partagés avec moi », la corbeille, « Pièces jointes de Grist ». « Ouverts »
// n'en est pas une : sa liste est gardée en mémoire seulement, elle repart vide, et la vue montrerait une page vide ; un dossier de « Partagés avec moi »
// n'est pas gardé non plus (il se lit après les fichiers de la vue). « Pièces jointes de Grist » l'est, avec son dossier « Table/Colonne » (retour du porteur,
// 08/12 : la flèche « précédent » de la barre, depuis une pièce lue dans Publipostage+, ramenait à la racine : la vue était notée comme la racine).
export const PLACE_VIEWS = Object.freeze(['folder', 'recent', 'fav', 'shared', 'trash', 'pj']);

// Les vues où `path` vaut : un dossier de GFS, ou le dossier « Table/Colonne » des pièces jointes de Grist.
const PATHED = Object.freeze(['folder', 'pj']);

// Où la personne est : { view, path } ; `path` ne vaut que dans un dossier, '' ailleurs (et dans « Ouverts », qui se retrouve à la racine).
export function placeOf(state) {
  const view = PLACE_VIEWS.includes(state.view) ? state.view : 'folder';
  return { view, path: PATHED.includes(view) && state.view === view ? state.path || '' : '' };
}

// Pose l'endroit sur l'état : une vue inconnue est la racine ; les dossiers du chemin s'ouvrent dans l'arbre, comme à un clic dans un dossier.
export function applyPlace(state, place) {
  const view = PLACE_VIEWS.includes(place.view) ? place.view : 'folder';
  const path = PATHED.includes(place.view) && typeof place.path === 'string' ? place.path : '';
  Object.assign(state, { view, group: null, q: '', type: 'all', sel: null });
  if (view === 'pj') state.path = path; // ses dossiers ne sont pas ceux de l'arbre : la vue les lit (js/explorer/explorer-pj-place.js)
  if (view === 'folder') {
    state.path = path;
    for (const part of pathParts(path)) state.open.add(part.path);
  }
}

// Entrer dans un dossier reçu d'un autre document : la vue est « Partagés avec moi », d'où que l'on vienne (« Favoris » aussi, depuis que les dossiers reçus s'y
// épinglent), la recherche et le filtre sont remis, aucune ligne n'est choisie.
export function applyGroup(state, id) {
  Object.assign(state, { view: 'shared', group: id, q: '', type: 'all', sel: null });
}

// Le logo qui filtre (module Annuaire, retour du porteur du 14/12 : « le clic sur le logo doit activer un filtre, comme un clic sur les autres éléments d'une
// fiche »). Le logo d'une carte Vitrine ou du bandeau est celui d'une structure de la hiérarchie : un clic filtre l'annuaire sur cette structure, le même geste
// que la pastille d'un champ (`data-act="filter"`, js/annuaire/annuaire-actions.js) et que la case du filtre de son niveau. Une fonction sans effet de bord ;
// le bouton lui-même se dessine dans js/annuaire/annuaire-images.js (`logoNode`).

import { levelKey } from './annuaire-model.js';
import { levelLabel } from './annuaire-items.js';

// Le filtre que porte un logo : { col (la clé du filtre du niveau), value (le nom de la structure), active (déjà choisi), title, tabStop }, ou null quand le
// logo ne vient pas d'un niveau de la hiérarchie (celui d'une personne, ou d'une table que la hiérarchie ne suit pas) : il reste alors une simple image.
// `level` : le rang du niveau qui porte le logo (-1 : aucun), `value` : le nom de la structure ; `ctx` : { t, config, filters (les valeurs choisies : { clé:
//   Set }) }.
export function logoFilter(level, value, { t, config, filters }, tabStop = true) {
  const known = Number.isInteger(level) && level >= 0 && (config.levels || [])[level];
  if (!known || !value) return null;
  const col = levelKey(level);
  return { col, value, tabStop, active: Boolean(filters && filters[col] && filters[col].has(value)),
    title: t('an.vc.filterBy', { name: levelLabel(config.levels[level]), value }) };
}

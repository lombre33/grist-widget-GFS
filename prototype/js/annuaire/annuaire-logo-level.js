// Le niveau du logo (module Annuaire, retour du porteur du 14/12 : « une personne d'un laboratoire, à rattacher à l'établissement : afficher le logo de
// l'établissement et filtrer sur lui »). Au départ le logo vient du chemin de l'onglet « Personnes » (« Structure › Direction › Logo » : celui de la direction,
// voir `logoLevelOf`). La personne peut choisir, dans « Apparence », le niveau dont le logo s'affiche (`config.logoLevel`, le chemin du niveau écrit comme
// dans « Hiérarchie » : « Structure › Direction ») : la carte montre alors le logo de CE niveau, la colonne de logo étant celle du chemin (son dernier mot),
// et, quand ce niveau n'en a pas (la ligne est vide, ou la personne n'a pas ce niveau), celui du niveau juste au-dessus, puis du suivant. Un clic sur le logo
// filtre sur le niveau qui le porte (js/annuaire/annuaire-logo-filter.js). Des fonctions pures ; rien n'est écrit dans Grist.

import { FIELD_SEPARATOR, keyPath, logoLevelOf } from './annuaire-config.js';

// La clé d'un niveau : son chemin, tel qu'il s'écrit dans la configuration.
export const levelPathKey = level => (level && Array.isArray(level.path) ? level.path.join(FIELD_SEPARATOR) : '');

// Le rang du niveau choisi pour le logo, ou -1 (rien de choisi, ou un niveau qui n'existe plus : le chemin du logo décide alors, comme avant).
export function chosenLogoLevel(config) {
  const key = typeof config.logoLevel === 'string' ? config.logoLevel : '';
  return key ? (config.levels || []).findIndex(level => levelPathKey(level) === key) : -1;
}

// Le logo d'une personne : { att (voir `attachmentOf`), level (le rang du niveau qui le porte, -1 : la personne) } ou null. `read(chemin)` lit l'image que
// ce chemin désigne pour cette personne. Sans niveau choisi : le chemin du logo, tel quel ; avec un niveau choisi : ce niveau, puis ceux du dessus (du plus
// proche au plus haut), puis, quand le logo est une colonne de la personne, le sien.
export function logoOf(config, read) {
  const route = keyPath(config.logo);
  if (!route.length) return null;
  const top = chosenLogoLevel(config);
  if (top < 0) {
    const att = read(route);
    return att ? { att, level: logoLevelOf(config) } : null;
  }
  const column = route[route.length - 1];
  for (let rank = top; rank >= 0; rank--) {
    const att = read([...config.levels[rank].path, column]);
    if (att) return { att, level: rank };
  }
  const own = route.length === 1 ? read(route) : null;
  return own ? { att: own, level: -1 } : null;
}

// Les niveaux qu'une personne peut choisir pour le logo : tous ceux de la hiérarchie, dans l'ordre (le premier est le plus haut).
export const logoLevelChoices = config => (config.levels || []).map(level => ({ key: levelPathKey(level), label: level.label ||
  level.path[level.path.length - 1] }));

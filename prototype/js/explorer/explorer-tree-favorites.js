// Les dossiers en favori dans le volet de gauche (lot 3 des favoris, choix du porteur le 09/12 : « Favoris avant "Moi" »). Le bloc du haut (Ouverts, Récents,
// Favoris, Partagés avec moi, Corbeille) reste collé en haut, comme avant ; les dossiers en favori ouvrent la zone qui défile, avant « Moi » : on y va d'un
// clic, sans passer par « Favoris ». Les mêmes lignes que dans « Favoris » (js/explorer/explorer-model.js, `favoriteFolders`) : un dossier de « Moi », un
// espace ou un de ses dossiers, un dossier reçu d'un autre document ; une épingle que la liste ne trouve plus y est grisée (cadenas), et son clic dit pourquoi.
// Du code sans DOM ni effet de bord.

import { favoriteFolders, rowKey } from './explorer-model.js';

// Les lignes du volet : par nom (puis par chemin), comme « Favoris ». `withLost` et `arrivals` : voir `favoriteFolders` (aucune ligne grisée ni dossier reçu
// pendant le choix d'un fichier par une app).
export function treeFavorites(files, pinned, spare, withLost, arrivals, locale) {
  return favoriteFolders(files, pinned, spare, withLost, arrivals).sort((a, b) =>
    a.name.localeCompare(b.name, locale, { sensitivity: 'base', numeric: true }) ||
    a.path.localeCompare(b.path, locale, { numeric: true }));
}

// La clé que la ligne du volet porte (`data-fav`) : celle de la même ligne dans « Favoris ».
export const favoriteKey = rowKey;

// Où mène un clic sur la ligne du volet : un dossier de « Moi » ou d'un espace (`folder`), un dossier reçu (`group`), ou la phrase d'une épingle grisée
// (`notice`, son survol l'a déjà dite : `sentence`). `go` : { folder(path), group(id), notice(text) }.
export function goFavorite(key, sentence, go) {
  if (key.startsWith('dir:')) go.folder(key.slice(4));
  else if (key.startsWith('grp:')) go.group(key.slice(4));
  else go.notice(sentence);
}

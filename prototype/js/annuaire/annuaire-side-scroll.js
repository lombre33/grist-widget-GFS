// En « Cartes larges », la fiche prend une colonne : la liste change de largeur, donc de rangées, à l'ouverture et à la fermeture. La carte que la personne
// a cliquée garde sa distance au haut de la liste, à l'ouverture comme à la fermeture ; sans cela le navigateur la déplace de quelques rangées et « Fermer la
// fiche » ne rend pas la liste là où elle était.

const cardOf = (list, key) => [...list.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === key && node.getClientRects().length > 0) || null;

// La distance de la carte de clé `key` au haut de `list`, en pixels ; `null` quand la carte n'est pas à l'écran (la fiche d'une structure, l'organigramme).
export function cardOffset(list, key) {
  const card = list ? cardOf(list, key) : null;
  return card ? card.getBoundingClientRect().top - list.getBoundingClientRect().top : null;
}

// Fait défiler `list` pour que la carte de clé `key` retrouve la distance `offset` ; rien à faire sans l'une ou sans l'autre.
export function keepCardAt(list, key, offset) {
  const card = list && offset !== null && offset !== undefined ? cardOf(list, key) : null;
  if (card) list.scrollTop += card.getBoundingClientRect().top - list.getBoundingClientRect().top - offset;
}

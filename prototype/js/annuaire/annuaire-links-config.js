// Les liens fonctionnels de l'organigramme, lus de la configuration (module Annuaire, demande du porteur du 08/12) : le trait d'un lien (« dashed » :
// pointillés, un lien fonctionnel ; « solid » : trait plein, un appui) et les liens à une structure (`config.structLinks`). Du code sans effet de bord et sans
// import (annuaire-config.js le lit ; ce qu'en fait l'organigramme est à js/annuaire/annuaire-org-links.js). Une relation n'a un trait que si la personne l'a
// voulu (`rel.link`, absent sans lui) ;
// `structLinks` : [{ col, label, line }], absent quand il n'y en a pas, pour qu'une ligne écrite avant eux se relise et se réécrive à l'identique.

const text = value => (typeof value === 'string' ? value.trim() : '');

export const LINES = Object.freeze(['dashed', 'solid']);
// Le trait d'un lien écrit dans la configuration : « dashed » ou « solid », '' pour rien (une relation sans lien).
export const lineOf = value => (LINES.includes(value) ? value : '');

// Les liens à une structure lus de la configuration : une colonne ne sert qu'une fois, un trait inconnu prend les pointillés.
export function readStructLinks(input) {
  const seen = new Set();
  return (Array.isArray(input) ? input : []).map(each => ({ col: text(each && each.col), label: text(each && each.label), line: lineOf(each && each.line) ||
    LINES[0] }))
    .filter(link => link.col && !seen.has(link.col) && seen.add(link.col));
}

// Ce que `readConfig` ajoute à la configuration : `structLinks` seulement quand il y en a.
export function readLinks(input) {
  const structLinks = readStructLinks(input && input.structLinks);
  return structLinks.length ? { structLinks } : {};
}

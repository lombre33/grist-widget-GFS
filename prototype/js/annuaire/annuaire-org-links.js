// Les liens fonctionnels de l'organigramme de l'annuaire (module Annuaire, demande du porteur du 08/12, d'après l'organigramme DIESE : un « lien fonctionnel »
// se dessine en pointillés, une carte d'appui en trait plein ; choix du porteur : le lien relie une personne à une STRUCTURE (une colonne dont les valeurs sont
// des noms de structures : la carte de la personne se pose à côté de cette structure) ET à une autre PERSONNE (une relation déjà réglée dans « Relations » : un
// trait entre leurs deux cartes)). Du code sans effet de bord, essayé sous Node : les groupes de liens et les cartes posées à côté des structures sont faits
// ici ; la lecture de la configuration est à js/annuaire/annuaire-links-config.js, le dessin à js/annuaire/annuaire-org-view.js et
// js/annuaire/annuaire-org-link-paths.js, le réglage à js/annuaire/annuaire-setup-links.js. Un GROUPE est ce que l'organigramme dessine d'un lien : { id, kind
// ('person' | 'structure'), line, label, rel | col }.

import { normalize } from '../ui/search.js';
import { personItem, nodeIdOf } from './annuaire-items.js';
import { realId } from './annuaire-group-layer.js';

const text = value => (typeof value === 'string' ? value.trim() : '');

// Les groupes que l'organigramme dessine : un par relation qui a un trait, un par lien à une structure. `relations` : ceux de `relationsOf`
// (js/annuaire/annuaire-relations.js) ; `t` dit les noms par défaut (« Lien fonctionnel », « Appui »).
export function linkGroups(config, relations, t) {
  const named = (line, label) => text(label) || t(line === 'dashed' ? 'an.org.link.functional' : 'an.org.link.support');
  return [
    ...relations.filter(rel => rel.link).map(rel => ({ id: rel.key, kind: 'person', rel, line: rel.link, label: named(rel.link, rel.label) })),
    ...(config.structLinks || []).map(link => ({ id: `sl:${link.col}`, kind: 'structure', col: link.col, line: link.line,
      label: named(link.line, link.label) })),
  ];
}

// Les valeurs d'une colonne de lien qu'une personne porte (les noms de structures qu'elle désigne).
const valuesOf = (person, col) => (person.links && person.links[col]) || [];

// Pose, sur chaque structure désignée, les cartes des personnes qui la désignent (`item.sides` : [{ item, group, line }], celles de `people`, donc celles que
// la recherche et les filtres laissent). Une structure se retrouve par son nom (accents, casse et ponctuation ignorés) ; si deux ont le même, la première de
// l'arbre la prend. Une personne qui désigne la structure où elle est rangée n'y ajoute rien : sa carte y est déjà (dans sa pile, ou dans la liste de ses
// personnes). `roots` est complété et rendu.
export function attachSides(roots, people, groups) {
  const wanted = groups.filter(group => group.kind === 'structure');
  if (!wanted.length) return roots;
  const byName = new Map();
  // un nœud de groupe (le regroupement) n'est pas une structure : il ne reçoit pas de carte posée à côté
  const walk = item => { const key = normalize(item.card.title); if (!item.group && !byName.has(key)) byName.set(key, item); item.ch.forEach(walk); };
  roots.forEach(walk);
  for (const group of wanted) {
    for (const person of people) {
      for (const target of new Set(valuesOf(person, group.col).map(value => byName.get(normalize(value))).filter(Boolean))) {
        if (realId(target.id === 'root' ? '' : target.id) === nodeIdOf(person)) continue;
        target.sides = target.sides || [];
        target.sides.push({ item: personItem(person), group: group.id, line: group.line });
      }
    }
  }
  return roots;
}

// Les traits entre deux cartes de personnes : [{ group, line, from, to }], `from` et `to` étant les identifiants de leurs éléments (`p<ligne>`). Un trait n'est
// dessiné que si les deux cartes le sont (une branche repliée, une personne que les filtres écartent : rien).
export function personLinks(groups, people, index) {
  const links = [];
  for (const group of groups.filter(each => each.kind === 'person')) {
    for (const person of people) {
      for (const target of index.direct(person, group.rel)) {
        if (target.row !== person.row) links.push({ group: group.id, line: group.line, from: `p${person.row}`, to: `p${target.row}` });
      }
    }
  }
  return links;
}

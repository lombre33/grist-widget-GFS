// Ce que l'organigramme dessine d'un annuaire (module Annuaire, retour du porteur du 25/11 : « des filtres sur l'organigramme, les mêmes partout », « par
// défaut déplié jusqu'au niveau le plus bas, et une option pour montrer ou non les gens ») : les éléments des deux organigrammes, réduits par la recherche et
// les filtres de la liste. Du code sans effet de bord, essayé sous Node ; le dessin est à js/annuaire/annuaire-org-view.js et la fenêtre à
// js/annuaire/annuaire-window.js.

import { buildTree, buildView, managerTree, withManagers, filterPeople } from './annuaire-model.js';
import { structureItems, managerItems } from './annuaire-items.js';
import { linkGroups, attachSides, personLinks } from './annuaire-org-links.js';
import { liftRoot } from './annuaire-org.js';
import { shownTree } from './annuaire-group-layer.js';

// Au-delà de ce nombre de personnes, l'organigramme des structures ne dessine plus les personnes sous leur structure (des milliers de petites cartes ne
// tiennent pas dans un panneau) : le bouton « Personnes » se grise et dit pourquoi ; les filtres et la recherche font redescendre sous la limite.
export const PEOPLE_MAX = 400;

// La recherche et les filtres en un texte, vide quand il n'y en a pas : quand il change, l'organigramme se déplie de nouveau jusqu'au niveau le plus bas.
export function orgSignature(query, filters) {
  const chosen = Object.entries(filters).filter(([, set]) => set && set.size > 0).map(([key, set]) => `${key}=${[...set].sort().join('|')}`).sort();
  return [String(query).trim(), ...chosen].join(';');
}

// Le mode de l'organigramme (par structures, ou par responsables quand l'annuaire dit qui est le responsable de chacun), ses deux boutons (grisés, jamais
// masqués : un clic dit pourquoi) et s'il a de quoi se dessiner (des niveaux ou une colonne de responsable direct).
export function orgModes(data, wanted, t) {
  const hasManager = Boolean(data && data.config.manager);
  const hasLevels = Boolean(data && data.config.levels.length > 0);
  return { possible: hasManager || hasLevels, mode: hasManager && (wanted === 'managers' || !hasLevels) ? 'managers' : 'structures',
    modes: [{ id: 'structures', label: t('an.org.structures'), greyed: !hasLevels, why: t('an.org.noLevels') },
      { id: 'managers', label: t('an.org.managers'), greyed: !hasManager, why: t('an.org.noManager') }] };
}

// L'arbre des structures de ce que la recherche et les filtres laissent (celui de l'annuaire quand rien ne filtre) : les comptes et les responsables disent la
// même chose que les cartes.
// Avec un regroupement (22/12, js/annuaire/annuaire-group-layer.js), c'est l'arbre regroupé : le même, réduit de la même façon.
export function reducedTree(data, found, signature) {
  if (!signature) return shownTree(data);
  const { levels } = data.config;
  return buildView(found, levels, data.tree.name, [], data.regroup) || buildTree(found, levels, data.tree.name);
}

// Les éléments de l'organigramme `mode` ('structures' ou 'managers') : { roots, found (les personnes qui passent), withPeople (les personnes sont dessinées),
// signature, groups, links, shows, lift }. `wantPeople` : le bouton « Personnes » est allumé ; `linesOf(personne)` : les petites lignes de la carte d'un
// responsable. Chez les responsables, les responsables des personnes trouvées restent pour relier, estompés. Les liens fonctionnels
// (js/annuaire/annuaire-org-links.js) : `groups` (un par relation qui a un trait et par lien à une structure, d'après `relations` et `t`), leurs cartes se
// posent à côté des structures qu'elles désignent (`item.sides`), `links` rend les traits entre cartes de personnes (le dessin n'en trace que ceux dont les
// deux cartes se voient) ; `index` : qui désigne qui (`relationIndex`) ;
// `shows` : l'organigramme montre des cartes de personnes (le bouton « Personnes », ou des cartes posées à côté des structures) ; `lift` : 1 quand la carte de
// l'annuaire n'est pas dessinée et que `roots` sont ses enfants (22/12 : un seul annuaire dans l'organigramme, la carte de son nom ne fait que prendre de la
// hauteur ; `liftRoot`), 0 sinon.
export function orgData({ mode, data, query, filters, wantPeople, linesOf, relations = [], index = null, t = key => key }) {
  const signature = orgSignature(query, filters);
  const found = signature ? filterPeople(data.people, { query, filters }) : data.people;
  const withPeople = mode === 'structures' && wantPeople && found.length <= PEOPLE_MAX;
  const kept = new Set(found.map(person => person.row));
  const groups = linkGroups(data.config, relations, t);
  let roots = [];
  let lift = 0;
  if (found.length && mode === 'managers') {
    roots = managerItems(managerTree(signature ? withManagers(data.people, found) : data.people), linesOf, person => !kept.has(person.row));
  } else if (found.length) {
    const items = structureItems(reducedTree(data, found, signature), data.config.levels, { withPeople, t });
    ({ roots, lift } = liftRoot(attachSides(items, found, groups)));
  }
  return { roots, lift, found, withPeople, signature, groups, links: index && groups.length ? personLinks(groups, data.people, index) : [],
    shows: withPeople || (mode === 'structures' && groups.some(group => group.kind === 'structure')) };
}

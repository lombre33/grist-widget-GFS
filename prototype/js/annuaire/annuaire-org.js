// La mise en page d'un organigramme (module Annuaire, demande du porteur du 25/11 : « super important »), sans bibliothèque : une carte par élément, un trait
// en équerre de chaque parent à ses enfants, les feuilles côte à côte et chaque parent centré au-dessus de ses enfants. Du code sans effet de bord : le dessin
// est à js/annuaire/annuaire-org-view.js. Un élément est { id, ch: [éléments] } ; deux organigrammes s'en servent, celui des structures (l'arbre des niveaux)
// et celui des responsables (js/annuaire/annuaire-model.js, `managerTree`). Lu de gauche à droite (`flow: 'right'`, 09/12), c'est
// js/annuaire/annuaire-org-flow.js.

import { layoutRight } from './annuaire-org-flow.js';

// Tous les éléments qui ont des enfants : l'ensemble des identifiants dépliés.
export function allOpen(roots) {
  const open = new Set();
  const walk = item => { if (item.ch.length) open.add(item.id); item.ch.forEach(walk); };
  roots.forEach(walk);
  return open;
}

// Les éléments dont les enfants se voient au premier regard (retour du porteur, 25/11 : « par défaut l'organigramme est déplié jusqu'au niveau le plus bas ») :
// tous, sauf quand l'organigramme est immense (au-delà de `limit` éléments : plusieurs milliers de cartes ne tiennent pas dans un panneau, le reste se déplie à
// la demande) ; alors seulement les deux premiers étages (`lift` : combien d'étages sont cachés au-dessus de `roots`, voir `liftRoot`).
export function defaultOpen(roots, limit = 400, lift = 0) {
  const all = [];
  const walk = (item, depth) => { all.push([item, depth]); item.ch.forEach(child => walk(child, depth + 1)); };
  roots.forEach(root => walk(root, 0));
  return new Set(all.filter(([item, depth]) => item.ch.length && (all.length <= limit || depth + lift < 2)).map(([item]) => item.id));
}

// La carte de l'annuaire (la racine de l'arbre des structures) ne sert qu'à dire son nom et son compte : quand elle ne porte rien d'autre que ses enfants (ni
// personnes rangées sous elle, ni cartes posées à côté), l'organigramme commence à son premier étage (22/12, « gagner de la place en hauteur ») : ses enfants
// deviennent les racines, côte à côte. { roots, lift } : `lift` est le nombre d'étages cachés au-dessus de `roots` (0 ou 1) ; les cartes gardent leur étage
// dans l'arbre complet (la teinte « par étage » et « par branche » ne change pas), la mise en page ne fait que les remonter d'autant. Une racine sans enfant
// reste (sinon le dessin serait vide), de même qu'une racine qui porte des personnes ou des cartes : sans elle elles n'auraient plus de place.
export function liftRoot(roots) {
  const [root] = roots;
  const carries = root && ((root.people || []).length > 0 || (root.sides || []).length > 0);
  return roots.length === 1 && root.ch.length > 0 && !carries ? { roots: root.ch, lift: 1 } : { roots, lift: 0 };
}

// Les personnes d'une structure, quand l'organigramme les montre (`item.people`, des éléments sans enfant) : une pile de petites cartes sous celle de la
// structure, une par ligne, plutôt que des dizaines de cartes côte à côte. `h` : la hauteur d'une petite carte ; `gap` : l'espace entre deux ; `top` : l'espace
// avant la première.
export const CREW = Object.freeze({ h: 36, gap: 4, top: 14 }); // `top` : la place du bouton de repli, qui déborde sous la carte

// Les cartes placées et les traits : { entries: [{ item, depth, branch, x, y, h, stack, folded, person }], paths: [chemin SVG], edges: [{ parent, kid }],
// width, height }. `box` : { w, h, gx, gy } (la carte, l'espace entre deux cartes d'un étage et entre deux étages) ; `open` : l'ensemble des identifiants
// dépliés ;
// `crew` : la pile des personnes ({ h, gap, top, end }, `CREW` par défaut) ; `head(hasCrew, item)` : la hauteur de la carte d'un élément (`box.h` par défaut ;
//   le style « Bandeau » la réduit au bandeau quand l'élément montre ses personnes dans son cadre ou n'a rien à écrire sous son nom). Un élément replié est une
//   feuille (`folded` : combien d'enfants il cache) ; ses personnes se cachent avec lui. Une structure sans sous-structure montre toujours ses personnes.
//   L'étage d'en dessous commence sous la pile des personnes. `branch` : l'indice, parmi les enfants de la racine, de la branche de la carte (-1 pour la
//   racine) ; `edges` : chaque lien d'un parent à un enfant, pour les traits que le style dessine autrement (courbes, droits, teinte de la branche).
//   `item.sides` ([{ item, group, line }], js/annuaire/annuaire-org-links.js) : les cartes de personnes posées à côté de la structure (leur lien fonctionnel ou
//   leur
//   appui) : une colonne de plus à droite de tout ce que la structure porte, une carte sous l'autre à partir de la hauteur de la structure ; `sideLinks` : {
//   from, to,
//   group, line } pour le trait de chacune (une carte posée garde son `group` et son `line`, `side: true`).
//   `flow` : 'right' pour lire de gauche à droite (les étages sont des colonnes : js/annuaire/annuaire-org-flow.js), 'down' (le départ) de haut en bas.
//   `lift` : combien d'étages `liftRoot` a cachés au-dessus de `roots` (0 ou 1) : les cartes de la première rangée gardent l'étage qu'elles ont dans l'arbre
//   complet et chacune est une branche (la teinte « par branche »).
export function layoutOrg(roots, { box, open, crew: pile = CREW, head = () => box.h, flow = 'down', lift = 0 }) {
  if (flow === 'right') return layoutRight(roots, { box, open, crew: pile, head, lift });
  const entries = [];
  const paths = [];
  const edges = [];
  const sideLinks = [];
  let leaf = 0;
  let bottom = 0;
  const side = (entry, sides, depth, branch) => {
    const x = leaf * (box.w + box.gx);
    const first = Math.max(0, (entry.h - pile.h) / 2);
    leaf++;
    sides.forEach((one, i) => {
      const card = { item: one.item, depth: depth + 1, branch, x, y: entry.y + first + i * (pile.h + pile.gap), h: pile.h, stack: 0, folded: 0, person: true,
        side: true,
        group: one.group, line: one.line };
      entries.push(card);
      sideLinks.push({ from: entry, to: card, group: one.group, line: one.line });
      bottom = Math.max(bottom, card.y + card.h);
    });
  };
  const place = (item, depth, top, branch) => {
    const unfolded = open.has(item.id);
    const crew = unfolded || item.ch.length === 0 ? (item.people || []) : [];
    const stack = crew.length ? pile.top + crew.length * (pile.h + pile.gap) + (pile.end || 0) : 0;
    const high = head(crew.length > 0, item);
    const kids = unfolded ? item.ch : [];
    const placed = kids.map((child, i) => place(child, depth + 1, top + high + stack + box.gy, depth === 0 ? i : branch));
    const entry = { item, depth, branch, x: placed.length ? (placed[0].x + placed.at(-1).x) / 2 : leaf * (box.w + box.gx), y: top, h: high, stack,
      folded: unfolded ? 0 : item.ch.length };
    if (!placed.length) leaf++;
    entries.push(entry);
    crew.forEach((person, i) => entries.push({ item: person, depth: depth + 1, branch, x: entry.x, y: top + high + pile.top + i * (pile.h + pile.gap),
      h: pile.h,
      stack: 0,
      folded: 0, person: true }));
    bottom = Math.max(bottom, top + high + stack);
    if (item.sides && item.sides.length) side(entry, item.sides, depth, branch);
    if (placed.length) {
      paths.push(...links(entry, placed, box));
      edges.push(...placed.map(kid => ({ parent: entry, kid })));
    }
    return entry;
  };
  roots.forEach((root, i) => place(root, lift, 0, lift ? i : -1));
  return { entries, paths, edges, sideLinks, width: Math.max(0, leaf * (box.w + box.gx) - box.gx), height: bottom };
}

// Les traits d'un parent à ses enfants : un trait vers le bas, une barre au-dessus des enfants, un trait vers le bas pour chacun.
function links(parent, kids, box) {
  const centre = entry => entry.x + box.w / 2;
  const down = parent.y + parent.h + parent.stack;
  const mid = down + box.gy / 2;
  const bar = kids.length > 1 ? `M${centre(kids[0])} ${mid}H${centre(kids.at(-1))}` : '';
  return [`M${centre(parent)} ${down}V${mid}${bar}`, ...kids.map(kid => `M${centre(kid)} ${mid}V${kid.y}`)];
}

// Les zooms que les boutons proposent, du plus petit au plus grand ; `step` rend le suivant (ou le même au bord).
export const ZOOMS = Object.freeze([0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5]);
export function step(zoom, direction) {
  const next = direction > 0 ? ZOOMS.find(each => each > zoom + 1e-9) : ZOOMS.findLast(each => each < zoom - 1e-9);
  return next || (direction > 0 ? ZOOMS.at(-1) : ZOOMS[0]);
}

// Le zoom qui fait tenir un dessin de `size` dans `view` (au plus 1 : un petit organigramme n'est pas agrandi), le plus proche des zooms proposés par-dessous.
export function fitZoom(size, view) {
  if (!size.width || !size.height) return 1;
  const wanted = Math.min(1, view.width / size.width, view.height / size.height);
  const fits = ZOOMS.filter(each => each <= wanted + 1e-9);
  return fits.length ? fits.at(-1) : ZOOMS[0];
}

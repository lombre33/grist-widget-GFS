// L'organigramme lu de gauche à droite (module Annuaire, demande du porteur du 08/12, plan décidé le 09/12 : le sens se règle dans « Apparence », pour tous) :
// la mise en page de js/annuaire/annuaire-org.js tournée d'un quart de tour. Chaque étage est une colonne ; les cartes d'une même colonne s'empilent ; un
// parent est centré à gauche de ses enfants. Une carte garde sa taille ; ce qui change, c'est qu'une rangée n'a plus la hauteur de la carte seule : la pile de
// personnes d'une structure et les cartes posées à côté d'elle (ses liens fonctionnels) la rallongent, donc chaque rangée avance d'autant. Du code sans effet
// de bord, qui rend la même forme que `layoutOrg` : { entries, paths, edges, sideLinks, width, height } ; `box.gx` est l'espace entre deux cartes d'une
// colonne, `box.gy` celui entre deux colonnes.

// Les cartes posées sous la pile de personnes d'une structure : l'espace avant la première.
export const SIDE_TOP = 6;
// La barre d'un lien fonctionnel, à gauche de la carte de sa structure, et sa distance au bord.
export const SIDE_BAR = 8;

// La place que prennent, sous la carte d'une structure, ses cartes posées à côté (`count` : combien).
const sideStack = (count, pile) => (count ? SIDE_TOP + count * pile.h + (count - 1) * pile.gap : 0);

// Les traits d'un parent à ses enfants : un trait vers la droite, une barre au-dessus de la hauteur des enfants, un trait vers la droite pour chacun.
function links(parent, kids, box) {
  const from = parent.x + box.w;
  const fy = parent.y + parent.h / 2;
  const bus = from + box.gy / 2;
  const ys = kids.map(kid => kid.y + kid.h / 2);
  const low = Math.min(fy, ...ys);
  const high = Math.max(fy, ...ys);
  return [`M${from} ${fy}H${bus}${high > low ? `M${bus} ${low}V${high}` : ''}`, ...kids.map((kid, i) => `M${bus} ${ys[i]}H${kid.x}`)];
}

// Les cartes placées et les traits, de gauche à droite. Mêmes paramètres que `layoutOrg` (`lift` compris : la première colonne est celle de `roots`).
export function layoutRight(roots, { box, open, crew: pile, head, lift = 0 }) {
  const entries = [];
  const paths = [];
  const edges = [];
  const sideLinks = [];
  const column = box.w + box.gy;
  let cursor = 0; // le haut de la place libre : tout ce qui est posé est au-dessus
  let right = 0;
  const place = (item, depth, branch) => {
    const start = cursor;
    const unfolded = open.has(item.id);
    const crew = unfolded || item.ch.length === 0 ? (item.people || []) : [];
    const stack = crew.length ? pile.top + crew.length * (pile.h + pile.gap) + (pile.end || 0) : 0;
    const high = head(crew.length > 0, item);
    const sides = item.sides || [];
    const placed = (unfolded ? item.ch : []).map((child, i) => place(child, depth + 1, depth === 0 ? i : branch));
    const middle = placed.length ? (placed[0].y + placed[0].h / 2 + placed.at(-1).y + placed.at(-1).h / 2) / 2 : 0;
    const y = placed.length ? Math.max(start, middle - high / 2) : start;
    const entry = { item, depth, branch, x: (depth - lift) * column, y, h: high, stack, folded: unfolded ? 0 : item.ch.length };
    entries.push(entry);
    crew.forEach((person, i) => entries.push({ item: person, depth: depth + 1, branch, x: entry.x, y: y + high + pile.top + i * (pile.h + pile.gap), h: pile.h,
      stack: 0,
      folded: 0, person: true }));
    sides.forEach((one, i) => {
      const card = { item: one.item, depth: depth + 1, branch, x: entry.x, y: y + high + stack + SIDE_TOP + i * (pile.h + pile.gap), h: pile.h, stack: 0,
        folded: 0,
        person: true, side: true, group: one.group, line: one.line };
      entries.push(card);
      sideLinks.push({ from: entry, to: card, group: one.group, line: one.line });
    });
    right = Math.max(right, entry.x + box.w);
    cursor = Math.max(cursor, y + high + stack + sideStack(sides.length, pile) + box.gx);
    if (placed.length) {
      paths.push(...links(entry, placed, box));
      edges.push(...placed.map(kid => ({ parent: entry, kid })));
    }
    return entry;
  };
  roots.forEach((root, i) => place(root, lift, lift ? i : -1));
  return { entries, paths, edges, sideLinks, width: right, height: Math.max(0, cursor - box.gx) };
}

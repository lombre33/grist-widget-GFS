// Les traits des liens fonctionnels de l'organigramme (module Annuaire, demande du porteur du 08/12), sans bibliothèque : le trait d'une carte posée à côté de
// sa structure, et le trait entre deux cartes de personnes (une relation). Du code sans effet de bord, essayé sous Node ; le dessin est à
// js/annuaire/annuaire-org-view.js. Une carte placée est { x, y, h } (la mise en page de js/annuaire/annuaire-org.js) ; `box` : { w, gx } (la largeur d'une
// carte et l'espace entre deux).

// De la structure à la carte posée à côté d'elle : un trait à droite de la structure, une barre juste avant la carte, un trait jusqu'à elle. Plusieurs cartes
// posées l'une sous l'autre partagent la barre.
export function sidePath({ from, to }, box) {
  const y1 = from.y + from.h / 2;
  const y2 = to.y + to.h / 2;
  const bus = to.x - box.gx / 2;
  return `M${from.x + box.w} ${y1}H${bus}${y2 === y1 ? '' : `V${y2}`}H${to.x}`;
}

// Entre deux cartes de personnes : l'une sous l'autre, du bas de la plus haute au haut de l'autre, en S ; côte à côte, du bord de l'une au bord de l'autre.
// Rien quand c'est la même carte.
export function relationPath(a, b, box) {
  if (a === b) return '';
  const [first, second] = a.y < b.y || (a.y === b.y && a.x <= b.x) ? [a, b] : [b, a];
  if (first.y + first.h <= second.y) {
    const y1 = first.y + first.h;
    const mid = (y1 + second.y) / 2;
    return `M${first.x + box.w / 2} ${y1}C${first.x + box.w / 2} ${mid} ${second.x + box.w / 2} ${mid} ${second.x + box.w / 2} ${second.y}`;
  }
  const [left, right] = first.x <= second.x ? [first, second] : [second, first];
  const x1 = left.x + box.w;
  const y1 = left.y + left.h / 2;
  const y2 = right.y + right.h / 2;
  const mid = (x1 + right.x) / 2;
  return `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${right.x} ${y2}`;
}

// Tous les traits à dessiner : [{ d, line, group }] : ceux des cartes posées à côté (`layout.sideLinks`) et ceux des relations (`links` : { group, line, from,
// to } d'identifiants d'éléments, retrouvés dans `entries` ; un trait dont une carte manque (branche repliée, filtre) n'est pas dessiné).
export function linkPaths(layout, links, box) {
  const at = new Map();
  for (const entry of layout.entries) if (!at.has(entry.item.id) || (at.get(entry.item.id).side && !entry.side)) at.set(entry.item.id, entry);
  const drawn = layout.sideLinks.map(link => ({ d: sidePath(link, box), line: link.line, group: link.group }));
  for (const link of links) {
    const a = at.get(link.from);
    const b = at.get(link.to);
    if (a && b && a !== b) drawn.push({ d: relationPath(a, b, box), line: link.line, group: link.group });
  }
  return drawn;
}

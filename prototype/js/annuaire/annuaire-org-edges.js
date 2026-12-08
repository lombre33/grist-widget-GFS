// Les traits de l'organigramme selon l'apparence (module Annuaire, demande du porteur du 08/12) : en équerre comme aujourd'hui (un trait commun et une barre),
// en courbes ou en droits, et, quand les traits prennent la teinte de la branche, un morceau par carte (la barre se coupe entre deux cartes sans que deux
// teintes se superposent). Du code sans effet de bord : il lit les liens que la mise en page rend (`edges`) et rend des chemins SVG avec leur teinte ; le
// dessin est à js/annuaire/annuaire-org-view.js. Sans rien choisir, c'est la mise en page qui dessine (`layout.paths`) : ce module ne sert alors pas.

import { tintOf } from './annuaire-org-look.js';

// Les traits sortent-ils de la mise en page autrement que par `layout.paths` ? (courbes, droits, ou une teinte par branche ou par étage.)
export function needsEdges(look) {
  return look.lines !== 'elbow' || (look.lineColor && (look.color === 'level' || look.color === 'branch'));
}

// Les chemins de tous les liens : [{ d, tint }] (`tint` : une teinte de la charte, ou vide). `box` : la carte et ses espaces
// (js/annuaire/annuaire-org-look.js).
export function edgePaths(edges, box, look) {
  const out = [];
  const byParent = new Map();
  for (const edge of edges) byParent.set(edge.parent, [...(byParent.get(edge.parent) || []), edge.kid]);
  for (const [parent, kids] of byParent) out.push(...(look.lines === 'elbow' ? elbow(parent, kids, box, look) : slanted(parent, kids, box, look)));
  return out;
}

const centre = (entry, box) => entry.x + box.w / 2;
const bottomOf = entry => entry.y + entry.h + entry.stack;

// Courbes ou droits : un chemin du bas du parent (le bas de son cadre quand il montre ses personnes) au haut de chaque enfant, de la teinte de l'enfant.
function slanted(parent, kids, box, look) {
  const from = { x: centre(parent, box), y: bottomOf(parent) };
  return kids.map(kid => {
    const to = { x: centre(kid, box), y: kid.y };
    const reach = (to.y - from.y) * 0.6;
    const d = look.lines === 'curve' ? `M${from.x} ${from.y}C${from.x} ${from.y + reach} ${to.x} ${to.y - reach} ${to.x} ${to.y}` :
      `M${from.x} ${from.y}L${to.x} ${to.y}`;
    return { d, tint: tintOf(look, kid) };
  });
}

// En équerre, un morceau par carte : le tronc du parent (à sa teinte), puis, de chaque côté, la barre découpée entre le parent et chaque enfant (le morceau
// prend la teinte de l'enfant le plus éloigné des deux qu'il relie) et la descente de chaque enfant.
function elbow(parent, kids, box, look) {
  const from = centre(parent, box);
  const down = bottomOf(parent);
  const mid = down + box.gy / 2;
  const out = [{ d: `M${from} ${down}V${mid}`, tint: tintOf(look, parent) }];
  for (const side of [kids.filter(kid => centre(kid, box) < from - 0.5).reverse(), kids.filter(kid => centre(kid, box) > from + 0.5)]) {
    let start = from;
    for (const kid of side) {
      out.push({ d: `M${start} ${mid}H${centre(kid, box)}`, tint: tintOf(look, kid) });
      start = centre(kid, box);
    }
  }
  for (const kid of kids) out.push({ d: `M${centre(kid, box)} ${mid}V${kid.y}`, tint: tintOf(look, kid) });
  return out;
}

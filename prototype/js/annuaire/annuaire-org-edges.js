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
// (js/annuaire/annuaire-org-look.js) ; `flow` : 'right' pour un organigramme lu de gauche à droite (du bord droit du parent au bord gauche de chaque enfant).
export function edgePaths(edges, box, look, flow = 'down') {
  const out = [];
  const byParent = new Map();
  for (const edge of edges) byParent.set(edge.parent, [...(byParent.get(edge.parent) || []), edge.kid]);
  const right = flow === 'right';
  const [straight, bent] = right ? [slantedRight, elbowRight] : [slanted, elbow];
  for (const [parent, kids] of byParent) out.push(...(look.lines === 'elbow' ? bent(parent, kids, box, look) : straight(parent, kids, box, look)));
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

// De gauche à droite, courbes ou droits : du bord droit du parent (à la hauteur de sa carte) au bord gauche de chaque enfant, de la teinte de l'enfant.
const middleOf = entry => entry.y + entry.h / 2;

function slantedRight(parent, kids, box, look) {
  const from = { x: parent.x + box.w, y: middleOf(parent) };
  return kids.map(kid => {
    const to = { x: kid.x, y: middleOf(kid) };
    const reach = (to.x - from.x) * 0.6;
    const d = look.lines === 'curve' ? `M${from.x} ${from.y}C${from.x + reach} ${from.y} ${to.x - reach} ${to.y} ${to.x} ${to.y}` :
      `M${from.x} ${from.y}L${to.x} ${to.y}`;
    return { d, tint: tintOf(look, kid) };
  });
}

// De gauche à droite, en équerre, un morceau par carte : le tronc du parent, puis, au-dessus et au-dessous, la barre découpée entre le parent et chaque enfant
// (le morceau prend la teinte de l'enfant le plus éloigné des deux qu'il relie) et l'arrivée de chaque enfant.
function elbowRight(parent, kids, box, look) {
  const from = parent.x + box.w;
  const fy = middleOf(parent);
  const bus = from + box.gy / 2;
  const out = [{ d: `M${from} ${fy}H${bus}`, tint: tintOf(look, parent) }];
  for (const side of [kids.filter(kid => middleOf(kid) < fy - 0.5).reverse(), kids.filter(kid => middleOf(kid) > fy + 0.5)]) {
    let start = fy;
    for (const kid of side) {
      out.push({ d: `M${bus} ${start}V${middleOf(kid)}`, tint: tintOf(look, kid) });
      start = middleOf(kid);
    }
  }
  for (const kid of kids) out.push({ d: `M${bus} ${middleOf(kid)}H${kid.x}`, tint: tintOf(look, kid) });
  return out;
}

// Les vignettes du réglage de l'organigramme (module Annuaire, demande du porteur du 08/12) : un petit organigramme (un parent, deux enfants) dessiné en SVG,
// dans le style, les couleurs ou les traits que la vignette propose. Les couleurs viennent de la feuille de style (css/annuaire-look.css : classes `om-*`,
// teintes en
// `data-tint`) : le SVG n'a ni `style` ni couleur en dur. Voir js/annuaire/annuaire-setup-org.js.

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, ...kids) => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  node.append(...kids);
  return node;
};

const CARD = { w: 70, h: 24 };
const SPOTS = Object.freeze([{ x: 55, y: 6 }, { x: 6, y: 54 }, { x: 104, y: 54 }]);
// Lu de gauche à droite : le parent à gauche, ses deux enfants à droite.
const SPOTS_RIGHT = Object.freeze([{ x: 6, y: 31 }, { x: 104, y: 6 }, { x: 104, y: 56 }]);

// Une carte en petit, au style `style` ; `tint` : sa teinte (vide : l'accent).
function card(style, { x, y }, tint) {
  const { w, h } = CARD;
  const bars = (left, top) => [el('rect', { class: 'om-bar', x: left, y: top, width: 30, height: 3.4, rx: 1.7 }),
    el('rect', { class: 'om-bar is-soft', x: left, y: top + 6, width: 20, height: 3, rx: 1.5 })];
  const pill = (cls, left, top) => el('rect', { class: cls, x: left, y: top ?? y + h / 2 - 3.5, width: 11, height: 7, rx: 3.5 });
  const box = (top, height) => el('rect', { class: 'om-card', x: x + 0.5, y: top + 0.5, width: w - 1, height: height - 1, rx: 5 });
  const parts = {
    classic: [box(y, h), ...bars(x + 8, y + h / 2 - 5), pill('om-s', x + w - 17)],
    vitrine: [box(y, h), el('rect', { class: 'om-t', x: x + 0.5, y: y + 0.5, width: w - 1, height: 3, rx: 1.5 }),
      el('circle', { class: 'om-i', cx: x + 10, cy: y + h / 2 + 1.5, r: 5 }), ...bars(x + 19, y + h / 2 - 3.5), pill('om-i', x + w - 17)],
    detail: [box(y - 2, h + 6), el('rect', { class: 'om-s', x: x + 6, y: y + 2, width: 11, height: 11, rx: 3 }), ...bars(x + 21, y + 3),
      el('rect', { class: 'om-bar is-soft', x: x + 7, y: y + 19, width: 24, height: 2.6, rx: 1.3 }),
      el('rect', { class: 'om-t', x: x + 1, y: y + 15.5, width: w - 2, height: 0.8 })],
    profile: [box(y + 5, h - 5), el('circle', { class: 'om-s', cx: x + w / 2, cy: y + 5, r: 6 }),
      el('rect', { class: 'om-bar', x: x + w / 2 - 15, y: y + 13, width: 30, height: 3.4, rx: 1.7 }),
      el('rect', { class: 'om-bar is-soft', x: x + w / 2 - 10, y: y + 19, width: 20, height: 3, rx: 1.5 })],
    label: [box(y + 5, 14), el('rect', { class: 'om-s', x: x + 4, y: y + 8, width: 8, height: 8, rx: 2 }),
      el('rect', { class: 'om-bar', x: x + 16, y: y + 10.3, width: 30, height: 3.4, rx: 1.7 }), pill('om-bar is-soft', x + w - 15, y + 8.5)],
  };
  return el('g', tint ? { 'data-tint': tint } : {}, ...(parts[style] || parts.classic));
}

// Les traits d'un parent à ses deux enfants, dans la forme `kind`, de haut en bas ou (`flow` : 'right') de gauche à droite.
function lines(kind, flow) {
  const right = flow === 'right';
  const spots = right ? SPOTS_RIGHT : SPOTS;
  const from = right ? { x: spots[0].x + CARD.w, y: spots[0].y + CARD.h / 2 } : { x: spots[0].x + CARD.w / 2, y: spots[0].y + CARD.h };
  const ends = spots.slice(1).map(spot => (right ? { x: spot.x, y: spot.y + CARD.h / 2 } : { x: spot.x + CARD.w / 2, y: spot.y }));
  const mid = right ? (from.x + ends[0].x) / 2 : (from.y + ends[0].y) / 2;
  const draw = end => {
    if (kind === 'curve') return right ? `M${from.x} ${from.y}C${from.x + 14} ${from.y} ${end.x - 14} ${end.y} ${end.x} ${end.y}` :
      `M${from.x} ${from.y}C${from.x} ${from.y + 14} ${end.x} ${end.y - 14} ${end.x} ${end.y}`;
    if (kind === 'straight') return `M${from.x} ${from.y}L${end.x} ${end.y}`;
    return right ? `M${from.x} ${from.y}H${mid}V${end.y}H${end.x}` : `M${from.x} ${from.y}V${mid}H${end.x}V${end.y}`;
  };
  return ends.map(end => el('path', { class: 'om-line', d: draw(end) }));
}

// Une vignette : le petit organigramme, avec le style (`style`), la forme des traits (`kind`), le sens de lecture (`flow`) et la teinte de chaque carte
// (`tints` : parent, enfant, enfant).
function mini({ style = 'classic', kind = 'elbow', flow = 'down', tints = ['', '', ''] }) {
  return el('svg', { class: 'an-om', viewBox: '0 0 180 86', width: '100%', height: 86, 'aria-hidden': 'true' }, ...lines(kind, flow),
    ...(flow === 'right' ? SPOTS_RIGHT : SPOTS).map((spot, i) => card(style, spot, tints[i])));
}

// Les vignettes montrent le sens de lecture choisi (`flow`, de haut en bas quand on ne le dit pas).
export const styleMini = (style, tint, flow) => mini({ style, flow, tints: style === 'classic' ? ['', '', ''] : [tint, tint, tint] });
export const colorMini = (color, tint, style, flow) => mini({ style, flow, tints: {
  none: ['', '', ''], single: [tint, tint, tint], level: ['blue', 'purple', 'purple'], branch: ['', 'blue', 'orange'] }[color] });
export const linesMini = (kind, flow) => mini({ kind, flow });
export const flowMini = flow => mini({ flow });

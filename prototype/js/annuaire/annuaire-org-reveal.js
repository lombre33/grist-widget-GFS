// Où poser la vue de l'organigramme quand on déplie ou replie une carte (module Annuaire, demande du porteur du 22/12 : « revenir au centre quand on déplie et
// pas à tout à gauche », « un niveau à la fois »). Du code sans effet de bord, essayé sous Node ; le dessin est à js/annuaire/annuaire-org-view.js.
//
import { fitZoom } from './annuaire-org.js';

// Tout se dit en pixels de la zone qui défile (le dessin déjà zoomé, marges comprises), un rectangle étant { x, y, w, h }.

// Le bord qu'on laisse autour de ce qu'on veut voir (petit : la zone est basse, à 700 × 400 elle fait 160 px).
const PAD = 4;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

// La position de défilement qui garde entière la carte (de `start` à `start + size`) dans la place `shown` ; une carte plus grande que la place reste comme
// elle est.
const keep = (value, start, size, shown) => (size + 2 * PAD > shown ? value : clamp(value, start + size + PAD - shown, start - PAD));

// Les positions de défilement { left, top } après qu'une carte s'est dépliée ou repliée.
//   `flow` : 'down' (de haut en bas) ou 'right' (de gauche à droite) ; `view` : { w, h } la place visible ; `max` : { x, y } le plus loin qu'on puisse
//   défiler ;
//   `card` : le rectangle de la carte, une fois le dessin refait ; `kids` : ceux de ses enfants (rien quand elle vient de se replier) ;
//   `anchor` : où la carte était dans la zone visible avant le geste, { x, y } (le coin de la carte moins le défilement d'alors).
// Une carte qui se replie reste là où elle était (c'est sous la souris qu'on vient de cliquer). Une carte qui se déplie se place au milieu de la place, avec
// ses
// enfants : dans le sens où les étages se suivent (vers le bas, ou vers la droite) on ne bouge que pour que la rangée des enfants se voie, sans faire sortir la
//   carte.
export function revealScroll({ flow = 'down', view, max, card, kids = [], anchor }) {
  let left = card.x - anchor.x;
  let top = card.y - anchor.y;
  if (kids.length) {
    const rects = [card, ...kids];
    const from = Math.min(...rects.map(rect => (flow === 'right' ? rect.y : rect.x)));
    const to = Math.max(...rects.map(rect => (flow === 'right' ? rect.y + rect.h : rect.x + rect.w)));
    if (flow === 'right') {
      top = (from + to) / 2 - view.h / 2;
      const end = Math.max(...kids.map(rect => rect.x + rect.w));
      left = clamp(left, end + PAD - view.w, card.x - PAD);
    } else {
      left = (from + to) / 2 - view.w / 2;
      const end = Math.max(...kids.map(rect => rect.y + rect.h));
      top = clamp(top, end + PAD - view.h, card.y - PAD);
    }
  }
  left = keep(left, card.x, card.w, view.w);
  top = keep(top, card.y, card.h, view.h);
  return { left: clamp(Math.round(left), 0, max.x), top: clamp(Math.round(top), 0, max.y) };
}

// Les identifiants de tout ce qui est sous `item` (ses enfants, leurs enfants…) : replier une carte les replie aussi, pour qu'un nouveau dépliage n'ouvre qu'un
// étage (« un niveau à la fois »).
export function below(item) {
  const ids = [];
  const walk = each => each.ch.forEach(child => { ids.push(child.id); walk(child); });
  walk(item);
  return ids;
}

// Le zoom le plus petit qu'on prend tout seul : en dessous, les textes des cartes ne se lisent plus (le zoom à la main va plus bas).
export const AUTO_MIN = 0.67;

// Le zoom qui s'adapte à ce qui est dessiné : celui qui fait tenir le dessin de `size` dans `view` (au plus 100 %, comme `fitZoom`), jamais sous `AUTO_MIN`.
export const autoZoom = (size, view) => Math.max(fitZoom(size, view), AUTO_MIN);

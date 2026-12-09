// Le dessin, dans la fenêtre « Modifier la page », de ce que la personne pose sur une page (lot 4 de l'atelier PDF) : du SVG dans le repère de la page (une
// unité = un point du PDF), posé sur l'image de la page. Du code qui ne décide de rien : `itemNode` rend un ajout, `selectionNode` son cadre et ses poignées.
// Les formes et le texte suivent à la lettre ce que fait le moteur (atelier/edits.js : même ligne de base, même hauteur de ligne, même pointe de flèche), pour
// que ce qu'on voit soit ce qui s'écrit dans le PDF ; les essais du labo le mesurent sur le PDF fabriqué.

import { LINE_HEIGHT, BASELINE, REDACT_FILL, linesOf, boundsOf } from './atelier-edits.js';

const NS = 'http://www.w3.org/2000/svg';
export const FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';
export const HANDLE_PX = 10; // le côté d'une poignée, en pixels de l'écran (jamais en points : elle ne grossit pas avec le zoom)
const HIT_PX = 14; // la largeur où un trait se saisit, en pixels

export function node(doc, name, attrs = {}, ...children) {
  const el = doc.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined) el.setAttribute(key, String(value));
  el.append(...children);
  return el;
}

// La largeur d'un texte en points, mesurée par le navigateur dans la police du dessin (Arial et Helvetica ont les mêmes largeurs). Mesuré à 100 pixels pour que
// l'arrondi de la police n'entre pas dans la mesure.
export function measurer(doc) {
  const canvas = doc.createElement('canvas');
  const context = canvas.getContext && canvas.getContext('2d');
  if (!context) return undefined;
  return (text, size, bold, italic) => {
    context.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}100px ${FONT}`;
    return (context.measureText(text).width * size) / 100;
  };
}

const paint = value => value || 'none';

// La pointe d'une flèche : deux traits de `head` points depuis le bout, écartés de 0,45 rad de part et d'autre du trait (la même que le moteur).
export function arrowHead(edit) {
  const dx = edit.x2 - edit.x1;
  const dy = edit.y2 - edit.y1;
  const length = Math.hypot(dx, dy);
  if (!edit.arrow || length === 0) return [];
  const head = Math.min(length, Math.max(8, edit.width * 4.5));
  const angle = Math.atan2(dy, dx);
  return [-1, 1].map(side => {
    const back = angle + Math.PI + side * 0.45;
    return [edit.x2 + head * Math.cos(back), edit.y2 + head * Math.sin(back)];
  });
}

function textNodes(doc, edit, measure) {
  return linesOf(edit, measure).flatMap((line, row) => (line.trim() === '' ? [] : [node(doc, 'text', {
    x: edit.x, y: edit.y + edit.size * BASELINE + row * edit.size * LINE_HEIGHT, 'font-size': edit.size, 'font-family': FONT, fill: edit.color,
      color: edit.color,
    'font-weight': edit.bold ? 'bold' : 'normal', 'font-style': edit.italic ? 'italic' : 'normal', class: 'at-ed-t', 'pointer-events': 'none' }, line)]));
}

// Une image posée : son aperçu (une adresse `data:`, js/atelier/atelier-pictures.js), étiré à la boîte (ses proportions sont tenues par les poignées) ; tant
// que l'aperçu n'est pas là, un cadre vide.
function pictureNodes(doc, edit, url) {
  const box = { x: edit.x, y: edit.y, width: edit.w, height: edit.h, 'pointer-events': 'none' };
  return [url ? node(doc, 'image', { ...box, href: url, preserveAspectRatio: 'none' }) : node(doc, 'rect', { ...box, class: 'at-ed-missing', fill: 'none' })];
}

// Ce qui se voit d'un ajout (sans le geste de saisie) : une liste de nœuds SVG. `url` : l'aperçu d'une image.
function visuals(doc, edit, measure, url) {
  if (edit.k === 'text') return textNodes(doc, edit, measure);
  if (edit.k === 'image') return pictureNodes(doc, edit, url);
  if (edit.k === 'redact') return [node(doc, 'rect', { x: edit.x, y: edit.y, width: edit.w, height: edit.h, fill: REDACT_FILL, 'pointer-events': 'none' })];
  if (edit.k === 'hilite') return [node(doc, 'rect', { x: edit.x, y: edit.y, width: edit.w, height: edit.h, fill: edit.color, class: 'at-ed-hl',
    'pointer-events': 'none' })];
  if (edit.k === 'rect') {
    return [node(doc, 'rect', { x: edit.x, y: edit.y, width: edit.w, height: edit.h, fill: paint(edit.fill), stroke: paint(edit.stroke),
      'stroke-width': edit.width,
      'pointer-events': 'none' })];
  }
  if (edit.k === 'ellipse') {
    return [node(doc, 'ellipse', { cx: edit.x + edit.w / 2, cy: edit.y + edit.h / 2, rx: edit.w / 2, ry: edit.h / 2, fill: paint(edit.fill),
      stroke: paint(edit.stroke),
      'stroke-width': edit.width, 'pointer-events': 'none' })];
  }
  const stroke = { stroke: edit.color, 'stroke-width': edit.width, 'stroke-linecap': 'round', 'pointer-events': 'none' };
  return [node(doc, 'line', { x1: edit.x1, y1: edit.y1, x2: edit.x2, y2: edit.y2, ...stroke }),
    ...arrowHead(edit).map(([x, y]) => node(doc, 'line', { x1: edit.x2, y1: edit.y2, x2: x, y2: y, ...stroke }))];
}

// Où un ajout se saisit : le trait et le contour d'une forme vide à la souris (le dedans reste à ce qui est dessous), tout le reste dans sa boîte. `k` : pixels
// par point.
function hitNode(doc, edit, measure, k) {
  if (edit.k === 'line') {
    return node(doc, 'line', { x1: edit.x1, y1: edit.y1, x2: edit.x2, y2: edit.y2, stroke: 'transparent', 'stroke-width': Math.max(edit.width, HIT_PX / k),
      'stroke-linecap': 'round', fill: 'none', 'pointer-events': 'stroke' });
  }
  const box = boundsOf(edit, measure);
  const hollow = (edit.k === 'rect' || edit.k === 'ellipse') && !edit.fill;
  const around = hollow ? { stroke: 'transparent', 'stroke-width': Math.max(edit.width, HIT_PX / k), fill: 'none', 'pointer-events': 'stroke' }
    : { fill: 'transparent', 'pointer-events': 'all' };
  if (edit.k === 'ellipse') return node(doc, 'ellipse', { cx: box.x + box.w / 2, cy: box.y + box.h / 2, rx: box.w / 2, ry: box.h / 2, ...around });
  return node(doc, 'rect', { x: box.x, y: box.y, width: box.w, height: box.h, ...around });
}

// Un ajout : un groupe pris au clavier (Tab), qui se dit à voix haute (`label`), avec son dessin et sa zone de saisie. `hidden` : le texte en cours de frappe
// est écrit par le champ, pas par le dessin ; `url` : l'aperçu d'une image.
export function itemNode(doc, edit, { measure, k, label, hidden, url = null }) {
  const group = node(doc, 'g', { class: 'at-ed-item', 'data-id': edit.id, tabindex: 0, role: 'button', 'aria-label': label });
  if (!hidden) group.append(...visuals(doc, edit, measure, url));
  group.append(hitNode(doc, edit, measure, k));
  return group;
}

// Les poignées d'un ajout : [identifiant, x, y].
export function handlesOf(edit, measure) {
  if (edit.k === 'line') return [['a', edit.x1, edit.y1], ['b', edit.x2, edit.y2]];
  const box = boundsOf(edit, measure);
  if (edit.k === 'text') return [['w', box.x, box.y + box.h / 2], ['e', box.x + box.w, box.y + box.h / 2]];
  return [['nw', box.x, box.y], ['ne', box.x + box.w, box.y], ['sw', box.x, box.y + box.h], ['se', box.x + box.w, box.y + box.h]];
}


// Le cadre pointillé de l'ajout choisi et ses poignées (un côté de HANDLE_PX pixels à l'écran, `k` pixels par point).
export function selectionNode(doc, edit, { measure, k }) {
  const box = boundsOf(edit, measure);
  const side = HANDLE_PX / k;
  const group = node(doc, 'g', { class: 'at-ed-sel' });
  if (edit.k !== 'line') {
    group.append(node(doc, 'rect', { class: 'at-ed-frame', x: box.x, y: box.y, width: box.w, height: box.h, fill: 'none', 'vector-effect': 'non-scaling-stroke',
      'pointer-events': 'none' }));
  }
  for (const [handle, x, y] of handlesOf(edit, measure)) {
    group.append(node(doc, 'rect', { class: 'at-ed-handle', x: x - side / 2, y: y - side / 2, width: side, height: side, 'data-handle': handle,
      'vector-effect': 'non-scaling-stroke' }));
  }
  return group;
}

// Ce que dessine le tracé en cours (un rectangle, une ellipse, un trait…) : l'ajout provisoire, sans zone de saisie ni poignées.
export function ghostNode(doc, edit, measure) {
  return node(doc, 'g', { class: 'at-ed-ghost', 'pointer-events': 'none' }, ...visuals(doc, edit, measure));
}

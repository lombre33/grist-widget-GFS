// Le glissé à la main de l'organigramme de l'annuaire ne se lance pas sur une barre de défilement (js/annuaire/annuaire-org-pan.js ; retour du porteur du
// 22/12 : « le glisser-déposer de la barre de défilement est inversé »). La zone qui défile reçoit aussi les clics sur ses barres : sans cette garde, tirer la
// barre vers le bas faisait remonter le dessin. Du code pur, sur une zone factice (les mesures qu'un navigateur donne) ; la vraie souris, sur la vraie barre de
// Firefox, se mesure dans test/annuaire-organigramme-firefox.mjs (`scrollbarProblems`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onScrollbar } from '../js/annuaire/annuaire-org-pan.js';

// Une zone de 664 × 158 posée en (18, 175), sans bordure ; `bar` : la place que prennent ses barres ; `over` : ce qui dépasse du dessin (largeur, hauteur).
function zone({ bar = 0, over = [684, 321], border = 0 } = {}) {
  const scroll = {
    clientLeft: border, clientTop: border, clientWidth: 664 - 2 * border - bar, clientHeight: 158 - 2 * border - bar,
    scrollWidth: over[0], scrollHeight: over[1],
    getBoundingClientRect: () => ({ left: 18, top: 175, width: 664, height: 158 }),
  };
  return scroll;
}
// Un clic en (x, y) relatif au coin de la zone ; `target` : la zone elle-même, sauf mot contraire (une carte, un trait, le fond du dessin).
const press = (scroll, x, y, target = scroll) => onScrollbar(scroll, { target, clientX: 18 + x, clientY: 175 + y });

test('une barre qui prend sa place : un clic sur la barre de droite ou du bas est sur une barre, au milieu du dessin non', () => {
  const scroll = zone({ bar: 12 });
  assert.equal(press(scroll, 658, 60), true, 'la barre verticale, à droite');
  assert.equal(press(scroll, 200, 152), true, 'la barre horizontale, en bas');
  assert.equal(press(scroll, 652, 60), true, 'le premier pixel de la barre verticale');
  assert.equal(press(scroll, 651, 60), false, 'le dernier pixel du dessin');
  assert.equal(press(scroll, 300, 70), false, 'le fond du dessin');
});

test('une barre à gauche (lecture de droite à gauche) ou une bordure : hors du rectangle intérieur', () => {
  const scroll = zone({ bar: 12, border: 1 });
  scroll.clientLeft = 13; // la bordure et la barre, toutes deux à gauche
  assert.equal(press(scroll, 6, 60), true, 'la barre à gauche');
  assert.equal(press(scroll, 0, 60), true, 'la bordure');
  assert.equal(press(scroll, 300, 70), false, 'le fond du dessin');
});

test('une barre posée sur le dessin : le bord de l\'axe qui défile est une barre, l\'autre bord non', () => {
  const scroll = zone({ over: [684, 321] });
  assert.equal(press(scroll, 660, 60), true, 'le bord droit, le dessin dépasse en hauteur');
  assert.equal(press(scroll, 200, 154), true, 'le bord bas, le dessin dépasse en largeur');
  assert.equal(press(scroll, 640, 60), false, 'à 24 px du bord, la main déplace le dessin');
  const tall = zone({ over: [664, 321] });
  assert.equal(press(tall, 200, 154), false, 'le dessin ne dépasse pas en largeur : pas de barre en bas');
  assert.equal(press(tall, 660, 60), true, 'il dépasse en hauteur : la barre est à droite');
  const small = zone({ over: [664, 158] });
  assert.equal(press(small, 660, 154), false, 'rien ne défile : aucune barre');
});

test('un clic dont la cible n\'est pas la zone (une carte, un trait, le fond du dessin) n\'est jamais sur une barre', () => {
  const scroll = zone({ bar: 12 });
  assert.equal(press(scroll, 658, 60, {}), false, 'même au bord, une carte n\'est pas une barre');
  assert.equal(press(zone(), 660, 154, {}), false, 'même sans barre qui prenne sa place');
});

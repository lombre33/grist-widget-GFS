// Où se pose la vue de l'organigramme quand on déplie ou replie une carte, et le zoom qui s'adapte (js/annuaire/annuaire-org-reveal.js ; demande du porteur du 22/12 :
// « revenir au centre quand on déplie et pas à tout à gauche », « un niveau à la fois », « un zoom plus adaptatif »). Du code pur ; la souris, le dessin et les deux
// thèmes se mesurent sous Firefox (test/annuaire-organigramme-firefox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revealScroll, below, autoZoom, AUTO_MIN } from '../js/annuaire/annuaire-org-reveal.js';

const view = { w: 600, h: 300 };
const max = { x: 2000, y: 1000 };
const card = { x: 1000, y: 200, w: 120, h: 60 };
const kid = (x, y = 300) => ({ x, y, w: 120, h: 60 });

test('un dépliage de haut en bas : la vue se met au milieu de la carte et de ses enfants, la carte ne bouge pas en hauteur si leur rangée se voit', () => {
  const kids = [kid(800), kid(1000), kid(1200)];
  const to = revealScroll({ view, max, card, kids, anchor: { x: 40, y: 60 } });
  assert.equal(to.left, 1060 - 300, 'le milieu de ce qui s\'étend de 800 à 1320 est 1060');
  assert.equal(to.top, 200 - 60, 'la carte reste à 60 px du haut de la zone');
});

test('un dépliage de haut en bas : la vue descend juste ce qu\'il faut pour voir la rangée des enfants, sans faire sortir la carte par le haut', () => {
  const low = { ...card, y: 700 };
  const kids = [kid(900, 800), kid(1100, 800)];
  const to = revealScroll({ view, max, card: low, kids, anchor: { x: 40, y: 250 } });
  assert.equal(to.top, 860 + 4 - 300, 'le bas des enfants (860) se voit à 4 px du bas');
  assert.ok(low.y - to.top >= 4, 'la carte reste dans la zone');
  const tall = revealScroll({ view: { w: 600, h: 100 }, max, card: low, kids, anchor: { x: 40, y: 80 } });
  assert.equal(tall.top, 700 - 4, 'une zone trop basse pour la carte et ses enfants garde la carte en vue');
});

test('un repli : la carte reste exactement où elle était dans la zone, aux bornes du défilement près', () => {
  assert.deepEqual(revealScroll({ view, max, card, anchor: { x: 40, y: 60 } }), { left: 960, top: 140 });
  assert.deepEqual(revealScroll({ view, max, card: { ...card, x: 10, y: 10 }, anchor: { x: 200, y: 120 } }), { left: 0, top: 0 }, 'jamais avant le début');
  assert.deepEqual(revealScroll({ view, max: { x: 100, y: 50 }, card, anchor: { x: 0, y: 0 } }), { left: 100, top: 50 }, 'jamais après la fin');
});

test('de gauche à droite : la vue se met au milieu en hauteur, et la colonne des enfants se voit sans faire sortir la carte par la gauche', () => {
  const kids = [{ x: 1200, y: 100, w: 120, h: 60 }, { x: 1200, y: 400, w: 120, h: 60 }];
  const to = revealScroll({ flow: 'right', view, max, card: { x: 1000, y: 250, w: 120, h: 60 }, kids, anchor: { x: 200, y: 100 } });
  assert.equal(to.top, (100 + 460) / 2 - 150, 'le milieu de ce qui va de 100 à 460');
  assert.equal(to.left, 1000 - 200, 'la carte garde sa place : les enfants (jusqu\'à 1320) tiennent déjà dans la zone');
  const far = revealScroll({ flow: 'right', view, max, card: { x: 1000, y: 250, w: 120, h: 60 }, kids, anchor: { x: 500, y: 100 } });
  assert.equal(far.left, 1320 + 4 - 600, 'la colonne des enfants (jusqu\'à 1320) est ramenée dans la zone');
});

test('replier une carte replie aussi tout ce qui est dessous : un nouveau dépliage n\'ouvre qu\'un étage', () => {
  const tree = { id: 'r', ch: [{ id: 'a', ch: [{ id: 'a1', ch: [] }] }, { id: 'b', ch: [] }] };
  assert.deepEqual(below(tree), ['a', 'a1', 'b']);
  assert.deepEqual(below(tree.ch[0]), ['a1']);
  assert.deepEqual(below(tree.ch[1]), []);
});

test('zoom : le plus grand qui fait tout tenir, jamais plus de 100 % ni moins de 67 % tout seul', () => {
  const room = { width: 600, height: 300 };
  assert.equal(autoZoom({ width: 400, height: 200 }, room), 1, 'un petit dessin n\'est pas agrandi');
  assert.equal(autoZoom({ width: 800, height: 200 }, room), 0.67, 'un dessin un peu trop large : le zoom lisible qui tient');
  assert.equal(autoZoom({ width: 5000, height: 3000 }, room), AUTO_MIN, 'un dessin immense : on ne descend pas sous 67 %, on défile');
  assert.equal(AUTO_MIN, 0.67);
});

test('la carte reste entière dans la zone, même repliée près d\'un bord ; une carte plus grande que la zone garde sa place', () => {
  const cut = revealScroll({ view, max, card: { x: 1000, y: 200, w: 120, h: 60 }, anchor: { x: 40, y: -20 } });
  assert.equal(cut.top, 200 - 4, 'elle dépassait en haut : elle revient dans la zone');
  const low = revealScroll({ view, max, card: { x: 1000, y: 800, w: 120, h: 60 }, anchor: { x: 40, y: 280 } });
  assert.equal(low.top, 860 + 4 - 300, 'elle dépassait en bas');
  const huge = revealScroll({ view: { w: 100, h: 50 }, max, card: { x: 1000, y: 200, w: 120, h: 60 }, anchor: { x: 10, y: 10 } });
  assert.deepEqual(huge, { left: 990, top: 190 });
});

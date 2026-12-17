// Déplacer un texte à la souris (lot 4d-4 de l'atelier PDF) : ce qui n'a pas besoin d'un navigateur dans js/atelier/atelier-retext-drag.js. Un clic n'est pas un glisser en deçà de
// quelques pixels, le texte glissé se pose depuis sa place d'origine et reste dans la page, les flèches font un pas d'un point (dix avec Maj), la scène défile près de son bord.
// Le geste lui-même (double, poignée, défilement, Échap) se mesure à la vraie souris dans un vrai Grist : labo/run-atelier-retext-deplacer.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAG_PX, BIG_STEP, farEnough, targetOf, stepOf, scrollFor } from '../js/atelier/atelier-retext-drag.js';

const PAGE = { w: 595, h: 842 };
const UNIT = { key: 'k', box: { x: 60, y: 100, w: 400, h: 12 } };

test('un appui qui bouge à peine reste un clic ; au-delà de quelques pixels, c\'est un glisser', () => {
  assert.equal(farEnough({ x: 10, y: 10 }, { x: 10, y: 10 }), false);
  assert.equal(farEnough({ x: 10, y: 10 }, { x: 10 + DRAG_PX, y: 10 }), false, 'à la limite, encore un clic');
  assert.equal(farEnough({ x: 10, y: 10 }, { x: 10 + DRAG_PX + 1, y: 10 }), true);
  assert.equal(farEnough({ x: 0, y: 0 }, { x: 4, y: 4 }), true, 'en diagonale la distance compte');
});

test('un texte glissé se pose depuis sa place d\'origine et ne sort pas de la page', () => {
  assert.deepEqual(targetOf(UNIT, { x: 30, y: 20 }, PAGE), { dx: 30, dy: 20 });
  assert.deepEqual(targetOf(UNIT, { x: -500, y: -500 }, PAGE), { dx: -60, dy: -100 }, 'bord gauche et haut de la page');
  assert.deepEqual(targetOf(UNIT, { x: 900, y: 9000 }, PAGE), { dx: 135, dy: 730 }, 'bord droit et bas de la page');
  const moved = { ...UNIT, home: UNIT.box, box: { ...UNIT.box, x: 90, y: 90 } };
  assert.deepEqual(targetOf(moved, { x: 5, y: 5 }, PAGE), { dx: 35, dy: -5 }, 'un texte déjà déplacé : le glisser s\'ajoute à son déplacement, depuis sa place d\'origine');
  assert.deepEqual(targetOf(moved, { x: -30, y: 10 }, PAGE), { dx: 0, dy: 0 }, 'ramené à sa place d\'origine : plus de déplacement');
});

test('les flèches font un pas d\'un point, de dix avec Maj ; les autres touches ne font rien', () => {
  assert.deepEqual(stepOf({ key: 'ArrowRight', shiftKey: false }), { dx: 1, dy: 0 });
  assert.deepEqual(stepOf({ key: 'ArrowLeft', shiftKey: false }), { dx: -1, dy: 0 });
  assert.deepEqual(stepOf({ key: 'ArrowUp', shiftKey: false }), { dx: 0, dy: -1 });
  assert.deepEqual(stepOf({ key: 'ArrowDown', shiftKey: true }), { dx: 0, dy: BIG_STEP });
  assert.equal(stepOf({ key: 'a', shiftKey: false }), null);
  assert.equal(stepOf({ key: 'Enter', shiftKey: true }), null);
});

test('la scène défile quand la souris approche de son bord, plus vite plus près, jamais au milieu', () => {
  const rect = { left: 100, top: 200, right: 700, bottom: 430 };
  assert.deepEqual(scrollFor({ x: 400, y: 300 }, rect), { x: 0, y: 0 });
  assert.ok(scrollFor({ x: 400, y: 428 }, rect).y > 0, 'au bord bas, vers le bas');
  assert.ok(scrollFor({ x: 400, y: 202 }, rect).y < 0, 'au bord haut, vers le haut');
  assert.ok(scrollFor({ x: 698, y: 300 }, rect).x > 0, 'au bord droit, vers la droite');
  assert.ok(scrollFor({ x: 102, y: 300 }, rect).x < 0, 'au bord gauche, vers la gauche');
  assert.ok(scrollFor({ x: 400, y: 429 }, rect).y > scrollFor({ x: 400, y: 410 }, rect).y, 'plus près du bord, plus vite');
  assert.ok(Math.abs(scrollFor({ x: 400, y: 5000 }, rect).y) <= 16, 'une souris bien au-delà du bord ne va pas plus vite que le maximum');
});

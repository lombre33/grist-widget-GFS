// « Modifier le texte » directement dans la page (lot 4d-3) : ce qui n'a pas besoin d'un navigateur. Quel texte un clic désigne (les boîtes sont minuscules quand la page est
// montrée entière) et de combien la page s'agrandit sur lui. Le dessin, le curseur et la frappe se mesurent dans un vrai Grist (labo/run-atelier-retext.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unitAt, factorFor, stepFrom, dominantColor, TARGET_PX, MIN_PX, MAX_FACTOR } from '../js/atelier/atelier-retext-zoom.js';

const box = (x, y, w, h) => ({ x, y, w, h });
const A = { key: 'a', box: box(60, 100, 400, 12) };
const B = { key: 'b', box: box(60, 116, 400, 12) };
const GREY = { key: 'g', box: null };

test('un clic dans une boîte la désigne ; près d\'une boîte aussi ; loin de toutes, rien', () => {
  assert.equal(unitAt([A, B], 100, 105, 0).key, 'a');
  assert.equal(unitAt([A, B], 100, 122, 0).key, 'b');
  assert.equal(unitAt([A, B], 100, 98, 5).key, 'a', 'à deux points au-dessus de la boîte, avec 5 points de marge');
  assert.equal(unitAt([A, B], 100, 90, 5), null);
  assert.equal(unitAt([A, B], 480, 105, 5), null);
  assert.equal(unitAt([GREY], 10, 10, 50), null, 'une boîte absente ne se désigne pas');
  assert.equal(unitAt([], 1, 1, 5), null);
});

test('entre deux lignes serrées, c\'est la plus proche ; dans le paragraphe et sa ligne, la ligne', () => {
  assert.equal(unitAt([A, B], 100, 113.5, 5).key, 'a', 'le point est à 1,5 point de A et à 2,5 de B');
  assert.equal(unitAt([A, B], 100, 114.5, 5).key, 'b');
  const whole = { key: 'p', box: box(60, 100, 400, 28) };
  assert.equal(unitAt([whole, A], 100, 105, 0).key, 'a', 'à égalité, la boîte la plus basse (la plus petite)');
});

test('la page ne s\'agrandit pas quand les lettres se lisent déjà et que le texte tient', () => {
  const base = { size: 12, boxW: 380, kFit: 0.28, stageW: 650 };
  assert.equal(factorFor({ ...base, current: 3.5 }), 3.5, '12 points × 0,28 × 3,5 = 11,8 pixels, 372 pixels de large : rien à changer');
});

test('page entière : on vise des lettres de 15 pixels, sans que le texte sorte de la scène', () => {
  const f = factorFor({ current: 1, size: 12, boxW: 380, kFit: 0.28, stageW: 650 });
  assert.ok(Math.abs(f * 12 * 0.28 - TARGET_PX) < 0.01 && f > 1, `facteur ${f}`);
  const wide = factorFor({ current: 1, size: 12, boxW: 520, kFit: 0.28, stageW: 650 });
  assert.ok(520 * 0.28 * wide <= 650 + 0.01, 'un texte large limite l\'agrandissement : il tient dans la scène');
  assert.ok(wide * 12 * 0.28 >= MIN_PX, 'et ses lettres se lisent');
});

test('des lettres minuscules sont plafonnées, un texte plus large que la scène fait reculer l\'agrandissement', () => {
  assert.equal(factorFor({ current: 1, size: 2, boxW: 40, kFit: 0.28, stageW: 650 }), MAX_FACTOR);
  const back = factorFor({ current: 6, size: 12, boxW: 500, kFit: 0.28, stageW: 650 });
  assert.ok(back < 6 && 500 * 0.28 * back <= 650 + 0.01, 'trop agrandi pour ce texte : la page recule');
  assert.equal(factorFor({ current: 1, size: 12, boxW: 380, kFit: 5, stageW: 650 }), 1, 'une page déjà grande (jamais moins que la page entière)');
});

test('les boutons + et − passent d\'un zoom à l\'autre, même depuis un agrandissement automatique', () => {
  const steps = [1, 1.5, 2, 3, 4];
  assert.equal(stepFrom(steps, 3.4, 1), 4);
  assert.equal(stepFrom(steps, 3.4, -1), 3);
  assert.equal(stepFrom(steps, 1, -1), 1);
  assert.equal(stepFrom(steps, 4, 1), 4);
  assert.equal(stepFrom(steps, 5.2, 1), 5.2, 'au-delà du dernier zoom, il n\'y a plus de « plus »');
  assert.equal(stepFrom(steps, 5.2, -1), 4);
});

test('le fond sous un texte est la couleur la plus fréquente, pas celle des lettres', () => {
  const px = (r, g, b, a = 255) => [r, g, b, a];
  const sheet = [...Array(20).fill(px(255, 255, 255)), ...Array(5).fill(px(0, 0, 0)), px(250, 10, 10)].flat();
  assert.equal(dominantColor(new Uint8ClampedArray(sheet)), 'rgb(255, 255, 255)', 'fond blanc, lettres noires');
  const dark = [...Array(12).fill(px(20, 24, 40)), ...Array(9).fill(px(240, 240, 240))].flat();
  assert.equal(dominantColor(new Uint8ClampedArray(dark)), 'rgb(20, 24, 40)', 'page sombre, lettres claires : le champ ne devient pas blanc');
  assert.equal(dominantColor(new Uint8ClampedArray([1, 2, 3, 0, 4, 5, 6, 10])), '', 'aucun pixel opaque : pas de couleur');
  assert.equal(dominantColor(new Uint8ClampedArray([])), '');
});

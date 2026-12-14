import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardOffset, keepCardAt } from '../js/annuaire/annuaire-side-scroll.js';

// Une liste et des cartes de pacotille : seule la géométrie compte ici (le navigateur réel est mesuré par labo/run-annuaire-vitrine.mjs).
const rect = top => ({ top, bottom: top + 10, left: 0, right: 10, width: 10, height: 10 });
const card = (key, top, shown = true) => ({ dataset: { fk: key }, getClientRects: () => (shown ? [rect(top)] : []), getBoundingClientRect: () => rect(top) });
const listOf = (cards, top = 100) => ({ scrollTop: 0, getBoundingClientRect: () => rect(top), querySelectorAll: () => cards });

test('cardOffset : la distance de la carte au haut de la liste ; null quand elle n’est pas à l’écran', () => {
  const list = listOf([card('pe:3', 340), card('pe:4', 500, false)]);
  assert.equal(cardOffset(list, 'pe:3'), 240);
  assert.equal(cardOffset(list, 'pe:4'), null, 'une carte cachée (display: none) n’a pas de distance');
  assert.equal(cardOffset(list, 'pe:9'), null);
  assert.equal(cardOffset(null, 'pe:3'), null);
});

test('keepCardAt : la carte retrouve sa distance, que la liste ait été déplacée vers le haut ou vers le bas', () => {
  const list = listOf([card('pe:3', 900)]);
  list.scrollTop = 715;
  keepCardAt(list, 'pe:3', 240);
  assert.equal(list.scrollTop, 715 + (900 - 100 - 240));
  const up = listOf([card('pe:3', 120)]);
  up.scrollTop = 715;
  keepCardAt(up, 'pe:3', 240);
  assert.equal(up.scrollTop, 715 + (120 - 100 - 240), 'vers le haut aussi');
});

test('keepCardAt : sans distance mémorisée ou sans carte, la liste ne bouge pas', () => {
  const list = listOf([card('pe:3', 900)]);
  list.scrollTop = 715;
  keepCardAt(list, 'pe:3', null);
  keepCardAt(list, 'pe:3', undefined);
  keepCardAt(list, 'pe:8', 240);
  keepCardAt(null, 'pe:3', 240);
  assert.equal(list.scrollTop, 715);
});

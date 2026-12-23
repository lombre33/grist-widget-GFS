// Les touches du champ de script Python (js/console/python-edit.js) : Tab décale seulement dans le retrait d'une ligne ou sur plusieurs lignes choisies et laisse le
// clavier circuler partout ailleurs ; Entrée garde le retrait et l'augmente après un « : ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabEdit, enterEdit } from '../js/console/python-edit.js';

test('Tab dans le retrait d\'une ligne avance jusqu\'au prochain multiple de quatre ; ailleurs il ne fait rien (le clavier passe au bouton suivant)', () => {
  assert.deepEqual(tabEdit('x = 1', 0, 0), { value: '    x = 1', start: 4, end: 4 });
  assert.deepEqual(tabEdit('  x', 2, 2), { value: '    x', start: 4, end: 4 });
  assert.deepEqual(tabEdit('a\n\nb', 2, 2), { value: 'a\n    \nb', start: 6, end: 6 });
  assert.equal(tabEdit('x = 1', 3, 3), null);
  assert.equal(tabEdit('x = 1', 1, 4), null, 'une sélection sur une seule ligne n\'est pas décalée');
});

test('Tab sur plusieurs lignes choisies décale chacune, la sélection suit ; Maj+Tab les ramène sans rien casser', () => {
  const text = 'a\nb\nc';
  const shifted = tabEdit(text, 0, 3);
  assert.deepEqual(shifted, { value: '    a\n    b\nc', start: 4, end: 11 });
  assert.deepEqual(tabEdit(shifted.value, shifted.start, shifted.end, true), { value: 'a\nb\nc', start: 0, end: 3 });
  assert.equal(tabEdit('a\nb', 0, 3, true), null, 'rien à ramener : Maj+Tab laisse le clavier reculer');
  assert.deepEqual(tabEdit('      a', 6, 6, true), { value: '  a', start: 2, end: 2 });
  assert.equal(tabEdit('x = 1', 3, 3, true), null);
});

test('Entrée garde le retrait de la ligne et l\'augmente après un deux-points, sauf dans un commentaire', () => {
  assert.deepEqual(enterEdit('def f():', 8, 8), { value: 'def f():\n    ', start: 13, end: 13 });
  assert.deepEqual(enterEdit('    x = 1', 9, 9), { value: '    x = 1\n    ', start: 14, end: 14 });
  assert.equal(enterEdit('x = 1  # fin :', 14, 14), null, 'un deux-points dans un commentaire n\'augmente rien');
  assert.deepEqual(enterEdit('for x in y:  # boucle', 21, 21), { value: 'for x in y:  # boucle\n    ', start: 26, end: 26 });
  assert.equal(enterEdit('x = 1', 5, 5), null, 'rien à garder : l\'Entrée du champ fait son retour à la ligne');
  assert.deepEqual(enterEdit('  ab', 3, 4), { value: '  a\n  ', start: 6, end: 6 }, 'la sélection est remplacée');
});

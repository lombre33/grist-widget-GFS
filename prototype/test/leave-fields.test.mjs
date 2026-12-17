// `fieldsChanged` (js/ui/leave-fields.js) : le `dirty` des fenêtres qui n'ont que des champs. Sans navigateur : une racine et des champs de papier (tagName, type, value, checked,
// isConnected) et les événements que la page enverrait. Que la question vienne vraiment à Échap, sous Firefox : test/saisie-echap-firefox.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldsChanged } from '../js/ui/leave-fields.js';

const field = (value = '', type = 'text', tagName = 'INPUT') => ({ tagName, type, value, checked: false, isConnected: true });
function page(...nodes) {
  const handlers = {};
  const root = { querySelectorAll: () => nodes, addEventListener: (name, handler) => { (handlers[name] ||= []).push(handler); } };
  const send = (name, target) => { for (const handler of handlers[name] || []) handler({ target }); };
  return { root, send, nodes };
}

test('rien de changé : la fenêtre se quitte sans question, un champ prérempli compris', () => {
  const { root } = page(field('Directory_People'), field('', 'number'));
  assert.equal(fieldsChanged(root)(), false);
});

test('un champ tapé est changé ; retapé comme il était, il ne l\'est plus', () => {
  const name = field('Essai');
  const { root, send } = page(name);
  const dirty = fieldsChanged(root);
  name.value = 'Essai 2'; send('input', name);
  assert.equal(dirty(), true);
  name.value = 'Essai'; send('input', name);
  assert.equal(dirty(), false);
});

test('une zone de texte, une liste et une case comptent ; une recherche, un bouton et un fichier jamais', () => {
  const area = field('', 'textarea', 'TEXTAREA');
  const list = field('a', 'select-one', 'SELECT');
  const box = field('', 'checkbox');
  const search = field('', 'search');
  const file = field('', 'file');
  const { root, send } = page(area, list, box, search, file);
  const dirty = fieldsChanged(root);
  search.value = 'mot'; send('input', search);
  file.value = 'x'; send('change', file);
  assert.equal(dirty(), false, 'ni la recherche ni le fichier');
  area.value = 'notes'; send('input', area);
  assert.equal(dirty(), true, 'la zone de texte');
  area.value = ''; send('input', area);
  list.value = 'b'; send('change', list);
  assert.equal(dirty(), true, 'la liste');
  list.value = 'a'; send('change', list);
  box.checked = true; send('change', box);
  assert.equal(dirty(), true, 'la case');
});

test('un champ ajouté plus tard : prérempli puis touché ne compte que s\'il change ; vide puis rempli compte', () => {
  const { root, send } = page();
  const dirty = fieldsChanged(root);
  const late = field('Titre'); // posé après coup, avec une valeur
  send('focusin', late);
  assert.equal(dirty(), false);
  late.value = 'Titre 2'; send('input', late);
  assert.equal(dirty(), true);
  const blank = field(''); // rempli sans avoir pris le clavier avant (collé par la souris)
  blank.value = 'collé'; send('input', blank);
  assert.equal(dirty(), true);
});

test('une saisie ne s\'oublie pas parce que la fenêtre s\'est redessinée', () => {
  const name = field('');
  const { root, send } = page(name);
  const dirty = fieldsChanged(root);
  name.value = 'Achats'; send('input', name);
  name.isConnected = false; // le volet est redessiné : l'ancien champ quitte la page
  assert.equal(dirty(), true);
  name.value = ''; send('input', name);
  assert.equal(dirty(), false, 'effacé avant le redessin : plus rien à perdre');
});

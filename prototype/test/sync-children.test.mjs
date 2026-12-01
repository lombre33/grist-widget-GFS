// Mettre à jour les enfants d'un nœud sans retirer ceux qui restent (js/ui/sync-children.js) : le volet du plan des bâtiments se redessine à chaque frappe de la recherche,
// et le cadre de la carte qu'il porte (un `iframe`, qui recharge sa page dès qu'on le retire puis le remet) doit rester où il est. Ici un « retrait » est compté pour chaque
// nœud : ceux qui restent n'en voient aucun.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncChildren } from '../js/ui/sync-children.js';

// Un nœud qui compte ses retraits et ses insertions.
function node(name) {
  const self = { name, parent: null, removed: 0, inserted: 0, remove() { this.removed += 1; if (this.parent) this.parent.childNodes = this.parent.childNodes.filter(each => each !== this); this.parent = null; } };
  return self;
}
function parentOf(...kids) {
  const parent = { childNodes: [], insertBefore(child, ref) {
    if (child.parent) child.parent.childNodes = child.parent.childNodes.filter(each => each !== child);
    const at = ref ? this.childNodes.indexOf(ref) : -1;
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, child);
    child.parent = this;
    child.inserted += 1;
  } };
  kids.forEach(kid => parent.insertBefore(kid, null));
  kids.forEach(kid => { kid.inserted = 0; });
  return parent;
}
const names = parent => parent.childNodes.map(child => child.name);

test('les enfants qui restent à leur place ne sont ni retirés ni réinsérés (un cadre déplacé se recharge)', () => {
  const [head, frame, side] = ['head', 'frame', 'side'].map(node);
  const parent = parentOf(head, frame, side);
  syncChildren(parent, [head, frame, side]);
  assert.deepEqual([head, frame, side].map(each => [each.removed, each.inserted]), [[0, 0], [0, 0], [0, 0]]);
  const headAgain = node('head2');
  syncChildren(parent, [headAgain, frame, side]);
  assert.deepEqual(names(parent), ['head2', 'frame', 'side']);
  assert.deepEqual([frame.removed, frame.inserted, side.removed, side.inserted], [0, 0, 0, 0], 'le cadre n\'a pas bougé quand l\'en-tête a été remplacé');
  assert.equal(head.removed, 1, 'l\'ancien en-tête, lui, est retiré');
});

test('un enfant qui disparaît est retiré, un nouveau est inséré à sa place, le reste ne bouge pas', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(node);
  const parent = parentOf(a, b, c);
  syncChildren(parent, [a, c]);
  assert.deepEqual(names(parent), ['a', 'c']);
  assert.deepEqual([a.removed, b.removed, c.removed, c.inserted], [0, 1, 0, 0]);
  const x = node('x');
  syncChildren(parent, [a, x, c]);
  assert.deepEqual(names(parent), ['a', 'x', 'c']);
  assert.equal(x.inserted, 1, 'seul le nouveau est inséré');
  assert.equal(a.inserted, 0);
  syncChildren(parent, []);
  assert.deepEqual(names(parent), []);
});

test('l\'ordre voulu est celui obtenu, y compris quand deux enfants échangent leur place', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(node);
  const parent = parentOf(a, b, c);
  syncChildren(parent, [c, b, a]);
  assert.deepEqual(names(parent), ['c', 'b', 'a']);
  syncChildren(parent, [b, a]);
  assert.deepEqual(names(parent), ['b', 'a']);
  syncChildren(parent, [b, a, c]);
  assert.deepEqual(names(parent), ['b', 'a', 'c']);
});

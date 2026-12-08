// Le choix de plusieurs lignes (js/explorer/explorer-selection.js ; demande du porteur, 08/12 : Ctrl+clic, Maj+clic, Maj+flèches, Ctrl+A, Échap).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Picks, pickedFiles } from '../js/explorer/explorer-selection.js';

const KEYS = ['dir:Formation', 'a', 'b', 'c', 'd', 'e'];
const picked = (picks, keys = KEYS) => picks.ordered(keys);

test('un clic choisit une ligne et elle seule : le clavier et le départ des plages y sont', () => {
  const picks = new Picks();
  picks.choose('b');
  assert.deepEqual([picked(picks), picks.cursor, picks.anchor, picks.only], [['b'], 'b', 'b', 'b']);
  picks.choose('d');
  assert.deepEqual(picked(picks), ['d'], 'un second clic remplace le choix');
});

test('Ctrl+clic ajoute une ligne, puis la retire : le clavier la suit, la plage part d\'elle', () => {
  const picks = new Picks();
  picks.choose('a');
  picks.toggle('c');
  assert.deepEqual([picked(picks), picks.cursor, picks.anchor, picks.size, picks.only], [['a', 'c'], 'c', 'c', 2, null]);
  picks.toggle('c');
  assert.deepEqual([picked(picks), picks.cursor, picks.only], [['a'], 'c', 'a'], 'la ligne retirée garde le clavier sans être choisie');
});

test('retirer la dernière ligne vide le choix : plus aucun geste du clavier ne vise la ligne du clavier', () => {
  const picks = new Picks();
  picks.choose('b');
  picks.toggle('b');
  assert.deepEqual([picks.size, picks.cleared, picks.cursor], [0, true, 'b']);
  assert.deepEqual(picks.actors(KEYS, 'b'), [], 'Suppr ne doit pas partir sur la ligne qu\'on vient de retirer');
  picks.choose('c');
  assert.equal(picks.cleared, false);
});

test('avant tout choix, la ligne qui a le clavier répond encore (Entrée dès l\'ouverture), après Échap non', () => {
  const picks = new Picks();
  assert.deepEqual(picks.actors(KEYS, 'dir:Formation'), ['dir:Formation']);
  assert.deepEqual(picks.actors(KEYS, null), []);
  picks.choose('b');
  picks.toggle('d');
  picks.deselect();
  assert.deepEqual([picks.size, picks.cleared, picks.cursor], [0, true, 'd'], 'Échap vide le choix, le clavier reste');
  assert.deepEqual(picks.actors(KEYS, 'd'), []);
});

test('Maj+clic : de la ligne de départ à celle-ci, dans un sens comme dans l\'autre ; le départ ne bouge pas', () => {
  const picks = new Picks();
  picks.choose('b');
  picks.range(KEYS, 'd');
  assert.deepEqual([picked(picks), picks.cursor, picks.anchor], [['b', 'c', 'd'], 'd', 'b']);
  picks.range(KEYS, 'a');
  assert.deepEqual(picked(picks), ['a', 'b'], 'la plage remplace le choix : elle se rétrécit et passe de l\'autre côté du départ');
  assert.equal(picks.anchor, 'b');
});

test('Ctrl+Maj+clic ajoute la plage au choix ; sans ligne de départ la plage est la ligne seule', () => {
  const picks = new Picks();
  picks.choose('a');
  picks.toggle('e');
  picks.range(KEYS, 'c', true);
  assert.deepEqual(picked(picks), ['a', 'c', 'd', 'e'], 'le choix d\'avant est gardé, la plage de e à c s\'y ajoute');
  const fresh = new Picks();
  fresh.range(KEYS, 'c');
  assert.deepEqual(picked(fresh), ['c']);
  fresh.range(KEYS, 'inconnue');
  assert.deepEqual(picked(fresh), ['c'], 'une clé qui n\'est pas dans la liste ne change rien');
});

test('Ctrl+A choisit tout ce que la liste montre, et le départ des plages ne bouge pas', () => {
  const picks = new Picks();
  picks.choose('c');
  picks.all(KEYS);
  assert.equal(picks.size, KEYS.length);
  assert.deepEqual([picks.cursor, picks.anchor], ['c', 'c']);
  const fresh = new Picks();
  fresh.all(KEYS);
  assert.deepEqual([fresh.cursor, fresh.anchor], ['dir:Formation', 'dir:Formation'], 'sans clavier nulle part, il va à la première ligne');
  fresh.all([]);
  assert.deepEqual([fresh.size, fresh.cleared], [0, true]);
});

test('la liste change : ce qui n\'y est plus sort du choix, le clavier passe à une ligne encore choisie', () => {
  const picks = new Picks();
  picks.choose('a');
  picks.toggle('c');
  picks.toggle('e');
  assert.equal(picks.prune(['a', 'b', 'c', 'd', 'e']), false, 'rien n\'a changé');
  assert.equal(picks.prune(['a', 'b', 'd']), true);
  assert.deepEqual([picked(picks), picks.cursor], [['a'], 'a'], 'le clavier était sur e, disparu : il va à la ligne encore choisie');
  assert.equal(picks.prune([]), true);
  assert.deepEqual([picks.size, picks.cursor, picks.anchor], [0, null, null]);
});

test('les lignes d\'un geste : celles du choix quand elles sont plusieurs, la ligne seule sinon', () => {
  const picks = new Picks();
  picks.choose('b');
  picks.toggle('d');
  picks.toggle('a');
  assert.deepEqual(picks.forRow(KEYS, 'd'), ['a', 'b', 'd'], 'un clic droit sur une ligne choisie vise tout le choix, dans l\'ordre de la liste');
  assert.deepEqual(picks.forRow(KEYS, 'e'), ['e'], 'sur une ligne qui n\'en est pas : elle seule');
  picks.choose('b');
  assert.deepEqual(picks.forRow(KEYS, 'b'), ['b']);
  picks.toggle('c');
  assert.deepEqual(picks.actors(KEYS, 'c'), ['b', 'c'], 'Suppr vise le choix, pas seulement la ligne du clavier');
});

test('le poids : les fichiers des lignes choisies, ceux des dossiers compris, chacun une fois', () => {
  const shared = { key: 's', weight: 10, pieces: [] };
  const rows = [
    { kind: 'file', file: shared },
    { kind: 'file', file: { key: 't', weight: 5 } },
    { kind: 'folder', path: 'F', files: [shared, { key: 'u', weight: 7, pieces: [['att:1', 3]] }] },
    { kind: 'folder', path: 'vide' },
    { kind: 'file', file: { key: 'v' } },
  ];
  const files = pickedFiles(rows);
  assert.deepEqual(files.map(file => file.key), ['s', 't', 'u'], 'le fichier du dossier déjà choisi à part ne compte qu\'une fois ; sans poids : écarté');
  assert.deepEqual(files[1].pieces, [], 'une ligne sans pièces n\'en a pas');
});

test('set : ces lignes et elles seules, la dernière au clavier par défaut ; set([]) vide le choix', () => {
  const picks = new Picks();
  picks.choose('a');
  picks.set(['b', 'c']);
  assert.deepEqual([picks.size, picks.has('a'), picks.has('b'), picks.cursor, picks.anchor, picks.cleared], [2, false, true, 'c', 'c', false]);
  picks.set(['b', 'c'], 'b');
  assert.equal(picks.cursor, 'b');
  picks.set([]);
  assert.deepEqual([picks.size, picks.cursor, picks.cleared], [0, null, true]);
});

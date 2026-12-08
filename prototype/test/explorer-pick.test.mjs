// Choisir plusieurs lignes à la souris et au clavier (js/explorer/explorer-pick.js, demande du porteur, 08/12) : un clic, Ctrl+clic (⌘ sur Mac), Maj+clic, Maj+flèche,
// Ctrl+A, Échap, ce que la liste montre de ce choix (`aria-selected`) et ce que le pied en dit. Le modèle du choix est dans test/explorer-selection.test.mjs ; ici, ce que
// l'explorateur en fait, avec des lignes de doublure. La vraie souris se mesure sous Firefox (test/interfaces-firefox.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PickControl } from '../js/explorer/explorer-pick.js';

const NAMES = ['a', 'b', 'c', 'd', 'e'];

function bench({ choice = false, keys = NAMES, windowed = [] } = {}) {
  const log = { notices: [], infos: 0, focused: [] };
  const rows = keys.filter(key => !windowed.includes(key)).map(key => {
    const row = { dataset: { key }, attrs: {}, tabIndex: -1, setAttribute(name, value) { this.attrs[name] = value; }, focus: () => log.focused.push(key), scrollIntoView: () => {} };
    return row;
  });
  const list = { attrs: {}, setAttribute(name, value) { this.attrs[name] = value; }, querySelectorAll: () => rows };
  const lines = keys.map(key => ({ kind: 'file', key, file: { key, weight: 100, pieces: [] } }));
  const pick = new PickControl({
    keys: () => keys, rows: () => lines.map(line => ({ ...line, file: line.file })), list: () => list, rowFor: key => rows.find(row => row.dataset.key === key) || null,
    choice: () => choice, notice: text => log.notices.push(text), t: key => key, info: () => { log.infos += 1; },
  });
  const selected = () => rows.filter(row => row.attrs['aria-selected'] === 'true').map(row => row.dataset.key);
  return { pick, rows, list, log, selected };
}
const click = (extra = {}) => ({ ctrlKey: false, metaKey: false, shiftKey: false, ...extra });

test('un clic choisit une ligne et elle seule ; Ctrl+clic (ou ⌘+clic) l\'ajoute au choix ou l\'en retire', () => {
  const b = bench();
  b.pick.click(click(), 'b');
  assert.deepEqual([b.selected(), b.pick.picks.cursor], [['b'], 'b']);
  b.pick.click(click({ ctrlKey: true }), 'd');
  b.pick.click(click({ metaKey: true }), 'a');
  assert.deepEqual(b.selected(), ['a', 'b', 'd']);
  b.pick.click(click({ ctrlKey: true }), 'b');
  assert.deepEqual([b.selected(), b.pick.picks.cursor], [['a', 'd'], 'b']);
  b.pick.click(click(), 'c');
  assert.deepEqual(b.selected(), ['c'], 'un clic simple revient à une seule ligne');
});

test('Maj+clic choisit de la ligne de départ à celle-ci, dans l\'ordre de la liste ; Ctrl+Maj+clic ajoute la plage', () => {
  const b = bench();
  b.pick.click(click(), 'b');
  b.pick.click(click({ shiftKey: true }), 'd');
  assert.deepEqual(b.selected(), ['b', 'c', 'd']);
  b.pick.click(click({ shiftKey: true }), 'a');
  assert.deepEqual(b.selected(), ['a', 'b'], 'la plage repart de la même ligne de départ');
  b.pick.click(click({ ctrlKey: true }), 'e');
  b.pick.click(click({ ctrlKey: true, shiftKey: true }), 'c');
  assert.deepEqual(b.selected(), ['a', 'b', 'c', 'd', 'e']);
});

test('la ligne du clavier est la seule dans l\'ordre de tabulation ; la liste dit qu\'elle accepte plusieurs choix', () => {
  const b = bench();
  b.pick.click(click({ ctrlKey: true }), 'c');
  b.pick.click(click({ ctrlKey: true }), 'e');
  assert.deepEqual(b.rows.filter(row => row.tabIndex === 0).map(row => row.dataset.key), ['e']);
  assert.equal(b.list.attrs['aria-multiselectable'], 'true');
});

test('pendant un choix de fichier pour une app, une seule ligne : Ctrl+clic et Maj+clic choisissent la ligne et le disent ; Ctrl+A et Maj+flèche aussi', () => {
  const b = bench({ choice: true });
  b.pick.click(click({ ctrlKey: true }), 'b');
  b.pick.click(click({ shiftKey: true }), 'd');
  b.pick.all();
  b.pick.extend(3);
  assert.deepEqual([b.selected(), b.pick.picks.cursor], [['d'], 'd']);
  assert.deepEqual(b.log.notices, ['multi.choiceOne', 'multi.choiceOne', 'multi.choiceOne', 'multi.choiceOne']);
  assert.equal(b.list.attrs['aria-multiselectable'], 'false');
});

test('Maj+flèche étend le choix et le clavier suit ; borné aux bouts ; sans ligne du clavier la plage part de la ligne visée', () => {
  const b = bench();
  b.pick.click(click(), 'b');
  b.pick.extend(2);
  b.pick.extend(3);
  assert.deepEqual([b.selected(), b.log.focused.at(-1)], [['b', 'c', 'd'], 'd']);
  b.pick.extend(1);
  assert.deepEqual(b.selected(), ['b']);
  b.pick.extend(99);
  assert.deepEqual(b.selected(), ['b', 'c', 'd', 'e'], 'borné à la dernière ligne');
  const none = bench();
  none.pick.extend(2);
  assert.deepEqual(none.selected(), ['c']);
});

test('Ctrl+A choisit tout ce que la liste montre, y compris les lignes que la liste fenêtrée n\'a pas construites ; Échap vide à partir de deux lignes', () => {
  const b = bench({ windowed: ['d', 'e'] });
  b.pick.all();
  assert.equal(b.pick.picks.size, 5, 'les clés viennent des données, non du DOM');
  assert.deepEqual(b.selected(), ['a', 'b', 'c']);
  assert.equal(b.pick.deselect(), true);
  assert.deepEqual([b.pick.picks.size, b.selected()], [0, []]);
  assert.equal(b.pick.deselect(), false, 'plus rien à vider : Échap ferme');
  const single = bench();
  single.pick.click(click(), 'a');
  assert.equal(single.pick.deselect(), false, 'avec une seule ligne, Échap garde son sens (fermer)');
});

test('le pied d\'un choix de plusieurs lignes : leur nombre et leur poids ; une seule ligne ou aucune : rien (la barre dit la ligne)', () => {
  const b = bench();
  assert.equal(b.pick.facts(), null);
  b.pick.click(click(), 'a');
  assert.equal(b.pick.facts(), null);
  assert.equal(b.pick.soleRow().key, 'a');
  b.pick.click(click({ ctrlKey: true }), 'c');
  assert.deepEqual(b.pick.facts(), { count: 2, bytes: 200 });
  assert.equal(b.pick.soleRow(), null);
});

test('un geste sur une ligne du choix vise tout le choix ; sur une ligne hors du choix, elle seule, qui devient le choix', () => {
  const b = bench();
  b.pick.click(click(), 'a');
  b.pick.click(click({ ctrlKey: true }), 'c');
  assert.deepEqual(b.pick.rowKeys('c'), ['a', 'c']);
  assert.deepEqual(b.selected(), ['a', 'c'], 'le menu d\'une ligne du choix ne change pas le choix');
  assert.deepEqual(b.pick.rowKeys('e'), ['e']);
  assert.deepEqual(b.selected(), ['e']);
});

test('ce que la liste ne montre plus sort du choix sans rien peindre ; les lignes rangées (collées, copiées) prennent le choix, pour ce que la liste en montre', () => {
  const keys = [...NAMES];
  const b = bench({ keys });
  b.pick.all();
  keys.splice(1, 2); // b et c disparaissent de la liste
  b.pick.reconcile();
  assert.equal(b.pick.picks.size, 3);
  assert.deepEqual(b.pick.actors(), ['a', 'd', 'e']);
  b.pick.revealMany(['d', 'absent', 'e']);
  assert.deepEqual([b.selected(), b.pick.picks.cursor], [['d', 'e'], 'e']);
  b.pick.revealMany(['absent']);
  assert.equal(b.pick.picks.size, 2, 'rien de ce qui est rangé n\'est montré : le choix reste');
});

test('Échap puis un geste du clavier : le choix vidé ne vise plus la ligne où est resté le clavier', () => {
  const b = bench();
  b.pick.click(click(), 'a');
  b.pick.click(click({ ctrlKey: true }), 'b');
  b.pick.deselect();
  assert.deepEqual(b.pick.actors('a'), []);
  b.pick.click(click(), 'c');
  assert.deepEqual(b.pick.actors('a'), ['c']);
});

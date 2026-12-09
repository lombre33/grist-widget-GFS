// Le rectangle de choix tiré à la souris (js/explorer/explorer-lasso.js, demande du porteur, 08/12 ; cartes du 09/12 : « Seulement dans le vide », « Marge à droite ») :
// la géométrie (quelles lignes un rectangle touche, dans une liste, en vignettes, dans une liste fenêtrée) et la souris (où il part, ce qu'il choisit, Ctrl/Maj, clic dans
// le vide, Échap, défilement au bord), avec des doublures sans DOM. La vraie souris se mesure dans un vrai Grist (labo/run-selection-multiple.mjs, section 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridOf, lassoHits, Lasso, SLOP } from '../js/explorer/explorer-lasso.js';

const rect = (left, top, right, bottom) => ({ left, top, right, bottom });
// Une liste de lignes de 28 px, large de 500 px, qui commence à (0, 0) : les boîtes des lignes construites.
const listBoxes = (from, to) => Array.from({ length: to - from }, (unused, i) => ({ index: from + i, left: 0, top: (from + i) * 28, width: 500, height: 28 }));
// Des vignettes de 112 × 100 px, quatre par rangée, 8 px entre elles.
const tileBoxes = (from, to) => Array.from({ length: to - from }, (unused, i) => {
  const index = from + i;
  return { index, left: 8 + (index % 4) * 120, top: 8 + Math.floor(index / 4) * 108, width: 112, height: 100 };
});

test('liste : un rectangle touche les lignes qu\'il coupe, pas celles à son bord exact ; le vide à droite des lignes (la marge) ne touche rien', () => {
  const grid = gridOf(listBoxes(0, 10), 10);
  assert.deepEqual([grid.perRow, grid.pitchY, grid.w, grid.h], [1, 28, 500, 28]);
  assert.deepEqual(lassoHits(rect(300, 30, 510, 90), grid), [1, 2, 3], 'de la ligne 1 (28 à 56) à la ligne 3 (84 à 112)');
  assert.deepEqual(lassoHits(rect(300, 28, 510, 84), grid), [1, 2], 'au bord exact de la ligne 0 et de la ligne 3 : elles ne sont pas touchées');
  assert.deepEqual(lassoHits(rect(502, 0, 518, 280), grid), [], 'tiré seulement dans la marge de 18 px : aucune ligne');
  assert.deepEqual(lassoHits(rect(400, 0, 400, 100), grid), [], 'un rectangle sans largeur ne touche rien');
  assert.deepEqual(lassoHits(rect(0, -50, 100, 10), grid), [0], 'au-dessus de la liste : borné à la première ligne');
  assert.deepEqual(lassoHits(rect(0, 270, 500, 900), grid), [9], 'sous la dernière ligne : borné à la dernière');
});

test('vignettes : l\'espace entre deux vignettes ne touche rien ; un rectangle prend les vignettes qu\'il coupe, par rangée, dans l\'ordre de la liste', () => {
  const grid = gridOf(tileBoxes(0, 10), 10, 8);
  assert.deepEqual([grid.perRow, grid.pitchX, grid.pitchY, grid.w, grid.h], [4, 120, 108, 112, 100]);
  assert.deepEqual(lassoHits(rect(122, 20, 126, 60), grid), [], 'dans l\'écart de 8 px entre la vignette 0 et la vignette 1');
  assert.deepEqual(lassoHits(rect(100, 90, 200, 130), grid), [0, 1, 4, 5], 'à cheval sur deux rangées et deux colonnes');
  assert.deepEqual(lassoHits(rect(0, 0, 600, 108), grid), [0, 1, 2, 3], 'l\'écart sous la première rangée (108 à 116) ne touche pas la rangée suivante');
  assert.deepEqual(lassoHits(rect(0, 0, 600, 1000), grid), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'la dernière rangée n\'a que deux vignettes : pas de vignette 10 ni 11');
});

test('l\'écart entre rangées se lit sur la rangée suivante quand elle est construite, sinon sur la hauteur et l\'écart donné ; une liste sans boîte n\'a pas de grille', () => {
  assert.equal(gridOf([], 5), null);
  assert.equal(gridOf(listBoxes(0, 3), 0), null, 'une liste sans ligne');
  const one = gridOf([tileBoxes(0, 1)[0]], 10, 8);
  assert.equal(one.pitchY, 108, 'une seule vignette construite : sa hauteur plus l\'écart de la grille');
  assert.equal(one.perRow, 1, 'une seule vignette vue : la grille se lit sur ce qu\'on voit');
  assert.equal(gridOf(tileBoxes(0, 8), 20, 8).pitchY, 108);
});

test('liste fenêtrée : seules des lignes du milieu sont construites, et le rectangle touche aussi celles qui ne le sont pas', () => {
  const grid = gridOf(listBoxes(40, 60), 1000);
  assert.deepEqual([grid.y0, grid.pitchY], [0, 28], 'le haut de la ligne 0 se retrouve depuis la ligne 40');
  assert.deepEqual(lassoHits(rect(0, 28 * 10 + 1, 400, 28 * 13 - 1), grid), [10, 11, 12], 'des lignes bien au-dessus de celles qui sont construites');
  assert.equal(lassoHits(rect(0, 0, 400, 28 * 999), grid).length, 999 + 0, 'de la première à l\'avant-dernière ligne');
  const tiles = gridOf(tileBoxes(40, 60), 1000, 8);
  assert.deepEqual([tiles.x0, tiles.y0], [8, 8], 'vignettes : le coin de la vignette 0 se retrouve depuis la rangée de la vignette 40');
  assert.deepEqual(lassoHits(rect(10, 10, 20, 20), tiles), [0]);
});

// Les doublures de la souris : un conteneur qui défile (520 × 200, ses lignes de 28 px, large de 500 : la marge de 18 px est à droite), un document qui garde ses écouteurs.
function bench({ choice = false, rows = 10 } = {}) {
  const log = { applied: [], notices: [], focused: 0, nodes: 0, removed: 0, cancelled: 0 };
  const frames = [];
  const handlers = new Map();
  const win = {
    requestAnimationFrame: run => { frames.push(run); return frames.length; }, cancelAnimationFrame: () => { log.cancelled += 1; }, getComputedStyle: () => ({ rowGap: '0' }),
    addEventListener: (name, handler) => handlers.set(`win:${name}`, handler), removeEventListener: name => handlers.delete(`win:${name}`),
  };
  const styles = {};
  const node = { className: '', style: { setProperty: (name, value) => { styles[name] = value; } }, setAttribute() {}, remove: () => { log.removed += 1; } };
  const doc = {
    defaultView: win, createElement: () => { log.nodes += 1; return node; },
    addEventListener: (name, handler) => handlers.set(`doc:${name}`, handler), removeEventListener: name => handlers.delete(`doc:${name}`),
  };
  const scroll = {
    ownerDocument: doc, scrollTop: 0, scrollLeft: 0, scrollWidth: 520, scrollHeight: rows * 28, clientWidth: 520, clientHeight: 200,
    getBoundingClientRect: () => ({ left: 100, top: 50, right: 620, bottom: 250 }), addEventListener: (name, handler) => handlers.set(`scroll:${name}`, handler), append() {},
  };
  const keys = Array.from({ length: rows }, (unused, i) => `k${i}`);
  const items = keys.map((key, i) => ({ dataset: { key }, getBoundingClientRect: () => ({ left: 100, top: 50 + 28 * i - scroll.scrollTop, width: 500, height: 28 }) }));
  const list = { querySelectorAll: selector => (selector === '[data-key]' ? items : []), querySelector: () => null, focus: () => { log.focused += 1; } };
  let current = [];
  const lasso = new Lasso({ scroll: () => scroll, list: () => list, keys: () => keys, choice: () => choice, notice: text => log.notices.push(text), t: key => key,
    current: () => current, apply: (hit, base) => log.applied.push([hit, base]) });
  lasso.bind(scroll);
  const empty = { closest: () => null };
  const onRow = { closest: () => ({}) };
  const event = (extra = {}) => ({ button: 0, buttons: 1, defaultPrevented: false, ctrlKey: false, metaKey: false, shiftKey: false, target: empty, clientX: 0, clientY: 0,
    preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra });
  const fire = (name, extra) => { const e = event(extra); const handler = handlers.get(name); if (handler) handler(e); return e; };
  return { lasso, log, frames, handlers, scroll, styles, fire, onRow, setCurrent: value => { current = value; }, hasMove: () => handlers.has('doc:mousemove') };
}

test('le rectangle part du vide (la marge à droite), et ce qu\'il couvre est choisi à chaque mouvement ; il est retiré au bouton lâché, le choix reste', () => {
  const b = bench();
  const down = b.fire('scroll:mousedown', { clientX: 610, clientY: 60 }); // dans la marge : x = 510, y = 10 (contenu)
  assert.equal(down.prevented, true, 'ni texte surligné, ni focus qui part');
  assert.equal(b.lasso.active, true);
  b.fire('doc:mousemove', { clientX: 609, clientY: 61 });
  assert.deepEqual([b.log.nodes, b.log.applied.length], [0, 0], 'moins de 4 px : encore un clic');
  b.fire('doc:mousemove', { clientX: 300, clientY: 130 }); // x = 200, y = 80 : les lignes 0, 1 et 2
  assert.deepEqual(b.log.applied, [[['k0', 'k1', 'k2'], []]]);
  assert.equal(b.log.nodes, 1, 'le rectangle est posé');
  assert.deepEqual([b.styles.left, b.styles.top, b.styles.width, b.styles.height], ['200px', '10px', '310px', '70px']);
  b.fire('doc:mousemove', { clientX: 300, clientY: 131 });
  assert.equal(b.log.applied.length, 1, 'les mêmes lignes : le choix n\'est pas refait');
  b.fire('doc:mousemove', { clientX: 300, clientY: 160 }); // y = 110 : une ligne de plus
  assert.deepEqual(b.log.applied[1], [['k0', 'k1', 'k2', 'k3'], []]);
  b.fire('doc:mouseup', { clientX: 300, clientY: 160 });
  assert.deepEqual([b.lasso.active, b.log.removed, b.log.focused, b.hasMove()], [false, 1, 1, false], 'rectangle retiré, écouteurs retirés, le clavier revient à la liste');
  assert.equal(b.log.applied.length, 2, 'lâcher ne change pas le choix');
});

test('avec Ctrl, ⌘ ou Maj tenu au départ, ce que le rectangle couvre s\'ajoute au choix d\'avant ; sans touche, il le remplace', () => {
  for (const mods of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
    const b = bench();
    b.setCurrent(['k7']);
    b.fire('scroll:mousedown', { clientX: 610, clientY: 60, ...mods });
    b.fire('doc:mousemove', { clientX: 300, clientY: 90 });
    assert.deepEqual(b.log.applied, [[['k0', 'k1'], ['k7']]], Object.keys(mods)[0]);
  }
  const plain = bench();
  plain.setCurrent(['k7']);
  plain.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
  plain.fire('doc:mousemove', { clientX: 300, clientY: 90 });
  assert.deepEqual(plain.log.applied, [[['k0', 'k1'], []]], 'le choix d\'avant n\'est pas gardé');
});

test('un clic dans le vide, sans mouvement, vide le choix ; avec Ctrl, ⌘ ou Maj il le laisse', () => {
  const b = bench();
  b.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
  b.fire('doc:mouseup', { clientX: 611, clientY: 61 });
  assert.deepEqual(b.log.applied, [[[], []]]);
  const keep = bench();
  keep.fire('scroll:mousedown', { clientX: 610, clientY: 60, ctrlKey: true });
  keep.fire('doc:mouseup', { clientX: 610, clientY: 60 });
  assert.deepEqual(keep.log.applied, []);
  assert.equal(keep.lasso.active, false);
});

test('il ne part ni d\'une ligne ni d\'un bouton ni de l\'en-tête (tirer une ligne déplace le fichier), ni de la barre de défilement, ni d\'un autre bouton que le gauche', () => {
  const b = bench();
  b.fire('scroll:mousedown', { target: b.onRow, clientX: 300, clientY: 60 });
  assert.equal(b.lasso.active, false, 'une ligne');
  b.fire('scroll:mousedown', { clientX: 625, clientY: 60 });
  assert.equal(b.lasso.active, false, 'la barre de défilement : à droite du contenu');
  b.fire('scroll:mousedown', { clientX: 300, clientY: 252 });
  assert.equal(b.lasso.active, false, 'sous le conteneur');
  b.fire('scroll:mousedown', { button: 2, clientX: 610, clientY: 60 });
  assert.equal(b.lasso.active, false, 'le clic droit est au menu');
  b.fire('scroll:mousedown', { defaultPrevented: true, clientX: 610, clientY: 60 });
  assert.equal(b.lasso.active, false, 'un geste déjà pris');
  assert.deepEqual([b.log.nodes, b.log.applied], [0, []]);
});

test('Échap pendant le tirage rend le choix tel qu\'il était, retire le rectangle et ne ferme pas l\'explorateur', () => {
  const b = bench();
  b.setCurrent(['k7']);
  b.fire('scroll:mousedown', { clientX: 610, clientY: 60, ctrlKey: true });
  b.fire('doc:mousemove', { clientX: 300, clientY: 130 });
  const key = b.fire('doc:keydown', { key: 'Escape' });
  assert.deepEqual(b.log.applied.at(-1), [[], ['k7']]);
  assert.deepEqual([key.prevented, b.lasso.active, b.log.removed, b.hasMove()], [true, false, 1, false]);
  const other = bench();
  other.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
  other.fire('doc:mousemove', { clientX: 300, clientY: 130 });
  other.fire('doc:keydown', { key: 'a' });
  assert.equal(other.lasso.active, true, 'une autre touche ne le coupe pas');
});

test('le bouton lâché hors de la fenêtre (un mouvement sans bouton enfoncé), le menu contextuel ou la perte du focus mettent fin au tirage', () => {
  const lost = bench();
  lost.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
  lost.fire('doc:mousemove', { clientX: 300, clientY: 130 });
  lost.fire('doc:mousemove', { clientX: 300, clientY: 160, buttons: 0 });
  assert.deepEqual([lost.lasso.active, lost.log.applied.length], [false, 2], 'le dernier mouvement compte, puis fin');
  for (const name of ['doc:contextmenu', 'win:blur']) {
    const b = bench();
    b.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
    b.fire('doc:mousemove', { clientX: 300, clientY: 130 });
    b.fire(name);
    assert.deepEqual([b.lasso.active, b.log.removed], [false, 1], name);
  }
});

test('pendant un choix de fichier pour une app, le rectangle ne choisit rien : la phrase dit d\'en choisir un', () => {
  const b = bench({ choice: true });
  b.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
  b.fire('doc:mousemove', { clientX: 300, clientY: 130 });
  assert.deepEqual([b.log.notices, b.log.applied, b.log.nodes, b.lasso.active], [['multi.choiceOne'], [], 0, false]);
});

test('au bord bas de la liste, elle défile à chaque image et le rectangle grandit avec elle', () => {
  const b = bench({ rows: 20 });
  b.fire('scroll:mousedown', { clientX: 610, clientY: 60 });
  b.fire('doc:mousemove', { clientX: 300, clientY: 245 }); // à 5 px du bas du conteneur
  assert.equal(b.frames.length, 1, 'une image est demandée');
  const first = b.log.applied.at(-1)[0].length;
  const top = b.scroll.scrollTop;
  b.frames.shift()();
  assert.equal(b.scroll.scrollTop > top, true, 'la liste défile');
  assert.equal(b.log.applied.at(-1)[0].length > first, true, 'les lignes qui entrent sous la souris sont prises');
  assert.equal(b.frames.length, 1, 'et l\'image suivante est demandée');
  b.fire('doc:mouseup', { clientX: 300, clientY: 245 });
  assert.equal(b.log.cancelled, 1, 'l\'image en attente est annulée à la fin');
});

test('le seuil du rectangle est de 4 px', () => {
  assert.equal(SLOP, 4);
});

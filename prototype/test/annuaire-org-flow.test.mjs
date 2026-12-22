// L'organigramme lu de gauche à droite (js/annuaire/annuaire-org-flow.js ; plan décidé par le porteur le 09/12 : le sens se règle dans « Apparence ») : une colonne par étage, les
// cartes d'une colonne empilées, chaque parent centré à gauche de ses enfants, la pile de personnes et les cartes posées à côté qui rallongent une rangée, les traits (équerre,
// courbes, droits, une teinte par branche) et le trait d'une carte posée. Du code pur ; le dessin à 700 × 400, la souris et les deux thèmes se mesurent sous Firefox
// (test/annuaire-organigramme-firefox.mjs) et dans le vrai Grist (labo/run-annuaire-organigramme.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultOpen, layoutOrg, liftRoot, CREW } from '../js/annuaire/annuaire-org.js';
import { layoutRight, SIDE_TOP, SIDE_BAR } from '../js/annuaire/annuaire-org-flow.js';
import { edgePaths, needsEdges } from '../js/annuaire/annuaire-org-edges.js';
import { sidePath, relationPath, linkPaths } from '../js/annuaire/annuaire-org-link-paths.js';
import { readOrgLook, orgGeometry } from '../js/annuaire/annuaire-org-look.js';

const box = { w: 100, h: 40, gx: 10, gy: 20 };
const leaf = (id, extra = {}) => ({ id, ch: [], ...extra });
const tree = () => ({ id: 'r', ch: [{ id: 'a', ch: [leaf('a1'), leaf('a2')] }, { id: 'b', ch: [leaf('b1')] }, leaf('c')] });
const at = (layout, id) => layout.entries.find(entry => entry.item.id === id);
const right = (roots, extra = {}) => layoutOrg(roots, { box, open: defaultOpen(roots), flow: 'right', ...extra });
const person = id => leaf(id, { card: {} });
const overlap = (a, b, w) => a.x < b.x + w - 1 && b.x < a.x + w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
const noOverlap = (layout, w = box.w) => layout.entries.every((a, i) => layout.entries.slice(i + 1).every(b => !overlap(a, b, w)));

test('de gauche à droite : une colonne par étage, les feuilles empilées, chaque parent centré sur ses enfants', () => {
  const layout = right([tree()]);
  assert.deepEqual(['r', 'a', 'a1'].map(id => at(layout, id).x), [0, 120, 240], 'une colonne de 100 + 20 par étage');
  assert.deepEqual(['a1', 'a2', 'b1', 'c'].map(id => at(layout, id).y), [0, 50, 100, 50 + 100 - 0], 'a1, a2, b1 : 40 + 10 chacune');
});

test('de gauche à droite : les parents sont centrés sur leurs enfants', () => {
  const layout = right([{ id: 'r', ch: [{ id: 'a', ch: [leaf('a1'), leaf('a2')] }, leaf('b')] }]);
  assert.deepEqual(['a1', 'a2', 'b'].map(id => at(layout, id).y), [0, 50, 100]);
  assert.equal(at(layout, 'a').y, 25, 'entre a1 (0) et a2 (50)');
  assert.equal(at(layout, 'r').y, (25 + 100) / 2, 'entre a (25) et b (100)');
  assert.deepEqual([layout.width, layout.height], [340, 140]);
});

test('de gauche à droite : un élément replié est une feuille qui dit combien d\'enfants il cache', () => {
  const layout = layoutOrg([tree()], { box, open: new Set(['r']), flow: 'right' });
  assert.equal(layout.entries.length, 4);
  assert.deepEqual([at(layout, 'a').folded, at(layout, 'b').folded, at(layout, 'c').folded, at(layout, 'r').folded], [2, 1, 0, 0]);
  assert.deepEqual(['a', 'b', 'c'].map(id => at(layout, id).y), [0, 50, 100]);
});

test('de gauche à droite : la pile de personnes d\'une structure rallonge sa rangée, la structure suivante commence dessous', () => {
  const crew = ['p1', 'p2', 'p3'].map(person);
  const roots = [{ id: 'r', ch: [{ id: 'a', ch: [], people: crew }, leaf('b')] }];
  const layout = right(roots, { crew: CREW });
  const a = at(layout, 'a');
  assert.equal(a.stack, CREW.top + 3 * (CREW.h + CREW.gap));
  assert.deepEqual(['p1', 'p2', 'p3'].map(id => at(layout, id).y), [0, 1, 2].map(i => a.y + 40 + CREW.top + i * (CREW.h + CREW.gap)));
  assert.ok(['p1', 'p2', 'p3'].every(id => at(layout, id).x === a.x && at(layout, id).person));
  assert.equal(at(layout, 'b').y, a.y + 40 + a.stack + box.gx, 'b commence sous la dernière personne de a');
  assert.ok(noOverlap(layout));
});

test('de gauche à droite : un parent plus haut que ses enfants ne remonte pas sur ce qui est au-dessus', () => {
  const crew = Array.from({ length: 4 }, (_, i) => person(`q${i}`));
  const roots = [{ id: 'r', ch: [leaf('x'), { id: 'y', people: crew, ch: [leaf('y1')] }, leaf('z')] }];
  const layout = right(roots, { crew: CREW });
  const [x, y, z] = ['x', 'y', 'z'].map(id => at(layout, id));
  assert.ok(y.y >= x.y + 40 + box.gx, 'y ne recouvre pas x');
  assert.ok(z.y >= y.y + 40 + y.stack + box.gx, 'z commence sous les personnes de y');
  assert.ok(noOverlap(layout));
});

test('de gauche à droite : les cartes posées sont sous la structure et sa pile, dans sa colonne, et rallongent la rangée', () => {
  const sides = [{ item: person('s1'), group: 'g', line: 'dashed' }, { item: person('s2'), group: 'g', line: 'dashed' }];
  const roots = [{ id: 'r', ch: [{ id: 'a', ch: [], people: [person('p1')], sides }, leaf('b')] }];
  const layout = right(roots, { crew: CREW });
  const a = at(layout, 'a');
  const [s1, s2] = ['s1', 's2'].map(id => at(layout, id));
  assert.ok(s1.side && s1.person && s2.side);
  assert.equal(s1.x, a.x);
  assert.equal(s1.y, a.y + 40 + a.stack + SIDE_TOP, 'sous la pile de personnes');
  assert.equal(s2.y, s1.y + CREW.h + CREW.gap);
  assert.equal(at(layout, 'b').y, s2.y + CREW.h + box.gx, 'b commence sous la dernière carte posée');
  assert.deepEqual(layout.sideLinks.map(link => [link.from, link.to, link.line]), [[a, s1, 'dashed'], [a, s2, 'dashed']]);
  assert.ok(noOverlap(layout));
});

test('de gauche à droite : des traits du bord droit du parent au bord gauche de chaque enfant, une barre seulement quand les hauteurs diffèrent', () => {
  const layout = right([{ id: 'p', ch: [leaf('x'), leaf('y')] }, { id: 'q', ch: [leaf('z')] }]);
  assert.equal(layout.paths.length, 5);
  assert.equal(layout.paths.filter(path => path.includes('V')).length, 1, 'p a une barre ; q et son enfant sont alignés');
  const p = at(layout, 'p');
  assert.ok(layout.paths[0].startsWith(`M${p.x + box.w} ${p.y + 20}H${p.x + box.w + 10}`), layout.paths[0]);
  assert.ok(layout.paths.every(path => /^M[\d. ]+H[\d.]+/.test(path)));
});

test('de gauche à droite : rien du tout donne un dessin vide ; plusieurs racines l\'une sous l\'autre', () => {
  const none = layoutRight([], { box, open: new Set(), crew: CREW, head: () => box.h });
  assert.deepEqual([none.entries.length, none.width, none.height], [0, 0, 0]);
  const layout = layoutOrg([leaf('a'), leaf('b')], { box, open: new Set(), flow: 'right' });
  assert.deepEqual(layout.entries.map(entry => [entry.x, entry.y]), [[0, 0], [0, 50]]);
});

test('de haut en bas reste le départ : sans `flow` rien ne change', () => {
  const down = layoutOrg([tree()], { box, open: defaultOpen([tree()]) });
  assert.deepEqual(['a1', 'a2', 'b1', 'c'].map(id => at(down, id).x), [0, 110, 220, 330]);
  assert.deepEqual(layoutOrg([tree()], { box, open: defaultOpen([tree()]), flow: 'down' }), down);
});

test('de gauche à droite, aucune carte n\'en recouvre une autre, quelle que soit la forme (personnes, cartes posées, styles)', () => {
  const sides = n => Array.from({ length: n }, (_, i) => ({ item: person(`s${n}${i}`), group: 'g', line: 'dashed' }));
  const node = (id, ch, people = 0, side = 0) => ({ id, ch, people: Array.from({ length: people }, (_, i) => person(`${id}p${i}`)), sides: sides(side).map(one => ({ ...one,
    item: person(`${id}${one.item.id}`) })) });
  const roots = [node('r', [node('a', [node('a1', [], 6, 2), node('a2', [], 0, 3)], 2), node('b', [node('b1', [], 1), node('b2', [node('b21', [], 5, 1)], 3)], 0, 1), node('c', [], 4)], 3, 1)];
  for (const style of ['classic', 'vitrine', 'compact', 'band']) {
    const look = readOrgLook({ style, flow: 'right' });
    const { box: geoBox, crew, head } = orgGeometry(look);
    const layout = layoutOrg(roots, { box: geoBox, open: defaultOpen(roots), crew, head, flow: 'right' });
    assert.ok(layout.entries.length > 30, style);
    assert.ok(noOverlap(layout, geoBox.w), style);
    const bottom = Math.max(...layout.entries.map(entry => entry.y + entry.h + (entry.person ? 0 : entry.stack)));
    assert.ok(layout.height >= bottom - 1, `la hauteur du dessin contient tout (${style})`);
    assert.ok(layout.entries.every(entry => entry.y >= 0 && entry.x >= 0));
  }
});

test('les traits de gauche à droite : équerre par morceaux teintés, courbes, droits', () => {
  const layout = right([{ id: 'p', ch: [leaf('x'), leaf('y'), leaf('z')] }]);
  const look = over => readOrgLook({ flow: 'right', ...over });
  assert.equal(needsEdges(look({})), false);
  assert.equal(needsEdges(look({ lines: 'curve' })), true);
  const p = at(layout, 'p');
  const curves = edgePaths(layout.edges, box, look({ lines: 'curve' }), 'right');
  assert.equal(curves.length, 3);
  assert.ok(curves.every(({ d }) => d.startsWith(`M${p.x + box.w} ${p.y + 20}C`)), curves[0].d);
  assert.ok(curves.every(({ d }, i) => d.endsWith(`${at(layout, ['x', 'y', 'z'][i]).x} ${at(layout, ['x', 'y', 'z'][i]).y + 20}`)));
  const straight = edgePaths(layout.edges, box, look({ lines: 'straight' }), 'right');
  assert.ok(straight.every(({ d }) => /^M[\d. ]+L[\d. ]+$/.test(d)));
  const tinted = edgePaths(layout.edges, box, look({ color: 'branch', lineColor: true }), 'right');
  assert.ok(tinted.length >= 5, 'un morceau par carte');
  const elbow = edgePaths(layout.edges, box, look({}), 'right');
  assert.equal(elbow.length, 6, 'le tronc, deux morceaux de barre (au-dessus et au-dessous) et une arrivée par enfant');
  assert.ok(elbow.some(({ d }) => /^M[\d.]+ [\d.]+V/.test(d)), 'une barre verticale');
  assert.ok(elbow.every(({ d }) => !/^M[\d.]+ [\d.]+V[\d.]+H/.test(d)), 'jamais l\'équerre de haut en bas');
  assert.notDeepEqual(edgePaths(layout.edges, box, look({ lines: 'curve' }), 'down'), curves, 'le sens change le tracé');
});

test('le trait d\'une carte posée, de gauche à droite : il sort du bord gauche de la structure, descend en retrait et entre dans la carte par son bord gauche', () => {
  const from = { x: 120, y: 50, h: 40 };
  const to = { x: 120, y: 130, h: 36 };
  assert.equal(sidePath({ from, to }, box, 'right'), `M120 70H${120 - SIDE_BAR}V148H120`);
  assert.notEqual(sidePath({ from, to }, box, 'right'), sidePath({ from, to }, box));
  const layout = { entries: [], sideLinks: [{ from, to, group: 'g', line: 'solid' }] };
  assert.deepEqual(linkPaths(layout, [], box, 'right'), [{ d: `M120 70H${120 - SIDE_BAR}V148H120`, line: 'solid', group: 'g' }]);
  assert.equal(linkPaths(layout, [], box)[0].d, sidePath({ from, to }, box), 'sans `flow` : le trait d\'avant');
});

test('les relations de gauche à droite : d\'une colonne à l\'autre à l\'horizontale à chaque bout, dans une même colonne un arc à droite des cartes', () => {
  const a = { x: 120, y: 50, h: 40 };
  const b = { x: 240, y: 130, h: 36 };
  assert.equal(relationPath(a, b, box, 'right'), 'M220 70C230 70 230 148 240 148', 'du bord droit de a au bord gauche de b');
  assert.equal(relationPath(b, a, box, 'right'), relationPath(a, b, box, 'right'), 'le même trait dans un sens ou dans l\'autre');
  const c = { x: 120, y: 130, h: 36 };
  assert.equal(relationPath(a, c, box, 'right'), 'M220 70C236 70 236 148 220 148', 'même colonne : un arc dans l\'espace à droite');
  assert.equal(relationPath(a, a, box, 'right'), '');
  assert.notEqual(relationPath(a, c, box, 'right'), relationPath(a, c, box), 'de haut en bas : le trait d\'avant');
  const layout = { entries: [{ item: { id: 'x' }, ...a }, { item: { id: 'y' }, ...b }], sideLinks: [] };
  assert.deepEqual(linkPaths(layout, [{ from: 'x', to: 'y', group: 'g', line: 'dashed' }], box, 'right'), [{ d: 'M220 70C230 70 230 148 240 148', line: 'dashed', group: 'g' }]);
});

test('de gauche à droite sans la carte de l\'annuaire : la première colonne est celle de ses enfants, leurs étages et leurs branches sont gardés', () => {
  const full = right([tree()]);
  const { roots, lift } = liftRoot([tree()]);
  const lifted = layoutOrg(roots, { box, open: defaultOpen(roots, 400, lift), flow: 'right', lift });
  assert.deepEqual(['a', 'b', 'c'].map(id => at(lifted, id).x), [0, 0, 0], 'les enfants de la carte absente sont la première colonne');
  assert.deepEqual(['a1', 'a2', 'b1'].map(id => at(lifted, id).x), [120, 120, 120]);
  assert.equal(lifted.width, full.width - 120, 'le dessin gagne la colonne de la carte');
  assert.equal(lifted.height, full.height);
  assert.deepEqual(['a', 'b', 'c'].map(id => at(lifted, id).y), ['a', 'b', 'c'].map(id => at(full, id).y), 'les rangées ne bougent pas');
  assert.deepEqual(['a', 'a1', 'b', 'c'].map(id => at(lifted, id).depth), ['a', 'a1', 'b', 'c'].map(id => at(full, id).depth));
  assert.deepEqual(['a', 'a1', 'b', 'b1', 'c'].map(id => at(lifted, id).branch), [0, 0, 1, 1, 2]);
  assert.equal(noOverlap(lifted), true);
});

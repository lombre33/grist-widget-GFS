// Déplacer un texte DÉJÀ écrit (lot 4d-4 de l'atelier PDF, demande du porteur du 15/12 : « il faut que je puisse drag and drop les champs de texte où je veux sur le pdf ») : ce qui
// n'a pas besoin d'un navigateur. Le modèle (la retouche porte `dx` et `dy`, elle ne disparaît que quand le texte est revenu à sa place, en son texte, aligné à gauche), le déplacement
// ramené dans la page, la séance (la liste montre le texte à sa nouvelle place, « Annuler » défait un déplacement, les flèches ne font qu'un pas), le brouillon (un déplacement
// abîmé est borné). Le moteur est dans atelier-retext-move.test.mjs ; la souris se mesure dans un vrai Grist : labo/run-atelier-retext-deplacer.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../js/atelier/atelier-retext-model.js';
import { RetextSession } from '../js/atelier/atelier-retext-session.js';
import { cleanEdits } from '../js/atelier/atelier-edits.js';

const L = (key, text, y, extra = {}) => ({ key, text, editable: true, oneOp: true, reason: '', box: { x: 60, y, w: 400, h: 12 }, ...extra });
const TITLE = L('60.0,780.0', 'Convention', 50);
const A = L('60.0,742.0', 'Le prestataire s\'engage a livrer', 100);
const B = L('60.0,726.0', 'les documents convenus dans les delais', 116);
const C = L('60.0,710.0', 'prevus au contrat.', 132);
const PARA = { key: 'p/60.0,742.0', text: `${A.text} ${B.text} ${C.text}`, lineKeys: [A.key, B.key, C.key], box: { x: 60, y: 100, w: 400, h: 44 }, size: 12, color: '#000000',
  editable: true, reason: '', oneOp: false, justified: false, count: 3, para: true };

function session(edits = [], read = { w: 595, h: 842, mismatch: false, lines: [TITLE, A, B, C], paras: [PARA] }) {
  const pages = [{ uid: 'u1', edits }];
  const s = new RetextSession({ pages: () => pages, change: (uid, next) => { pages.find(page => page.uid === uid).edits = next; } });
  s.setRead('u1', read);
  return { s, pages };
}

// ---------- le modèle ----------

test('un texte déplacé est une retouche, même avec son texte d\'origine ; elle ne disparaît que revenue à sa place', () => {
  const start = Object.freeze([]);
  const one = model.rewritten(start, TITLE, TITLE.text, null, [], { dx: 40, dy: -12.346 });
  assert.equal(one.length, 1);
  assert.deepEqual({ ...one[0], id: null }, { k: 'retext', id: null, key: TITLE.key, was: 'Convention', now: 'Convention', align: 'left', dx: 40, dy: -12.35 });
  assert.equal(start.length, 0, 'rien n\'est changé sur place');
  assert.equal(model.rewritten(one, TITLE, TITLE.text, null, [], { dx: 0, dy: 0 }).length, 0, 'revenu à sa place, en son texte : plus rien');
  const typed = model.rewritten(one, TITLE, 'Convention de partenariat');
  assert.equal(typed.length, 1);
  assert.deepEqual(model.offsetOf(typed[0]), { dx: 40, dy: -12.35 }, 'retaper un texte déplacé ne le ramène pas');
  assert.equal(model.rewritten(typed, TITLE, 'Convention').length, 1, 'le texte d\'origine, déplacé : la retouche reste');
  const aligned = model.rewritten(one, TITLE, TITLE.text, 'center');
  assert.deepEqual(model.offsetOf(aligned[0]), { dx: 40, dy: -12.35 });
  assert.equal(aligned[0].align, 'center');
  assert.equal(model.rewritten(one, TITLE, TITLE.text, null, [], { dx: 40, dy: -12.35 }), one, 'même déplacement : la même liste');
  assert.equal(model.rewritten([], TITLE, TITLE.text, null, [], { dx: 0, dy: 0 }).length, 0, 'un déplacement nul ne laisse rien');
});

test('une retouche sans déplacement garde la forme d\'avant : pas de dx ni de dy', () => {
  const one = model.rewritten([], TITLE, 'Autre');
  assert.ok(!('dx' in one[0]) && !('dy' in one[0]));
  assert.deepEqual(model.offsetOf(one[0]), { dx: 0, dy: 0 });
  assert.equal(model.isMoved(one[0]), false);
  assert.equal(model.isMoved(model.rewritten([], TITLE, TITLE.text, null, [], { dx: 1, dy: 0 })[0]), true);
});

test('le déplacement reste dans la page : à gauche, à droite, en haut, en bas ; une boîte plus large que la page reste calée à gauche', () => {
  const page = { w: 595, h: 842 };
  const home = { x: 60, y: 100, w: 400, h: 12 };
  assert.deepEqual(model.keptInside(home, page, { dx: 30, dy: 20 }), { dx: 30, dy: 20 });
  assert.deepEqual(model.keptInside(home, page, { dx: -500, dy: -500 }), { dx: -60, dy: -100 });
  assert.deepEqual(model.keptInside(home, page, { dx: 900, dy: 9000 }), { dx: 135, dy: 730 });
  assert.deepEqual(model.keptInside({ x: 10, y: 10, w: 700, h: 12 }, page, { dx: 50, dy: 0 }), { dx: -10, dy: 0 });
});

test('un texte déplacé se montre à sa nouvelle place, avec sa place d\'origine en mémoire', () => {
  const entry = model.rewritten([], TITLE, TITLE.text, null, [], { dx: 25, dy: 10 })[0];
  const shown = model.placedAt(TITLE, entry);
  assert.deepEqual(shown.box, { x: 85, y: 60, w: 400, h: 12 });
  assert.deepEqual(shown.home, TITLE.box);
  assert.equal(shown.moved, true);
  assert.equal(model.placedAt(TITLE, null), TITLE, 'sans retouche : le même texte');
  assert.equal(model.placedAt({ ...TITLE, box: null }, entry).box, null, 'un texte penché n\'a pas de boîte et n\'en reçoit pas');
});

test('le brouillon borne le déplacement : des nombres, au plus 5000 points, rien quand il est nul', () => {
  const base = { k: 'retext', id: 'r1', key: 'k', was: 'a', now: 'b', align: 'left' };
  assert.deepEqual(cleanEdits([{ ...base, dx: 12.5, dy: -3 }])[0], { ...base, dx: 12.5, dy: -3 });
  assert.deepEqual(cleanEdits([{ ...base, dx: 0, dy: 0 }])[0], base);
  assert.deepEqual(cleanEdits([{ ...base, dx: 'x', dy: NaN }])[0], base);
  assert.deepEqual(cleanEdits([{ ...base, dx: 1e9, dy: -1e9 }])[0], { ...base, dx: 5000, dy: -5000 });
});

// ---------- la séance ----------

test('déplacer le texte choisi : une retouche, sa boîte dans la liste glisse, « Annuler » le remet', () => {
  const { s, pages } = session();
  s.choose(TITLE.key);
  assert.equal(s.move({ dx: 30, dy: 40 }), true);
  assert.equal(pages[0].edits.length, 1);
  assert.deepEqual(model.offsetOf(pages[0].edits[0]), { dx: 30, dy: 40 });
  assert.deepEqual(s.current.box, { x: 90, y: 90, w: 400, h: 12 });
  assert.deepEqual(s.current.home, TITLE.box);
  assert.deepEqual(s.offset, { dx: 30, dy: 40 });
  assert.equal(s.retouched, true);
  assert.equal(s.move({ dx: 30, dy: 40 }), false, 'le même déplacement ne change rien');
  assert.equal(s.undo(), true);
  assert.equal(pages[0].edits.length, 0);
  assert.deepEqual(s.current.box, TITLE.box);
  assert.equal(s.redo(), true);
  assert.deepEqual(s.current.box, { x: 90, y: 90, w: 400, h: 12 });
});

test('le déplacement est ramené dans la page, même quand la fenêtre en demande trop', () => {
  const { s } = session();
  s.choose(TITLE.key);
  s.move({ dx: -999, dy: -999 });
  assert.deepEqual(s.offset, { dx: -60, dy: -50 });
  s.move({ dx: 9999, dy: 9999 });
  assert.deepEqual(s.offset, { dx: 135, dy: 780 });
});

test('un déplacement revenu à zéro ne laisse rien ; « Remettre l\'original » remet le texte ET sa place', () => {
  const { s, pages } = session();
  s.choose(TITLE.key);
  s.move({ dx: 20, dy: 20 });
  s.move({ dx: 0, dy: 0 });
  assert.equal(pages[0].edits.length, 0);
  s.move({ dx: 20, dy: 20 });
  s.type('Convention de partenariat');
  assert.deepEqual(s.offset, { dx: 20, dy: 20 }, 'taper ne déplace pas');
  assert.equal(s.revert(), true);
  assert.equal(pages[0].edits.length, 0);
  assert.deepEqual(s.current.box, TITLE.box);
});

test('les flèches : chaque pas glisse d\'un point ou de dix, et les pas qui se suivent ne font qu\'un dans « Annuler »', () => {
  const { s, pages } = session();
  s.choose(A.key);
  s.choose(TITLE.key);
  s.nudge(1, 0);
  s.nudge(1, 0);
  s.nudge(0, 10);
  assert.deepEqual(s.offset, { dx: 2, dy: 10 });
  assert.equal(s.undo(), true);
  assert.equal(pages[0].edits.length, 0, 'un seul pas défait tous les pas de flèche');
  assert.equal(s.canUndo, false);
  s.choose(TITLE.key);
  assert.equal(s.nudge(-1000, 0), true, 'le bord de la page arrête le texte');
  assert.deepEqual(s.offset, { dx: -60, dy: 0 });
});

test('un texte grisé ne se déplace pas ; sans texte choisi non plus', () => {
  const grey = L('p0.77', 'Filigrane', 300, { editable: false, reason: 'invisible' });
  const { s, pages } = session([], { w: 595, h: 842, mismatch: false, lines: [grey, TITLE], paras: [] });
  assert.equal(s.move({ dx: 5, dy: 5 }), false, 'rien de choisi');
  s.choose(grey.key);
  assert.equal(s.move({ dx: 5, dy: 5 }), false);
  assert.equal(pages[0].edits.length, 0);
});

test('un paragraphe déplacé : sa boîte glisse ; par ligne, ses lignes grisées glissent avec lui ; ses lignes retouchées sont absorbées', () => {
  const { s, pages } = session();
  s.setMode('line');
  s.choose(A.key);
  s.type('Le prestataire livre');
  assert.equal(pages[0].edits.length, 1);
  s.setMode('para');
  s.choose(PARA.key);
  assert.equal(s.move({ dx: 20, dy: 30 }), true);
  assert.equal(pages[0].edits.length, 1, 'la retouche du paragraphe absorbe celle de sa ligne');
  assert.equal(pages[0].edits[0].key, PARA.key);
  assert.deepEqual(model.offsetOf(pages[0].edits[0]), { dx: 20, dy: 30 });
  assert.ok(pages[0].edits[0].now.startsWith('Le prestataire livre'), 'le texte montré contenait déjà la retouche de la ligne');
  assert.deepEqual(s.current.box, { x: 80, y: 130, w: 400, h: 44 });
  s.setMode('line');
  const lines = s.lines.filter(unit => PARA.lineKeys.includes(unit.key));
  assert.equal(lines.length, 3);
  lines.forEach(unit => {
    assert.equal(unit.editable, false);
    assert.equal(unit.reason, 'para');
    assert.equal(unit.box.x, 80, `${unit.key} suit le paragraphe`);
    assert.equal(unit.box.y, unit.home.y + 30);
  });
  assert.deepEqual(s.lines.find(unit => unit.key === TITLE.key).box, TITLE.box, 'les autres textes ne bougent pas');
});

test('un paragraphe qu\'on ne fait que déplacer garde son texte tel quel', () => {
  const { s, pages } = session();
  s.setMode('para');
  s.choose(PARA.key);
  s.move({ dx: 0, dy: 50 });
  assert.equal(pages[0].edits[0].now, PARA.text);
  assert.equal(pages[0].edits[0].was, PARA.text);
  assert.equal(pages[0].edits[0].align, 'left');
});

// Les gestes de l'atelier PDF (js/atelier/atelier-gestures.js ; demande du porteur du 08/12) : ce que fait chaque outil et chaque glissement sur le plan et sur le choix des pages,
// du code sans écran. Un geste qui n'a rien à faire rend null : rien n'entre dans l'historique.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../js/atelier/atelier-plan.js';
import * as gestures from '../js/atelier/atelier-gestures.js';

const t = (key, vars = {}) => `${key}${vars.name ? `:${vars.name}` : ''}`;
function twoLines() {
  const work = plan.newWork();
  const a = plan.addSource(work, { name: 'A.pdf', pages: 4, size: 400, w: 300, h: 400 });
  const b = plan.addSource(work, { name: 'B.pdf', pages: 2, size: 200, w: 300, h: 400 });
  const lineA = plan.addFileLine(work, a);
  const lineB = plan.addFileLine(work, b);
  plan.commit(work, { key: 'at.step.open', vars: {} });
  return { S: gestures.newState(work), work, lineA, lineB };
}
const uids = line => line.pages.map(page => page.uid);
const labelOf = result => result && result.label.key;

test('un clic choisit une page ; Ctrl ajoute ou retire ; Maj prend l\'intervalle ; une autre ligne repart de zéro', () => {
  const { S, lineA, lineB } = twoLines();
  const [p1, p2, , p4] = uids(lineA);
  gestures.click(S, lineA.id, p2);
  assert.deepEqual([...S.selection], [p2]);
  gestures.click(S, lineA.id, p1, { range: true });
  assert.deepEqual([...S.selection].sort(), [p1, p2].sort(), 'Maj : de la page qui a le clavier à celle qu\'on clique');
  gestures.click(S, lineA.id, p4, { toggle: true });
  assert.deepEqual([...S.selection].sort(), [p1, p2, p4].sort());
  gestures.click(S, lineA.id, p4, { toggle: true });
  assert.deepEqual([...S.selection].sort(), [p1, p2].sort());
  gestures.click(S, lineB.id, uids(lineB)[0]);
  assert.equal(S.selLine, lineB.id, 'un geste agit sur une seule ligne');
  assert.equal(S.selection.size, 1);
  gestures.selectAll(S, lineA.id);
  assert.equal(S.selection.size, 4);
});

test('les outils : rien à faire sans page (null, pas d\'entrée dans l\'historique) ; supprimer vide le choix ; pivoter garde le choix', () => {
  const { S, lineA } = twoLines();
  assert.equal(gestures.TOOLS.remove.run(S, t), null);
  gestures.select(S, lineA.id, [uids(lineA)[0], uids(lineA)[1]]);
  const turned = gestures.TOOLS.rotateRight.run(S, t);
  assert.equal(labelOf(turned), 'at.step.rotate');
  assert.equal(turned.label.vars.n, 2);
  assert.deepEqual(plan.lineOf(S.work, lineA.id).pages.map(page => page.rot), [90, 90, 0, 0]);
  assert.equal(S.selection.size, 2);
  const removed = gestures.TOOLS.remove.run(S, t);
  assert.equal(labelOf(removed), 'at.step.remove');
  assert.equal(plan.lineOf(S.work, lineA.id).pages.length, 2);
  assert.equal(S.selection.size, 0);
});

test('dupliquer pose les copies après la dernière page choisie ; une page vierge, après la page choisie ; inverser renverse la ligne', () => {
  const { S, lineA } = twoLines();
  const original = uids(lineA);
  gestures.select(S, lineA.id, [original[1]]);
  const copied = gestures.TOOLS.duplicate.run(S, t);
  assert.equal(copied.select.length, 1);
  assert.equal(plan.lineOf(S.work, lineA.id).pages[2].uid, copied.select[0]);
  const blank = gestures.TOOLS.blankPage.run(S, t);
  assert.equal(plan.lineOf(S.work, lineA.id).pages[2].blank, true, 'la page vierge suit la dernière page choisie');
  assert.equal(labelOf(blank), 'at.step.blank');
  const before = plan.lineOf(S.work, lineA.id).pages.map(page => page.uid);
  gestures.TOOLS.reverse.run(S, t);
  assert.deepEqual(plan.lineOf(S.work, lineA.id).pages.map(page => page.uid), before.reverse());
});

test('extraire copie les pages choisies dans une ligne neuve qui devient le document final ; la ligne d\'origine reste intacte', () => {
  const { S, work, lineA } = twoLines();
  gestures.select(S, lineA.id, [uids(lineA)[0], uids(lineA)[2]]);
  const done = gestures.TOOLS.extract.run(S, t);
  assert.equal(work.lines.length, 3);
  const fresh = work.lines[2];
  assert.equal(work.finalId, fresh.id);
  assert.equal(fresh.pages.length, 2);
  assert.equal(plan.lineOf(work, lineA.id).pages.length, 4);
  assert.equal(done.line, fresh.id);
});

test('glisser : dans sa ligne les pages se déplacent, vers une autre ligne elles se copient (la source reste)', () => {
  const { S, lineA, lineB } = twoLines();
  const [a1] = uids(lineA);
  const moved = gestures.drop(S, { from: lineA.id, uids: [a1], to: lineA.id, gap: 3, copy: false });
  assert.equal(labelOf(moved), 'at.step.move');
  assert.equal(plan.lineOf(S.work, lineA.id).pages[2].uid, a1);
  const copied = gestures.drop(S, { from: lineB.id, uids: [uids(lineB)[0]], to: lineA.id, gap: 0, copy: true });
  assert.equal(labelOf(copied), 'at.step.copy');
  assert.equal(plan.lineOf(S.work, lineA.id).pages.length, 5);
  assert.equal(plan.lineOf(S.work, lineB.id).pages.length, 2);
});

test('Alt + flèche déplace le lot d\'un cran, et rien au bord', () => {
  const { S, lineA } = twoLines();
  const [a1, a2, a3] = uids(lineA);
  gestures.select(S, lineA.id, [a2]);
  assert.equal(labelOf(gestures.nudge(S, -1)), 'at.step.move');
  assert.deepEqual(uids(plan.lineOf(S.work, lineA.id)).slice(0, 3), [a2, a1, a3]);
  assert.equal(gestures.nudge(S, -1), null, 'au bord, rien ne bouge');
  gestures.select(S, lineA.id, [a1]);
  assert.equal(labelOf(gestures.nudge(S, 1)), 'at.step.move');
});

test('copier puis coller au clavier : la copie suit la page qui a le clavier, dans sa ligne, et la source reste', () => {
  const { S, lineA, lineB } = twoLines();
  assert.equal(gestures.paste(S), null, 'rien de copié : rien à coller');
  gestures.select(S, lineB.id, [uids(lineB)[0]]);
  assert.equal(gestures.copyToClip(S), 1);
  S.active = uids(lineA)[1];
  const pasted = gestures.paste(S);
  assert.equal(labelOf(pasted), 'at.step.copy');
  assert.equal(pasted.line, lineA.id);
  assert.equal(plan.lineOf(S.work, lineA.id).pages[2].uid, pasted.select[0], 'après la page 2');
  assert.equal(plan.lineOf(S.work, lineB.id).pages.length, 2);
  S.active = null;
  assert.equal(labelOf(gestures.paste(S)), 'at.step.copy', 'sans page qui a le clavier : à la fin de la ligne courante');
  plan.removeLine(S.work, lineB.id);
  assert.equal(gestures.paste(S), null, 'la ligne source est partie : rien à coller');
});

test('faire d\'une ligne le document final, retirer une ligne, et le choix se nettoie quand les pages ont disparu', () => {
  const { S, work, lineA, lineB } = twoLines();
  assert.equal(labelOf(gestures.makeFinal(S, lineB.id)), 'at.step.final');
  assert.equal(work.finalId, lineB.id);
  assert.equal(gestures.makeFinal(S, lineB.id), null, 'déjà le document final');
  gestures.select(S, lineA.id, [uids(lineA)[0]]);
  plan.removePages(work, lineA.id, [uids(lineA)[0]]);
  gestures.pruneSelection(S);
  assert.equal(S.selection.size, 0);
  assert.equal(labelOf(gestures.dropLine(S, lineA.id)), 'at.step.removeLine');
  assert.equal(work.lines.length, 1);
});

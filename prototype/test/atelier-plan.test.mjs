// Le plan de l'atelier PDF (js/atelier/atelier-plan.js ; demande du porteur du 08/12) : les gestes sur les pages, la copie d'une ligne à l'autre (la ligne d'origine reste
// intacte), la page retirée qui sort de la grille, l'historique (annuler, rétablir) et les versions que « Tout conserver » garde. Du code sans écran : essayé tel quel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../js/atelier/atelier-plan.js';

const SIZE = { w: 300, h: 400 };
function twoFiles() {
  const work = plan.newWork();
  const a = plan.addSource(work, { name: 'A.pdf', pages: 4, size: 4000, ...SIZE, origin: { kind: 'kept', id: 'f1' } });
  const b = plan.addSource(work, { name: 'B.pdf', pages: 2, size: 600, ...SIZE });
  const lineA = plan.addFileLine(work, a);
  const lineB = plan.addFileLine(work, b);
  plan.commit(work, { key: 'at.step.open', vars: {} });
  return { work, a, b, lineA, lineB };
}
const ids = (work, lineId) => plan.lineOf(work, lineId).pages.map(page => `${page.src}.${page.i}`);

test('la première ligne ajoutée est le document final ; une autre le devient sur demande ; la ligne finale retirée laisse la place à la première', () => {
  const { work, lineA, lineB } = twoFiles();
  assert.equal(work.finalId, lineA.id);
  assert.equal(plan.setFinal(work, lineB.id), true);
  assert.equal(work.finalId, lineB.id);
  assert.equal(plan.setFinal(work, 'inconnue'), false);
  plan.removeLine(work, lineB.id);
  assert.equal(work.finalId, lineA.id);
  plan.removeLine(work, lineA.id);
  assert.equal(work.finalId, null);
});

test('une page retirée sort de la ligne (elle n\'y reste pas grisée) ; annuler la rend', () => {
  const { work, a, lineA } = twoFiles();
  const first = lineA.pages[0].uid;
  assert.equal(plan.removePages(work, lineA.id, [first]), 1);
  assert.deepEqual(ids(work, lineA.id), [`${a}.1`, `${a}.2`, `${a}.3`]);
  plan.commit(work, { key: 'at.step.remove', vars: { n: 1 } });
  assert.deepEqual(plan.undo(work), { key: 'at.step.remove', vars: { n: 1 } });
  assert.deepEqual(ids(work, lineA.id), [`${a}.0`, `${a}.1`, `${a}.2`, `${a}.3`]);
  assert.deepEqual(plan.redo(work), { key: 'at.step.remove', vars: { n: 1 } });
  assert.equal(plan.lineOf(work, lineA.id).pages.length, 3);
});

test('le cas du porteur : retirer la page 1 d\'un PDF et y mettre la page 1 d\'un autre (copie : l\'autre ligne reste intacte)', () => {
  const { work, a, b, lineA, lineB } = twoFiles();
  plan.removePages(work, lineA.id, [lineA.pages[0].uid]);
  const made = plan.copyPages(work, lineB.id, [lineB.pages[0].uid], lineA.id, 0);
  assert.equal(made.length, 1);
  assert.deepEqual(ids(work, lineA.id), [`${b}.0`, `${a}.1`, `${a}.2`, `${a}.3`]);
  assert.deepEqual(ids(work, lineB.id), [`${b}.0`, `${b}.1`], 'la ligne d\'origine est intacte');
  assert.notEqual(made[0], lineB.pages[0].uid, 'une page copiée est une page neuve');
});

test('déplacer : l\'intervalle se compte avant le geste, les pages déplacées gardent leur ordre, rien ne bouge quand la place est la même', () => {
  const { work, a, lineA } = twoFiles();
  const [p0, p1, p2, p3] = lineA.pages.map(page => page.uid);
  assert.equal(plan.movePages(work, lineA.id, [p0], 3), 1);
  assert.deepEqual(ids(work, lineA.id), [`${a}.1`, `${a}.2`, `${a}.0`, `${a}.3`]);
  assert.equal(plan.movePages(work, lineA.id, [p3, p1], 0), 2, 'deux pages ensemble : elles gardent leur ordre dans la ligne');
  assert.deepEqual(ids(work, lineA.id), [`${a}.1`, `${a}.3`, `${a}.2`, `${a}.0`]);
  assert.equal(plan.movePages(work, lineA.id, [p1], 0), 0, 'la même place : rien ne change');
  assert.equal(plan.movePages(work, lineA.id, [p1], 1), 0, 'juste après soi : la même place aussi');
  assert.equal(plan.movePages(work, lineA.id, [p2], 99), 1, 'au-delà de la fin : à la fin');
  assert.equal(ids(work, lineA.id).at(-1), `${a}.2`);
  void p0;
});

test('pivoter : 90 puis -90 se compensent, 4 quarts de tour font le tour ; une page vierge se pose près d\'une voisine et prend sa taille', () => {
  const { work, a, lineA } = twoFiles();
  const first = lineA.pages[0].uid;
  assert.equal(plan.rotatePages(work, lineA.id, [first], 90), 1);
  assert.equal(lineA.pages[0].rot, 90);
  plan.rotatePages(work, lineA.id, [first], -90);
  plan.rotatePages(work, lineA.id, [first], -90);
  assert.equal(lineA.pages[0].rot, 270);
  const blank = plan.insertBlank(work, lineA.id, 2);
  assert.equal(lineA.pages[2].uid, blank);
  assert.deepEqual([lineA.pages[2].w, lineA.pages[2].h, lineA.pages[2].blank], [300, 400, true]);
  const empty = plan.addBlankLine(work, 'Nouveau');
  plan.insertBlank(work, empty.id, 0);
  assert.deepEqual([empty.pages[0].w, empty.pages[0].h], plan.A4);
  void a;
});

test('dédoubler : la copie se pose juste après la dernière page choisie ; inverser renverse la ligne', () => {
  const { work, a, lineA } = twoFiles();
  const made = plan.duplicatePages(work, lineA.id, [lineA.pages[0].uid, lineA.pages[1].uid]);
  assert.equal(made.length, 2);
  assert.deepEqual(ids(work, lineA.id), [`${a}.0`, `${a}.1`, `${a}.0`, `${a}.1`, `${a}.2`, `${a}.3`]);
  plan.reversePages(work, lineA.id);
  assert.deepEqual(ids(work, lineA.id), [`${a}.3`, `${a}.2`, `${a}.1`, `${a}.0`, `${a}.1`, `${a}.0`]);
});

test('un geste sur des pages qui ne sont pas dans la ligne ne change rien', () => {
  const { work, lineA, lineB } = twoFiles();
  const before = JSON.stringify(work.lines);
  assert.equal(plan.removePages(work, lineA.id, [lineB.pages[0].uid, 'zzz']), 0);
  assert.equal(plan.rotatePages(work, lineA.id, ['zzz'], 90), 0);
  assert.deepEqual(plan.copyPages(work, lineA.id, ['zzz'], lineB.id, 0), []);
  assert.equal(plan.removePages(work, 'inconnue', ['x']), 0);
  assert.equal(JSON.stringify(work.lines), before);
});

test('l\'historique : un nouveau geste après « Annuler » efface ce qu\'on pouvait rétablir ; rien à défaire au départ', () => {
  const { work, lineA } = twoFiles();
  plan.rotatePages(work, lineA.id, [lineA.pages[0].uid], 90);
  plan.commit(work, { key: 'at.step.rotate', vars: { n: 1 } });
  assert.equal(plan.canRedo(work), false);
  plan.undo(work);
  assert.equal(plan.canRedo(work), true);
  plan.removePages(work, lineA.id, [lineA.pages[1].uid]);
  plan.commit(work, { key: 'at.step.remove', vars: { n: 1 } });
  assert.equal(plan.canRedo(work), false);
  assert.equal(plan.redo(work), null);
  while (plan.undo(work)) { /* jusqu'au départ */ }
  assert.equal(plan.canUndo(work), false);
  assert.equal(work.lines.length, 0, 'le point de départ n\'a aucune ligne');
});

test('document inchangé, poids estimé, versions gardées', () => {
  const { work, a, b, lineA, lineB } = twoFiles();
  assert.equal(plan.isUnchanged(work), true);
  assert.equal(plan.estimateBytes(work, lineA.pages), 4000);
  plan.removePages(work, lineA.id, [lineA.pages[0].uid]);
  plan.commit(work, { key: 'at.step.remove', vars: { n: 1 } });
  assert.equal(plan.isUnchanged(work), false);
  assert.equal(plan.estimateBytes(work, plan.finalLine(work).pages), 3000);
  plan.copyPages(work, lineB.id, [lineB.pages[0].uid], lineA.id, 0);
  plan.commit(work, { key: 'at.step.copy', vars: { n: 1 } });
  const versions = plan.versionsOf(work);
  assert.deepEqual(versions.map(version => version.label.key), ['at.step.remove'], 'le départ (le PDF d\'origine) et le dernier état (le document final) ne sont pas des versions');
  assert.equal(versions[0].pages.length, 3);
  assert.deepEqual(plan.specsOf(plan.finalLine(work).pages).map(spec => `${spec.src}.${spec.page}`), [`${b}.0`, `${a}.1`, `${a}.2`, `${a}.3`]);
  assert.equal(plan.estimateBytes(work, [{ blank: true }]), plan.BLANK_BYTES);
});

test('« Enregistrer… » n\'a quelque chose à écrire que s\'il y a un document final avec des pages qui ne sont pas le PDF d\'origine (le bouton se grise sinon)', () => {
  assert.equal(plan.saveWhy(plan.newWork()), 'at.final.none', 'aucune ligne');
  const { work, lineA } = twoFiles();
  assert.equal(plan.saveWhy(work), 'at.unchanged.title', 'le PDF d\'origine tel quel');
  plan.removePages(work, lineA.id, [lineA.pages[0].uid]);
  plan.commit(work, { key: 'at.step.remove', vars: { n: 1 } });
  assert.equal(plan.saveWhy(work), '', 'une page retirée');
  plan.removePages(work, lineA.id, plan.lineOf(work, lineA.id).pages.map(page => page.uid));
  plan.commit(work, { key: 'at.step.remove', vars: { n: 3 } });
  assert.equal(plan.saveWhy(work), 'at.zero.title', 'plus aucune page : le clic le dit et propose d\'annuler');
  const fresh = plan.newWork();
  const images = plan.addSource(fresh, { name: 'Images.pdf', pages: 2, size: 200, ...SIZE, origin: { generated: true } });
  plan.addFileLine(fresh, images);
  plan.commit(fresh, { key: 'at.step.open', vars: {} });
  assert.equal(plan.saveWhy(fresh), '', 'un PDF fabriqué d\'images n\'a pas d\'original : l\'enregistrer est toujours un travail');
});

test('une ligne vierge comme document final : sa version vide n\'est pas gardée', () => {
  const work = plan.newWork();
  const a = plan.addSource(work, { name: 'A.pdf', pages: 3, size: 300, ...SIZE });
  const lineA = plan.addFileLine(work, a);
  const fresh = plan.addBlankLine(work, 'Nouveau', { final: true });
  plan.commit(work, { key: 'at.step.open', vars: {} });
  plan.copyPages(work, lineA.id, [lineA.pages[2].uid], fresh.id, 0);
  plan.commit(work, { key: 'at.step.copy', vars: { n: 1 } });
  plan.copyPages(work, lineA.id, [lineA.pages[0].uid], fresh.id, 1);
  plan.commit(work, { key: 'at.step.copy', vars: { n: 1 } });
  assert.equal(plan.versionsOf(work).length, 1, 'une seule version avant le document final : la première copie');
  assert.equal(plan.isUnchanged(work), false);
});

test('insertSource : toutes les pages d\'un PDF ouvert se posent dans une ligne, avant la première, entre deux ou à la fin ; la ligne inconnue ne reçoit rien', () => {
  const work = plan.newWork();
  const a = plan.addSource(work, { id: plan.reserveSource(work), name: 'A.pdf', pages: 3, w: 600, h: 800, size: 3000 });
  const b = plan.addSource(work, { id: plan.reserveSource(work), name: 'B.pdf', pages: 2, w: 600, h: 800, size: 2000 });
  const line = plan.addFileLine(work, a);
  const keys = () => line.pages.map(page => `${page.src}.${page.i}`);
  const first = plan.insertSource(work, line.id, b, 0);
  assert.deepEqual(keys(), ['2.0', '2.1', '1.0', '1.1', '1.2']);
  assert.equal(first.length, 2);
  assert.equal(new Set(line.pages.map(page => page.uid)).size, 5, 'chaque page posée est une page neuve');
  plan.insertSource(work, line.id, b, 3);
  assert.deepEqual(keys(), ['2.0', '2.1', '1.0', '2.0', '2.1', '1.1', '1.2']);
  plan.insertSource(work, line.id, b, 99);
  assert.equal(keys().slice(-2).join(), '2.0,2.1', 'un intervalle au-delà de la fin pose à la fin');
  assert.deepEqual(plan.insertSource(work, 'inconnue', b, 0), []);
  assert.deepEqual(plan.insertSource(work, line.id, 99, 0), [], 'un PDF que le plan ne connaît pas ne pose rien');
});

// Retour du porteur du 15/12 (« j'ouvre un PDF d'une page et là elle a disparu » : une ligne au nom du PDF, « 0 page ») : un PDF que le travail gardé connaît déjà, dont plus aucune page n'est
// dans le plan, doit revenir avec ses pages quand la personne le demande à l'atelier.
test('showsSource : un PDF dont les pages ou la ligne ont été retirées n\'est plus montré, une page copiée dans une autre ligne le montre', () => {
  const { work, a, b, lineA } = twoFiles();
  assert.equal(plan.showsSource(work, a), true);
  plan.removePages(work, lineA.id, lineA.pages.map(page => page.uid));
  assert.equal(plan.showsSource(work, a), false, 'toutes ses pages sont sorties : la ligne reste, vide, au nom du PDF');
  assert.equal(plan.lineOf(work, lineA.id).pages.length, 0);
  assert.equal(plan.showsSource(work, b), true);
  plan.insertSource(work, lineA.id, a, 0);
  assert.equal(plan.showsSource(work, a), true, 'ses pages posées dans une ligne le montrent à nouveau');
});

test('reopenSource : les pages reviennent dans la ligne vidée du PDF, qui redevient le document final ; une ligne retirée est remplacée par une neuve', () => {
  const { work, a, b, lineA, lineB } = twoFiles();
  plan.removePages(work, lineA.id, lineA.pages.map(page => page.uid));
  const back = plan.reopenSource(work, a);
  assert.equal(back.id, lineA.id, 'la ligne qui portait le nom du PDF reçoit ses pages, pas une ligne de plus');
  assert.equal(work.lines.length, 2);
  assert.deepEqual(ids(work, lineA.id), ['1.0', '1.1', '1.2', '1.3']);
  assert.equal(new Set(back.pages.map(page => page.uid)).size, 4, 'des pages neuves');
  assert.equal(work.finalId, lineA.id, 'le document final n\'avait aucune page : il redevient cette ligne');

  plan.removeLine(work, lineA.id);
  assert.equal(plan.showsSource(work, a), false);
  assert.equal(work.finalId, lineB.id);
  const again = plan.reopenSource(work, a);
  assert.notEqual(again.id, lineA.id, 'sa ligne n\'existe plus : une ligne neuve');
  assert.deepEqual(ids(work, again.id), ['1.0', '1.1', '1.2', '1.3']);
  assert.equal(work.finalId, lineB.id, 'le document final a des pages : il ne change pas');
  assert.equal(work.lines.length, 2);
  assert.equal(plan.showsSource(work, b), true);
});

test('reopenSource : seul PDF du plan retiré, la ligne neuve devient le document final ; « Annuler » rend ce qu\'il y avait', () => {
  const work = plan.newWork();
  const a = plan.addSource(work, { name: 'A.pdf', pages: 1, size: 100, ...SIZE, origin: { kind: 'kept', id: 'f1' } });
  const blank = plan.addBlankLine(work, 'Nouveau PDF');
  plan.commit(work, { key: 'at.step.open', vars: {} });
  assert.equal(plan.showsSource(work, a), false, 'connu du plan, mais aucune ligne ne le porte');
  const line = plan.reopenSource(work, a);
  plan.commit(work, { key: 'at.step.addLine', vars: { name: 'A.pdf' } });
  assert.equal(work.finalId, line.id, 'la ligne vierge, sans page, ne gardait pas le document final');
  assert.deepEqual(ids(work, line.id), ['1.0']);
  plan.undo(work);
  assert.equal(plan.showsSource(work, a), false);
  assert.equal(work.lines.length, 1);
  assert.equal(work.lines[0].id, blank.id, 'la ligne de la personne est intacte');
});

// L'Atelier PDF sur plusieurs PDF choisis (lot 3 du choix de plusieurs fichiers, demande du porteur du 08/12 : « Ranger, plus Atelier PDF ») : quels fichiers l'atelier
// prend (`atelierKind`, `atelierItems`), la ligne qui les assemble (`addMergedLine`), leur lecture l'un après l'autre (`Sources.fromMany` : un PDF refusé ne pose pas de
// question), la phrase qui dit tout (`mergeNote`) et le menu du choix. Du code sans écran : essayé tel quel ; ce que l'écran en fait se mesure dans un vrai Grist
// (labo/run-atelier-merge.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atelierKind, atelierItems } from '../js/explorer/explorer-atelier.js';
import { mergeNote, namesOf } from '../js/atelier/atelier-merge.js';
import { AtelierError } from '../js/atelier/atelier-frame.js';
import { Sources } from '../js/atelier/atelier-sources.js';
import { jobsOf, KEEP } from '../js/atelier/atelier-save-jobs.js';
import * as plan from '../js/atelier/atelier-plan.js';
import { FR, EN } from './kept-setup.mjs';

const kept = { has: file => file.app === 'gfs-fichiers' };
const pdf = (id, extra = {}) => ({ key: `gfs-fichiers:${id}`, app: 'gfs-fichiers', id, name: `${id}.pdf`, ...extra });
const piece = (id, extra = {}) => ({ key: `pj:${id}`, app: 'pj', id, name: `${id}.pdf`, pj: { table: 'T', column: 'C', row: 1, attachment: id, pdf: true, ...extra } });
const sheet = id => ({ key: `publipostage:${id}`, app: 'publipostage', id, name: `${id}.xlsx` });

test('un PDF que GFS garde ou une pièce jointe de Grist entre dans l\'atelier ; un raccourci, un fichier à la corbeille, un fichier d\'une app, une pièce qui n\'est pas un PDF non', () => {
  assert.equal(atelierKind(kept, pdf('a')), 'pdf');
  assert.equal(atelierKind(kept, piece(3)), 'piece');
  assert.equal(atelierKind(kept, piece(4, { pdf: null })), 'piece', 'une pièce sans extension se juge sur son contenu, à la lecture');
  assert.equal(atelierKind(kept, piece(5, { pdf: false })), null);
  assert.equal(atelierKind(kept, pdf('s', { shortcut: { target: 'x' } })), null);
  assert.equal(atelierKind(kept, pdf('t', { trashed: 1 })), null);
  assert.equal(atelierKind(kept, sheet('f')), null);
  assert.equal(atelierKind(kept, null), null);
});

test('un choix de plusieurs fichiers se range en PDF, dans l\'ordre de la liste, et en restes qu\'on compte', () => {
  const { items, skipped } = atelierItems(kept, [pdf('b'), sheet('f'), piece(7), pdf('a'), piece(8, { pdf: false })]);
  assert.deepEqual(items.map(item => Object.keys(item)[0] + ':' + (item.pdf || item.piece).id), ['pdf:b', 'piece:7', 'pdf:a']);
  assert.equal(skipped, 2);
  assert.deepEqual(atelierItems(kept, []), { items: [], skipped: 0 });
});

function opened() {
  const work = plan.newWork();
  const a = plan.addSource(work, { name: 'A.pdf', pages: 3, size: 3000, w: 300, h: 400, origin: { kind: 'kept', file: pdf('a') } });
  const b = plan.addSource(work, { name: 'B.pdf', pages: 2, size: 600, w: 300, h: 400, origin: { kind: 'kept', file: pdf('b') } });
  return { work, a, b };
}

test('assembler : une ligne sans original, toutes les pages de chaque PDF l\'une après l\'autre ; les PDF d\'origine et leurs pages restent intacts', () => {
  const { work, a, b } = opened();
  const line = plan.addMergedLine(work, 'PDF assemblé', [b, a], { final: true });
  assert.equal(line.kind, 'blank');
  assert.equal(line.src, null);
  assert.deepEqual(line.pages.map(page => `${page.src}.${page.i}`), [`${b}.0`, `${b}.1`, `${a}.0`, `${a}.1`, `${a}.2`]);
  assert.equal(new Set(line.pages.map(page => page.uid)).size, 5, 'chaque page a son numéro');
  assert.equal(work.finalId, line.id);
  assert.deepEqual(Object.keys(work.sources).map(Number), [a, b], 'les sources ne bougent pas');
  assert.equal(plan.isUnchanged(work), false, 'un assemblage est toujours un PDF à écrire');
  assert.equal(plan.estimateBytes(work, line.pages), 3000 + 600, 'le poids est celui des pages gardées');
});

test('le document final ne change que si l\'atelier n\'en avait pas ; l\'assemblage se défait d\'un seul geste', () => {
  const { work, a, b } = opened();
  const first = plan.addFileLine(work, a);
  plan.commit(work, { key: 'at.step.addLine', vars: {} });
  const merged = plan.addMergedLine(work, 'PDF assemblé', [a, b], { final: work.finalId === null });
  plan.commit(work, { key: 'at.step.merge', vars: { n: 2 } });
  assert.equal(work.finalId, first.id, 'le travail de la personne garde son document final');
  assert.equal(plan.lineOf(work, merged.id).pages.length, 5);
  assert.equal(plan.undo(work).key, 'at.step.merge');
  assert.equal(plan.lineOf(work, merged.id), null, 'un seul geste retire toute la ligne');
  assert.equal(work.lines.length, 1);
});

test('enregistrer un assemblage écrit un PDF neuf : aucun original à renommer ni à garder', () => {
  const { work, a, b } = opened();
  plan.addMergedLine(work, 'PDF assemblé', [a, b], { final: true });
  plan.commit(work, { key: 'at.step.merge', vars: { n: 2 } });
  const jobs = jobsOf(work, { name: 'Dossier complet.pdf', keep: KEEP.all, t: FR.t });
  assert.equal(jobs.rename, null);
  assert.equal(jobs.original, null);
  assert.equal(jobs.final.pages.length, 5);
});

function sourcesFor({ refuse = [], blobs = {} } = {}) {
  const work = plan.newWork();
  const log = { asked: 0, notices: [], read: [] };
  const frame = { async open(id, buffer) {
    const name = new TextDecoder().decode(buffer);
    log.read.push(name);
    if (refuse.includes(name)) throw new AtelierError('password', '');
    return { pages: 2, w: 595.28, h: 841.89 };
  } };
  const sources = new Sources({ work: () => work, frame: async () => frame, t: (key, vars) => `${key}${vars ? JSON.stringify(vars) : ''}`,
    notice: text => log.notices.push(text), onRead: () => {}, ask: async () => { log.asked++; return false; }, files: () => [], locale: () => 'fr',
    kept: { has: () => true, load: async file => (file.key in blobs ? blobs[file.key] : new Blob([file.id])) } });
  return { work, sources, log };
}

test('plusieurs PDF lus l\'un après l\'autre, dans l\'ordre ; un PDF refusé ne pose pas de question, son nom est rendu et les autres entrent', async () => {
  const { work, sources, log } = sourcesFor({ refuse: ['b'] });
  const { got, failed } = await sources.fromMany([{ pdf: pdf('a') }, { pdf: pdf('b') }, { pdf: pdf('c') }]);
  assert.deepEqual(log.read, ['a', 'b', 'c']);
  assert.deepEqual(got.map(one => one.name), ['a.pdf', 'c.pdf']);
  assert.deepEqual(failed, ['b.pdf']);
  assert.equal(log.asked, 0, 'aucune fenêtre ne s\'ouvre au milieu du geste');
  assert.deepEqual(Object.values(work.sources).map(source => source.name), ['a.pdf', 'c.pdf']);
});

test('un PDF déjà ouvert dans l\'atelier n\'est pas relu : c\'est la même source', async () => {
  const { work, sources, log } = sourcesFor();
  const first = await sources.fromDocument(pdf('a'));
  const { got } = await sources.fromMany([{ pdf: pdf('b') }, { pdf: pdf('a') }]);
  assert.deepEqual(log.read, ['a', 'b'], 'a n\'est lu qu\'une fois');
  assert.deepEqual(got.map(one => one.src), [got[0].src, first.src]);
  assert.equal(Object.keys(work.sources).length, 2);
});

test('la phrase dit ce qui est fait, ce qui reste de côté et ce qui ne s\'est pas lu ; rien à dire, rien de dit', () => {
  const said = FR.t('at.merged', { n: 3, pages: 12, line: 'PDF assemblé' });
  assert.equal(said, '3 PDF sont assemblés dans « PDF assemblé » (12 pages).');
  assert.equal(mergeNote(FR.t, said, 0, []), said);
  assert.equal(mergeNote(FR.t, said, 1, []), `${said} 1 fichier choisi n’est pas un PDF et reste de côté.`);
  assert.equal(mergeNote(FR.t, said, 2, []), `${said} 2 fichiers choisis ne sont pas des PDF et restent de côté.`);
  assert.equal(mergeNote(FR.t, '', 0, ['x.pdf']), 'Non lu : x.pdf. Ajoutez-le seul à l’atelier pour voir pourquoi.');
  assert.equal(mergeNote(FR.t, '', 0, ['x.pdf', 'y.pdf']), 'Non lus : x.pdf, y.pdf. Ajoutez-les un par un à l’atelier pour voir pourquoi.');
  assert.equal(mergeNote(FR.t, '', 0, []), '');
  assert.equal(mergeNote(EN.t, '', 1, []), '1 chosen file is not a PDF and left aside.');
  assert.equal(mergeNote(EN.t, '', 3, []), '3 chosen files are not PDFs and left aside.');
  assert.equal(EN.t('at.merged', { n: 2, pages: 1, line: 'Merged PDF' }), '2 PDFs are merged into “Merged PDF” (1 page).');
});

test('une longue liste de noms en dit trois et compte le reste', () => {
  assert.equal(namesOf(FR.t, ['a', 'b', 'c']), 'a, b, c');
  assert.equal(namesOf(FR.t, ['a', 'b', 'c', 'd']), 'a, b, c et 1 autre');
  assert.equal(namesOf(EN.t, ['a', 'b', 'c', 'd', 'e']), 'a, b, c and 2 others');
});

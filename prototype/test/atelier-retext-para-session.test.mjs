// Modifier le texte déjà écrit, par paragraphe (lot 4d-2) : ce qui n'a pas besoin d'un navigateur. Le modèle (une retouche de paragraphe est une entrée comme celle d'une ligne, avec
// la clé 'p/…' ; les retours à la ligne tapés restent ; une retouche de paragraphe absorbe celles de ses lignes) et la séance (la façon de choisir, la liste, le choix qui suit,
// « Annuler » qui revient à la bonne façon). Le moteur est dans atelier-retext-para.test.mjs ; la fenêtre se mesure dans un vrai Grist (labo/run-atelier-retext.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../js/atelier/atelier-retext-model.js';
import { RetextSession } from '../js/atelier/atelier-retext-session.js';
import { cleanEdits } from '../js/atelier/atelier-edits.js';

const L = (key, text, y) => ({ key, text, editable: true, oneOp: true, reason: '', box: { x: 60, y, w: 400, h: 12 } });
const TITLE = L('60.0,780.0', 'Convention', 50);
const A = L('60.0,742.0', 'Le prestataire s\'engage a livrer', 100);
const B = L('60.0,726.0', 'les documents convenus dans les delais', 116);
const C = L('60.0,710.0', 'prevus au contrat.', 132);
const LAST = L('60.0,600.0', 'Fait a Bordeaux', 300);
const PARA = { key: 'p/60.0,742.0', text: `${A.text} ${B.text} ${C.text}`, lineKeys: [A.key, B.key, C.key], box: { x: 60, y: 100, w: 400, h: 44 }, size: 12, color: '#000000',
  editable: true, reason: '', oneOp: false, justified: false, count: 3, para: true };

function session(edits = [], read = { w: 595, h: 842, mismatch: false, lines: [TITLE, A, B, C, LAST], paras: [PARA] }) {
  const pages = [{ uid: 'u1', edits }];
  const s = new RetextSession({ pages: () => pages, change: (uid, next) => { pages.find(page => page.uid === uid).edits = next; } });
  s.setRead('u1', read);
  return { s, pages };
}

// ---------- le modèle ----------

test('un paragraphe se retouche comme une ligne, ses retours à la ligne restent, son alignement reste à gauche', () => {
  const one = model.rewritten([], PARA, `${PARA.text} Et la suite.\nNouvelle ligne.`, 'right');
  assert.equal(one.length, 1);
  assert.deepEqual({ ...one[0], id: null }, { k: 'retext', id: null, key: 'p/60.0,742.0', was: PARA.text, now: `${PARA.text} Et la suite.\nNouvelle ligne.`, align: 'left' });
  assert.equal(model.paragraphText('a\r\nb\tc\rd'), 'a\nb c\nd');
  assert.equal(model.rewritten(one, PARA, PARA.text).length, 0, 'le texte d\'origine ne laisse rien');
  assert.equal(model.rewritten(one, PARA, `  ${PARA.text.replace(/ /g, '  ')}  `).length, 0, 'les blancs en trop ne comptent pas');
  const cut = model.rewritten([], PARA, PARA.text.replace('livrer ', 'livrer\n'));
  assert.equal(cut.length, 1, 'un retour à la ligne tapé est une retouche, même sans un mot de changé');
});

test('une retouche de paragraphe efface celles de ses lignes, et reste seule ; la remettre comme avant efface aussi les lignes', () => {
  const lines = model.rewritten(model.rewritten([], A, 'Le prestataire livre'), C, 'prevus.');
  assert.equal(lines.length, 2);
  const rivals = model.rivalsOf(PARA, [PARA]);
  assert.deepEqual(rivals, PARA.lineKeys);
  const para = model.rewritten(lines, PARA, `${PARA.text} Plus.`, null, rivals);
  assert.deepEqual(para.map(edit => edit.key), ['p/60.0,742.0'], 'les retouches des lignes sont absorbées');
  assert.equal(model.rewritten(lines, PARA, PARA.text, null, rivals).length, 0, 'retaper le texte d\'origine remet tout comme avant');
  assert.equal(model.reverted(lines, PARA.key, rivals).length, 0);
  assert.equal(model.reverted(para, PARA.key, rivals).length, 0);
  assert.deepEqual(model.rivalsOf(B, [PARA]), [PARA.key], 'les rivales d\'une ligne : les paragraphes qui la contiennent');
  assert.deepEqual(model.rivalsOf(TITLE, [PARA]), []);
});

test('le texte montré pour un paragraphe dont des lignes sont retouchées les remet bout à bout ; une retouche de paragraphe est là aussi', () => {
  const lines = model.rewritten([], B, 'les pieces convenues');
  const lineText = key => [A, B, C].find(line => line.key === key).text;
  assert.equal(model.shownText(lines, PARA, lineText), `${A.text} les pieces convenues ${C.text}`);
  assert.equal(model.shownText([], PARA, lineText), PARA.text);
  const para = model.rewritten([], PARA, 'Tout autre texte.');
  assert.equal(model.shownText(para, PARA, lineText), 'Tout autre texte.');
  assert.ok(model.touched(lines, PARA) && model.touched(para, PARA) && !model.touched([], PARA));
});

test('le brouillon garde une retouche de paragraphe, retours à la ligne compris, et écarte celle dont la clé est trop longue', () => {
  const saved = model.rewritten([], PARA, `${PARA.text}\nFin.`);
  const back = cleanEdits(JSON.parse(JSON.stringify(saved)));
  assert.equal(back.length, 1);
  assert.equal(back[0].now, `${PARA.text}\nFin.`);
  assert.equal(cleanEdits([{ ...saved[0], key: `p/${'1'.repeat(40)}` }]).length, 0);
});

// ---------- la séance ----------

test('par paragraphe (au départ) : la liste a le paragraphe à la place de ses lignes, les autres lignes restent ; par ligne : toutes', () => {
  const { s } = session();
  assert.equal(s.mode, 'para');
  assert.deepEqual(s.lines.map(unit => unit.key), [TITLE.key, PARA.key, LAST.key]);
  assert.deepEqual(s.counts, { paras: 1, lines: 2 });
  assert.equal(s.hasParas, true);
  assert.equal(s.setMode('line'), true);
  assert.deepEqual(s.lines.map(unit => unit.key), [TITLE.key, A.key, B.key, C.key, LAST.key]);
  assert.equal(s.setMode('line'), false, 'déjà par ligne');
  assert.equal(s.setMode('page'), false, 'une façon inconnue est refusée');
});

test('une page sans paragraphe se montre par ligne, dans les deux façons', () => {
  const { s } = session([], { w: 595, h: 842, mismatch: false, lines: [TITLE, LAST] });
  assert.equal(s.hasParas, false);
  assert.deepEqual(s.lines.map(unit => unit.key), [TITLE.key, LAST.key]);
});

test('taper dans un paragraphe écrit une seule retouche, les frappes ne font qu\'un pas, « Annuler » rend le paragraphe', () => {
  const { s, pages } = session();
  assert.equal(s.choose(PARA.key), true);
  assert.equal(s.textOf(s.current), PARA.text);
  assert.equal(s.type(`${PARA.text} Un`), true);
  assert.equal(s.type(`${PARA.text} Un mot`), true);
  assert.equal(pages[0].edits.length, 1);
  assert.equal(pages[0].edits[0].now, `${PARA.text} Un mot`);
  assert.equal(s.retouched, true);
  assert.deepEqual(s.changedKeys, [PARA.key]);
  assert.equal(s.align('center'), false, 'un paragraphe reste à gauche');
  assert.equal(s.undo(), true);
  assert.equal(pages[0].edits.length, 0);
  assert.equal(s.retouched, false);
});

test('les lignes d\'un paragraphe réécrit sont grisées par ligne ; celles d\'un paragraphe intact se retouchent, et le paragraphe le montre', () => {
  const { s, pages } = session();
  s.setMode('line');
  s.choose(B.key);
  assert.equal(s.type('les pieces convenues'), true);
  assert.equal(s.setMode('para'), true);
  assert.equal(s.selected, PARA.key, 'la ligne choisie devient son paragraphe');
  assert.equal(s.changed(s.current), true, 'le paragraphe est dit retouché');
  assert.equal(s.textOf(s.current), `${A.text} les pieces convenues ${C.text}`);
  assert.equal(s.type(`${s.textOf(s.current)} Plus.`), true);
  assert.deepEqual(pages[0].edits.map(edit => edit.key), [PARA.key], 'la retouche de la ligne est absorbée');
  s.setMode('line');
  assert.equal(s.selected, A.key, 'le paragraphe choisi devient sa première ligne');
  const grey = s.lines.filter(unit => PARA.lineKeys.includes(unit.key));
  assert.equal(grey.length, 3);
  assert.ok(grey.every(unit => unit.editable === false && unit.reason === 'para'));
  assert.equal(s.type('autre'), false, 'une ligne grisée ne se retape pas');
  s.setMode('para');
  assert.equal(s.revert(), true);
  assert.equal(pages[0].edits.length, 0);
  assert.ok(s.lines.slice(1, 2).every(unit => unit.para === true), 'le paragraphe est de nouveau là');
});

test('« Annuler » revient dans la façon de choisir du geste défait, et le choix suit', () => {
  const { s, pages } = session();
  s.choose(PARA.key);
  s.type(`${PARA.text} Un mot`);
  s.setMode('line');
  assert.equal(s.selected, A.key);
  s.undo();
  assert.equal(pages[0].edits.length, 0);
  s.redo();
  assert.equal(s.mode, 'para', 'refait un geste de paragraphe : par paragraphe');
  assert.equal(s.selected, PARA.key);
  assert.equal(pages[0].edits.length, 1);
});

test('effacer le texte choisi (la page derrière le champ pendant la frappe) : une retouche au texte vide, qui absorbe celles du paragraphe (lot 4d-3)', () => {
  const para = { key: 'p/10,100', text: 'un deux trois quatre', lineKeys: ['10,100', '10,116'], para: true, editable: true };
  const line = { key: '10,100', text: 'un deux', editable: true };
  const blank = model.rewritten([], line, '', null, []);
  assert.deepEqual(model.retextsOf(blank).map(e => [e.key, e.now, e.was]), [['10,100', '', 'un deux']], 'une ligne : retouche au texte vide, pas « texte d\'origine »');
  const lineEdited = model.rewritten([], line, 'autre', null, []);
  const blanked = model.rewritten(lineEdited, para, '', null, model.rivalsOf(para, [para]));
  assert.deepEqual(model.retextsOf(blanked).map(e => [e.key, e.now]), [['p/10,100', '']], 'un paragraphe : seule sa retouche reste, celle de sa ligne est écartée');
  assert.equal(model.rewritten([], line, 'un deux', null, []).length, 0, 'et le texte d\'origine ne fait toujours aucune retouche');
});

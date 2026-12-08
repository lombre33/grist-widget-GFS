// Modifier le texte déjà écrit d'une page (lot 4d-1) : ce qui n'a pas besoin d'un navigateur. Le modèle (une retouche est une entrée de `page.edits`, elle disparaît quand
// le texte redevient celui du PDF, jamais de liste changée sur place), la séance (frappes groupées dans « Annuler », alignement, retour au texte d'origine, les ajouts du
// lot 4a passent intacts) et le brouillon (une retouche abîmée est écartée). Le moteur est dans atelier-retext.test.mjs ; la fenêtre se mesure dans un vrai Grist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../js/atelier/atelier-retext-model.js';
import { RetextSession } from '../js/atelier/atelier-retext-session.js';
import { EditSession } from '../js/atelier/atelier-edit-session.js';
import { cleanEdits, newEdit } from '../js/atelier/atelier-edits.js';

const LINE = { key: 'p0.12', text: 'Facture du mois', editable: true, oneOp: true, reason: null };
const OTHER = { key: 'p0.40', text: 'Total', editable: true, oneOp: false, reason: null };
const GREY = { key: 'p0.77', text: 'Filigrane', editable: false, oneOp: true, reason: 'invisible' };
const BLANK = { key: 'p0.90', text: '   ', editable: false, oneOp: true, reason: 'empty' };
const note = () => newEdit('text', { x: 10, y: 20, text: 'Ajout' });

// Un plan à une page, comme l'atelier le garde : `change` écrit la liste dans la page, comme `plan.setEdits`.
function session(edits = []) {
  const pages = [{ uid: 'u1', edits }, { uid: 'u2', edits: [] }];
  const changes = [];
  const s = new RetextSession({
    pages: () => pages,
    change: (uid, next) => { pages.find(page => page.uid === uid).edits = next; changes.push([uid, next]); },
  });
  s.setRead('u1', { w: 595, h: 842, mismatch: false, lines: [LINE, OTHER, GREY, BLANK] });
  return { s, pages, changes };
}

// ---------- le modèle ----------

test('retoucher une ligne ajoute une entrée, la remettre comme avant l\'enlève, rien n\'est changé sur place', () => {
  const start = Object.freeze([]);
  const one = model.rewritten(start, LINE, 'Facture du mois de mai');
  assert.equal(one.length, 1);
  assert.deepEqual({ ...one[0], id: null }, { k: 'retext', id: null, key: 'p0.12', was: 'Facture du mois', now: 'Facture du mois de mai', align: 'left' });
  assert.equal(start.length, 0);
  assert.equal(model.rewritten(one, LINE, 'Facture du mois').length, 0, 'le texte d\'origine ne laisse rien');
  assert.equal(model.rewritten(one, LINE, '  Facture   du mois ').length, 0, 'les blancs en trop ne comptent pas');
});

test('une retouche identique rend la même liste ; centrer une ligne inchangée est une retouche', () => {
  const one = model.rewritten([], LINE, 'Facture');
  assert.equal(model.rewritten(one, LINE, 'Facture'), one);
  const nothing = [];
  assert.equal(model.rewritten(nothing, LINE, LINE.text), nothing, 'le texte d\'origine sans retouche : la même liste');
  const centred = model.rewritten([], LINE, LINE.text, 'center');
  assert.equal(centred.length, 1);
  assert.equal(centred[0].align, 'center');
  assert.equal(model.rewritten(centred, LINE, LINE.text, 'left').length, 0);
  assert.equal(model.rewritten([], LINE, 'x', 'diagonal').length, 0, 'un alignement inconnu est refusé');
});

test('un retour à la ligne devient une espace et le texte reste dans la borne', () => {
  assert.equal(model.oneLine('a\nb\tc\r\nd'), 'a b c d');
  const long = model.rewritten([], LINE, 'x'.repeat(5000));
  assert.ok(long[0].now.length <= 3000);
});

test('les retouches et les ajouts se séparent et se recollent, le revert ne touche que sa ligne', () => {
  const a = note();
  const mixed = model.rewritten(model.rewritten([a], LINE, 'Un'), OTHER, 'Deux');
  assert.equal(model.retextsOf(mixed).length, 2);
  assert.deepEqual(model.othersOf(mixed), [a]);
  assert.equal(model.changedCount(mixed), 2);
  const back = model.reverted(mixed, LINE.key);
  assert.deepEqual(model.retextsOf(back).map(edit => edit.key), [OTHER.key]);
  assert.equal(back.includes(a), true);
  assert.equal(model.reverted(back, LINE.key), back, 'rien à remettre : la même liste');
  assert.equal(model.shownText(mixed, LINE), 'Un');
  assert.equal(model.shownText(mixed, GREY), 'Filigrane');
});

test('les lignes montrées sont toutes sauf celles qui ne portent que des blancs', () => {
  assert.deepEqual(model.listable([LINE, GREY, BLANK]).map(line => line.key), [LINE.key, GREY.key]);
  assert.deepEqual(model.listable(null), []);
  assert.equal(model.reportOf([{ key: 'a', status: 'ok' }], 'a').status, 'ok');
  assert.equal(model.reportOf(null, 'a'), null);
});

test('le brouillon garde une retouche valable et écarte une abîmée', () => {
  const good = model.rewritten([], LINE, 'Nouveau')[0];
  const kept = cleanEdits([good, { k: 'retext', key: 12, was: 'a', now: 'b' }, { k: 'retext', key: 'k', was: 'a' }, { ...good, align: 'sideways' }]);
  assert.equal(kept.length, 2);
  assert.equal(kept[0].now, 'Nouveau');
  assert.equal(kept[1].align, 'left', 'un alignement inconnu devient « à gauche »');
  assert.equal(cleanEdits([{ ...good, key: 'x'.repeat(41) }]).length, 0);
});

// ---------- la séance ----------

test('on ne choisit qu\'une ligne que le moteur a lue, jamais une ligne de blancs', () => {
  const { s } = session();
  assert.deepEqual(s.lines.map(line => line.key), [LINE.key, OTHER.key, GREY.key]);
  assert.equal(s.choose('nope'), false);
  assert.equal(s.current, null);
  assert.equal(s.choose(BLANK.key), false);
  assert.equal(s.choose(LINE.key), true);
  assert.equal(s.current.text, 'Facture du mois');
});

test('taper écrit tout de suite dans la page, dès le premier caractère, et les frappes ne font qu\'un pas dans « Annuler »', () => {
  const { s, pages, changes } = session();
  s.choose(LINE.key);
  assert.equal(s.type('F'), true);
  assert.equal(pages[0].edits.length, 1, 'écrit après un seul caractère');
  assert.equal(pages[0].edits[0].now, 'F');
  s.type('Fa');
  s.type('Fac');
  assert.equal(changes.length, 3);
  assert.equal(s.canUndo, true);
  assert.equal(s.undo(), true);
  assert.equal(pages[0].edits.length, 0, 'un seul « Annuler » reprend toute la frappe');
  assert.equal(s.canUndo, false);
  assert.equal(s.canRedo, true);
  assert.equal(s.redo(), true);
  assert.equal(pages[0].edits[0].now, 'Fac');
});

test('une ligne grisée ne se retouche pas ; retaper le même texte ne change rien', () => {
  const { s, changes } = session();
  s.choose(GREY.key);
  assert.equal(s.type('autre'), false);
  assert.equal(s.align('center'), false);
  s.choose(LINE.key);
  assert.equal(s.type(LINE.text), false);
  assert.equal(changes.length, 0);
});

test('l\'alignement et le retour au texte d\'origine passent par « Annuler » à part', () => {
  const { s, pages } = session();
  s.choose(LINE.key);
  s.type('Facture');
  assert.equal(s.align('right'), true);
  assert.equal(pages[0].edits[0].align, 'right');
  assert.equal(pages[0].edits[0].now, 'Facture');
  assert.equal(s.entry.align, 'right');
  assert.equal(s.revert(), true);
  assert.equal(pages[0].edits.length, 0);
  assert.equal(s.revert(), false, 'rien à remettre');
  s.undo();
  assert.equal(pages[0].edits[0].align, 'right');
  s.undo();
  assert.equal(pages[0].edits[0].align, 'left');
  s.undo();
  assert.equal(pages[0].edits.length, 0);
});

test('les ajouts du lot 4a passent intacts, dans la séance et dans « Annuler »', () => {
  const a = note();
  const { s, pages } = session([a]);
  s.choose(LINE.key);
  s.type('Facture de mai');
  assert.equal(pages[0].edits.includes(a), true);
  assert.equal(model.retextsOf(pages[0].edits).length, 1);
  // un ajout fait entre-temps (fenêtre « Modifier la page ») n'est pas défait par « Annuler » du texte
  const b = newEdit('rect', { x: 1, y: 2, w: 30, h: 20 });
  pages[0].edits = [...pages[0].edits, b];
  s.undo();
  assert.equal(pages[0].edits.includes(a), true);
  assert.equal(pages[0].edits.includes(b), true);
  assert.equal(model.retextsOf(pages[0].edits).length, 0);
  s.redo();
  assert.equal(pages[0].edits.includes(b), true);
  assert.equal(model.retextsOf(pages[0].edits).length, 1);
});

test('la fenêtre « Modifier la page » ne montre pas les retouches du texte et les laisse en place', () => {
  const a = note();
  const retext = model.rewritten([], LINE, 'Autre')[0];
  const pages = [{ uid: 'u1', edits: [retext, a] }];
  const seen = [];
  const edit = new EditSession({ pages: () => pages, change: (uid, next) => { pages[0].edits = next; seen.push(next); }, state: {} });
  assert.deepEqual(edit.edits, [a]);
});

test('changer de page oublie la ligne choisie ; « Annuler » ramène à la page de la retouche', () => {
  const { s, pages } = session();
  s.choose(LINE.key);
  s.type('Facture de mai');
  assert.equal(s.go(1), true);
  assert.equal(s.current, null);
  assert.equal(s.go(5), false, 'ramené dans la liste : déjà à la dernière page');
  assert.equal(s.undo(), true);
  assert.equal(s.at, 0);
  assert.equal(pages[0].edits.length, 0);
  assert.equal(s.selected, LINE.key);
});

test('le rapport du moteur se retrouve par ligne ; une lecture ratée ne montre aucune ligne', () => {
  const { s } = session();
  s.setReport('u1', [{ key: LINE.key, status: 'skipped', reason: 'changed', warns: [] }, 'abîmé']);
  s.choose(LINE.key);
  assert.equal(s.status.reason, 'changed');
  s.go(1);
  s.setRead('u2', null);
  assert.deepEqual(s.lines, []);
  assert.equal(s.read, null);
  assert.deepEqual(s.report, []);
});

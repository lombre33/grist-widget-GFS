// Modifier une page de l'atelier PDF (lot 4a, demande du porteur du 08/12) : du texte, des formes, un trait ou une flèche, un surlignage, posés SUR la page. Les essais
// couvrent ce qui n'a pas besoin d'un navigateur : le modèle (bornes, déplacement, redimensionnement, tracé), la séance (annuler, rétablir, réglages retenus, Échap), le
// plan (une page porte ses ajouts, un point de retour les rend, une copie les emporte), le brouillon (un ajout abîmé est écarté) et le moteur (atelier/edits.js écrit au
// bon endroit, dans les bornes, avec les mêmes lignes que celles de la fenêtre). Ce que dessine le navigateur — la page, les poignées, la frappe — se mesure dans un vrai
// Grist : labo/run-atelier-edit.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import * as edits from '../js/atelier/atelier-edits.js';
import { EditSession } from '../js/atelier/atelier-edit-session.js';
import { arrowHead } from '../js/atelier/atelier-edit-draw.js';
import * as plan from '../js/atelier/atelier-plan.js';
import * as gestures from '../js/atelier/atelier-gestures.js';

const PDFLib = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();
globalThis.window = { PDFLib };
new Function('window', readFileSync(new URL('../atelier/edits.js', import.meta.url), 'utf8'))(globalThis.window);
const { GfsEdits } = globalThis.window;

const text = (props = {}) => edits.newEdit('text', { x: 10, y: 20, text: 'Bonjour', ...props });
const rect = (props = {}) => edits.newEdit('rect', { x: 10, y: 20, w: 100, h: 50, ...props });

// ---------- le modèle ----------

test('une modification valable est gardée telle quelle, une qui ne l\'est pas est écartée (jamais devinée)', () => {
  const list = [text(), rect(), edits.newEdit('ellipse', { x: 0, y: 0, w: 30, h: 30 }), edits.newEdit('hilite', { x: 0, y: 0, w: 80, h: 14 }),
    edits.newEdit('line', { x1: 0, y1: 0, x2: 50, y2: 50, arrow: true })];
  assert.deepEqual(edits.cleanEdits(list), list);
  assert.deepEqual(edits.cleanEdits(undefined), []);
  assert.deepEqual(edits.cleanEdits('n\'importe quoi'), []);
  const broken = [text({ color: 'rouge' }), rect({ w: -3 }), rect({ x: Number.NaN }), edits.newEdit('text', { x: 1, y: 1, text: 'ok' }), { k: 'inconnu' }, null, 4];
  const kept = edits.cleanEdits(broken);
  assert.equal(kept.length, 1, 'seul le texte valable reste');
  assert.equal(kept[0].text, 'ok');
  assert.equal(edits.cleanEdits(Array.from({ length: 400 }, () => text())).length, edits.MAX_EDITS, 'au plus 300 ajouts par page');
  assert.equal(edits.cleanEdits([text({ text: 'x'.repeat(5000) })])[0].text.length, edits.MAX_TEXT, 'un texte plus long est coupé, pas refusé');
  assert.equal(edits.cleanEdits([rect({ fill: '#ABCDEF' })])[0].fill, '#abcdef', 'les couleurs sont ramenées en minuscules');
});

test('la clé change avec les ajouts, et reste vide sans eux', () => {
  assert.equal(edits.editsKey([]), '');
  assert.equal(edits.editsKey(undefined), '');
  const one = [text({ id: 'a' })];
  assert.notEqual(edits.editsKey(one), '');
  assert.equal(edits.editsKey(one), edits.editsKey([text({ id: 'a' })]));
  assert.notEqual(edits.editsKey(one), edits.editsKey([text({ id: 'a', text: 'Autre' })]));
});

test('le texte passe à la ligne par mots, un mot plus long que la ligne est coupé, les retours de la personne sont gardés', () => {
  const measure = (value, size) => value.length * size * 0.5; // 5 points par caractère à la taille 10
  const lines = value => edits.linesOf(text({ text: value, w: 50, size: 10 }), measure);
  assert.deepEqual(lines('un deux trois quatre'), ['un deux', 'trois', 'quatre']);
  assert.deepEqual(lines('aaaaaaaaaaaaaaaaaaaaaa'), ['aaaaaaaaaa', 'aaaaaaaaaa', 'aa'], 'un mot trop long est coupé là où il déborde');
  assert.deepEqual(lines('a\n\nb'), ['a', '', 'b']);
  assert.deepEqual(lines('a\tb'), ['a  b']);
  assert.deepEqual(lines(''), ['']);
  assert.equal(edits.boundsOf(text({ text: 'un deux trois quatre', w: 50, size: 10 }), measure).h, 3 * 10 * edits.LINE_HEIGHT);
});

test('déplacer garde la forme, redimensionner ne retourne jamais une forme et ne la rend jamais plus petite que quatre points', () => {
  const box = rect({ x: 10, y: 10, w: 100, h: 50 });
  assert.deepEqual(edits.boundsOf(edits.moved(box, 5, -3)), { x: 15, y: 7, w: 100, h: 50 });
  const line = edits.newEdit('line', { x1: 0, y1: 0, x2: 40, y2: 30 });
  const away = edits.moved(line, 10, 10);
  assert.deepEqual([away.x1, away.y1, away.x2, away.y2], [10, 10, 50, 40]);
  assert.deepEqual(edits.boundsOf(line), { x: 0, y: 0, w: 40, h: 30 });
  const se = edits.resized(box, 'se', 20, 10);
  assert.deepEqual([se.x, se.y, se.w, se.h], [10, 10, 120, 60]);
  const nw = edits.resized(box, 'nw', 20, 10);
  assert.deepEqual([nw.x, nw.y, nw.w, nw.h], [30, 20, 80, 40]);
  const crushed = edits.resized(box, 'se', -500, -500);
  assert.deepEqual([crushed.w, crushed.h], [4, 4], 'tirée au-delà du coin opposé, la forme s\'arrête à quatre points');
  const left = edits.resized(box, 'nw', 500, 500);
  assert.deepEqual([left.w, left.h], [4, 4]);
  const talk = text({ x: 10, y: 10, w: 100 });
  assert.equal(edits.resized(talk, 'e', 30, 99).w, 130, 'un texte ne change que de largeur');
  assert.equal(edits.resized(talk, 'w', 30, 0).x, 40);
  assert.equal(edits.resized(talk, 'w', 30, 0).w, 70);
  assert.equal(edits.resized(talk, 'e', -500, 0).w, 20, 'un texte garde au moins vingt points de large');
  const end = edits.resized(line, 'b', 5, 5);
  assert.deepEqual([end.x1, end.y1, end.x2, end.y2], [0, 0, 45, 35], 'une poignée de trait ne tire qu\'un bout');
});

test('un glisser trace la forme, un simple clic pose la forme par défaut, jamais rien de vide', () => {
  assert.deepEqual(edits.dragged('rect', 100, 100, 40, 160), { x: 40, y: 100, w: 60, h: 60 }, 'tracé vers le haut et la gauche : la forme est la même');
  assert.equal(edits.dragged('rect', 100, 100, 101, 160), null, 'trop étroit : c\'est un clic');
  assert.equal(edits.dragged('hilite', 100, 100, 200, 101), null);
  assert.deepEqual(edits.dragged('text', 10, 10, 90, 12), { x: 10, y: 10, w: 80 }, 'un texte se trace en largeur seulement');
  assert.equal(edits.dragged('text', 10, 10, 11, 12), null);
  assert.deepEqual(edits.dragged('arrow', 0, 0, 30, 40), { k: 'line', arrow: true, x1: 0, y1: 0, x2: 30, y2: 40 });
  assert.equal(edits.dragged('line', 5, 5, 6, 6), null);
  assert.deepEqual(edits.placed('rect', 100, 100), { x: 40, y: 65, w: 120, h: 70 }, 'une forme est centrée sur le clic');
  assert.deepEqual(edits.placed('text', 12.345, 7), { x: 12.35, y: 7 }, 'un texte est posé au clic');
  assert.deepEqual(edits.placed('line', 100, 50), { k: 'line', arrow: false, x1: 40, y1: 50, x2: 160, y2: 50 });
  assert.equal(edits.placed('arrow', 100, 50).arrow, true);
});

test('un ajout posé hors de la page est ramené dedans, sans changer de taille', () => {
  const shifted = edits.keepIn(rect({ x: -20, y: 800, w: 100, h: 100 }), 595, 842);
  assert.deepEqual([shifted.x, shifted.y, shifted.w, shifted.h], [0, 742, 100, 100]);
  const same = rect({ x: 10, y: 10 });
  assert.equal(edits.keepIn(same, 595, 842), same, 'un ajout dans la page est rendu tel quel');
  const huge = edits.keepIn(rect({ x: -50, y: 0, w: 900, h: 10 }), 595, 842);
  assert.equal(huge.x, 0, 'plus grand que la page : calé sur le bord gauche');
  const line = edits.keepIn(edits.newEdit('line', { x1: -10, y1: 5, x2: 40, y2: 5 }), 595, 842);
  assert.deepEqual([line.x1, line.x2], [0, 50]);
});

test('les caractères que le PDF ne sait pas écrire sont dits avant (WinAnsi), sans doublon', () => {
  assert.deepEqual(edits.unsupportedIn([text({ text: 'Élève à Noël, café – « ok » € …' })]), []);
  assert.deepEqual(edits.unsupportedIn([text({ text: 'abc 中文 😀 中' }), rect()]), ['中', '文', '😀']);
  assert.deepEqual(edits.unsupportedIn(undefined), []);
});

test('chaque ajout a un nom pour le lecteur d\'écran, et sa flèche n\'est pas son trait', () => {
  const t = (key, vars = {}) => `${key}|${Object.values(vars).join()}`;
  assert.equal(edits.describe(text({ text: '  Bonjour   le monde ' }), t), 'at.ed.describe.text|Bonjour le monde');
  assert.equal(edits.describe(text({ text: '' }), t), 'at.ed.describe.text|at.ed.emptyText|');
  assert.equal(edits.describe(rect(), t), 'at.ed.describe.rect|');
  assert.equal(edits.describe(edits.newEdit('line', { x1: 0, y1: 0, x2: 1, y2: 1, arrow: true }), t), 'at.ed.describe.arrow|');
  assert.equal(edits.toolOf(edits.newEdit('line', { arrow: true })), 'arrow');
  assert.equal(edits.toolOf(edits.newEdit('line')), 'line');
  assert.equal(edits.toolOf(rect()), 'rect');
});

test('la pointe d\'une flèche : deux traits au bout, jamais plus longs que la flèche', () => {
  const arrow = edits.newEdit('line', { x1: 0, y1: 0, x2: 100, y2: 0, width: 2, arrow: true });
  const [up, down] = arrowHead(arrow);
  assert.ok(up[0] < 100 && down[0] < 100, 'la pointe revient vers l\'arrière');
  assert.ok(Math.abs(up[1] + down[1]) < 1e-9, 'les deux traits sont symétriques');
  assert.equal(arrowHead({ ...arrow, arrow: false }).length, 0);
  assert.equal(arrowHead({ ...arrow, x2: 0 }).length, 0, 'un trait sans longueur n\'a pas de pointe');
  const short = arrowHead({ ...arrow, x2: 5 });
  assert.ok(Math.hypot(short[0][0] - 5, short[0][1]) <= 5 + 1e-9, 'sur un trait de cinq points, la pointe en fait cinq au plus');
});

// ---------- la séance ----------

function opened(pagesCount = 2) {
  const pages = Array.from({ length: pagesCount }, (unused, i) => ({ uid: `p${i}` }));
  const written = [];
  const session = new EditSession({ pages: () => pages, change: (uid, list) => { written.push([uid, list]); pages.find(page => page.uid === uid).edits = list; } });
  return { session, pages, written };
}

test('poser, régler, déplacer et retirer un ajout : chaque geste est rendu au plan, l\'ancienne liste reste intacte', () => {
  const { session, pages, written } = opened();
  session.use('rect');
  const added = session.add(session.make({ x: 10, y: 10, w: 50, h: 30 }));
  assert.equal(pages[0].edits.length, 1);
  assert.equal(session.tool, 'select', 'après un ajout l\'outil revient à « Choisir »');
  assert.equal(session.selected, added.id);
  const first = pages[0].edits;
  session.set({ stroke: '#1d4ed8' });
  assert.notEqual(pages[0].edits, first, 'la liste est remplacée, jamais changée sur place (les points de retour la partagent)');
  assert.equal(first[0].stroke, '#b91c1c');
  assert.equal(pages[0].edits[0].stroke, '#1d4ed8');
  session.update(added.id, edits.moved(session.current, 5, 5));
  assert.equal(pages[0].edits[0].x, 15);
  assert.equal(pages[0].edits[0].id, added.id, 'l\'identifiant ne change jamais');
  assert.ok(session.remove(added.id));
  assert.equal(pages[0].edits.length, 0);
  assert.equal(session.selected, null);
  assert.equal(session.remove('absent'), null);
  assert.equal(session.update('absent', rect()), null);
  assert.equal(written.at(-1)[0], 'p0');
});

test('annuler et rétablir : un pas par geste, la frappe et les flèches d\'un même ajout ne font qu\'un pas', () => {
  const { session, pages } = opened();
  session.use('text');
  const note = session.add(session.make({ x: 10, y: 10, w: 200 }));
  assert.equal(session.editing, note.id, 'un texte posé passe en frappe');
  for (const value of ['B', 'Bo', 'Bon', 'Bonj', 'Bonjo', 'Bonjou', 'Bonjour']) session.update(note.id, { ...session.current, text: value }, 'text');
  assert.equal(pages[0].edits[0].text, 'Bonjour');
  session.update(note.id, edits.moved(session.current, 1, 0), 'nudge');
  session.update(note.id, edits.moved(session.current, 1, 0), 'nudge');
  assert.equal(pages[0].edits[0].x, 12);
  assert.ok(session.undo(), 'les deux flèches sont un seul pas');
  assert.equal(pages[0].edits[0].x, 10);
  assert.equal(pages[0].edits[0].text, 'Bonjour');
  assert.ok(session.undo(), 'toute la frappe est un seul pas');
  assert.equal(pages[0].edits[0].text, '');
  assert.ok(session.undo(), 'puis la pose');
  assert.equal(pages[0].edits ? pages[0].edits.length : 0, 0);
  assert.equal(session.undo(), false, 'plus rien à défaire');
  assert.ok(session.redo());
  assert.equal(pages[0].edits.length, 1);
  assert.ok(session.redo());
  assert.equal(pages[0].edits[0].text, 'Bonjour');
  session.choose(note.id);
  session.update(note.id, { ...session.current, text: 'Bonjour !' }, 'text');
  assert.equal(session.canRedo, false, 'un geste neuf vide ce qu\'on pouvait rétablir');
  assert.ok(session.undo());
  assert.equal(pages[0].edits[0].text, 'Bonjour', 'le texte tapé après un rétablissement n\'entre pas dans un pas déjà refait');
});

test('annuler garde l\'ajout touché choisi quand il est encore là, et le choisit quand il revient', () => {
  const { session } = opened();
  session.use('rect');
  const box = session.add(session.make({ x: 0, y: 0, w: 10, h: 10 }));
  session.update(box.id, edits.moved(session.current, 5, 5), 'nudge');
  session.undo();
  assert.equal(session.selected, box.id, 'le déplacement défait, le rectangle reste choisi (Suppr marche encore)');
  session.undo();
  assert.equal(session.selected, null, 'sa pose défaite, il n\'est plus là');
  session.redo();
  assert.equal(session.selected, box.id, 'rétablie, la pose le rechoisit');
});

test('un nouvel ajout vide ce qu\'on pouvait rétablir', () => {
  const { session } = opened();
  session.use('rect');
  session.add(session.make({ x: 0, y: 0, w: 10, h: 10 }));
  session.undo();
  assert.equal(session.canRedo, true);
  session.use('rect');
  session.add(session.make({ x: 0, y: 0, w: 10, h: 10 }));
  assert.equal(session.canRedo, false);
});

test('annuler un geste d\'une autre page y ramène', () => {
  const { session, pages } = opened();
  session.use('rect');
  session.add(session.make({ x: 0, y: 0, w: 10, h: 10 }));
  assert.ok(session.go(1));
  session.use('rect');
  session.add(session.make({ x: 5, y: 5, w: 10, h: 10 }));
  assert.ok(session.go(0));
  assert.ok(session.undo());
  assert.equal(session.at, 1, 'le pas défait était sur la page 2');
  assert.equal(pages[1].edits ? pages[1].edits.length : 0, 0);
  assert.equal(pages[0].edits.length, 1, 'la page 1 garde ce qu\'elle avait');
  assert.equal(session.go(9), false);
  assert.equal(session.at, 1, 'au-delà de la dernière page, la séance reste sur la dernière');
});

test('les réglages d\'un ajout sont retenus pour le suivant du même outil, jamais sa place ni son texte', () => {
  const { session } = opened();
  session.use('text');
  const note = session.add(session.make({ x: 10, y: 10, w: 200, text: 'secret' }));
  session.set({ size: 30, bold: true, color: '#1d4ed8' });
  session.finishEditing();
  session.update(note.id, { ...session.current, text: 'garde' });
  session.use('text');
  const next = session.make({ x: 50, y: 60 });
  assert.equal(next.size, 30);
  assert.equal(next.bold, true);
  assert.equal(next.color, '#1d4ed8');
  assert.equal(next.text, '', 'le texte n\'est jamais retenu');
  assert.equal(next.x, 50);
  session.use('arrow');
  assert.equal(session.make({ x1: 0, y1: 0, x2: 9, y2: 9 }).arrow, true, 'la flèche garde sa pointe');
  assert.equal(session.styleFor('line').arrow, false, 'le trait reste sans pointe');
  session.use('rect');
  session.set({ fill: '#fde047' });
  assert.equal(session.styleFor('rect').fill, '#fde047', 'sans ajout choisi, le réglage vaut pour le prochain');
  assert.equal(session.make({ x: 0, y: 0, w: 5, h: 5 }).fill, '#fde047');
  assert.equal(session.styleFor('ellipse').fill, '', 'une ellipse garde ses réglages à elle');
});

test('Échap défait d\'abord la frappe, puis l\'outil, puis le choix, et ne ferme qu\'ensuite', () => {
  const { session } = opened();
  assert.equal(session.escape(), false, 'rien à défaire : la fenêtre se ferme');
  session.use('text');
  const note = session.add(session.make({ x: 0, y: 0, w: 100 }));
  assert.equal(session.escape(), true, 'la frappe se termine');
  assert.equal(session.editing, null);
  assert.equal(session.selected, null, 'le texte resté vide est retiré, il n\'y a plus de choix');
  assert.equal(session.edits.length, 0);
  session.use('rect');
  assert.equal(session.escape(), true);
  assert.equal(session.tool, 'select');
  session.use('rect');
  session.add(session.make({ x: 0, y: 0, w: 10, h: 10 }));
  assert.equal(session.escape(), true, 'le choix se défait');
  assert.equal(session.selected, null);
  assert.equal(session.escape(), false);
  assert.ok(note);
});

test('un texte tapé n\'est jamais retiré, même quand on le quitte', () => {
  const { session, pages } = opened();
  session.use('text');
  const note = session.add(session.make({ x: 0, y: 0, w: 100 }));
  session.update(note.id, { ...session.current, text: 'à garder' }, 'text');
  session.finishEditing();
  assert.equal(pages[0].edits.length, 1);
  assert.equal(pages[0].edits[0].text, 'à garder');
  assert.equal(session.startEditing(note.id), true);
  assert.equal(session.editing, note.id);
  session.use('rect');
  session.add(session.make({ x: 0, y: 0, w: 10, h: 10 }));
  assert.equal(session.startEditing(session.selected), false, 'seul un texte se tape');
  assert.equal(pages[0].edits.length, 2);
});

test('sans page, rien ne se pose', () => {
  const session = new EditSession({ pages: () => [], change: () => assert.fail('rien à écrire') });
  session.use('rect');
  assert.equal(session.add(session.make({ x: 0, y: 0, w: 10, h: 10 })), null);
  assert.equal(session.count, 0);
  assert.deepEqual(session.edits, []);
  assert.equal(session.go(3), false);
});

// ---------- le plan ----------

function lined() {
  const work = plan.newWork();
  work.sources[1] = { id: 1, name: 'A.pdf', pages: 3, size: 3000, origin: { kind: 'kept', file: { name: 'A.pdf' } } };
  const line = plan.addFileLine(work, 1, { final: true });
  plan.commit(work, { key: 'at.step.open', vars: { name: 'A.pdf' } });
  return { work, line };
}

test('une page porte ses ajouts : ils font un point de retour, changent la clé, la fiche du moteur et « rien à enregistrer »', () => {
  const { work, line } = lined();
  const uid = line.pages[1].uid;
  assert.equal(plan.isUnchanged(work), true);
  const before = plan.signatureOf ? plan.signatureOf(line.pages) : '';
  const one = [rect()];
  assert.equal(plan.setEdits(work, line.id, uid, one), true);
  assert.equal(plan.setEdits(work, line.id, uid, JSON.parse(JSON.stringify(one))), false, 'la même liste ne change rien');
  assert.equal(plan.setEdits(work, 'inconnue', uid, one), false);
  assert.equal(plan.setEdits(work, line.id, 'inconnue', one), false);
  plan.commit(work, { key: 'at.step.edit', vars: {} });
  assert.equal(plan.isUnchanged(work), false, 'un PDF modifié se garde et s\'enregistre');
  assert.deepEqual(plan.specsOf(line.pages)[1].edits, one);
  assert.equal(plan.specsOf(line.pages)[0].edits, undefined, 'une page sans ajout n\'envoie rien au moteur');
  if (plan.signatureOf) assert.notEqual(plan.signatureOf(line.pages), before);
  plan.undo(work);
  assert.equal(plan.lineOf(work, line.id).pages[1].edits, undefined, 'annuler rend la page sans ajouts');
  plan.redo(work);
  assert.deepEqual(plan.lineOf(work, line.id).pages[1].edits, one, 'rétablir les rend');
  assert.equal(plan.setEdits(work, line.id, uid, []), true);
  assert.equal(Object.hasOwn(plan.lineOf(work, line.id).pages[1], 'edits'), false, 'une liste vide retire la clé');
});

test('toute une séance ne fait qu\'un point de retour : commit au premier geste, amend aux suivants', () => {
  const { work, line } = lined();
  const uid = line.pages[0].uid;
  const steps = work.history.length;
  plan.setEdits(work, line.id, uid, [rect({ id: 'a' })]);
  plan.commit(work, { key: 'at.step.edit', vars: {} });
  plan.setEdits(work, line.id, uid, [rect({ id: 'a' }), rect({ id: 'b' })]);
  plan.amend(work);
  plan.setEdits(work, line.id, uid, [rect({ id: 'a' }), rect({ id: 'b' }), text({ id: 'c' })]);
  plan.amend(work);
  assert.equal(work.history.length, steps + 1);
  plan.undo(work);
  assert.equal(plan.lineOf(work, line.id).pages[0].edits, undefined, 'un seul « Annuler » défait toute la séance');
});

test('une page copiée, dupliquée ou extraite emporte ses ajouts', () => {
  const { work, line } = lined();
  const uid = line.pages[0].uid;
  plan.setEdits(work, line.id, uid, [text({ id: 'a' })]);
  plan.commit(work, { key: 'at.step.edit', vars: {} });
  const S = gestures.newState(work);
  gestures.select(S, line.id, [uid], uid);
  const result = gestures.TOOLS.duplicate.run(S, key => key);
  assert.ok(result);
  plan.commit(work, result.label);
  const pages = plan.lineOf(work, line.id).pages;
  assert.equal(pages.length, 4);
  assert.equal(pages[1].edits[0].text, 'Bonjour', 'la copie porte les mêmes ajouts');
  assert.notEqual(pages[1].uid, pages[0].uid);
});

// ---------- le moteur ----------

const view = { x: 0, y: 0, W: 595, H: 842, r: 0, w: 595, h: 842 };
const toUser = (v, x, y) => [v.x + x, v.y + y];

// Le contenu d'une page de pdf-lib, relu après l'enregistrement (les flux sont compressés par pdf-lib).
async function contentOf(doc) {
  const again = await PDFLib.PDFDocument.load(await doc.save());
  const page = again.getPages()[0];
  const list = page.node.Contents();
  const refs = !list ? [] : (list.asArray ? list.asArray() : [list]);
  return { text: refs.map(ref => inflateSync(again.context.lookup(ref).getContents()).toString('latin1')).join('\n'), page, again };
}

async function drawn(list, size = [595, 842]) {
  const doc = await PDFLib.PDFDocument.create();
  const page = doc.addPage(size);
  const clean = GfsEdits.clean(list);
  assert.notEqual(clean, null, 'le moteur accepte la liste');
  await GfsEdits.draw(PDFLib, doc, page, clean, view, toUser, {});
  return contentOf(doc);
}

test('moteur : le texte est écrit à son coin haut gauche, en y comptant vers le bas, à la ligne de base du navigateur', async () => {
  const { text: stream } = await drawn([text({ x: 100, y: 100, w: 300, size: 20, color: '#d92d20' })]);
  const place = stream.match(/1 0 0 1 ([\d.]+) ([\d.]+) Tm/);
  assert.ok(place, 'un texte est posé');
  assert.equal(Number(place[1]), 100);
  assert.ok(Math.abs(Number(place[2]) - (842 - 100 - 20 * edits.BASELINE)) < 0.01, `la ligne de base est à 0,9465 fois la taille sous le bord haut (${place[2]})`);
  assert.match(stream, /\/Helvetica-\d+ 20 Tf/);
  assert.match(stream, /0\.85\d* 0\.17\d* 0\.12\d* rg/, 'la couleur est celle de l\'ajout');
});

test('moteur : une forme pleine, un contour, une ellipse, un trait et un surlignage se dessinent là où ils sont, le surlignage se mélange', async () => {
  const { text: stream, page } = await drawn([rect({ x: 50, y: 200, w: 100, h: 40, stroke: '#000000', fill: '#fde047', width: 2 }),
    edits.newEdit('hilite', { x: 50, y: 300, w: 100, h: 16 }), edits.newEdit('ellipse', { x: 50, y: 400, w: 100, h: 40, stroke: '#1d4ed8', fill: '', width: 1 }),
    edits.newEdit('line', { x1: 10, y1: 500, x2: 110, y2: 500, color: '#15803d', width: 2, arrow: true })]);
  assert.match(stream, /1 0 0 1 50 602 cm[\s\S]*?\bB\b/, 'un rectangle plein à contour : bas à 842 − 200 − 40, tracé et rempli');
  assert.match(stream, /1 0 0 1 50 526 cm/, 'le surlignage : bas à 842 − 300 − 16');
  assert.match(stream, /\/GS-\d+ gs/, 'le surlignage a son état graphique');
  const states = page.node.Resources().lookup(PDFLib.PDFName.of('ExtGState'));
  assert.match(String(states.dict ? [...states.dict.values()].map(String).join('') : ''), /\/BM \/Multiply/, 'le surlignage se mélange (le texte dessous reste lisible)');
  assert.match(stream, /1 0 0 1 100 422 cm/, 'une ellipse centrée en (100, 842 − 420)');
  assert.match(stream, /10 342 m[\s\S]*110 342 l/, 'un trait de (10, 500) à (110, 500)');
  assert.equal((stream.match(/\n110 342 m\n1 J/g) || []).length, 2, 'la flèche a ses deux traits de pointe au bout');
  assert.match(stream, /1 J/, 'un trait à bouts ronds');
});

test('moteur : sans trait ni remplissage une forme ne dessine rien ; un texte vide ne dessine rien', async () => {
  const { text: stream } = await drawn([rect({ stroke: '', fill: '' }), edits.newEdit('ellipse', { x: 0, y: 0, w: 10, h: 10, stroke: '', fill: '' }), text({ text: '   ' })]);
  assert.equal(stream.trim(), '', 'aucun opérateur de dessin');
});

test('moteur : un caractère que la police ne sait pas écrire devient « ? », la fenêtre l\'a dit avant', async () => {
  const { text: stream } = await drawn([text({ text: 'ab中cd' })]);
  assert.match(stream, /<61623F6364> Tj/i, 'a b ? c d');
  assert.deepEqual(edits.unsupportedIn([text({ text: 'ab中cd' })]), ['中']);
});

test('moteur : le texte passe à la ligne aux mêmes endroits que la fenêtre', async () => {
  const value = 'Un texte assez long pour passer à la ligne plusieurs fois dans une boîte étroite, avec un motsansfinquidépasselaligne et la suite.\nSecond paragraphe';
  const doc = await PDFLib.PDFDocument.create();
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const measure = (line, size) => font.widthOfTextAtSize(line, size);
  const note = text({ x: 20, y: 20, w: 90, size: 11, text: value });
  const expected = edits.linesOf(note, measure).filter(line => line.trim());
  const { text: stream } = await drawn([note]);
  const written = [...stream.matchAll(/<([0-9A-F]+)> Tj/g)].map(each => Buffer.from(each[1], 'hex').toString('latin1'));
  assert.deepEqual(written, expected, 'les lignes du PDF sont celles de la fenêtre');
  assert.ok(written.length > 4);
  const baselines = [...stream.matchAll(/1 0 0 1 [\d.]+ ([\d.]+) Tm/g)].map(each => Number(each[1]));
  assert.ok(Math.abs(baselines[0] - baselines[1] - 11 * edits.LINE_HEIGHT) < 0.01, 'l\'interligne est 1,2 fois la taille');
});

test('moteur : une liste qui n\'est pas valable est refusée en bloc (rien n\'est écrit de travers)', () => {
  assert.equal(GfsEdits.clean([{ k: 'rect', x: 0, y: 0, w: 10, h: 10, stroke: 'rouge', fill: '', width: 1 }]), null);
  assert.equal(GfsEdits.clean([{ k: 'carré' }]), null);
  assert.equal(GfsEdits.clean('nope'), null);
  assert.equal(GfsEdits.clean(Array.from({ length: 301 }, () => text())), null);
  assert.deepEqual(GfsEdits.clean(undefined), []);
  assert.deepEqual(GfsEdits.clean(null), []);
  assert.equal(GfsEdits.clean([text({ text: 'x'.repeat(4000) })])[0].text.length, 3000);
  assert.equal(GfsEdits.MAX_EDITS, edits.MAX_EDITS);
  assert.equal(GfsEdits.LINE_HEIGHT, edits.LINE_HEIGHT);
  assert.equal(GfsEdits.BASELINE, edits.BASELINE, 'le modèle et le moteur disent la même ligne de base');
});

test('moteur : les polices du gras et de l\'italique sont celles de la famille Helvetica, posées une fois par document', async () => {
  const doc = await PDFLib.PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const store = {};
  const list = GfsEdits.clean([text({ id: 'a', bold: true }), text({ id: 'b', bold: true, y: 50 }), text({ id: 'c', italic: true, y: 80 }), text({ id: 'd', y: 110 })]);
  await GfsEdits.draw(PDFLib, doc, page, list, { ...view, W: 300, H: 300, w: 300, h: 300 }, toUser, store);
  assert.deepEqual(Object.keys(store).sort(), ['Helvetica', 'HelveticaBold', 'HelveticaOblique']);
});

// ---------- les couleurs (retour du porteur du 11/12 : « partout pour les couleurs il faut reprendre le code de GFS, j'ai même pas de blanc ») ----------

test('couleurs : toute pastille du sélecteur de GFS (le blanc compris) est acceptée partout, et les couleurs de départ en sont une', async () => {
  const kit = await import('../kit/js/color-palette.js').catch(() => null);
  assert.ok(kit, 'le sous-module du kit n\'est pas là : git submodule update --init prototype/kit');
  const swatches = kit.COLOR_ROWS.flat();
  assert.equal(swatches.length, 50);
  assert.ok(swatches.includes('#ffffff'), 'le blanc est dans le sélecteur');
  for (const color of swatches) {
    const list = [text({ color }), rect({ stroke: color, fill: color }), edits.newEdit('line', { x1: 0, y1: 0, x2: 9, y2: 9, color }), edits.newEdit('hilite', { x: 0, y: 0, w: 9, h: 9, color })];
    assert.deepEqual(edits.cleanEdits(list), list, `${color} est gardé tel quel par le texte, la forme, le trait et le surlignage`);
  }
  for (const [kind, key] of [['text', 'color'], ['rect', 'stroke'], ['ellipse', 'stroke'], ['line', 'color'], ['hilite', 'color']]) {
    assert.ok(swatches.includes(edits.DEFAULTS[kind][key]), `la couleur de départ de « ${kind} » est une pastille du sélecteur (sinon « Personnalisé… » est marqué d'emblée)`);
  }
});

test('couleurs : « sans contour » et « sans remplissage » (\'\') sont gardés, même ensemble ; une couleur qui n\'en est pas une est refusée', () => {
  const kept = edits.cleanEdits([rect({ stroke: '', fill: '#336699' }), rect({ stroke: '#ffffff', fill: '' }), rect({ stroke: '', fill: '' }),
    edits.newEdit('ellipse', { x: 0, y: 0, w: 30, h: 30, stroke: '', fill: '#ABCDEF' })]);
  assert.deepEqual(kept.map(edit => [edit.stroke, edit.fill]), [['', '#336699'], ['#ffffff', ''], ['', ''], ['', '#abcdef']], 'une forme sans contour ni fond reste dans la page (on la voit choisie)');
  assert.equal(edits.tintOrNone(''), '');
  assert.equal(edits.tintOrNone('#FFFFFF'), '#ffffff');
  for (const bad of ['white', '#fff', '#12345', '#gggggg', 12, null, undefined]) assert.equal(edits.tintOrNone(bad), null, `${String(bad)} n'est pas une couleur`);
  assert.equal(edits.cleanEdits([text({ color: '' })]).length, 0, 'un texte a toujours une couleur');
  assert.equal(edits.cleanEdits([edits.newEdit('line', { x1: 0, y1: 0, x2: 9, y2: 9, color: '' })]).length, 0, 'un trait aussi');
});

test('couleurs, moteur : le blanc s\'écrit ; sans contour le fond seul est écrit, sans remplissage le trait seul, avec les deux la forme est pleine et tracée', async () => {
  const only = props => drawn([rect({ x: 50, y: 200, w: 100, h: 40, ...props })]).then(done => done.text);
  const fill = await only({ stroke: '', fill: '#ffffff' });
  assert.match(fill, /1 1 1 rg/, 'le blanc de remplissage');
  assert.match(fill, /\nf\n/, 'le fond seul est rempli');
  assert.doesNotMatch(fill, /\n(S|B)\n|RG/, 'aucun trait n\'est écrit sans contour');
  const stroke = await only({ stroke: '#ffffff', fill: '' });
  assert.match(stroke, /1 1 1 RG/, 'le blanc de contour');
  assert.match(stroke, /\nS\n/, 'le trait seul est tracé');
  assert.doesNotMatch(stroke, /\n(f|B)\n|\brg\b/, 'aucun fond n\'est écrit sans remplissage');
  assert.match(await only({ stroke: '#b91c1c', fill: '#336699' }), /\nB\n/, 'les deux : rempli et tracé');
});

// Déplacer un texte DÉJÀ écrit (lot 4d-4 de l'atelier PDF, demande du porteur du 15/12 : « il faut que je puisse drag and drop les champs de texte où je veux sur le pdf »).
// La retouche porte `dx` et `dy` (des points dans la page telle qu'on la voit : vers la droite, vers le bas) ; le moteur (atelier/retext-plan.js, retext-reflow.js) retire TOUTES les
// lettres de l'ancienne place et redessine le texte plus loin, dans la police du document quand elle a les lettres, un morceau (un mot, une police) à la fois pour que chacun garde la
// sienne. Vérifié en LISANT le PDF neuf, avec le vrai pdf-lib et le vrai pdf.js (retext-engine.mjs) ; la souris et le rendu se mesurent dans un vrai Grist : labo/run-atelier-retext-deplacer.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFLib, Retext, PDFDocument, StandardFonts, degrees, fixture, norm, linesOf, retext, wish, viewOf } from './retext-engine.mjs';

const around = (a, b, tolerance = 0.06) => Math.abs(a - b) <= tolerance;
const moved = (line, dx, dy, now = line.text, align = 'left') => ({ ...wish(line, now, align), dx, dy });
const at = (found, text) => found.lines.find((l) => norm(l.text) === norm(text));
const boxAt = (box, other, dx, dy, label) => {
  assert.ok(around(box.x, other.x + dx) && around(box.y, other.y + dy), `${label} : ${box.x},${box.y} au lieu de ${other.x + dx},${other.y + dy}`);
  assert.ok(around(box.w, other.w, 0.5), `${label} : même largeur (${box.w} / ${other.w})`);
};

// Tout ce que la page montre sauf `skip` est resté exactement où il était.
function assertOthersStill(before, after, skip) {
  const rest = (found) => found.lines.filter((l) => !skip.includes(norm(l.text))).map((l) => `${norm(l.text)}@${l.box.x.toFixed(1)},${l.box.y.toFixed(1)}`).sort();
  assert.deepEqual(rest(after), rest(before), 'les autres textes n\'ont pas bougé d\'un point');
}

test('un déplacement demandé est contrôlé : des nombres, bornés ; sans déplacement, la retouche garde sa forme d\'avant', () => {
  const good = { key: '56.7,769.4', was: 'Avant', now: 'Après', align: 'left' };
  assert.deepEqual(Retext.clean([good]), [good]);
  assert.deepEqual(Retext.clean([{ ...good, dx: 0, dy: 0 }]), [good], 'un déplacement nul ne s\'écrit pas');
  assert.deepEqual(Retext.clean([{ ...good, dx: 12.5, dy: -3 }]), [{ ...good, dx: 12.5, dy: -3 }]);
  const odd = Retext.clean([{ ...good, dx: 'beaucoup', dy: Infinity }]);
  assert.deepEqual(odd, [good], 'ce qui n\'est pas un nombre fini compte pour rien');
  assert.deepEqual(Retext.clean([{ ...good, dx: 1e9, dy: -1e9 }]), [{ ...good, dx: 5000, dy: -5000 }], 'borné');
});

test('un déplacement de la page vue se dit dans le repère du PDF, quelle que soit la rotation de la page', async () => {
  for (const turn of [0, 90, 180, 270]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 400]);
    page.setRotation(degrees(turn));
    const view = viewOf(page);
    const [ux, uy] = [100, 50];
    const [vx, vy] = Retext.toView(view, ux, uy);
    const move = Retext.userVector(view, 17, -9);
    const [wx, wy] = Retext.toView(view, ux + move[0], uy + move[1]);
    assert.ok(around(wx - vx, 17, 1e-9) && around(wy - vy, -9, 1e-9), `rotation ${turn} : ${wx - vx}, ${wy - vy}`);
  }
});

test('Chrome, LibreOffice, pdfmake : une ligne déplacée se relit au bout du déplacement, mêmes lettres, même largeur, rien d\'autre ne bouge', async () => {
  for (const name of ['chrome-convention', 'libre-doc', 'pdfmake-courrier']) {
    const bytes = fixture(name);
    const before = await linesOf(bytes);
    const line = before.lines.filter((l) => l.editable && l.box)[2];
    const done = await retext(bytes, [moved(line, 40, 30)]);
    assert.equal(done.report[0].status, 'ok', `${name} : ${done.report[0].reason}`);
    assert.deepEqual(done.report[0].warns, [], name);
    const after = await linesOf(done.bytes);
    assert.equal(after.lines.length, before.lines.length, `${name} : autant de lignes`);
    boxAt(at(after, line.text).box, line.box, 40, 30, name);
    assertOthersStill(before, after, [norm(line.text)]);
    assert.ok(!after.lines.some((l) => around(l.box.x, line.box.x, 0.5) && around(l.box.y, line.box.y, 0.5) && norm(l.text) === norm(line.text)), `${name} : plus rien à l'ancienne place`);
  }
});

test('une ligne déplacée ET changée : le texte neuf est au bout du déplacement, le début de la ligne y est aussi, au même écart', async () => {
  const bytes = fixture('chrome-convention');
  const before = await linesOf(bytes);
  const line = before.lines.find((l) => l.editable && l.text.split(' ').length > 3);
  const words = line.text.split(' ');
  const now = [...words.slice(0, 1), 'beaucoup', ...words.slice(1)].join(' ');
  const done = await retext(bytes, [moved(line, -10, 25, now)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  const after = await linesOf(done.bytes);
  const mine = at(after, now);
  assert.ok(mine, 'le texte neuf se relit d\'une pièce');
  assert.ok(around(mine.box.x, line.box.x - 10) && around(mine.box.y, line.box.y + 25), `${mine.box.x},${mine.box.y}`);
  assertOthersStill(before, after, [norm(line.text), norm(now)]);
});

test('une ligne en plusieurs polices garde chaque police : chaque morceau est redessiné à sa place', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 400]);
  const plain = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText('Le total est de', { x: 60, y: 300, size: 14, font: plain });
  page.drawText('1 250 euros', { x: 60 + plain.widthOfTextAtSize('Le total est de ', 14), y: 300, size: 14, font: bold });
  const bytes = new Uint8Array(await doc.save());
  const before = await linesOf(bytes);
  assert.equal(before.lines.length, 1);
  const line = before.lines[0];
  assert.equal(line.oneOp, false, 'la ligne est faite de deux opérations');
  const done = await retext(bytes, [moved(line, 100, 40)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  const after = await linesOf(done.bytes);
  assert.equal(after.lines.length, 1, 'toujours une seule ligne');
  assert.equal(norm(after.lines[0].text), 'Le total est de 1 250 euros');
  boxAt(after.lines[0].box, line.box, 100, 40, 'ligne en deux polices');
  const fonts = new Set(after.read.recs.map((r) => r.info.family && (r.info.family.bold ? 'bold' : 'plain')));
  assert.ok(fonts.has('bold') && fonts.has('plain'), `les deux polices sont toujours là : ${[...fonts]}`);
  const bolds = after.read.recs.filter((r) => r.info.family && r.info.family.bold).map((r) => r.gl.map((g) => g.ch).join(''));
  assert.ok(bolds.join('').includes('250'), 'le chiffre reste dans la police grasse');
});

test('une ligne déplacée garde ses écarts : les mots séparés par un écart du PDF restent à la même distance les uns des autres', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 400]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Nom', { x: 60, y: 300, size: 12, font });
  page.drawText('Prénom', { x: 180, y: 300, size: 12, font });
  page.drawText('Service', { x: 330, y: 300, size: 12, font });
  const bytes = new Uint8Array(await doc.save());
  const before = await linesOf(bytes);
  const done = await retext(bytes, before.lines.map((l) => moved(l, 15, -20)));
  const after = await linesOf(done.bytes);
  assert.equal(before.lines.length, after.lines.length);
  before.lines.forEach((l) => boxAt(at(after, l.text).box, l.box, 15, -20, l.text));
});

test('une page tournée : le texte se déplace dans la page TELLE QU\'ON LA VOIT, quelle que soit la rotation', async () => {
  for (const turn of [90, 180, 270]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 400]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const sideways = turn % 180 !== 0;
    const view = { x: 0, y: 0, W: 600, H: 400, r: turn, w: sideways ? 400 : 600, h: sideways ? 600 : 400 };
    const toUser = [(x, y) => [x, y], (x, y) => [view.W - y, x], (x, y) => [view.W - x, view.H - y], (x, y) => [y, view.H - x]][turn / 90];
    const [ux, uy] = toUser(80, view.h - 100);
    page.drawText('Bonjour le monde entier', { x: ux, y: uy, size: 18, font, rotate: degrees(turn) });
    page.setRotation(degrees(turn));
    const bytes = new Uint8Array(await doc.save());
    const before = await linesOf(bytes);
    const done = await retext(bytes, [moved(before.lines[0], 30, 20)]);
    assert.equal(done.report[0].status, 'ok', `rotation ${turn} : ${done.report[0].reason}`);
    const after = await linesOf(done.bytes);
    boxAt(after.lines[0].box, before.lines[0].box, 30, 20, `rotation ${turn}`);
  }
});

test('une ligne centrée puis déplacée : elle glisse de la moitié de ce qu\'elle gagne, plus le déplacement', async () => {
  const bytes = fixture('libre-doc');
  const before = await linesOf(bytes);
  const line = before.lines.find((l) => l.editable && l.oneOp && l.text.length > 8);
  const now = `${line.text} et la suite`;
  const plain = await retext(bytes, [wish(line, now, 'center')]);
  const withMove = await retext(bytes, [moved(line, 20, 10, now, 'center')]);
  assert.equal(withMove.report[0].status, 'ok', withMove.report[0].reason);
  const a = at(await linesOf(plain.bytes), now);
  const b = at(await linesOf(withMove.bytes), now);
  assert.ok(around(b.box.x, a.box.x + 20, 0.2) && around(b.box.y, a.box.y + 10, 0.2), `${b.box.x},${b.box.y} / ${a.box.x},${a.box.y}`);
});

test('un texte déplacé hors de la page est signalé', async () => {
  const bytes = fixture('pdfmake-courrier');
  const { lines } = await linesOf(bytes);
  const line = lines.find((l) => l.editable && l.box);
  for (const [dx, dy] of [[800, 0], [-800, 0], [0, 2000], [0, -2000]]) {
    const done = await retext(bytes, [moved(line, dx, dy)]);
    assert.ok(done.report[0].warns.includes('edge'), `${dx},${dy}`);
  }
  const inside = await retext(bytes, [moved(line, 2, 2)]);
  assert.ok(!inside.report[0].warns.includes('edge'));
});

test('un déplacement retire vraiment les anciennes lettres : rien ne se lit plus à l\'ancienne place', async () => {
  const bytes = fixture('chrome-convention');
  const before = await linesOf(bytes);
  const line = before.lines.find((l) => l.editable && l.text.length > 12);
  const done = await retext(bytes, [moved(line, 0, 60)]);
  const after = await linesOf(done.bytes);
  const old = line.box;
  const overlaps = after.lines.filter((l) => l.box.x < old.x + old.w && l.box.x + l.box.w > old.x && l.box.y < old.y + old.h && l.box.y + l.box.h > old.y);
  assert.deepEqual(overlaps.map((l) => norm(l.text)), [], 'aucune lettre n\'est restée là');
  const text = after.lines.map((l) => norm(l.text));
  assert.equal(text.filter((t) => t === norm(line.text)).length, 1, 'le texte n\'est écrit qu\'une fois');
});

// ---------- les paragraphes ----------

const para = (found, start) => found.paras.find((p) => p.text.startsWith(start));
const movedPara = (p, dx, dy, now = p.text) => ({ k: 'retext', key: p.key, was: p.text, now, align: 'left', dx, dy });

test('un paragraphe déplacé garde ses retours à la ligne : chaque ligne glisse du même déplacement', async () => {
  const bytes = fixture('chrome-convention');
  const before = await linesOf(bytes);
  const p = para(before, 'Entre');
  const done = await retext(bytes, [movedPara(p, 35, 18)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  assert.deepEqual(done.report[0].warns, []);
  const after = await linesOf(done.bytes);
  const mine = after.paras.find((q) => q.text.startsWith('Entre'));
  assert.ok(mine, 'le paragraphe se relit');
  assert.equal(norm(mine.text), norm(p.text));
  assert.equal(mine.lines.length, p.lines.length, 'mêmes retours à la ligne');
  p.lines.forEach((line, k) => {
    assert.ok(around(mine.lines[k].first.x, line.first.x + 35, 0.1) && around(mine.lines[k].first.y, line.first.y - 18, 0.1), `la ligne ${k + 1}`);
    assert.equal(norm(mine.lines[k].text), norm(line.text), `la ligne ${k + 1} garde ses mots`);
  });
  assertOthersStill(before, after, p.lines.map((l) => norm(l.text)));
});

test('un paragraphe justifié déplacé reste justifié, au même bord droit déplacé', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText(' ', { size: 1, font });
  const key = page.node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict).keys()[0].toString().slice(1);
  const rows = ['Le prestataire s\'engage a livrer les documents convenus dans', 'les delais prevus au contrat, a les presenter lors de chaque', 'reunion de suivi et a signaler sans retard toute difficulte.'];
  const width = 400;
  const wide = (row) => [...row].reduce((sum, c) => sum + font.widthOfTextAtSize(c, 12), 0);
  const content = rows.map((row, k) => {
    const tw = k < rows.length - 1 ? (width - wide(row)) / (row.split(' ').length - 1) : 0;
    return `BT /${key} 12 Tf ${tw} Tw 60 ${742 - 16 * k} Td (${row}) Tj ET`;
  }).join('\n');
  page.node.set(PDFLib.PDFName.of('Contents'), doc.context.register(doc.context.flateStream(Buffer.from(content, 'latin1'))));
  const bytes = new Uint8Array(await doc.save());
  const before = await linesOf(bytes);
  const p = before.paras[0];
  assert.equal(p.justified, true);
  const done = await retext(bytes, [movedPara(p, 50, 100)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  const after = await linesOf(done.bytes);
  const mine = after.paras[0];
  assert.equal(mine.justified, true, 'toujours justifié');
  const ends = mine.lines.map((l) => l.last.u + l.last.w);
  ends.slice(0, -1).forEach((end, k) => assert.ok(around(end, p.right + 50, 0.8), `la ligne ${k + 1} finit au bord droit déplacé : ${end} / ${p.right + 50}`));
});

test('un paragraphe déplacé ET retapé : recoupé à la largeur d\'origine, à sa nouvelle place, sans l\'avertissement du texte d\'en dessous', async () => {
  const bytes = fixture('chrome-convention');
  const before = await linesOf(bytes);
  const p = para(before, 'Entre');
  const now = p.text.replace('ce qui suit.', 'ce qui suit, sous réserve des dispositions de l’article 12 du règlement intérieur et de toutes celles qui le complètent.');
  const done = await retext(bytes, [movedPara(p, 20, -30, now)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  assert.ok(!done.report[0].warns.includes('below'), 'déplacé, il ne passe plus sur le texte d\'en dessous');
  const after = await linesOf(done.bytes);
  const mine = after.paras.find((q) => q.text.startsWith('Entre'));
  assert.equal(norm(mine.text), norm(now));
  assert.ok(around(mine.lines[0].first.x, p.lines[0].first.x + 20, 0.1) && around(mine.lines[0].first.y, p.lines[0].first.y + 30, 0.1));
  assert.ok(mine.lines.length > p.lines.length);
});

test('deux retouches qui touchent la même opération se refusent encore, déplacées ou non', async () => {
  const bytes = fixture('libre-doc');
  const { lines } = await linesOf(bytes);
  const line = lines.find((l) => l.editable);
  const done = await retext(bytes, [moved(line, 10, 10), { ...moved(line, 20, 20) }]);
  assert.deepEqual(done.report.map((r) => r.status), ['ok', 'skipped']);
  assert.equal(done.report[1].reason, 'shared');
});

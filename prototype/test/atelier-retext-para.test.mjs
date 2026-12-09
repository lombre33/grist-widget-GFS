// Modifier le texte DÉJÀ écrit, par paragraphe (lot 4d-2 de l'atelier PDF, suite de atelier-retext.test.mjs) : le moteur (atelier/retext-para.js, retext-reflow.js) reconnaît les
// lignes qu'un texte a retournées à la ligne tout seul, et quand la personne retape le paragraphe, le recoupe à la même largeur, au même écart de lignes, justifié s'il l'était,
// dans la police du document quand elle a les lettres. Ce qui ressemble à un paragraphe sans en être un (adresse, signature, tableau) reste des lignes. Vérifié à chaque fois en LISANT
// le PDF neuf, avec le vrai pdf-lib et le vrai pdf.js (retext-engine.mjs) ; le rendu en pixels et la fenêtre se mesurent dans un vrai Grist : labo/run-atelier-retext.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFLib, Retext, PDFDocument, StandardFonts, fixture, norm, linesOf, retext, here } from './retext-engine.mjs';

const para = (found, start) => found.paras.find((p) => p.text.startsWith(start));
const wishPara = (p, now) => ({ k: 'retext', key: p.key, was: p.text, now, align: 'left' });
const around = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;

// Une page de texte écrit à la main (Helvetica non intégrée) : des lignes { text, x, y (depuis le haut), tw (espacement des mots, pour justifier) } en octets.
async function rawPage(lines, size = 12) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  page.drawText(' ', { size: 1, font: await doc.embedFont(StandardFonts.Helvetica) }); // pour que la page ait sa police ; le contenu est remplacé ensuite
  const key = page.node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict).keys()[0].toString().slice(1);
  const content = lines.map(({ text, x, y, tw = 0 }) => `BT /${key} ${size} Tf ${tw} Tw ${x} ${842 - y} Td (${text}) Tj ET`).join('\n');
  page.node.set(PDFLib.PDFName.of('Contents'), doc.context.register(doc.context.flateStream(Buffer.from(content, 'latin1'))));
  return new Uint8Array(await doc.save());
}

// Le texte coupé à `width` points comme un traitement de texte (au plus de mots par ligne), justifié ou non : [{ text, x, y, tw }].
async function wrapped(text, { x = 60, top = 100, width = 400, pitch = 16, justify = false } = {}) {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  const measure = (row) => [...row].reduce((sum, c) => sum + font.widthOfTextAtSize(c, 12), 0); // lettre à lettre : pdf-lib crène, le PDF écrit ici ne crène pas
  const rows = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && measure(next) > width) { rows.push(cur); cur = word; } else cur = next;
  }
  rows.push(cur);
  return rows.map((row, k) => {
    const spaces = row.split(' ').length - 1;
    const tw = justify && k < rows.length - 1 && spaces ? (width - measure(row)) / spaces : 0;
    return { text: row.replace(/[()\\]/g, ''), x, y: top + pitch * k, tw };
  });
}

const LONG = 'Le prestataire s\'engage a livrer les documents convenus dans les delais prevus au contrat, a les presenter lors de chaque reunion de suivi et a signaler sans retard '
  + 'toute difficulte qui risquerait de compromettre le calendrier ou la qualite du travail attendu par le client.';

// ---------- reconnaître un paragraphe ----------

test('un texte retourné à la ligne tout seul est un paragraphe ; un titre, un tableau et une signature ne le sont pas', async () => {
  const found = await linesOf(fixture('chrome-convention'));
  assert.equal(found.paras.length, 1, 'une seule suite de lignes se coupe d\'elle-même dans cette page');
  const p = found.paras[0];
  assert.equal(p.lines.length, 3);
  assert.ok(p.text.startsWith('Entre l’Université de Bordeaux') && p.text.endsWith('ce qui suit.'));
  assert.equal(norm(p.text), norm(p.lines.map((l) => l.text).join(' ')), 'les trois lignes bout à bout, rien ajouté ni perdu');
  assert.equal(p.justified, false, 'le texte de Chrome n\'est pas justifié');
  assert.ok(p.key.startsWith('p/') && p.key.length <= 40);
  const keys = new Set(p.lines.map((l) => l.key));
  assert.ok(found.lines.filter((l) => /Salle de réunion|Désignation|Total|Fait à Bordeaux|Convention de partenariat/.test(l.text)).every((l) => !keys.has(l.key)), 'ni titre, ni cellule, ni phrase seule');
  const lines = await wrapped(LONG);
  const sign = [{ text: 'Fait a Bordeaux, le 8 decembre 2026, en deux exemplaires originaux.', x: 60, y: 300 }, { text: 'Le president de l\'universite', x: 60, y: 316 }];
  const side = [{ text: 'Colonne', x: 60, y: 400 }, { text: 'Colonne suivante qui tient sur une ligne', x: 360, y: 400 }, { text: 'Deuxieme ligne de la colonne', x: 60, y: 416 }];
  const page = await linesOf(await rawPage([...lines, ...sign, ...side]));
  assert.equal(page.paras.length, 1, 'le paragraphe de la page, pas la signature (deux phrases) ni la rangée de colonnes');
  assert.equal(page.paras[0].lines.length, lines.length);
});

test('un paragraphe justifié l\'est, un paragraphe au bord droit irrégulier ne l\'est pas, un paragraphe de deux lignes aussi', async () => {
  const ragged = await linesOf(await rawPage(await wrapped(LONG)));
  assert.equal(ragged.paras[0].justified, false);
  const justified = await linesOf(await rawPage(await wrapped(LONG, { justify: true })));
  assert.equal(justified.paras.length, 1);
  assert.equal(justified.paras[0].justified, true, 'toutes les lignes pleines finissent au même bord droit');
  const two = await linesOf(await rawPage(await wrapped(LONG.slice(0, 120), { justify: true })));
  assert.equal(two.paras[0].lines.length, 2);
  assert.equal(two.paras[0].justified, true, 'avec deux lignes, ce sont les espaces élargies qui le disent');
  const twoRagged = await linesOf(await rawPage(await wrapped(LONG.slice(0, 120))));
  assert.equal(twoRagged.paras[0].justified, false, 'la première ligne d\'un paragraphe de deux lignes est toujours la plus longue : sans espaces élargies, il n\'est pas justifié');
});

test('une ligne trop étroite, un texte plus long que ce que la retouche porte, une écriture mêlée ne forment pas de paragraphe', async () => {
  const narrow = await linesOf(await rawPage(await wrapped('Un texte tres etroit qui se coupe en plusieurs lignes courtes', { width: 90 })));
  assert.equal(narrow.paras.length, 0, 'moins de douze fois la taille de large : pas un texte qui se recoupe');
  const huge = await linesOf(await rawPage(await wrapped(LONG.repeat(12), { top: 30 })));
  assert.equal(huge.paras.length, 0, 'plus de 2800 caractères : la retouche d\'un paragraphe n\'y tient pas, les lignes restent modifiables une à une');
  assert.ok(huge.lines.length > 10 && huge.lines.every((l) => l.editable));
});

// ---------- recouper ----------

test('le paragraphe allongé se recoupe à la même largeur, les lignes d\'origine ne bougent pas, rien d\'autre n\'est touché', async () => {
  const bytes = fixture('chrome-convention');
  const before = await linesOf(bytes);
  const p = para(before, 'Entre');
  const now = `${p.text.replace('ce qui suit.', 'ce qui suit, sous réserve des dispositions de l’article 12 du règlement intérieur et de toutes celles qui le complètent.')}`;
  const done = await retext(bytes, [wishPara(p, now)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  assert.deepEqual(done.report[0].warns, ['below'], 'police du document réutilisée ; le paragraphe passe sur le texte d\'en dessous : dit');
  const after = await linesOf(done.bytes);
  const mine = after.paras.find((q) => q.text.startsWith('Entre'));
  assert.equal(norm(mine.text), norm(now), 'le texte entier se relit dans le PDF neuf, mot pour mot');
  assert.equal(mine.lines.length, 4, 'une ligne de plus');
  p.lines.forEach((line, k) => {
    assert.ok(around(mine.lines[k].first.x, line.first.x, 0.05) && around(mine.lines[k].first.y, line.first.y, 0.05), `la ligne ${k + 1} reprend sa place exacte`);
  });
  assert.ok(around(mine.pitch, p.pitch, 0.05), 'même écart entre les lignes');
  assert.ok(mine.lines.every((l) => l.last.u + l.last.w <= p.right + 0.5), 'aucune ligne ne dépasse le bord droit d\'origine');
  const others = (x) => x.lines.filter((l) => !mine.lines.some((m) => m.key === l.key) && !p.lines.some((o) => o.key === l.key)).map((l) => norm(l.text));
  assert.deepEqual(others(after).sort(), before.lines.filter((l) => !p.lines.some((o) => o.key === l.key)).map((l) => norm(l.text)).sort(), 'toutes les autres lignes sont intactes');
});

test('le paragraphe raccourci laisse moins de lignes, et les anciennes lettres ne restent nulle part dans le fichier', async () => {
  const bytes = fixture('chrome-convention');
  const p = para(await linesOf(bytes), 'Entre');
  const now = 'Entre l’Université de Bordeaux et la société Étoile & Cie, il est convenu ce qui suit.';
  const done = await retext(bytes, [wishPara(p, now)]);
  assert.equal(done.report[0].status, 'ok');
  assert.deepEqual(done.report[0].warns, []);
  const after = await linesOf(done.bytes);
  const mine = after.paras.find((q) => q.text.startsWith('Entre')) || { text: '', lines: [] };
  const text = after.lines.map((l) => norm(l.text)).join(' ');
  assert.ok(text.includes(norm(now)), 'le texte neuf est là');
  assert.ok(!text.includes('représentée par son président'), 'l\'ancien texte n\'est plus dans le fichier');
  assert.ok(mine.lines.length <= 2, `${mine.lines.length} lignes`);
});

test('un paragraphe justifié reste justifié : toutes les lignes pleines finissent au même bord droit, la dernière garde sa largeur', async () => {
  const lines = await wrapped(LONG, { justify: true });
  const bytes = await rawPage(lines);
  const before = await linesOf(bytes);
  const p = before.paras[0];
  const now = `${p.text} Chaque retard doit etre signale par ecrit au client dans les meilleurs delais, a la personne chargee du suivi.`;
  const done = await retext(bytes, [wishPara(p, now)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  const after = await linesOf(done.bytes);
  const mine = after.paras[0];
  assert.equal(norm(mine.text), norm(now));
  assert.ok(mine.lines.length > p.lines.length);
  assert.equal(mine.justified, true);
  const ends = mine.lines.map((l) => l.last.u + l.last.w);
  ends.slice(0, -1).forEach((end, k) => assert.ok(around(end, p.right, 0.8), `la ligne ${k + 1} finit au bord droit : ${end} / ${p.right}`));
  assert.ok(ends[ends.length - 1] < p.right, 'la dernière ligne reste à sa largeur naturelle');
});

test('un retour à la ligne tapé coupe le paragraphe, une ligne blanche garde sa place, les lettres inconnues du document sont dites', async () => {
  const bytes = fixture('pdfmake-courrier');
  const before = await linesOf(bytes);
  const p = para(before, 'Nous vous confirmons');
  const now = `${p.text}\n\nCe courrier tient lieu de convocation.`;
  const done = await retext(bytes, [wishPara(p, now)]);
  assert.equal(done.report[0].status, 'ok', done.report[0].reason);
  assert.ok(done.report[0].warns.includes('font'), 'la police du document n\'a pas les lettres : police voisine, dit');
  const after = await linesOf(done.bytes);
  const text = after.lines.map((l) => norm(l.text));
  assert.ok(text.some((t) => t.startsWith('Ce courrier tient lieu de convocation.')), 'le dernier bloc commence sa propre ligne');
  const last = after.lines.find((l) => l.text.startsWith('Ce courrier'));
  const firstOld = p.lines[0].first;
  assert.ok(around(Math.abs(last.box.x - before.lines.find((l) => l.text.startsWith('Nous')).box.x), 0, 0.8), 'à gauche, comme le paragraphe');
  assert.ok(last.box.y > before.lines.find((l) => l.text.startsWith('Nous')).box.y + 2 * 14, 'après une ligne blanche');
  assert.ok(firstOld.y > 0);
});

test('plusieurs retouches de paragraphes, une retouche périmée, une autre qui touche les mêmes lignes', async () => {
  const bytes = fixture('chrome-convention');
  const found = await linesOf(bytes);
  const p = para(found, 'Entre');
  const stale = { ...wishPara(p, 'x'), was: 'un autre paragraphe' };
  const lineInside = { k: 'retext', key: p.lines[1].key, was: p.lines[1].text, now: 'Cie', align: 'left' };
  const done = await retext(bytes, [wishPara(p, p.text.replace('Bordeaux', 'Paris')), lineInside]);
  assert.deepEqual(done.report.map((r) => [r.status, r.reason]), [['ok', ''], ['skipped', 'shared']], 'la ligne dont le paragraphe est déjà réécrit n\'est pas écrite deux fois');
  const gone = await retext(bytes, [stale]);
  assert.deepEqual(gone.report.map((r) => [r.status, r.reason]), [['skipped', 'changed']]);
  const unknown = await retext(bytes, [{ ...wishPara(p, 'x'), key: 'p/0,0', was: p.text }]);
  assert.deepEqual(unknown.report.map((r) => r.reason), ['changed']);
  const same = await retext(bytes, [wishPara(p, p.text)]);
  assert.equal(same.report[0].status, 'ok');
  assert.equal(norm((await linesOf(same.bytes)).paras[0].text), norm(p.text), 'rien ne change : le même paragraphe');
});

test('un paragraphe tourné avec la page se lit et se recoupe comme on le voit', async () => {
  for (const turn of [90, 270]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 400]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const view = { W: 600, H: 400 };
    const toUser = { 90: (x, y) => [view.W - y, x], 270: (x, y) => [y, view.H - x] }[turn];
    const rows = await wrapped('Un paragraphe assez long pour tenir sur plusieurs lignes dans la page tournee, ecrit droit pour la personne qui regarde.', { width: 360, top: 60 });
    rows.forEach((row) => { const [ux, uy] = toUser(60, 600 - row.y); page.drawText(row.text, { x: ux, y: uy, size: 12, font, rotate: PDFLib.degrees(turn) }); });
    page.setRotation(PDFLib.degrees(turn));
    const saved = await doc.save();
    const before = await linesOf(saved);
    assert.equal(before.paras.length, 1, `rotation ${turn}`);
    const p = before.paras[0];
    const now = `${p.text} Et encore quelques mots de plus pour obtenir une ligne de plus que tout a l'heure.`;
    const done = await retext(saved, [wishPara(p, now)]);
    assert.equal(done.report[0].status, 'ok', `rotation ${turn}`);
    const after = await linesOf(done.bytes);
    assert.equal(norm(after.paras[0].text), norm(now), `rotation ${turn}`);
    assert.ok(after.paras[0].lines.length > p.lines.length, `rotation ${turn}`);
  }
});

test('la lecture d\'une page et la liste que reçoit la fenêtre disent la même chose des paragraphes', async () => {
  const found = await linesOf(fixture('chrome-convention'));
  const view = found.view;
  const described = found.paras.map((p) => Retext.describePara(p, found.read.recs, view));
  assert.equal(described.length, 1);
  const d = described[0];
  assert.deepEqual(d.lineKeys, found.paras[0].lines.map((l) => l.key));
  assert.ok(d.key.startsWith('p/') && d.editable && d.para === true && d.count === 3 && d.justified === false);
  assert.equal(d.text, found.paras[0].text);
  const boxes = found.lines.filter((l) => d.lineKeys.includes(l.key)).map((l) => l.box);
  assert.ok(around(d.box.x, Math.min(...boxes.map((b) => b.x)), 0.01) && around(d.box.y, Math.min(...boxes.map((b) => b.y)), 0.01), 'la boîte réunit celles de ses lignes');
  assert.ok(around(d.box.y + d.box.h, Math.max(...boxes.map((b) => b.y + b.h)), 0.01) && d.box.w > 400);
  assert.ok(readFileSync(here('../atelier/index.html'), 'utf8').indexOf('retext-reflow.js') < readFileSync(here('../atelier/index.html'), 'utf8').indexOf('retext-write.js'), 'la page du moteur charge le recoupage avant l\'écriture');
});

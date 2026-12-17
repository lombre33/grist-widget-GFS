// « Ouvrir un PDF comme document dans Publipostage+ », lot 2 : le moteur (atelier/docconv-*.js) garde les tableaux à bordures (cases, fusions, fonds), les images (réduites, en PNG) et pose les
// colonnes côte à côte dans un tableau sans bordure. Les PDF sont fabriqués ici avec pdf-lib ; le fichier Word est rouvert et lu (JSZip).
import assert from 'node:assert/strict';
import test from 'node:test';
import { A4, JPEG_24X16 as jpeg, convertPdf, makePdf, plain, png, rgb } from './docconv-engine.mjs';

const twips = (pt) => Math.round(pt * 20);
const black = rgb(0, 0, 0);
// Le contenu de chaque cellule d'un tableau Word : une liste de textes, par ligne de tableau.
const cellsOf = (xml) => (xml.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((row) => (row.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((cell) => plain(cell).trim()));
const mediaOf = (zip) => Object.keys(zip.files).filter((name) => /^word\/media\//.test(name));

// Un tableau de 3 rangées × 3 colonnes à bordures : la première rangée a un fond gris, la case « Total » s'étend sur deux colonnes.
const grid = (page, { text }, { x = 72, top = 700, widths = [180, 100, 120], rows = 3, fill = true } = {}) => {
  const height = 22;
  const xs = widths.reduce((all, w) => all.concat(all[all.length - 1] + w), [x]);
  const bottom = top - rows * height;
  if (fill) page.drawRectangle({ x, y: top - height, width: xs[3] - x, height, color: rgb(0.85, 0.85, 0.85) });
  for (let i = 0; i <= rows; i++) page.drawLine({ start: { x, y: top - i * height }, end: { x: xs[3], y: top - i * height }, thickness: 0.8, color: black });
  // le trait entre les deux premières colonnes s'arrête avant la dernière rangée : sa case « Total » couvre les deux
  xs.forEach((cx, i) => page.drawLine({ start: { x: cx, y: top }, end: { x: cx, y: i === 1 && rows > 1 ? bottom + height : bottom }, thickness: 0.8, color: black }));
  return xs;
};

const withTable = () => makePdf([(page, helpers) => {
  const { text } = helpers;
  text('Avant le tableau', 72, 740);
  const xs = grid(page, helpers);
  text('Désignation', xs[0] + 5, 685, { bold: true });
  text('Quantité', xs[1] + 5, 685, { bold: true });
  text('Montant', xs[2] + 5, 685, { bold: true });
  text('Salle de réunion', xs[0] + 5, 663);
  text('2', xs[1] + 5, 663);
  text('1 250 €', xs[2] + 5, 663);
  text('Total', xs[0] + 5, 641);
  text('4 730 €', xs[2] + 5, 641);
  text('Après le tableau', 72, 590);
}]);

test('un tableau à bordures : ses cases, son fond, ses largeurs, à sa place entre deux paragraphes', async () => {
  const { out, xml } = await convertPdf(await withTable());
  assert.equal(out.report.kept.tables, 1);
  assert.equal(out.report.lost.tables, 0);
  const doc = await xml('word/document.xml');
  const rows = cellsOf(doc);
  assert.deepEqual(rows[0], ['Désignation', 'Quantité', 'Montant']);
  assert.deepEqual(rows[1], ['Salle de réunion', '2', '1 250 €']);
  assert.equal(rows.length, 3);
  const text = plain(doc);
  assert.ok(text.indexOf('Avant le tableau') < text.indexOf('Désignation') && text.indexOf('1 250 €') < text.indexOf('Après le tableau'), 'le tableau reste entre les deux paragraphes');
  assert.ok(/<w:shd [^>]*w:fill="D9D9D9"/.test(doc), 'la rangée grise garde son fond');
  assert.ok(/<w:gridCol w:w="3600"\/>/.test(doc) && /<w:gridCol w:w="2000"\/>/.test(doc) && /<w:gridCol w:w="2400"\/>/.test(doc), 'les colonnes gardent leur largeur');
  assert.ok(/<w:tblBorders>[\s\S]*<w:insideV w:val="single"/.test(doc), 'les bordures sont là');
});

test('une case fusionnée sur deux colonnes reste fusionnée', async () => {
  const { xml } = await convertPdf(await withTable());
  const doc = await xml('word/document.xml');
  assert.ok(/<w:gridSpan w:val="2"\/>/.test(doc), 'la case « Total » couvre deux colonnes');
});

test('une ligne qui déborde de sa case : ce n’est pas un tableau, il est dit perdu et le texte reste', async () => {
  const bytes = await makePdf([(page, helpers) => {
    const xs = grid(page, helpers, { fill: false });
    helpers.text('Un texte beaucoup trop long pour tenir dans la première case du tableau', xs[0] + 5, 685);
  }]);
  const { out, xml } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0);
  assert.equal(out.report.lost.tables, 1);
  assert.ok(plain(await xml('word/document.xml')).includes('Un texte beaucoup trop long'));
});

test('un quadrillage sans rien dedans (un graphique) n’est pas un tableau, et il est dit perdu', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Évolution des ventes', 72, 760, { size: 16, bold: true });
    for (let i = 0; i <= 4; i++) {
      page.drawLine({ start: { x: 100, y: 500 + i * 50 }, end: { x: 400, y: 500 + i * 50 }, thickness: 0.5, color: black });
      page.drawLine({ start: { x: 100 + i * 75, y: 500 }, end: { x: 100 + i * 75, y: 700 }, thickness: 0.5, color: black });
    }
    page.drawRectangle({ x: 120, y: 500, width: 30, height: 90, color: rgb(0.2, 0.4, 0.8) });
    text('Les ventes ont augmenté sur toute l’année.', 72, 470);
  }]);
  const { out, xml } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0);
  assert.equal(out.report.lost.tables, 1);
  assert.ok(!/<w:tbl>/.test(await xml('word/document.xml')), 'aucune grille vide dans le document');
});

test('un cadre d’une case qui prend la page n’est pas un tableau', async () => {
  const bytes = await makePdf([(page, { text }) => {
    page.drawRectangle({ x: 30, y: 30, width: 535, height: 780, borderColor: black, borderWidth: 1 });
    text('Un texte dans un filet de page, sans tableau', 72, 700);
  }]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0);
  assert.equal(out.report.lost.tables, 0);
});

test('le texte clair d’une case à fond sombre reste clair (il ne passe pas en noir)', async () => {
  const bytes = await makePdf([(page, helpers) => {
    const xs = grid(page, helpers, { fill: false });
    page.drawRectangle({ x: xs[0], y: 678, width: xs[3] - xs[0], height: 22, color: rgb(0.1, 0.2, 0.4) });
    helpers.text('Titre clair', xs[0] + 5, 685, { color: rgb(1, 1, 1) });
    helpers.text('Texte noir', xs[0] + 5, 663);
  }]);
  const { out, xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  assert.ok(/<w:color w:val="FFFFFF"\/>/.test(doc), 'le texte clair garde sa couleur');
  assert.ok(/<w:shd [^>]*w:fill="1A3366"/.test(doc));
  assert.equal(out.report.lost.pale, 0);
});

test('une image : réduite à sa taille d’affichage, centrée, en PNG, à sa place', async () => {
  const big = png(600, 450, (x, y) => [x % 256, y % 256, 128]);
  const bytes = await makePdf([async (page, { text, pdf }) => {
    text('Avant la figure, une phrase assez longue pour passer au-dessus de l’image', 72, 740);
    page.drawImage(await pdf.embedPng(big), { x: 197, y: 500, width: 200, height: 150 });
    text('Après la figure, une phrase assez longue pour passer au-dessous de l’image', 72, 460);
  }]);
  const { out, zip, xml } = await convertPdf(bytes);
  assert.equal(out.report.kept.images, 1);
  assert.equal(out.report.lost.images, 0);
  const media = mediaOf(zip);
  assert.equal(media.length, 1);
  const file = await zip.file(media[0]).async('uint8array');
  const view = new DataView(file.buffer, file.byteOffset);
  assert.equal(view.getUint32(16), 400, 'largeur : 2 points par point de page, pas les 600 d’origine');
  assert.equal(view.getUint32(20), 300);
  assert.ok(file.length < 600 * 450 * 3, 'plus léger que l’original décompressé');
  const doc = await xml('word/document.xml');
  assert.ok(/<w:jc w:val="center"\/>/.test(doc.slice(doc.indexOf('<w:drawing>') - 800, doc.indexOf('<w:drawing>'))), 'l’image centrée l’est');
  const cx = Number(doc.match(/<wp:extent cx="(\d+)"/)[1]);
  assert.ok(Math.abs(cx - 200 * 12700) < 12700 * 2, `largeur affichée ${cx / 12700} points`);
  const text = plain(doc);
  assert.ok(text.indexOf('Avant la figure') < text.indexOf('Après la figure'));
});

test('une image JPEG est lue et reprise', async () => {
  const bytes = await makePdf([async (page, { text, pdf }) => {
    text('Une photo', 72, 740);
    page.drawImage(await pdf.embedJpg(jpeg), { x: 72, y: 600, width: 120, height: 80 });
  }]);
  const { out, zip } = await convertPdf(bytes);
  assert.equal(out.report.kept.images, 1);
  assert.equal(mediaOf(zip).length, 1);
});

test('une image qui couvre la page sous du texte est un fond : non reprise, et dite perdue', async () => {
  const bytes = await makePdf([async (page, { text, pdf }) => {
    page.drawImage(await pdf.embedPng(png(60, 80, (x, y) => [200, 200 + (x % 50), 255 - y])), { x: 0, y: 0, width: A4[0], height: A4[1] });
    text('Un texte posé sur un fond en image', 72, 700);
  }]);
  const { out, zip } = await convertPdf(bytes);
  assert.equal(out.report.kept.images, 0);
  assert.equal(out.report.lost.images, 1);
  assert.equal(mediaOf(zip).length, 0);
});

// Deux colonnes de texte ; la gauche a un fond sombre et un texte clair.
const sidebar = () => makePdf([(page, { text }) => {
  page.drawRectangle({ x: 0, y: 0, width: 200, height: A4[1], color: rgb(0.17, 0.23, 0.33) });
  for (let i = 0; i < 4; i++) text(`Lateral ${i + 1}`, 30, 780 - i * 16, { color: rgb(1, 1, 1) });
  for (let i = 0; i < 6; i++) text(`Principal ligne numéro ${i + 1} du texte courant`, 240, 780 - i * 16);
}]);

test('deux colonnes : un tableau d’une rangée sans bordure, la colonne colorée gardant son fond et son texte clair', async () => {
  const { out, xml } = await convertPdf(await sidebar());
  assert.equal(out.report.kept.columns, 1);
  assert.equal(out.report.lost.columns, 0);
  assert.equal(out.report.lost.pale, 0, 'le texte clair reste clair sur son fond');
  const doc = await xml('word/document.xml');
  const rows = cellsOf(doc);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].length, 2);
  assert.ok(rows[0][0].includes('Lateral 1') && rows[0][0].includes('Lateral 4'));
  assert.ok(rows[0][1].includes('Principal ligne numéro 1') && rows[0][1].includes('numéro 6'));
  assert.ok(/<w:shd [^>]*w:fill="2B3B54"/.test(doc), 'la colonne de gauche garde son fond');
  assert.ok(/<w:color w:val="FFFFFF"\/>/.test(doc));
  assert.ok(!/<w:insideV w:val="single"|<w:top w:val="single"/.test(doc), 'aucune bordure');
});

test('plus de quatre colonnes : remises à la suite, et dites perdues', async () => {
  const bytes = await makePdf([(page, { text }) => {
    for (let c = 0; c < 5; c++) for (let i = 0; i < 4; i++) text(`Colonne${c + 1} ligne ${i + 1} du texte courant`, 40 + c * 190, 500 - i * 14, { size: 8 });
  }], [1000, 600]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.report.kept.columns, 0);
  assert.equal(out.report.lost.columns, 1);
});

test('un logo à côté d’un texte : posés côte à côte', async () => {
  const bytes = await makePdf([async (page, { text, pdf }) => {
    page.drawImage(await pdf.embedPng(png(40, 40, (x, y) => [x * 6, y * 6, 90])), { x: 72, y: 720, width: 60, height: 60 });
    text('Association Les Jardins partagés', 150, 765, { size: 14, bold: true });
    text('12 rue des Lilas, 31000 Toulouse', 150, 748);
    text('Un paragraphe sous l’en-tête, sur toute la largeur de la page.', 72, 680);
  }]);
  const { out, xml } = await convertPdf(bytes);
  assert.equal(out.report.kept.images, 1);
  assert.equal(out.report.kept.columns, 1);
  const rows = cellsOf(await xml('word/document.xml'));
  assert.ok(rows[0][1].includes('Association Les Jardins partagés') && rows[0][1].includes('12 rue des Lilas'));
});

test('une page qui commence par un tableau porte son saut de page dans un paragraphe d’un point, et deux tableaux de suite sont séparés', async () => {
  const half = (page, helpers) => {
    helpers.text('Haut de page', 72, 780);
    grid(page, helpers, { top: 740, rows: 2, fill: false });
    helpers.text('Case 1', 80, 725);
  };
  const second = (page, helpers) => {
    grid(page, helpers, { top: 780, rows: 2, fill: false });
    helpers.text('Case 2', 80, 765);
    grid(page, helpers, { top: 700, rows: 2, fill: false });
    helpers.text('Case 3', 80, 685);
  };
  const { xml, out } = await convertPdf(await makePdf([half, second]));
  assert.equal(out.report.kept.tables, 3);
  const doc = await xml('word/document.xml');
  assert.ok(/<w:pageBreakBefore\/>/.test(doc), 'saut de page avant la page qui commence par un tableau');
  assert.ok(!/<\/w:tbl><w:tbl>/.test(doc), 'deux tableaux ne se touchent pas : Word les fondrait en un seul');
});

test('les marges et la taille de page ne bougent pas avec un tableau', async () => {
  const { xml } = await convertPdf(await withTable());
  const doc = await xml('word/document.xml');
  const pgSz = doc.match(/<w:pgSz [^>]*>/)[0];
  assert.ok(pgSz.includes(`w:w="${twips(A4[0])}"`));
});

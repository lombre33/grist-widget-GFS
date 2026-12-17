// « Ouvrir un PDF comme document dans Publipostage+ », lot 3b : la hauteur des lignes comme Publipostage+ les pose (atelier/docconv-metrics.js). Un texte retombe sur sa ligne de base, pas à
// côté : la marque du paragraphe a la taille de son texte, l'espace avant tient compte de l'endroit où le texte se pose dans sa ligne ; les tableaux à bordures prennent les marges « Compact »,
// les colonnes côte à côte n'en ont aucune et placent leur texte par des retraits, deux images côte à côte font des colonnes, une liste qui n'est pas à 36 points a sa propre liste. Les PDF
// sont fabriqués ici avec pdf-lib ; le fichier Word est rouvert et lu (JSZip). Mesuré dans la vraie Publipostage+ : labo/run-pdf-document-grille.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DocConv, convertPdf, makePdf, plain, png, rgb } from './docconv-engine.mjs';

const twips = (pt) => Math.round(pt * 20);
const black = rgb(0, 0, 0);
const paragraphsOf = (xml) => (xml.match(/<w:p>[\s\S]*?<\/w:p>/g) || []).map((p) => ({
  text: plain(p).trim(), before: Number((p.match(/<w:spacing[^>]*w:before="(\d+)"/) || [])[1]), line: Number((p.match(/<w:spacing[^>]*w:line="(\d+)"/) || [])[1]),
  mark: Number((p.match(/<w:pPr>[\s\S]*?<w:rPr>[\s\S]*?<w:sz w:val="(\d+)"/) || [])[1]), left: Number((p.match(/<w:ind[^>]*w:left="(\d+)"/) || [])[1] || 0), right: p.match(/<w:ind[^>]*w:right="(\d+)"/) ? 1 : 0,
}));
const widthsOf = (xml) => [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));

test('la hauteur d’une ligne : l’interligne du paragraphe, au moins la ligne simple de la police ; le texte s’y pose à mi-hauteur, plus la demi-différence ascendante − descendante', () => {
  const one = DocConv.lineBox(11, 14.5, 'Arial');
  assert.ok(Math.abs(one.h - 14.5) < 1e-9 && Math.abs(one.base - (7.25 + 0.3465 * 11)) < 1e-9);
  assert.ok(Math.abs(DocConv.lineBox(11, null, 'Arial').h - 13.2) < 1e-9, 'une ligne seule : 1,2 fois la taille');
  assert.ok(Math.abs(DocConv.lineBox(10, 11, 'Calibri').h - 12.207) < 1e-9, 'jamais moins que la ligne simple de la police (Calibri : 1,2207)');
});

test('un titre puis un paragraphe : la marque a la taille du texte, l’espace avant suit le modèle de ligne, la page commence au haut du premier titre', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Titre du texte', 72, 790, { bold: true, size: 22 });
    ['Premier paragraphe : une phrase assez longue pour remplir toute la largeur de la ligne.', 'suite du paragraphe, encore une phrase assez longue pour remplir la ligne de texte.']
      .forEach((line, i) => text(line, 72, 750 - i * 14.5));
  }]);
  const { xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  const [title, para] = paragraphsOf(doc).filter((p) => p.text);
  assert.equal(title.mark, 44, 'la marque du titre : 22 points');
  assert.equal(para.mark, 22, 'la marque du paragraphe : 11 points, pas les 10 du style par défaut (la ligne grandissait de 10 %)');
  assert.equal(title.line, twips(26.4));
  assert.equal(para.line, twips(14.5));
  const below = 26.4 - (13.2 + 0.3465 * 22); // sous la ligne de base du titre
  const base = 7.25 + 0.3465 * 11; // de la ligne de base au haut de la ligne du paragraphe
  assert.ok(Math.abs(para.before - twips(40 - below - base)) <= 2, `espace avant ${para.before} pour ${twips(40 - below - base)}`);
  assert.equal(title.before, 0, 'le titre est au haut de la page : la marge est celle de son haut');
  const margin = Number(doc.match(/<w:pgMar w:top="(\d+)"/)[1]);
  assert.ok(Math.abs(margin - twips(841.89 - 790 - (13.2 + 0.3465 * 22))) <= 2, `marge haute ${margin}`);
});

// Un tableau à bordures de deux colonnes : texte à gauche, un montant à droite près du bord.
const ruled = (margin = true) => makePdf([(page, { text, font }) => {
  if (margin) text('Un texte plus à gauche que le tableau, qui fait la marge.', 50, 740);
  const xs = [60, 300, 400];
  const ys = [700, 676, 652];
  ys.forEach((y) => page.drawLine({ start: { x: xs[0], y }, end: { x: xs[2], y }, thickness: 0.8, color: black }));
  xs.forEach((x) => page.drawLine({ start: { x, y: ys[0] }, end: { x, y: ys[2] }, thickness: 0.8, color: black }));
  [['Désignation', '100,00 €'], ['Prestation', '2500,00 €']].forEach((row, i) => {
    text(row[0], 66, 684 - i * 24);
    text(row[1], 396 - font.widthOfTextAtSize(row[1], 11), 684 - i * 24);
  });
}]);

test('un tableau à bordures : les marges « Compact », le texte à sa place par ses retraits, les montants près du bord à droite', async () => {
  const { xml } = await convertPdf(await ruled());
  const doc = await xml('word/document.xml');
  assert.ok(/<w:tblCellMar><w:top w:type="dxa" w:w="15"\/><w:left w:type="dxa" w:w="45"\/><w:bottom w:type="dxa" w:w="15"\/><w:right w:type="dxa" w:w="45"\/><\/w:tblCellMar>/.test(doc),
    'Publipostage+ ne lit que les marges du tableau : « Compact » (1 px en haut, 3 px sur les côtés) ; celles de Word (5,4 points) tenaient 4,8 points de moins que les cases du PDF');
  const [, desig, amount] = (doc.match(/<w:tr[ >][\s\S]*?<\/w:tr>/)[0].match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((cell) => paragraphsOf(cell)[0]); // la première case est le retrait du tableau
  assert.ok(Math.abs(desig.left - twips(66 - (60 + 2.25))) <= 2, `le texte à 66 : retrait ${desig.left}`);
  assert.ok(/<w:jc w:val="right"\/>/.test(doc), 'le montant est aligné à droite');
  assert.ok(amount, 'la rangée a ses deux cases');
});

test('un tableau qui dépasse la marge à gauche (cas de Word) : sa première colonne est rognée à la marge, le texte reste où il est à 2,25 points près', async () => {
  const { xml } = await convertPdf(await ruled(false)); // le texte du tableau fait la marge : 66 ; les traits sont à 60
  const doc = await xml('word/document.xml');
  const widths = widthsOf(doc);
  assert.equal(widths[0], twips(240 - 6), 'la première colonne va de la marge (66) à 300, pas de 60 : Publipostage+ ne sait pas faire sortir un tableau de la marge');
  assert.equal(widths.length, 2, 'aucune colonne vide devant');
  const first = (doc.match(/<w:tc>[\s\S]*?<\/w:tc>/) || [''])[0];
  assert.equal(paragraphsOf(first)[0].left, 0, 'le texte est déjà au bord de la zone : aucun retrait en plus');
});

test('des colonnes côte à côte : pas de marge dans les cases, le texte est placé par son retrait, jamais borné à droite quand il est à gauche', async () => {
  const bytes = await makePdf([(page, { text }) => {
    for (let i = 0; i < 4; i++) { text(`Colonne gauche : ligne ${i + 1} du texte${' ,'.repeat(i)}`, 72, 700 - i * 14); text(`Colonne droite : ligne ${i + 1} du texte${' ,'.repeat(3 - i)}`, 330, 700 - i * 14); }
  }]);
  const { out, xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  assert.equal(out.report.kept.columns, 1);
  assert.ok(/<w:tblCellMar>(?:<w:\w+ w:type="dxa" w:w="0"\/>){4}<\/w:tblCellMar>/.test(doc), 'colonnes : aucune marge au tableau (Publipostage+ ne lit pas celles des cases)');
  const widths = widthsOf(doc);
  const cells = (doc.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((cell) => paragraphsOf(cell).filter((p) => p.text));
  const at = widths.length === 3 ? twips(72 - 72) : 0; // une colonne vide devant le tableau quand il ne commence pas à la marge : ici il commence à la marge
  const secondStarts = at + widths.slice(0, 1).reduce((a, b) => a + b, 0) + cells[1][0].left;
  assert.ok(Math.abs(secondStarts - twips(330 - 72)) <= 4, `le texte de la deuxième colonne commence à 330 : ${secondStarts / 20 + 72}`);
  assert.ok(cells.flat().every((p) => !p.right), 'du texte à gauche n’est pas contraint à droite : il passerait à la ligne au moindre écart de police');
});

test('deux images côte à côte font deux colonnes (elles étaient l’une sous l’autre)', async () => {
  const image = png(40, 30, () => [200, 80, 80]);
  const bytes = await makePdf([async (page, { text, pdf }) => {
    text('Deux images, côte à côte, sous ce titre, une phrase assez longue pour passer au-dessus des deux images.', 72, 740);
    page.drawImage(await pdf.embedPng(image), { x: 100, y: 500, width: 120, height: 90 });
    page.drawImage(await pdf.embedPng(image), { x: 300, y: 500, width: 80, height: 60 });
    text('Après les images, une autre phrase assez longue pour passer au-dessous des deux images.', 72, 440);
  }]);
  const { out, xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  assert.equal(out.report.kept.images, 2);
  assert.equal(out.report.kept.columns, 1, 'une rangée à deux cases');
  assert.equal(((doc.match(/<w:tr[ >][\s\S]*?<\/w:tr>/) || [''])[0].match(/<w:drawing>/g) || []).length, 2, 'les deux images dans la même rangée');
  assert.ok(/<w:sz w:val="2"\/>/.test(doc), 'la marque du paragraphe d’une image est d’un point : sa ligne n’a pas d’air sous l’image');
});

test('une liste qui n’est pas à 36 points a sa propre liste, celle des autres reste la liste de tout le monde', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Une liste dans le retrait standard :', 72, 740);
    ['un', 'deux'].forEach((word, i) => { text('• ', 90, 720 - i * 14); text(word, 108, 720 - i * 14); });
    text('Une liste ailleurs :', 72, 660);
    ['trois', 'quatre'].forEach((word, i) => { text('• ', 150, 640 - i * 14); text(word, 168, 640 - i * 14); });
  }]);
  const { xml, zip } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  const numbering = await zip.file('word/numbering.xml').async('string');
  assert.ok(/w:left="720" w:hanging="360"/.test(numbering), 'la liste de tout le monde : le texte à 36 points, le marqueur à 18');
  assert.ok(/w:left="1920" w:hanging="360"/.test(numbering), 'la liste du second groupe : le texte à 96 points (168 − 72), le marqueur à 18');
  const ids = [...doc.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, 2, 'deux listes : celle du premier groupe, celle du second');
});

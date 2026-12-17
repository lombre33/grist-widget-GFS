// « Ouvrir un PDF comme document dans Publipostage+ », lot 3 : le moteur (atelier/docconv-grid.js) fait un vrai tableau sans bordure des rangées de petits textes alignés en colonnes (le tableau
// récapitulatif d'un guide, les lignes « Nom : ____ » d'un formulaire), au lieu de paragraphes à tabulations que Publipostage+ lit mal (« tabulations de largeur standard »). Les PDF sont
// fabriqués ici avec pdf-lib ; le fichier Word est rouvert et lu (JSZip).
import assert from 'node:assert/strict';
import test from 'node:test';
import { convertPdf, makePdf, plain } from './docconv-engine.mjs';

const twips = (pt) => Math.round(pt * 20);
const cellsOf = (xml) => (xml.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((row) => (row.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((cell) => plain(cell).trim()));
const widthsOf = (xml) => [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));

// Une page : un titre, quatre rangées « Fonction / Durée / Niveau » (la première en gras) alignées à gauche à 100, 260 et 400, puis un paragraphe.
const guide = (rows = [['Fonction', 'Durée', 'Niveau'], ['Créer', '2 min', 'Facile'], ['Importer', '5 min', 'Moyen'], ['Partager', '3 min', 'Facile']]) => makePdf([(page, { text }) => {
  text('Un tableau récapitulatif', 72, 740, { bold: true, size: 14 });
  rows.forEach((row, i) => row.forEach((cell, j) => { if (cell) text(cell, [100, 260, 400][j], 700 - i * 18, { bold: i === 0 }); }));
  text('Le texte qui suit le tableau, loin sous la dernière rangée.', 72, 560);
}]);

test('des rangées alignées à gauche : un tableau sans bordure, colonnes au point près, plus de tabulation', async () => {
  const { out, xml } = await convertPdf(await guide());
  const doc = await xml('word/document.xml');
  assert.equal(out.report.kept.tables, 1);
  assert.equal(out.report.tabs, 0, 'plus de paragraphe à tabulations');
  assert.ok(!/<w:tab\/>/.test(doc) && !/<w:tabs>/.test(doc));
  assert.deepEqual(cellsOf(doc).map((row) => row.slice(1)), [['Fonction', 'Durée', 'Niveau'], ['Créer', '2 min', 'Facile'], ['Importer', '5 min', 'Moyen'], ['Partager', '3 min', 'Facile']]);
  assert.ok(cellsOf(doc).every((row) => row[0] === '' && row.length === 4), 'une colonne vide de 28 points porte le retrait : Publipostage+ ne lit pas celui du tableau');
  assert.ok(!/<w:tblInd/.test(doc) || /<w:tblInd[^>]*w:w="0"/.test(doc));
  const widths = widthsOf(doc);
  assert.equal(widths[0], twips(28), 'le tableau commence où commence le texte (100), pas à la marge (72)');
  assert.equal(widths[1], twips(160), 'la première colonne va de 100 à 260');
  assert.equal(widths[2], twips(140), 'la deuxième de 260 à 400');
  assert.ok(widths[3] >= twips(60), 'la dernière va jusqu’à la marge');
  assert.ok(/<w:insideV w:val="none"/.test(doc) && !/w:val="single"/.test(doc), 'aucune bordure');
  assert.ok(/<w:tblCellMar>(?:<w:\w+ w:type="dxa" w:w="0"\/>){4}<\/w:tblCellMar>/.test(doc), 'aucune marge dans les cases : le texte arrive au bord de la case, comme dans le PDF');
  assert.ok(/<w:vAlign w:val="top"\/>/.test(doc));
  assert.ok(plain(doc).indexOf('Un tableau récapitulatif') < plain(doc).indexOf('Fonction') && plain(doc).indexOf('Facile') < plain(doc).indexOf('Le texte qui suit'));
});

test('les mots des cases sont comptés : tous les morceaux d’une rangée, pas le premier seul', async () => {
  const { out } = await convertPdf(await guide());
  assert.equal(out.report.words, 3 + 15 + 11, 'le titre (3), les quatre rangées (15) et la phrase (11)');
});

test('une colonne de chiffres alignés à droite : la case est à droite, au bord où les chiffres finissent', async () => {
  const bytes = await makePdf([(page, { text, font, bold }) => {
    const rows = [['Désignation', 'Montant'], ['Café', '2,50 €'], ['Thé vert', '13,00 €'], ['Chocolat chaud', '112,75 €']];
    rows.forEach((row, i) => {
      text(row[0], 100, 700 - i * 18, { bold: i === 0 });
      text(row[1], 400 - (i === 0 ? bold : font).widthOfTextAtSize(row[1], 11), 700 - i * 18, { bold: i === 0 });
    });
  }]);
  const { out, xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  assert.equal(out.report.kept.tables, 1);
  assert.deepEqual(cellsOf(doc).map((row) => row[1]), ['Montant', '2,50 €', '13,00 €', '112,75 €']);
  assert.ok((doc.match(/<w:jc w:val="right"\/>/g) || []).length >= 3, 'les montants sont alignés à droite dans leur case');
  assert.equal(widthsOf(doc).reduce((a, b) => a + b, 0), twips(300), 'le tableau finit où les chiffres finissent (400)');
});

test('une case vide au milieu d’une rangée : la rangée garde toutes ses cases', async () => {
  const { xml } = await convertPdf(await guide([['Fonction', 'Durée', 'Niveau'], ['Créer', '', 'Facile'], ['Importer', '5 min', 'Moyen']]));
  assert.deepEqual(cellsOf(await xml('word/document.xml')).map((row) => row.slice(1)), [['Fonction', 'Durée', 'Niveau'], ['Créer', '', 'Facile'], ['Importer', '5 min', 'Moyen']]);
});

test('un texte qui s’étend sur deux colonnes fait une case fusionnée', async () => {
  const bytes = await makePdf([(page, { text }) => {
    [['Fonction', 'Durée', 'Niveau'], ['Créer', '2 min', 'Facile']].forEach((row, i) => row.forEach((cell, j) => text(cell, [100, 260, 400][j], 700 - i * 18)));
    text('Total général de toute la période concernée', 100, 664);
    text('9 min', 400, 664);
  }]);
  const { xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  assert.ok(/<w:gridSpan w:val="2"\/>/.test(doc), 'le texte large couvre deux colonnes');
  assert.deepEqual(cellsOf(doc)[2], ['Total général de toute la période concernée', '9 min']);
});

test('une seule rangée n’est pas un tableau : elle reste un paragraphe à tabulations', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Fait à Paris', 100, 700);
    text('le 17 décembre 2026', 400, 700);
  }]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0);
  assert.equal(out.report.tabs, 1);
});

test('un numéro ou une puce seule devant du texte (une liste) n’est pas une colonne', async () => {
  const bytes = await makePdf([(page, { text }) => {
    [['1.', 'Ouvrir le document partagé'], ['2.', 'Choisir la page qui vous intéresse'], ['3.', 'Cliquer sur le bouton']].forEach((row, i) => { text(row[0], 72, 700 - i * 18); text(row[1], 140, 700 - i * 18); });
  }]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0, 'les numéros ne font pas de colonne');
});

test('une colonne de texte qui se prolonge au-dessus de deux lignes à la même hauteur n’est pas un tableau (colonne latérale)', async () => {
  const bytes = await makePdf([(page, { text }) => {
    [700, 686, 672, 658, 644].forEach((y, i) => text(`Ligne ${i + 1} du texte principal`, 300, y));
    text('Contact', 72, 672);
    text('claire@exemple.test', 72, 658);
  }]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0, 'les deux rangées d’à côté prolongent une colonne de texte');
});

test('des colonnes de texte long ne font pas un tableau (leurs lignes sont plus longues que des cases)', async () => {
  const left = ['Le premier paragraphe de la colonne de gauche occupe', 'plusieurs lignes entières de texte courant sans fin', 'et se poursuit encore sur la ligne suivante ici'];
  const right = ['Le premier paragraphe de la colonne de droite occupe', 'plusieurs lignes entières de texte courant sans fin', 'et se poursuit encore sur la ligne suivante là'];
  const bytes = await makePdf([(page, { text }) => {
    left.forEach((line, i) => { text(line, 72, 700 - i * 14); text(right[i], 330, 700 - i * 14); });
  }]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.report.kept.tables, 0);
});

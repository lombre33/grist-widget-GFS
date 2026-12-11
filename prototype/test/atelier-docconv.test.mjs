// « Ouvrir un PDF comme document dans Publipostage+ », lot 1 : le moteur (atelier/docconv-*.js) lit un PDF et écrit un fichier Word. Les PDF sont fabriqués ici avec pdf-lib ; le fichier Word
// est rouvert et lu (JSZip) : texte et ordre, titres, listes, liens, soulignement, marges, en-tête et pied de page, sauts de page, refus d'un scan.
import assert from 'node:assert/strict';
import test from 'node:test';
import { A4, addLink, convertPdf, makePdf, plain, rgb } from './docconv-engine.mjs';

const twips = (pt) => Math.round(pt * 20);

// Une page de rapport : un titre, un paragraphe de deux lignes, un sous-titre, deux puces, deux numéros, un lien, un mot souligné, un en-tête et un pied (avec son numéro de page).
const report = (n, total) => (page, { text }) => {
  text('Rapport annuel 2025', 72, 800, { size: 9 });
  if (n === 1) {
    text('Bilan de l’année', 72, 760, { size: 22, bold: true });
    text('Ce document résume l’activité du service pendant l’année écoulée et les', 72, 725);
    text('perspectives pour la suivante, sans rien oublier d’important.', 72, 711);
    text('Contexte', 72, 680, { size: 15, bold: true });
    text('• premier point de la liste', 72, 655);
    text('• deuxième point de la liste', 72, 641);
    text('1. première étape à suivre', 72, 615);
    text('2. seconde étape à suivre', 72, 601);
    text('Voir le site officiel', 72, 570, { color: rgb(0, 0, 1) });
    text('mot souligné ici', 72, 540);
    page.drawLine({ start: { x: 72, y: 538 }, end: { x: 72 + 77, y: 538 }, thickness: 0.6, color: rgb(0, 0, 0) });
  } else {
    text('La suite du texte tient sur cette deuxième page, avec une seule phrase courte.', 72, 760);
  }
  text(`Page ${n} / ${total}`, 280, 36, { size: 9 });
};

const build = () => makePdf([report(1, 2), report(2, 2)]);

test('le texte garde ses mots et son ordre ; l’en-tête et le pied sortent du corps', async () => {
  const { out, xml } = await convertPdf(await build());
  assert.ok(out.buffer, 'un fichier Word est rendu');
  const body = plain(await xml('word/document.xml'));
  assert.ok(body.indexOf('Bilan de l’année') < body.indexOf('Ce document résume') && body.indexOf('Ce document résume') < body.indexOf('Contexte'));
  assert.ok(body.includes('perspectives pour la suivante') && body.includes('La suite du texte tient sur cette deuxième page'));
  assert.ok(!body.includes('Rapport annuel 2025'), 'l’en-tête n’est pas dans le corps');
  assert.ok(!/Page 1/.test(body), 'le pied n’est pas dans le corps');
  const header = plain(await xml('word/header1.xml'));
  assert.ok(header.includes('Rapport annuel 2025'));
  const footer = await xml('word/footer1.xml');
  assert.ok(/PAGE/.test(footer) && /NUMPAGES/.test(footer), 'le numéro de page et le total sont des champs');
  assert.equal(out.report.header, true);
  assert.equal(out.report.footer, true);
});

test('titres, listes (puces et numéros séparés), lien et soulignement', async () => {
  const { out, xml } = await convertPdf(await build());
  const doc = await xml('word/document.xml');
  assert.ok(/<w:pStyle w:val="Heading1"\/>/.test(doc), 'le titre est un titre de niveau 1');
  assert.ok(/<w:pStyle w:val="Heading2"\/>/.test(doc), 'le sous-titre est un titre de niveau 2');
  assert.equal(out.report.headings, 2);
  assert.equal(out.report.lists, 4);
  assert.equal((doc.match(/<w:numPr>/g) || []).length, 4);
  const text = plain(doc);
  assert.ok(text.includes('premier point de la liste') && !text.includes('• premier'), 'la puce du PDF est refaite par la liste, pas gardée dans le texte');
  assert.ok(text.includes('première étape à suivre') && !text.includes('1. première'), 'le numéro du PDF est refait par la liste');
  const numbering = await xml('word/numbering.xml');
  assert.ok(/w:numFmt w:val="bullet"/.test(numbering) && /w:numFmt w:val="decimal"/.test(numbering));
  assert.ok(/<w:u w:val="single"\/>/.test(doc), 'le mot souligné l’est');
});

test('les liens du PDF deviennent des liens', async () => {
  const bytes = await makePdf([(page, { text, pdf }) => {
    text('Voir le site officiel pour le détail', 72, 700);
    addLink(pdf, page, [72, 696, 160, 712], 'https://exemple.test/page');
  }, (page, { text }) => text('page deux', 72, 700)]);
  const { out, xml } = await convertPdf(bytes);
  const doc = await xml('word/document.xml');
  assert.ok(/<w:hyperlink/.test(doc));
  assert.ok((await xml('word/_rels/document.xml.rels')).includes('https://exemple.test/page'));
  assert.equal(out.report.links, 1);
  assert.ok(plain(doc).includes('Voir le site officiel pour le détail'), 'le texte du lien reste lisible, dans l’ordre');
});

test('la page : format, marges d’après le texte', async () => {
  const { xml } = await convertPdf(await build());
  const doc = await xml('word/document.xml');
  const pgSz = doc.match(/<w:pgSz [^>]*>/)[0];
  assert.ok(pgSz.includes(`w:w="${twips(A4[0])}"`) && pgSz.includes(`w:h="${twips(A4[1])}"`));
  const mar = doc.match(/<w:pgMar [^>]*>/)[0];
  const left = Number(mar.match(/w:left="(\d+)"/)[1]);
  assert.ok(Math.abs(left - twips(72)) <= twips(2), `marge gauche ${left}`);
  const top = Number(mar.match(/w:top="(\d+)"/)[1]);
  assert.ok(top > twips(40) && top < twips(80), `marge haute ${top}`);
});

test('une page paysage reste en paysage', async () => {
  const bytes = await makePdf([(page, { text }) => text('Une page large avec un peu de texte pour la lire', 72, 400)], [841.89, 595.28]);
  const { xml } = await convertPdf(bytes);
  const pgSz = (await xml('word/document.xml')).match(/<w:pgSz [^>]*>/)[0];
  assert.ok(pgSz.includes('w:orient="landscape"'));
  assert.ok(Number(pgSz.match(/w:w="(\d+)"/)[1]) > Number(pgSz.match(/w:h="(\d+)"/)[1]));
});

test('un saut de page seulement quand la page d’avant n’était pas pleine', async () => {
  const lines = (from, to, step = 14) => (page, { text }) => {
    for (let y = from; y >= to; y -= step) text('Une ligne de texte de la page, assez longue pour compter.', 72, y);
  };
  const full = await convertPdf(await makePdf([lines(770, 62), lines(770, 400)]));
  const notFull = await convertPdf(await makePdf([lines(770, 400), lines(770, 400)]));
  assert.ok(!/<w:pageBreakBefore/.test(await full.xml('word/document.xml')), 'page pleine : le texte coule');
  assert.ok(/<w:pageBreakBefore/.test(await notFull.xml('word/document.xml')), 'page à moitié vide : saut de page');
});

test('un PDF sans texte (un scan) est refusé avec sa raison', async () => {
  const bytes = await makePdf([(page) => page.drawRectangle({ x: 50, y: 50, width: 300, height: 300, color: rgb(0.8, 0.8, 0.8) })]);
  const { out } = await convertPdf(bytes);
  assert.equal(out.failed, true);
  assert.equal(out.reason, 'notext');
});

test('deux colonnes : lues l’une après l’autre, posées côte à côte (lot 2)', async () => {
  const column = (x, word) => (page, { text }) => {
    for (let i = 0; i < 6; i++) text(`${word} ligne numéro ${i + 1} de la colonne`, x, 700 - i * 14);
  };
  const bytes = await makePdf([(page, helpers) => { column(72, 'Gauche')(page, helpers); column(330, 'Droite')(page, helpers); }]);
  const { out, xml } = await convertPdf(bytes);
  const text = plain(await xml('word/document.xml'));
  assert.ok(text.indexOf('Gauche ligne numéro 6') < text.indexOf('Droite ligne numéro 1'), 'la colonne de gauche se lit en entier avant celle de droite');
  assert.equal(out.report.lost.columns, 0, 'elles ne sont plus perdues');
  assert.equal(out.report.kept.columns, 1);
});

test('des pages de diapositive (paysage, peu de mots) sont signalées', async () => {
  const slide = (page, { text }) => text('Titre court', 100, 300, { size: 40, bold: true });
  const { out } = await convertPdf(await makePdf([slide, slide, slide], [960, 540]));
  assert.equal(out.report.slides, true);
});

test('les polices du PDF sont ramenées aux polices de Publipostage+', async () => {
  const { xml } = await convertPdf(await build());
  const doc = await xml('word/document.xml');
  assert.ok(/w:ascii="Arial"/.test(doc), 'Helvetica devient Arial');
});

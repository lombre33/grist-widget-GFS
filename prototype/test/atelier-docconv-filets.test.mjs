// « Ouvrir un PDF comme document dans Publipostage+ », lot 3c : les filets (atelier/docconv-rules.js). Un trait posé sur toute la largeur du texte, entre deux blocs, devient un paragraphe vide à
// filet en bas (Publipostage+ le lit comme son trait horizontal) ; le texte d'après garde sa place grâce aux espaces posés de part et d'autre ; un trait court, un trait qui coupe un texte, ou
// un trait de tableau n'en font pas. Les PDF sont fabriqués ici avec pdf-lib ; le fichier Word est rouvert et lu. Mesuré dans la vraie Publipostage+ : labo/run-pdf-document-ecarts.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DocConv, convertPdf, makePdf, plain, rgb } from './docconv-engine.mjs';

const twips = (pt) => Math.round(pt * 20);
const bodyOf = (xml) => (xml.match(/<w:p>[\s\S]*?<\/w:p>/g) || []).map((p) => ({
  text: plain(p).trim(), border: /<w:pBdr>[\s\S]*<w:bottom\b/.test(p), before: Number((p.match(/<w:spacing[^>]*w:before="(\d+)"/) || [])[1] || 0), after: Number((p.match(/<w:spacing[^>]*w:after="(\d+)"/) || [])[1] || 0)
}));
const rule = (page, y, x0 = 72, x1 = 523.28, thickness = 1) => page.drawLine({ start: { x: x0, y }, end: { x: x1, y }, thickness, color: rgb(0.4, 0.4, 0.4) });
const lines = (text, from, n) => { for (let i = 0; i < n; i++) text(`Ligne ${i + 1} : une phrase assez longue pour remplir la ligne de texte de la page.`, 72, from - i * 14.5); };

test('un trait sur toute la largeur entre deux paragraphes : un paragraphe à filet, et le texte d’après tombe là où il était (l’espace avant retire la hauteur du bloc de Publipostage+)', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Société Exemple', 72, 790, { bold: true, size: 18 });
    lines(text, 740, 2);
    rule(page, 700);
    lines(text, 660, 2);
  }]);
  const { xml, out } = await convertPdf(bytes);
  assert.ok(!out.failed);
  const paragraphs = bodyOf(await xml('word/document.xml')).filter((p) => p.text || p.border);
  assert.equal(paragraphs.filter((p) => p.border).length, 1, 'un seul filet');
  const at = paragraphs.findIndex((p) => p.border);
  assert.equal(paragraphs[at].text, '', 'le filet est un paragraphe vide : Publipostage+ le lit comme son trait');
  assert.match(paragraphs[at - 1].text, /Ligne 2/);
  assert.match(paragraphs[at + 1].text, /^Ligne 1/);
  // De la dernière ligne d'avant (sa base est à 740 − 14,5) au haut du bloc de Publipostage+ : la moitié de 15,75 points au-dessus du trait (700).
  const box = DocConv.lineBox(11, 14.5, 'Arial');
  const bottom = (841.89 - (740 - 14.5)) + box.h - box.base;
  const wanted = (841.89 - 700 - 7.875) - bottom;
  assert.ok(Math.abs(paragraphs[at - 1].after - twips(wanted)) <= 3, `espace après ${paragraphs[at - 1].after} pour ${twips(wanted)}`);
  assert.ok(paragraphs[at + 1].before > 0, 'l’espace entre le trait et le texte d’après est gardé');
  assert.equal(out.report.lost.images, 0);
});

test('un trait court (un ornement), un trait qui souligne, un trait collé au texte : pas de filet', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Titre', 72, 790, { bold: true, size: 18 });
    lines(text, 740, 2);
    rule(page, 700, 72, 220, 2); // court
    lines(text, 660, 2);
    rule(page, 610); // pleine largeur mais à 3 points sous la ligne de base d'au-dessus : le bloc mordrait de plus de 6 points
    text('Paragraphe de fin, juste sous le trait.', 72, 606);
  }]);
  const { xml } = await convertPdf(bytes);
  const paragraphs = bodyOf(await xml('word/document.xml'));
  assert.equal(paragraphs.filter((p) => p.border).length, 0);
});

test('un trait au-dessus du premier bloc ou au-dessous du dernier (l’en-tête, le pied : leur affaire) n’est pas un filet du corps', async () => {
  const bytes = await makePdf([(page, { text }) => {
    rule(page, 800);
    lines(text, 740, 3);
    rule(page, 100);
  }]);
  const { xml } = await convertPdf(bytes);
  assert.equal(bodyOf(await xml('word/document.xml')).filter((p) => p.border).length, 0);
});

test('l’espace que le bloc de Publipostage+ prend en trop (un trait proche du texte) est rendu par les espaces qui suivent, jusqu’à la fin de la zone', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Titre', 72, 790, { bold: true, size: 18 });
    lines(text, 750, 1);
    rule(page, 738); // 12 points sous la base : le bloc de 15,75 points mord de 4,3 points sur la ligne d'après
    lines(text, 724, 1);
    lines(text, 690, 1);
  }]);
  const { xml } = await convertPdf(bytes);
  const paragraphs = bodyOf(await xml('word/document.xml')).filter((p) => p.text || p.border);
  const at = paragraphs.findIndex((p) => p.border);
  assert.ok(at > 0, 'le filet est gardé : il mord de moins de 6 points');
  assert.equal(paragraphs[at + 1].before, 0, 'rien à ajouter après le trait : le texte d’après est contre le bloc');
  const box = DocConv.lineBox(11, null, 'Arial');
  const bottomOf = (base) => (841.89 - base) + box.h - box.base;
  const topOf = (base) => (841.89 - base) - box.base;
  const over = (841.89 - 738 + 7.875) - topOf(724);
  const wanted = topOf(690) - bottomOf(724) - over;
  assert.ok(Math.abs(paragraphs[at + 2].before - twips(wanted)) <= 3, `espace avant ${paragraphs[at + 2].before} pour ${twips(wanted)} (sans rendre les ${over.toFixed(1)} points : ${twips(wanted + over)})`);
});

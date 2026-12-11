// Les PDF d'essai du lot 2 de « Ouvrir comme document » (tableaux, images, colonnes) : fabriqués avec pdf-lib, comme ceux de test/atelier-docconv-blocks.test.mjs. Les octets ne changent pas d'un appel à l'autre.
import { PDFDocument, StandardFonts, rgb } from '../test/retext-engine.mjs';
import { JPEG_24X16, png } from '../test/docconv-engine.mjs';

const black = rgb(0, 0, 0);

async function document() {
  const pdf = await PDFDocument.create();
  const fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  const page = pdf.addPage([595.28, 841.89]);
  const text = (s, x, y, o = {}) => page.drawText(s, { x, y, size: o.size || 11, font: o.bold ? fonts.bold : fonts.regular, color: o.color || black });
  return { pdf, page, text };
}

// « Rapport.pdf » : un titre, un paragraphe, un tableau à bordures (rangée grise, case « Total » fusionnée), une image centrée, puis deux colonnes de texte.
export async function rapport() {
  const { pdf, page, text } = await document();
  text('Rapport du service', 72, 790, { size: 22, bold: true });
  text('Voici le tableau des résultats de l’année, suivi d’une figure et d’un texte en colonnes.', 72, 760);
  const xs = [72, 252, 352, 472];
  const top = 730;
  page.drawRectangle({ x: 72, y: top - 22, width: 400, height: 22, color: rgb(0.85, 0.85, 0.85) });
  for (let i = 0; i <= 3; i++) page.drawLine({ start: { x: 72, y: top - i * 22 }, end: { x: 472, y: top - i * 22 }, thickness: 0.8, color: black });
  xs.forEach((x, i) => page.drawLine({ start: { x, y: top }, end: { x, y: i === 1 ? top - 44 : top - 66 }, thickness: 0.8, color: black }));
  text('Désignation', 77, 715, { bold: true });
  text('Quantité', 257, 715, { bold: true });
  text('Montant', 357, 715, { bold: true });
  text('Salle de réunion', 77, 693);
  text('2', 257, 693);
  text('1 250 €', 357, 693);
  text('Total', 77, 671);
  text('4 730 €', 357, 671);
  page.drawImage(await pdf.embedPng(png(120, 80, (x, y) => [x * 2, y * 3, 140])), { x: 197, y: 520, width: 200, height: 133 });
  text('Figure 1 : un dégradé', 235, 505, { size: 9 });
  page.drawImage(await pdf.embedJpg(JPEG_24X16), { x: 440, y: 520, width: 96, height: 64 });
  text('Après la figure, le texte passe sur deux colonnes.', 72, 470, { bold: true });
  for (let i = 0; i < 7; i++) text(`Colonne gauche : ligne ${i + 1} du texte`, 72, 440 - i * 15);
  for (let i = 0; i < 7; i++) text(`Colonne droite : ligne ${i + 1} du texte`, 320, 440 - i * 15);
  return Buffer.from(await pdf.save());
}

// « Profil.pdf » : un CV, avec une colonne latérale sombre à texte clair et une colonne principale.
export async function profil() {
  const { pdf, page, text } = await document();
  page.drawRectangle({ x: 0, y: 0, width: 200, height: 841.89, color: rgb(0.17, 0.23, 0.33) });
  text('Claire Martin', 28, 790, { size: 20, bold: true, color: rgb(1, 1, 1) });
  text('Chargée de projet', 28, 770, { color: rgb(1, 1, 1) });
  text('Contact', 28, 735, { size: 13, bold: true, color: rgb(1, 1, 1) });
  text('claire@exemple.test', 28, 715, { color: rgb(1, 1, 1) });
  text('06 12 34 56 78', 28, 700, { color: rgb(1, 1, 1) });
  text('Expérience', 240, 790, { size: 16, bold: true });
  for (let i = 0; i < 6; i++) text(`Poste ${i + 1} : une mission racontée en une ligne de texte`, 240, 765 - i * 16);
  return Buffer.from(await pdf.save());
}

// « Fond.pdf » : une image qui couvre toute la page, sous le texte (un fond : elle n'est pas reprise, la fenêtre le dit).
export async function fond() {
  const { pdf, page, text } = await document();
  page.drawImage(await pdf.embedPng(png(40, 56, (x, y) => [220, 230 + (x % 20), 255 - y])), { x: 0, y: 0, width: 595.28, height: 841.89 });
  text('Un texte posé sur un fond en image', 72, 700, { size: 16, bold: true });
  text('Le fond n’est pas repris, le texte oui.', 72, 670);
  return Buffer.from(await pdf.save());
}

// « Entete.pdf » : un logo plat (peu de couleurs : il reste un PNG) à gauche d'une adresse, puis un paragraphe sur toute la largeur.
export async function entete() {
  const { pdf, page, text } = await document();
  page.drawImage(await pdf.embedPng(png(40, 40, (x, y) => (x > 8 && x < 32 && y > 8 && y < 32 ? [255, 255, 255] : [30, 90, 160]))), { x: 72, y: 740, width: 60, height: 60 });
  text('Association Les Jardins partagés', 150, 785, { size: 14, bold: true });
  text('12 rue des Lilas, 31000 Toulouse', 150, 768);
  text('Un paragraphe sous l’en-tête, sur toute la largeur de la page, pour finir.', 72, 700);
  return Buffer.from(await pdf.save());
}

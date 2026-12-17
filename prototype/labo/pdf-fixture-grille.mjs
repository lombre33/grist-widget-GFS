// Le PDF d'essai du lot 3 de « Ouvrir comme document » (tableaux sans bordure, tabulations) : fabriqué avec pdf-lib, comme ceux de test/atelier-docconv-grid.test.mjs. Les octets ne changent pas d'un appel à l'autre.
import { PDFDocument, StandardFonts, rgb } from '../test/retext-engine.mjs';

const black = rgb(0, 0, 0);

// « Grille.pdf » : un titre, un tableau récapitulatif sans bordure (3 colonnes, 4 rangées dont l'en-tête en gras), trois lignes de formulaire « Nom : ____ », des montants alignés à droite, puis une
// ligne à tabulations seule et en retrait.
export async function grille() {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);
  const text = (s, x, y, o = {}) => page.drawText(s, { x, y, size: o.size || 11, font: o.bold ? bold : regular, color: black });
  text('Un tableau récapitulatif', 72, 780, { size: 14, bold: true });
  [['Fonction', 'Durée', 'Niveau'], ['Créer', '2 min', 'Facile'], ['Importer', '5 min', 'Moyen'], ['Partager', '3 min', 'Facile']]
    .forEach((row, i) => row.forEach((cell, j) => text(cell, [100, 260, 400][j], 750 - i * 18, { bold: i === 0 })));
  text('Un formulaire à remplir', 72, 650, { size: 14, bold: true });
  [['Nom :', '_______________________'], ['Prénom :', '_______________________'], ['Date de naissance :', '__ / __ / ____']]
    .forEach((row, i) => { text(row[0], 120, 620 - i * 20); text(row[1], 262, 620 - i * 20); });
  text('Les montants', 72, 540, { size: 14, bold: true });
  [['Désignation', 'Montant'], ['Café', '2,50 €'], ['Thé vert', '13,00 €'], ['Chocolat chaud', '112,75 €']].forEach((row, i) => {
    const font = i === 0 ? bold : regular;
    text(row[0], 100, 510 - i * 18, { bold: i === 0 });
    text(row[1], 400 - font.widthOfTextAtSize(row[1], 11), 510 - i * 18, { bold: i === 0 });
  });
  text('Fait à Paris', 132, 400);
  text('le 17 décembre 2026', 400, 400);
  return Buffer.from(await pdf.save());
}

// « Texte.pdf » : du texte courant sur une page : un titre, des paragraphes, deux niveaux de titre, une liste ; les hauteurs sont celles d'un document LibreOffice (corps 11, écart de 14,5).
export const TEXT_LINES = [ // [premier mot, taille, gras, ligne de base (PDF), nombre de lignes, écart, x, début de ligne]
  ['Titre', 22, true, 790, 1, 0, 72], ['Premier', 11, false, 750, 3, 14.5, 72], ['Sous-titre', 14, true, 690, 1, 0, 72], ['Deuxième', 11, false, 665, 2, 14.5, 72],
  ['Intertitre', 12, true, 620, 1, 0, 72], ['Troisième', 11, false, 598, 3, 14.5, 72],
  ['Alpha', 11, false, 540, 1, 0, 90, '• '], ['Bravo', 11, false, 525.5, 1, 0, 90, '• '], ['Charlie', 11, false, 511, 1, 0, 90, '• '],
  ['Dernier', 11, false, 480, 2, 14.5, 72],
];
export async function texte() {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);
  TEXT_LINES.forEach(([word, size, isBold, y, count, pitch, x, lead = '']) => {
    for (let i = 0; i < count; i++) {
      const line = lead + (i === 0 ? `${word} ${size > 11 ? 'du texte' : 'paragraphe : une phrase assez longue pour remplir la ligne de texte'}` : `suite ${i + 1} de ${word}, encore une phrase assez longue pour remplir la ligne`);
      page.drawText(line, { x, y: y - i * pitch, size, font: isBold ? bold : regular, color: black });
    }
  });
  return Buffer.from(await pdf.save());
}

// « Filets.pdf » : l'en-tête d'une lettre soulignée d'un trait sur toute la largeur, un trait entre deux parties, un trait court (un ornement, non repris) ; mêmes colonnes que TEXT_LINES.
export const RULE_LINES = [
  ['Société', 18, true, 790, 1, 0, 72, ''], ['Adresse', 10, false, 772, 1, 0, 72, ''], ['Objet', 11, true, 730, 1, 0, 72, ''], ['Premier', 11, false, 700, 3, 14.5, 72, ''],
  ['Deuxième', 13, true, 615, 1, 0, 72, ''], ['Suite', 11, false, 590, 2, 14.5, 72, ''], ['Fin', 11, false, 520, 1, 0, 72, ''],
];
export const RULE_TRAITS = [[762, 72, 523.28, 1], [640, 72, 523.28, 0.5], [545, 72, 300, 2]]; // [y, x0, x1, épaisseur]
export async function filets() {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);
  const words = { Société: 'Société Exemple', Adresse: 'Adresse : 12 rue des Lilas, 75000 Paris', Objet: 'Objet : un courrier avec des filets entre ses parties', Deuxième: 'Deuxième partie', Fin: 'Fin' };
  RULE_LINES.forEach(([word, size, isBold, y, count, pitch, x]) => {
    for (let i = 0; i < count; i++) {
      page.drawText(words[word] || `${word} paragraphe, ligne ${i + 1} : une phrase assez longue pour remplir la ligne de texte du courrier.`, { x, y: y - i * pitch, size, font: isBold ? bold : regular, color: black });
    }
  });
  RULE_TRAITS.forEach(([y, x0, x1, thickness]) => page.drawLine({ start: { x: x0, y }, end: { x: x1, y }, thickness, color: rgb(0.4, 0.4, 0.4) }));
  return Buffer.from(await pdf.save());
}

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

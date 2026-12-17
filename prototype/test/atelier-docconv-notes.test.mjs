// « Ouvrir un PDF comme document dans Publipostage+ », lot 3c : les notes de bas de page (atelier/docconv-notes.js). Un numéro en exposant dans le texte dont le même numéro ouvre une note
// plus bas dans la page devient un renvoi de note de bas de page (`w:footnoteReference`), le texte de la note part dans `word/footnotes.xml` (Publipostage+ le garde avec son renvoi) et
// sort du corps : il n'y descendait plus que les blancs qui le séparaient du reste. Un exposant sans note (x²) reste dans le texte. Les PDF sont fabriqués ici avec pdf-lib.
// Mesuré dans la vraie Publipostage+ : labo/run-pdf-document-ecarts.mjs sur un guide à note (le dernier paragraphe était 202 points trop bas).
import assert from 'node:assert/strict';
import test from 'node:test';
import { convertPdf, makePdf, plain } from './docconv-engine.mjs';

// Le texte, un exposant juste après (celui de l'exposant sans note : « x² »), la suite : les x se calculent avec la police des essais.
const body = (text, font) => {
  const at = (s, from, size = 11) => from + font.widthOfTextAtSize(s, size);
  text('Texte final avec une note', 72, 700);
  let x = at('Texte final avec une note', 72);
  text('1', x, 704, { size: 7 });
  x = at('1', x, 7);
  text(' et une formule x', x, 700);
  x = at(' et une formule x', x);
  text('2', x, 704, { size: 7 });
  text('.', at('2', x, 7), 700);
  text('Un dernier paragraphe, juste après, pour voir où il tombe dans la page.', 72, 660);
};

test('une note de bas de page : le renvoi est dans le texte, la note dans word/footnotes.xml, et plus rien de la note n’est dans le corps', async () => {
  const bytes = await makePdf([(page, { text, font }) => {
    body(text, font);
    text('1', 72, 134, { size: 7 }); // le numéro, levé à gauche du texte de la note
    text('Une note de bas de page qui explique le point.', 77.2, 130);
  }]);
  const { xml, out } = await convertPdf(bytes);
  assert.ok(!out.failed);
  const doc = await xml('word/document.xml');
  assert.deepEqual([...doc.matchAll(/<w:footnoteReference w:id="(\d+)"\/>/g)].map((m) => m[1]), ['1'], 'un seul renvoi : l’exposant 2 n’a pas de note');
  assert.ok(!/Une note de bas de page/.test(plain(doc)), 'le texte de la note n’est plus dans le corps');
  assert.match(plain(doc), /formule x2/, 'l’exposant sans note reste dans le texte');
  assert.match(plain(await xml('word/footnotes.xml')), /Une note de bas de page qui explique le point\./);
  assert.equal(out.report.kept.notes, 1);
});

test('une note sur deux lignes, et deux notes : chacune va avec son renvoi, la continuation est prise, les notes ne se mélangent pas', async () => {
  const bytes = await makePdf([(page, { text, font }) => {
    const first = 'Un premier renvoi';
    let x = 72 + font.widthOfTextAtSize(first, 11);
    text(first, 72, 700);
    text('1', x, 704, { size: 7 });
    x += font.widthOfTextAtSize('1', 7);
    text(' et un second', x, 700);
    x += font.widthOfTextAtSize(' et un second', 11);
    text('2', x, 704, { size: 7 });
    text('.', x + font.widthOfTextAtSize('2', 7), 700);
    text('1', 72, 154, { size: 7 });
    text('Première note, assez longue pour passer', 77.2, 150);
    text('sur une seconde ligne.', 77.2, 137);
    text('2', 72, 124, { size: 7 });
    text('Seconde note.', 77.2, 120);
  }]);
  const { xml } = await convertPdf(bytes);
  const notes = [...(await xml('word/footnotes.xml')).matchAll(/<w:footnote w:id="(\d+)">([\s\S]*?)<\/w:footnote>/g)].map((m) => [m[1], plain(m[2]).trim()]);
  assert.deepEqual(notes, [['1', 'Première note, assez longue pour passer sur une seconde ligne.'], ['2', 'Seconde note.']]);
});

test('un nombre seul au bas de la page sans renvoi dans le texte n’est pas une note', async () => {
  const bytes = await makePdf([(page, { text }) => {
    text('Un paragraphe de texte courant, sans aucun renvoi.', 72, 700);
    text('3', 72, 200, { size: 7 });
    text('Un texte au bas de la page, qui n’est pas une note.', 77.2, 196);
  }]);
  const { xml, out } = await convertPdf(bytes);
  assert.ok(!/footnoteReference/.test(await xml('word/document.xml')));
  assert.match(plain(await xml('word/document.xml')), /qui n’est pas une note/);
  assert.equal(out.report.kept.notes, 0);
});

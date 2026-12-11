// Le vrai moteur « PDF vers document » (atelier/docconv-*.js) chargé dans Node avec le vrai pdf.js, le vrai pdf-lib et la vraie bibliothèque docx de GFS, comme le moteur de l'atelier les
// charge dans son cadre (atelier/moteur.js), et ce dont les essais s'en servent : fabriquer un PDF d'essai, le convertir, lire le fichier Word obtenu. Partagé par atelier-docconv*.test.mjs.
import { readFileSync } from 'node:fs';
import { PDFDocument, PDFLib, StandardFonts, here, pdfjs, rgb, viewOf } from './retext-engine.mjs';

for (const name of ['read', 'lines', 'flow', 'blocks', 'page', 'write', 'doc', '']) new Function('window', readFileSync(here(`../atelier/docconv${name ? `-${name}` : ''}.js`), 'utf8'))(globalThis.window);
export const DocConv = globalThis.window.GfsDocConv;
const scope = {};
new Function('window', 'self', `${readFileSync(here('../vendor/docx/9.15.1/dist/index.iife.js'), 'utf8')}\n;window.docx = docx;`)(scope, scope);
export const docx = scope.docx;
const JSZip = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(here('../vendor/jszip/3.10.1/dist/jszip.min.js'), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();

export { PDFDocument, PDFLib, StandardFonts, rgb };
export const A4 = [595.28, 841.89];

// La conversion d'un PDF : { out (ce que `convert` rend), zip (le fichier Word ouvert, ou null), xml(name) (une partie du fichier, en texte) }.
export async function convertPdf(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0, isEvalSupported: false, useSystemFonts: false }).promise;
  const lib = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  const out = await DocConv.convert({ PDFLib, pdfjs, doc, lib, view: viewOf, D: docx });
  const zip = out.buffer ? await JSZip.loadAsync(out.buffer) : null;
  return { out, zip, xml: (name) => (zip.file(name) ? zip.file(name).async('string') : Promise.resolve('')) };
}

// Le texte d'une partie du fichier : les paragraphes séparés par une ligne, les tabulations par une espace.
export const plain = (xml) => xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');

// Un PDF d'essai : `pages` est une liste de fonctions (page, { font, bold, text }) qui dessinent chacune une page.
export async function makePdf(pages, size = A4) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  for (const draw of pages) {
    const page = pdf.addPage(size);
    const text = (s, x, y, o = {}) => page.drawText(s, { x, y, size: o.size || 11, font: o.bold ? bold : (o.italic ? italic : font), color: o.color || rgb(0, 0, 0) });
    draw(page, { text, font, bold, pdf });
  }
  return pdf.save();
}

// Un lien sur une page : la boîte (repère du PDF, y vers le haut) renvoie à `url`.
export function addLink(pdf, page, rect, url) {
  const context = pdf.context;
  const action = context.obj({ S: 'URI', URI: PDFLib.PDFString.of(url) });
  const link = context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], A: action });
  page.node.set(PDFLib.PDFName.of('Annots'), context.obj([context.register(link)]));
}

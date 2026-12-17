// Le vrai moteur « PDF vers document » (atelier/docconv-*.js) chargé dans Node avec le vrai pdf.js, le vrai pdf-lib et la vraie bibliothèque docx de GFS, comme le moteur de l'atelier les
// charge dans son cadre (atelier/moteur.js), et ce dont les essais s'en servent : fabriquer un PDF d'essai, le convertir, lire le fichier Word obtenu. Partagé par atelier-docconv*.test.mjs.
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';
import { PDFDocument, PDFLib, StandardFonts, here, pdfjs, rgb, viewOf } from './retext-engine.mjs';

for (const name of ['images', 'read', 'lines', 'flow', 'metrics', 'blocks', 'tables', 'grid', 'rules', 'notes', 'page', 'write', 'emit', 'doc', '']) new Function('window', readFileSync(here(`../atelier/docconv${name ? `-${name}` : ''}.js`), 'utf8'))(globalThis.window);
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
    await draw(page, { text, font, bold, pdf });
  }
  return pdf.save();
}

const crc = (buf) => {
  let value = 0xffffffff;
  for (const byte of buf) { value ^= byte; for (let k = 0; k < 8; k++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1; }
  return (value ^ 0xffffffff) >>> 0;
};

// Un JPEG de 24 × 16 points (708 octets), pour la lecture d'une image en JPEG par pdf.js.
export const JPEG_24X16 = new Uint8Array(Buffer.from([
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh',
  '4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAQABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUF',
  'BAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmq',
  'KjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAEC',
  'AxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqK',
  'mqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxXTfC/T93+ldNpvhfp+7/AEr0vTfC/T93+ldNpvhfp+7/AEr9AxnEnmfMcNcXbe8ea6b4',
  'X6fu/wBKK9w03wv0/d/pRXzVbiT3tz9uy7i79yveP//Z'
].join(''), 'base64'));

// Un PNG RVB de `w` × `h` points : `color(x, y)` rend [r, v, b] (0 à 255).
export function png(w, h, color) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) color(x, y).forEach((v, k) => { raw[y * (w * 3 + 1) + 1 + x * 3 + k] = v; });
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Un lien sur une page : la boîte (repère du PDF, y vers le haut) renvoie à `url`.
export function addLink(pdf, page, rect, url) {
  const context = pdf.context;
  const action = context.obj({ S: 'URI', URI: PDFLib.PDFString.of(url) });
  const link = context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], A: action });
  page.node.set(PDFLib.PDFName.of('Annots'), context.obj([context.register(link)]));
}

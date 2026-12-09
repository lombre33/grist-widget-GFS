// Le vrai moteur de « Modifier le texte » (atelier/retext-*.js) chargé dans Node avec le vrai pdf-lib et le vrai pdf.js, et ce dont les essais s'en servent : lire les lignes et les
// paragraphes d'une page, y appliquer des retouches, comme le moteur de l'atelier le fait (atelier/moteur.js). Partagé par atelier-retext.test.mjs et atelier-retext-para.test.mjs.
import { readFileSync } from 'node:fs';

// pdf.js du dépôt demande de quoi tourner dans Node : ce que le navigateur apporte déjà.
if (!Promise.try) Promise.try = (fn, ...args) => new Promise((resolve) => resolve(fn(...args)));
if (!Uint8Array.prototype.toHex) Uint8Array.prototype.toHex = function () { return Array.from(this, (b) => b.toString(16).padStart(2, '0')).join(''); };
if (!Uint8Array.fromHex) Uint8Array.fromHex = (s) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
if (!Uint8Array.prototype.toBase64) Uint8Array.prototype.toBase64 = function () { return Buffer.from(this).toString('base64'); };
if (!Uint8Array.fromBase64) Uint8Array.fromBase64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
if (!Map.prototype.getOrInsertComputed) {
  Map.prototype.getOrInsertComputed = function (k, f) { if (!this.has(k)) this.set(k, f(k)); return this.get(k); };
  Map.prototype.getOrInsert = function (k, v) { if (!this.has(k)) this.set(k, v); return this.get(k); };
  WeakMap.prototype.getOrInsertComputed = Map.prototype.getOrInsertComputed;
  WeakMap.prototype.getOrInsert = Map.prototype.getOrInsert;
}

export const here = (path) => new URL(path, import.meta.url);
export const PDFLib = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(here('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js'), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();
globalThis.window = { PDFLib };
for (const name of ['parse', 'fonts', 'read', 'diff', 'plan', 'lines', 'para', 'reflow', 'write']) new Function('window', readFileSync(here(`../atelier/retext-${name}.js`), 'utf8'))(globalThis.window);
export const Retext = globalThis.window.GfsRetext;
await import(here('../vendor/pdfjs/1.0.0/pdfjs.js').href);
export const pdfjs = globalThis.GfsPaquets.pdfjs.modules['pdfjs-dist/build/pdf.min.mjs'];
export const { PDFDocument, StandardFonts, degrees, rgb } = PDFLib;

export const fixture = (name) => new Uint8Array(readFileSync(here(`./fixtures/retext/${name}.pdf`)));
export const openDoc = (bytes) => pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0, isEvalSupported: false, useSystemFonts: false }).promise;
export const norm = (text) => text.replace(/\s+/g, ' ').trim();

// La page comme le moteur la voit (atelier/moteur.js `viewOf`).
export function viewOf(page) {
  const box = page.getCropBox ? page.getCropBox() : page.getMediaBox();
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = turn % 180 !== 0;
  return { x: box.x, y: box.y, W: box.width, H: box.height, r: turn, w: sideways ? box.height : box.width, h: sideways ? box.width : box.height };
}

// Les lignes d'une page, comme le moteur les rend à la fenêtre.
export async function linesOf(bytes) {
  const doc = await openDoc(bytes);
  const lib = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  const page = lib.getPage(0);
  const read = Retext.read(PDFLib, page, await Retext.glyphLists(pdfjs, doc, 1));
  const view = viewOf(page);
  return { read, view, lines: read.lines.map((line) => Retext.describe(line, read.recs, view)), paras: Retext.paragraphs(read, view), lib };
}

// Applique des retouches à la première page, comme `makePdf` : { report, bytes }.
export async function retext(bytes, retexts, fonts = {}) {
  const doc = await openDoc(bytes);
  const lib = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  const out = await PDFDocument.create({ updateMetadata: false });
  const page = out.addPage((await out.copyPages(lib, [0]))[0]);
  const report = await Retext.apply({ PDFLib, view: viewOf(page) }, out, page, await Retext.glyphLists(pdfjs, doc, 1), Retext.clean(retexts), fonts);
  return { report, bytes: await out.save({ useObjectStreams: false }), out };
}

export const wish = (line, now, align = 'left') => ({ k: 'retext', key: line.key, was: line.text, now, align });
export const lineStarting = (lines, start) => lines.find((l) => l.text.startsWith(start));
export const texts = (lines) => lines.map((l) => norm(l.text));


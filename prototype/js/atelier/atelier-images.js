// Les images de l'atelier PDF (lot 2b, demande du porteur du 08/12), du code sans écran (essayé sous Node) : quels fichiers sont des images, comment s'appelle
// le PDF qu'elles font, et comment se nomment les images des pages d'un PDF (une seule : « Nom - page 3.png » ; plusieurs : un ZIP « Nom - images.zip » qui les
// range, numérotées pour que l'ordre se garde au tri).

export const IMAGE_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif';
const IMAGE_NAME = /\.(jpe?g|png|webp|gif|bmp|avif|tiff?|heic|heif)$/i;
export const RENDER_DPI = Object.freeze([96, 150, 300]);
export const FORMATS = Object.freeze(['png', 'jpeg']);

// Ce fichier est-il une image (le type que le navigateur donne, ou à défaut l'extension du nom) ?
export const isImageFile = file => Boolean(file) && (String(file.type || '').startsWith('image/') || IMAGE_NAME.test(String(file.name || '')));

const withoutExtension = name => String(name || '').replace(/\.[A-Za-z0-9]{1,5}$/, '').trim();

// Le nom du PDF que font des images : le nom de l'image quand il n'y en a qu'une, sinon `fallback` (« Images »).
export function pdfNameOf(files, fallback) {
  const base = files.length === 1 ? withoutExtension(files[0].name) : '';
  return `${base || fallback}.pdf`;
}

const EXTENSION = Object.freeze({ png: 'png', jpeg: 'jpg' });

// Les noms des images de `pages` (leurs rangs dans le document, à partir de 0) : `base` le nom du document sans « .pdf », `total` le nombre de pages du
// document.
//   Une seule image : « Nom - page 3.png » ; plusieurs : { zip: « Nom - images.zip », names: ["Nom - page 03.png", …] } dans le ZIP.
export function imageNames({ base, ranks, total, format, zipWord = 'images', pageWord = 'page' }) {
  const extension = EXTENSION[format] || 'png';
  const width = String(total).length;
  const names = ranks.map(rank => `${base} - ${pageWord} ${ranks.length > 1 ? String(rank + 1).padStart(width, '0') : rank + 1}.${extension}`);
  return { single: ranks.length === 1, names, zip: `${base} - ${zipWord}.zip` };
}

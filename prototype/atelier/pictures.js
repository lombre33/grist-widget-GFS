// Les images que la personne pose SUR une page (lot 4b de l'atelier PDF, demande du porteur du 09/12 : images et signature) : le moteur les prépare avant que GFS les
// garde. Script classique chargé après images.js (`window.GfsPictures`) ; il a besoin de pdf-lib (`window.PDFLib`, lu à l'appel) et du navigateur (le décodage d'une image
// se fait ici, jamais dans la page de GFS).
//
// Ce qui en sort est toujours un PNG ou un JPEG que pdf-lib sait mettre dans un PDF, droit (le sens EXIF d'une photo de téléphone est appliqué : l'image posée sur la
// page est celle qu'on voit), de 3000 pixels de côté au plus (au-delà, le PDF ne gagnerait rien : un A4 à 300 points par pouce fait 3500 pixels), et une image d'aperçu de
// 1000 pixels de côté au plus, pour la fenêtre (la page de GFS n'a pas le droit de montrer une image par une adresse `blob:`, seulement par `data:`).
//   - un JPEG ou un PNG droit et assez petit reste tel quel (aucune perte) ;
//   - un JPEG tourné ou trop grand est redessiné en JPEG (qualité 0,92) ; un PNG trop grand en PNG ;
//   - les autres formats que le navigateur sait lire (WebP, GIF, BMP, AVIF…) deviennent un PNG (la transparence reste) ;
//   - ce que le navigateur ne lit pas (HEIC…) est refusé.
(function () {
  'use strict';

  var MAX_SIDE = 3000;
  var MAX_PREVIEW = 1000;
  var MAX_INPUT = 40 * 1024 * 1024;

  // pdf-lib sait-il le mettre dans un PDF ? (un PNG ou un JPEG d'une sorte rare qu'il refuse est alors redessiné)
  async function embeds(kind, bytes) {
    try {
      var scratch = await window.PDFLib.PDFDocument.create({ updateMetadata: false });
      if (kind === 'png') await scratch.embedPng(bytes); else await scratch.embedJpg(bytes);
      return true;
    } catch (error) {
      return false;
    }
  }

  // L'image prête : { bytes, mime, w, h, preview, previewMime } (`bytes` et `preview` : des Uint8Array). Refuse (une erreur) quand l'image ne se lit pas.
  async function prepare(input) {
    var G = window.GfsImages;
    if (!(input instanceof Uint8Array) || input.length === 0 || input.length > MAX_INPUT) throw new Error('size');
    var bitmap = await createImageBitmap(new Blob([input]), { imageOrientation: 'from-image' });
    try {
      var kind = G.sniff(input);
      var turned = kind === 'jpg' && G.exifOrientation(input) !== 1;
      var side = Math.max(bitmap.width, bitmap.height);
      var jpeg = kind === 'jpg';
      var type = jpeg ? 'image/jpeg' : 'image/png';
      var options = jpeg ? { type: type, quality: 0.92, ground: '#ffffff' } : { type: type };
      var kept = kind && !turned && side <= MAX_SIDE && await embeds(kind, input);
      var final = kept ? { bytes: input, w: bitmap.width, h: bitmap.height } : await G.encode(bitmap, Object.assign({ maxSide: MAX_SIDE }, options));
      var small = Math.max(final.w, final.h) <= MAX_PREVIEW ? final : await G.encode(bitmap, Object.assign({ maxSide: MAX_PREVIEW }, options, jpeg ? { quality: 0.85 } : {}));
      return { bytes: final.bytes, mime: type, w: final.w, h: final.h, preview: small.bytes, previewMime: type };
    } finally {
      bitmap.close();
    }
  }

  window.GfsPictures = Object.freeze({ prepare: prepare, MAX_SIDE: MAX_SIDE });
}());

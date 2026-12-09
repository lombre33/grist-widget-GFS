// Les images que le moteur de l'atelier PDF met en PDF (atelier/moteur.js, message `images` ; lot 2b, demande du porteur du 08/12) : une page par image, dans l'ordre. Script classique
// chargé avant moteur.js ; il n'a besoin que de pdf-lib (`window.PDFLib`, lu à l'appel). Une page est un A4 dans le sens de l'image, l'image y est posée au centre, réduite pour tenir
// (jamais agrandie : une petite image reste petite et nette). JPEG et PNG passent tels quels dans le PDF ; les autres formats que le navigateur sait lire (WebP, GIF, BMP, AVIF…)
// passent par un canevas et deviennent un PNG ; ce que le navigateur ne lit pas (HEIC…) est refusé, avec le rang de l'image. La photo d'un téléphone porte son sens dans
// l'étiquette EXIF : le sens 3, 6 ou 8 devient la rotation de la page (sans toucher aux pixels), jamais une photo couchée.
(function () {
  'use strict';

  var A4 = [595.28, 841.89];
  var MARGIN = 20;
  var MAX_SIDE = 12000; // un côté au-delà (en pixels) est réduit avant de passer par le canevas

  function sniff(bytes) {
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
    if (bytes.length > 7 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
    return '';
  }

  // Le sens d'un JPEG d'après son étiquette EXIF (APP1) : de 1 (droit, ou sans étiquette) à 8.
  function exifOrientation(bytes) {
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var at = 2;
    while (at + 4 < bytes.length && bytes[at] === 0xff) {
      var marker = bytes[at + 1];
      var size = view.getUint16(at + 2);
      if (marker === 0xe1 && at + 10 < bytes.length && String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]) === 'Exif') return turnIn(view, at + 10, at + 2 + size);
      if (marker === 0xda || size < 2) return 1;
      at += 2 + size;
    }
    return 1;
  }

  // La rotation à donner à la page d'une photo, 0 / 90 / 180 / 270. Les sens en miroir (rares) ne sont pas redressés.
  function exifTurn(bytes) {
    return { 3: 180, 6: 90, 8: 270 }[exifOrientation(bytes)] || 0;
  }

  function turnIn(view, tiff, end) {
    if (tiff + 8 > view.byteLength) return 1;
    var little = view.getUint16(tiff) === 0x4949;
    var count = tiff + view.getUint32(tiff + 4, little);
    if (count + 2 > view.byteLength) return 1;
    var entries = view.getUint16(count, little);
    for (var i = 0; i < entries; i++) {
      var entry = count + 2 + i * 12;
      if (entry + 12 > view.byteLength || entry + 12 > end) break;
      if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little) || 1;
    }
    return 1;
  }

  // Une image décodée (ImageBitmap) redessinée sur un canevas : { bytes, w, h }. `options` : { maxSide (le plus grand côté, en pixels), type ('image/png' par défaut, ou
  // 'image/jpeg'), quality, ground (une couleur de fond : un JPEG n'a pas de transparence) }. Sert aux images que pdf-lib ne lit pas, et aux images posées sur une page
  // (atelier/pictures.js).
  async function encode(bitmap, options) {
    var opts = options || {};
    var scale = Math.min(1, (opts.maxSide || MAX_SIDE) / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    var context = canvas.getContext('2d');
    if (opts.ground) { context.fillStyle = opts.ground; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, opts.type || 'image/png', opts.quality); });
    if (!blob) throw new Error('png');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height };
  }

  // Une image que pdf-lib ne lit pas, décodée par le navigateur et rendue en PNG.
  async function viaCanvas(bytes) {
    var bitmap = await createImageBitmap(new Blob([bytes]));
    try { return (await encode(bitmap)).bytes; } finally { bitmap.close(); }
  }

  async function embed(out, bytes) {
    var kind = sniff(bytes);
    if (kind === 'jpg') return { image: await out.embedJpg(bytes), turn: exifTurn(bytes) };
    if (kind === 'png') return { image: await out.embedPng(bytes), turn: 0 };
    return { image: await out.embedPng(await viaCanvas(bytes)), turn: 0 };
  }

  // La page de l'image : un A4 dans le sens de l'image brute, l'image au centre ; le sens EXIF est la rotation de la page.
  function addImagePage(out, picture) {
    var image = picture.image;
    var landscape = image.width > image.height;
    var size = landscape ? [A4[1], A4[0]] : A4;
    var scale = Math.min(1, (size[0] - 2 * MARGIN) / image.width, (size[1] - 2 * MARGIN) / image.height);
    var width = image.width * scale;
    var height = image.height * scale;
    var page = out.addPage(size);
    page.drawImage(picture.image, { x: (size[0] - width) / 2, y: (size[1] - height) / 2, width: width, height: height });
    if (picture.turn) page.setRotation(window.PDFLib.degrees(picture.turn));
  }

  // Le PDF des images (un tableau de Uint8Array) : un Uint8Array. Une image qui ne passe pas fait échouer l'appel avec son rang (`error.index`).
  async function make(list) {
    var out = await window.PDFLib.PDFDocument.create({ updateMetadata: false });
    for (var i = 0; i < list.length; i++) {
      try { addImagePage(out, await embed(out, list[i])); } catch (error) { error.index = i; throw error; }
    }
    out.setCreationDate(new Date());
    out.setModificationDate(new Date());
    return out.save();
  }

  window.GfsImages = { make: make, sniff: sniff, exifTurn: exifTurn, exifOrientation: exifOrientation, encode: encode };
}());

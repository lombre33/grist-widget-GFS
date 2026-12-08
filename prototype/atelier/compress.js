// La compression que le moteur de l'atelier PDF applique au PDF qu'il fabrique (atelier/moteur.js, message `build` avec `compress`, et message `measure` ; lot 3, demande du
// porteur du 08/12). Script classique chargé avant moteur.js ; il n'a besoin que de pdf-lib (`window.PDFLib`, lu à l'appel) et du navigateur (canevas, `CompressionStream`),
// sans aucune bibliothèque de plus. Le texte et les tracés ne changent jamais : seules les images, qui font presque tout le poids d'un scan ou d'une présentation, sont refaites.
//
// Trois niveaux, du plus doux au plus fort : « light » (200 ppp, JPEG à 85 %), « medium » (150 ppp, 75 %) et « strong » (100 ppp, 55 %). Pour chaque image du PDF fabriqué :
//   - une image est ramenée au nombre de points par pouce du niveau, d'après la plus grande page du document (une image n'est jamais agrandie : si elle est plus petite que
//     ce que la page demande, elle garde ses pixels) ; un JPEG est refait à la qualité du niveau, une image « brute » (Flate) devient un JPEG, sauf au niveau doux où elle
//     ne change que si elle dépasse les points par pouce (une image sans perte reste sans perte tant qu'elle ne pèse pas trop de pixels) ;
//   - l'image refaite ne remplace l'originale que si elle pèse nettement moins (un JPEG : 10 % de moins au moins ; une image brute : 20 %) : un PDF déjà léger ne change pas ;
//   - restent telles quelles : les masques, les images à masque ou à tableau `Decode`, les images qui ne sont ni en rouge-vert-bleu ni en gris à 8 bits, les images
//     de formats que le navigateur ne lit pas (JBIG2, CCITT, JPEG 2000), et les masques de transparence des autres images (leur teinte de gris compte pour la transparence).
// Les flux sans filtre (contenu des pages, polices non compressées) sont compressés sans perte (Flate) quand le niveau n'est pas « none ».
// Le tout se fait sur le PDF de pdf-lib en mémoire, avant `save` : le PDF source ne change pas.
(function () {
  'use strict';

  var LEVELS = Object.freeze({
    light: Object.freeze({ dpi: 200, quality: 0.85, rawAlways: false }),
    medium: Object.freeze({ dpi: 150, quality: 0.75, rawAlways: true }),
    strong: Object.freeze({ dpi: 100, quality: 0.55, rawAlways: true }),
  });
  var KEEP_JPEG = 0.9; // un JPEG refait doit peser 90 % de l'original au plus
  var KEEP_RAW = 0.8; // une image brute refaite en JPEG doit peser 80 % de l'original au plus
  var MIN_STREAM = 1024; // un flux plus petit n'est pas compressé (le gain ne vaut pas la peine)
  var KEEP_STREAM = 0.9;
  var MAX_PIXELS = 120e6; // au-delà, le navigateur ne décode pas l'image sans y laisser sa mémoire : elle reste telle quelle
  var MAX_RAW_PIXELS = 36e6; // une image brute est dépliée en mémoire, à quatre octets par pixel
  var DEFAULT_SIDE = 842; // la grande côté d'une page A4, en points, quand le document n'en dit pas

  var lib = function () { return window.PDFLib; };
  var named = function (value) { return lib().PDFName.of(value); };

  function nameAt(dict, key) {
    var value = dict.lookup(named(key));
    return value instanceof lib().PDFName ? value.decodeText() : '';
  }

  function numberAt(dict, key) {
    var value = dict.lookup(named(key));
    return value instanceof lib().PDFNumber ? value.asNumber() : null;
  }

  // ---------- ce qu'une image est ----------

  // Le filtre unique d'un flux et ses paramètres : { name ('' sans filtre, '*' quand plusieurs se suivent), parms (le dictionnaire, ou null) }.
  function filterOf(dict) {
    var PDFArray = lib().PDFArray;
    var filter = dict.lookup(named('Filter'));
    var parms = dict.lookup(named('DecodeParms'));
    if (!filter) return { name: '', parms: null };
    if (filter instanceof PDFArray) {
      if (filter.size() !== 1) return { name: '*', parms: null };
      filter = filter.lookup(0);
      parms = parms instanceof PDFArray ? parms.lookup(0) : parms;
    }
    return { name: filter instanceof lib().PDFName ? filter.decodeText() : '*', parms: parms instanceof lib().PDFDict ? parms : null };
  }

  // L'espace de couleurs d'une image : 'rgb' (DeviceRGB, ou ICCBased à trois composantes : l'espace d'origine est gardé), 'gray' (DeviceGray), ou '' (les autres : Indexed, CMYK,
  // Lab, gris ICC… ne sont pas touchés).
  function colorOf(dict) {
    var space = dict.lookup(named('ColorSpace'));
    if (space instanceof lib().PDFName) return { DeviceRGB: 'rgb', DeviceGray: 'gray' }[space.decodeText()] || '';
    if (space instanceof lib().PDFArray && space.size() === 2) {
      var kind = space.lookup(0);
      var profile = space.lookup(1);
      var comps = profile && profile.dict ? numberAt(profile.dict, 'N') : null;
      if (kind instanceof lib().PDFName && kind.decodeText() === 'ICCBased' && comps === 3) return 'rgb';
    }
    return '';
  }

  // Ce qu'on sait d'une image, ou null quand elle reste telle quelle : { w, h, color, filter ('DCTDecode' | 'FlateDecode' | ''), predictor, columns }.
  function describe(stream) {
    var dict = stream.dict;
    var filter = filterOf(dict);
    var color = colorOf(dict);
    var w = numberAt(dict, 'Width');
    var h = numberAt(dict, 'Height');
    var mask = dict.lookup(named('ImageMask'));
    if (mask === lib().PDFBool.True || dict.has(named('Mask')) || dict.has(named('Decode')) || dict.has(named('SMaskInData'))) return null;
    if (!color || !(w > 0) || !(h > 0) || numberAt(dict, 'BitsPerComponent') !== 8) return null;
    if (['DCTDecode', 'FlateDecode', ''].indexOf(filter.name) < 0) return null;
    var pixels = w * h;
    if (pixels > MAX_PIXELS || (filter.name !== 'DCTDecode' && pixels > MAX_RAW_PIXELS)) return null;
    var parms = filter.parms;
    var predictor = parms ? numberAt(parms, 'Predictor') || 1 : 1;
    if (predictor !== 1 && predictor < 10) return null; // le prédicteur TIFF (2) n'est pas pris en charge
    var colors = parms ? numberAt(parms, 'Colors') : null;
    var depth = parms ? numberAt(parms, 'BitsPerComponent') : null;
    if ((colors !== null && colors !== (color === 'rgb' ? 3 : 1)) || (depth !== null && depth !== 8)) return null;
    return { w: w, h: h, color: color, filter: filter.name, predictor: predictor, columns: parms ? numberAt(parms, 'Columns') || w : w };
  }

  // Les points par pouce d'un niveau, en pixels pour la plus grande page (`side`, en points).
  var capOf = function (dpi, side) { return Math.max(1, Math.round(dpi * side / 72)); };

  // Les dimensions d'une image refaite : jamais plus grandes que celles d'origine.
  function targetOf(w, h, cap) {
    var scale = Math.min(1, cap / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scaled: scale < 1 };
  }

  // ---------- les prédicteurs PNG des images brutes ----------

  function paeth(a, b, c) {
    var p = a + b - c;
    var pa = Math.abs(p - a);
    var pb = Math.abs(p - b);
    var pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
  }

  // Les lignes d'une image à prédicteur PNG (type de ligne en tête) défaites : un Uint8Array de `colors × columns` octets par ligne, ou null quand un type de ligne est inconnu.
  function unpredict(data, colors, columns) {
    var rowLength = columns * colors;
    var rows = Math.floor(data.length / (rowLength + 1));
    var out = new Uint8Array(rows * rowLength);
    for (var r = 0; r < rows; r++) {
      var type = data[r * (rowLength + 1)];
      var from = r * (rowLength + 1) + 1;
      var to = r * rowLength;
      var up = to - rowLength;
      if (type > 4) return null;
      for (var i = 0; i < rowLength; i++) {
        var left = i >= colors ? out[to + i - colors] : 0;
        var above = r > 0 ? out[up + i] : 0;
        var corner = r > 0 && i >= colors ? out[up + i - colors] : 0;
        var base = [0, left, above, (left + above) >> 1, paeth(left, above, corner)][type];
        out[to + i] = (data[from + i] + base) & 255;
      }
    }
    return out;
  }

  // ---------- le navigateur : défaire une image et la refaire en JPEG ----------

  async function inflate(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function deflate(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function jpegOf(canvas, quality) {
    var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', quality); });
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  }

  function canvasOf(w, h) {
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  // Un JPEG refait par le navigateur à la taille voulue (il le décode déjà à cette taille : une grande image ne passe pas en pleine taille par la mémoire).
  async function fromJpeg(bytes, target, quality) {
    var options = { imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    if (target.scaled) { options.resizeWidth = target.w; options.resizeHeight = target.h; options.resizeQuality = 'high'; }
    var bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }), options);
    var canvas = canvasOf(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    return jpegOf(canvas, quality);
  }

  // Une image brute (octets de pixels, avec ou sans prédicteur) refaite en JPEG.
  async function fromRaw(bytes, info, target, quality) {
    var colors = info.color === 'rgb' ? 3 : 1;
    var raw = info.filter === 'FlateDecode' ? await inflate(bytes) : bytes;
    if (info.predictor >= 10) raw = unpredict(raw, colors, info.columns);
    if (!raw || raw.length < info.w * info.h * colors) return null;
    var rgba = new Uint8ClampedArray(info.w * info.h * 4);
    for (var i = 0, n = info.w * info.h; i < n; i++) {
      rgba[i * 4] = raw[i * colors];
      rgba[i * 4 + 1] = raw[i * colors + (colors === 3 ? 1 : 0)];
      rgba[i * 4 + 2] = raw[i * colors + (colors === 3 ? 2 : 0)];
      rgba[i * 4 + 3] = 255;
    }
    var full = canvasOf(info.w, info.h);
    full.getContext('2d').putImageData(new ImageData(rgba, info.w, info.h), 0, 0);
    if (!target.scaled) return jpegOf(full, quality);
    var small = canvasOf(target.w, target.h);
    var context = small.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(full, 0, 0, target.w, target.h);
    return jpegOf(small, quality);
  }

  // Le codec du navigateur : `reduce({ info, bytes }, { w, h, scaled, quality })` rend les octets du JPEG refait, ou null quand l'image ne se laisse pas lire. Les essais le
  // remplacent par un faux (`hooks.codec`) : ce que le navigateur sait faire se mesure dans un vrai navigateur.
  var browserCodec = {
    reduce: async function (job, target) {
      try {
        return job.info.filter === 'DCTDecode' ? await fromJpeg(job.bytes, target, target.quality) : await fromRaw(job.bytes, job.info, target, target.quality);
      } catch (error) {
        return null;
      }
    },
  };

  // ---------- le PDF ----------

  // Les images qui servent de masque de transparence à une autre : leur teinte de gris est un taux de transparence, la refaire en couleur la casserait.
  function maskRefs(entries) {
    var tags = {};
    entries.forEach(function (entry) {
      var object = entry[1];
      if (!(object instanceof lib().PDFRawStream) || nameAt(object.dict, 'Subtype') !== 'Image') return;
      ['SMask', 'Mask'].forEach(function (key) {
        var ref = object.dict.get(named(key));
        if (ref instanceof lib().PDFRef) tags[ref.tag] = true;
      });
    });
    return tags;
  }

  function longestSide(out) {
    var side = 0;
    out.getPages().forEach(function (page) {
      var size = page.getSize();
      side = Math.max(side, size.width, size.height);
    });
    return side > 0 ? side : DEFAULT_SIDE;
  }

  // Le dictionnaire de l'image refaite : celui d'origine (rien de ce qu'il dit sur la transparence ou l'usage ne change), sans ce que le nouveau flux remplace.
  function dictOf(out, old, info, target) {
    var PDFNumber = lib().PDFNumber;
    var dict = out.context.obj({});
    old.entries().forEach(function (entry) {
      if (['Filter', 'DecodeParms', 'DP', 'Length', 'Width', 'Height', 'BitsPerComponent'].indexOf(entry[0].decodeText()) < 0) dict.set(entry[0], entry[1]);
    });
    dict.set(named('Width'), PDFNumber.of(target.w));
    dict.set(named('Height'), PDFNumber.of(target.h));
    dict.set(named('BitsPerComponent'), PDFNumber.of(8));
    dict.set(named('Filter'), named('DCTDecode'));
    if (info.color === 'gray') dict.set(named('ColorSpace'), named('DeviceRGB')); // le JPEG du navigateur est toujours en trois couleurs
    return dict;
  }

  // Une image refaite à la place de l'originale ; vrai quand elle a été remplacée.
  async function reduceImage(out, ref, stream, settings, cap, codec) {
    var info = describe(stream);
    if (!info) return false;
    var target = targetOf(info.w, info.h, cap);
    if (info.filter !== 'DCTDecode' && !target.scaled && !settings.rawAlways) return false;
    var original = stream.getContents();
    var made = await codec.reduce({ info: info, bytes: original }, { w: target.w, h: target.h, scaled: target.scaled, quality: settings.quality });
    if (!made || made.length >= original.length * (info.filter === 'DCTDecode' ? KEEP_JPEG : KEEP_RAW)) return false;
    out.context.assign(ref, lib().PDFRawStream.of(dictOf(out, stream.dict, info, target), made));
    return true;
  }

  // Un flux sans filtre (contenu de page, police…) compressé sans perte ; vrai quand il l'a été. Les métadonnées gardent leur texte clair.
  async function deflateStream(out, ref, stream) {
    var dict = stream.dict;
    var type = nameAt(dict, 'Type');
    if (dict.has(named('Filter')) || typeof CompressionStream !== 'function' || ['Metadata', 'XRef', 'ObjStm'].indexOf(type) >= 0) return false;
    var raw = stream.getContents();
    if (raw.length < MIN_STREAM) return false;
    var packed = await deflate(raw);
    if (packed.length >= raw.length * KEEP_STREAM) return false;
    var copy = out.context.obj({});
    dict.entries().forEach(function (entry) { if (['Length', 'DecodeParms', 'DP'].indexOf(entry[0].decodeText()) < 0) copy.set(entry[0], entry[1]); });
    copy.set(named('Filter'), named('FlateDecode'));
    out.context.assign(ref, lib().PDFRawStream.of(copy, packed));
    return true;
  }

  function cancelled() {
    var error = new Error('cancelled');
    error.name = 'Cancelled';
    return error;
  }

  // Le niveau `level` appliqué au PDF `out` (un PDFDocument de pdf-lib, pas encore enregistré). `hooks` : { cancelled() (vrai quand la demande est annulée), codec (les essais) }.
  // Rend { images (celles que le PDF porte), reduced (refaites), streams (flux compressés sans perte) } ; un niveau inconnu ne change rien.
  async function squeeze(out, level, hooks) {
    var settings = LEVELS[level];
    var stats = { images: 0, reduced: 0, streams: 0 };
    if (!settings) return stats;
    var options = hooks || {};
    var codec = options.codec || browserCodec;
    var cap = capOf(settings.dpi, longestSide(out));
    var entries = out.context.enumerateIndirectObjects();
    var masks = maskRefs(entries);
    for (var i = 0; i < entries.length; i++) {
      if (options.cancelled && options.cancelled()) throw cancelled();
      var ref = entries[i][0];
      var object = entries[i][1];
      if (!(object instanceof lib().PDFRawStream)) continue;
      if (nameAt(object.dict, 'Subtype') === 'Image') {
        stats.images += 1;
        if (!masks[ref.tag] && await reduceImage(out, ref, object, settings, cap, codec)) stats.reduced += 1;
      } else if (await deflateStream(out, ref, object)) stats.streams += 1;
    }
    return stats;
  }

  window.GfsCompress = { LEVELS: LEVELS, squeeze: squeeze, describe: describe, targetOf: targetOf, capOf: capOf, unpredict: unpredict };
}());

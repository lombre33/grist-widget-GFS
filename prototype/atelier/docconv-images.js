// Les images d'une page pour le document (« Ouvrir un PDF comme document dans Publipostage+ », lot 2) : les octets de chaque image que la page peint (`docconv-read.js` en donne la place),
// ramenés à la taille où elles s'affichent (144 points par pouce au plus : une photo de 12 millions de points n'alourdit pas le document), puis écrits en PNG, ou en JPEG pour une photo quand
// le navigateur sait le faire. Script classique (`window.GfsDocConv`), sans bibliothèque : le PNG s'écrit ici, la compression vient de `CompressionStream` (ou, à défaut, de blocs non compressés).
//
// Une image qui couvre presque toute la page sous du texte (fond, texte reconnu d'un scan) n'est pas reprise ; une page garde au plus MAX_PICS images ; tout le document au plus BUDGET octets.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var PER_POINT = 2; // pixels gardés par point de la page (144 points par pouce)
  var MAX_SIDE = 2400;
  var MAX_PICS = 30;
  var BUDGET = 8e6; // octets d'images pour tout le document
  var BACKGROUND = 0.85; // la part de la page qui fait d'une image un fond
  var WAIT = 4000; // millisecondes d'attente d'une image que pdf.js décode
  var COLOURS = 256; // une image opaque qui compte plus de couleurs que cela est une photo
  var JPEG_QUALITY = 0.85;

  // ---------- les octets d'une image ----------

  // L'objet image de pdf.js : { width, height, kind, data } ou { bitmap, width, height } (navigateur) ; null s'il ne vient pas.
  function objectOf(page, id) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { resolve(null); }, WAIT);
      try { page.objs.get(id, function (o) { clearTimeout(timer); resolve(o || null); }); } catch (error) { clearTimeout(timer); resolve(null); }
    });
  }

  // Les points RVBA de la taille voulue, par moyenne des points d'origine qui tombent dans chaque point d'arrivée. `kind` (pdf.js) : 1 niveaux de gris sur un bit, 2 RVB, 3 RVBA.
  function shrink(obj, tw, th) {
    var w = obj.width;
    var h = obj.height;
    var kind = obj.kind;
    var src = obj.data;
    var stride = kind === 1 ? (w + 7) >> 3 : w * (kind === 3 ? 4 : 3);
    var out = new Uint8ClampedArray(tw * th * 4);
    var opaque = true;
    for (var ty = 0; ty < th; ty++) {
      var y0 = Math.floor(ty * h / th);
      var y1 = Math.max(y0 + 1, Math.floor((ty + 1) * h / th));
      for (var tx = 0; tx < tw; tx++) {
        var x0 = Math.floor(tx * w / tw);
        var x1 = Math.max(x0 + 1, Math.floor((tx + 1) * w / tw));
        var acc = [0, 0, 0, 0];
        for (var y = y0; y < y1; y++) {
          for (var x = x0; x < x1; x++) {
            var q = kind === 1 ? ((src[y * stride + (x >> 3)] >> (7 - (x & 7))) & 1) * 255 : 0;
            var i = y * stride + x * (kind === 3 ? 4 : 3);
            acc[0] += kind === 1 ? q : src[i];
            acc[1] += kind === 1 ? q : src[i + 1];
            acc[2] += kind === 1 ? q : src[i + 2];
            acc[3] += kind === 3 ? src[i + 3] : 255;
          }
        }
        var n = (y1 - y0) * (x1 - x0);
        var o = (ty * tw + tx) * 4;
        out[o] = acc[0] / n;
        out[o + 1] = acc[1] / n;
        out[o + 2] = acc[2] / n;
        out[o + 3] = acc[3] / n;
        if (out[o + 3] < 250) opaque = false;
      }
    }
    return { px: out, opaque: opaque };
  }

  // L'image du navigateur (ImageBitmap) dessinée à la taille voulue dans un canevas : { px, opaque }, ou null.
  function fromBitmap(obj, tw, th) {
    var canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(tw, th) : null;
    var ctx = canvas && canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(obj.bitmap, 0, 0, tw, th);
    var px = ctx.getImageData(0, 0, tw, th).data;
    var opaque = true;
    for (var i = 3; i < px.length; i += 4) { if (px[i] < 250) { opaque = false; break; } }
    return { px: px, opaque: opaque };
  }

  // ---------- écrire le fichier de l'image ----------

  var CRC = (function () {
    var table = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table.push(c >>> 0);
    }
    return table;
  }());

  function crc32(bytes) {
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) crc = CRC[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  // Des blocs non compressés dans l'enveloppe zlib : pour un navigateur sans `CompressionStream`.
  function stored(raw) {
    var blocks = Math.max(1, Math.ceil(raw.length / 65535));
    var out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
    var at = 0;
    out[at++] = 0x78;
    out[at++] = 0x01;
    for (var b = 0; b < blocks; b++) {
      var from = b * 65535;
      var len = Math.min(65535, raw.length - from);
      out[at++] = b === blocks - 1 ? 1 : 0;
      out[at++] = len & 255;
      out[at++] = len >> 8;
      out[at++] = ~len & 255;
      out[at++] = (~len >> 8) & 255;
      out.set(raw.subarray(from, from + len), at);
      at += len;
    }
    var a = 1;
    var s = 0;
    for (var i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; s = (s + a) % 65521; }
    out[at++] = s >> 8;
    out[at++] = s & 255;
    out[at++] = a >> 8;
    out[at++] = a & 255;
    return out;
  }

  async function deflate(raw) {
    if (typeof CompressionStream === 'function' && typeof Response === 'function') {
      try { return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); } catch (error) { /* repli : blocs non compressés */ }
    }
    return stored(raw);
  }

  function chunk(type, data) {
    var out = new Uint8Array(12 + data.length);
    var view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    for (var i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  }

  // Le PNG des points RVBA (RVB quand l'image est opaque).
  async function pngOf(px, w, h, opaque) {
    var bpp = opaque ? 3 : 4;
    var raw = new Uint8Array((w * bpp + 1) * h);
    for (var y = 0; y < h; y++) {
      var row = y * (w * bpp + 1) + 1;
      for (var x = 0; x < w; x++) {
        for (var c = 0; c < bpp; c++) raw[row + x * bpp + c] = px[(y * w + x) * 4 + c];
      }
    }
    var head = new Uint8Array(13);
    var view = new DataView(head.buffer);
    view.setUint32(0, w);
    view.setUint32(4, h);
    head[8] = 8;
    head[9] = opaque ? 2 : 6;
    var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
    var out = new Uint8Array(parts.reduce(function (n, p) { return n + p.length; }, 0));
    var at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  // Plus de COLOURS couleurs parmi des points pris de loin en loin : une photo.
  function isPhoto(px, w, h) {
    var seen = {};
    var count = 0;
    var step = Math.max(1, Math.floor(w * h / 4000));
    for (var i = 0; i < w * h; i += step) {
      var key = (px[i * 4] >> 2) * 65536 + (px[i * 4 + 1] >> 2) * 256 + (px[i * 4 + 2] >> 2);
      if (!seen[key]) { seen[key] = true; count += 1; if (count > COLOURS) return true; }
    }
    return false;
  }

  // Un JPEG par le canevas du navigateur ; null quand il ne sait pas.
  async function jpegOf(px, w, h) {
    try {
      if (typeof OffscreenCanvas !== 'function' || typeof ImageData !== 'function') return null;
      var canvas = new OffscreenCanvas(w, h);
      var ctx = canvas.getContext('2d');
      ctx.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
      var blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
      return new Uint8Array(await blob.arrayBuffer());
    } catch (error) { return null; }
  }

  // Le fichier de l'image : { type: 'png' | 'jpg', data (Uint8Array), w, h (points d'image) } ; null quand l'image ne se lit pas.
  async function fileOf(obj, pic) {
    var tw = Math.max(1, Math.min(obj.width, MAX_SIDE, Math.round((pic.x1 - pic.x0) * PER_POINT)));
    var th = Math.max(1, Math.min(obj.height, MAX_SIDE, Math.round((pic.y1 - pic.y0) * PER_POINT)));
    var got = obj.bitmap ? fromBitmap(obj, tw, th) : ((obj.kind >= 1 && obj.kind <= 3 && obj.data) ? shrink(obj, tw, th) : null);
    if (!got) return null;
    if (got.opaque && isPhoto(got.px, tw, th)) {
      var jpeg = await jpegOf(got.px, tw, th);
      if (jpeg) return { type: 'jpg', data: jpeg, w: tw, h: th };
    }
    return { type: 'png', data: await pngOf(got.px, tw, th, got.opaque), w: tw, h: th };
  }

  // ---------- les images d'une page ----------

  // Les images de la page `out` (de `readPage`) avec leurs fichiers : `out.pics` ne garde que celles qu'on reprend, `out.picsLost` compte les autres.
  async function readPictures(env, page, out) {
    var budget = env.pictureBudget || (env.pictureBudget = { left: BUDGET });
    var area = out.w * out.h;
    var files = {};
    var kept = [];
    for (var i = 0; i < out.pics.length; i++) {
      var pic = out.pics[i];
      var background = out.lines.length > 0 && (pic.x1 - pic.x0) * (pic.y1 - pic.y0) >= BACKGROUND * area;
      if (background || kept.length >= MAX_PICS) continue;
      var key = pic.inline ? 'inline' + i : pic.id;
      if (!(key in files)) {
        var obj = pic.inline || await objectOf(page, pic.id);
        files[key] = obj ? await fileOf(obj, pic).catch(function () { return null; }) : null;
      }
      var file = files[key];
      if (!file || file.data.length > budget.left) continue;
      budget.left -= file.data.length;
      kept.push(Object.assign({}, pic, { file: file }));
    }
    out.picsLost = out.pics.length - kept.length + out.masks;
    out.pics = kept;
  }

  NS.readPictures = readPictures;
}());

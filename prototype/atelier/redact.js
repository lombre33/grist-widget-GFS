// Le caviardage vrai de l'atelier PDF (lot 4b-2, demande du porteur : « caviarder par rastérisation »). Un rectangle noir posé sur un PDF ne cache rien : le texte, les
// images et les dessins dessous restent dans le fichier, et un copier-coller les retrouve. Pour qu'ils ne soient VRAIMENT plus là, la page qui porte une zone caviardée est
// refaite en image : la page est fabriquée comme d'habitude (avec ses ajouts et ses retouches de texte, sans les zones), pdf.js la dessine à 200 points par pouce, le noir est
// peint dessus, et la page du PDF final n'est plus que cette image (JPEG). Ni la page d'origine, ni son texte, ni ses annotations, ni ses champs de formulaire ne passent dans
// le PDF fabriqué (moteur.js ne copie pas la page d'origine : une page copiée puis laissée de côté resterait dans le fichier). Les autres pages ne changent pas.
//
// Script classique chargé avant moteur.js (`window.GfsRedact`) ; il n'a besoin que de pdf-lib et de pdf.js, que `moteur.js` lui passe dans `ctx` :
//   ctx = { pdfjs, makeOne(page) -> Promise<Uint8Array> (le PDF d'une page seule), maxSide (pixels de côté au plus), cache? ({} : une page déjà refaite n'est pas refaite) }
(function () {
  'use strict';

  var DPI = 200; // net pour du texte courant, sans peser dix fois la page
  var QUALITY = 0.88;
  var CACHE_LIMIT = 100 * 1024 * 1024; // ce que le cache de `measure` garde, en octets

  // Ce qui change l'image d'une page : sa source, ses ajouts, ses retouches, ses zones.
  function keyOf(plain, boxes) {
    return JSON.stringify([plain.blank ? [plain.w, plain.h] : [plain.src, plain.page], plain.edits, plain.retexts, boxes]);
  }

  // La page `plain` (sans zones) en JPEG, le noir peint à la place des zones `boxes` : { bytes, ptW, ptH } (la taille de la page en points). Les zones sont dans le repère de la
  // page telle qu'elle s'affiche (points, origine en haut à gauche) : celui du dessin de pdf.js. Le noir est arrondi vers l'extérieur : jamais un pixel de moins que la zone.
  async function rasterize(ctx, plain, boxes) {
    var bytes = await ctx.makeOne(plain);
    var task = ctx.pdfjs.getDocument({ data: bytes, verbosity: 0, isEvalSupported: false });
    try {
      var page = await (await task.promise).getPage(1);
      var base = page.getViewport({ scale: 1 });
      var viewport = page.getViewport({ scale: Math.min(DPI / 72, ctx.maxSide / Math.max(base.width, base.height)) });
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      var context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas, canvasContext: context, viewport: viewport }).promise;
      var sx = canvas.width / base.width;
      var sy = canvas.height / base.height;
      context.fillStyle = '#000000';
      boxes.forEach(function (box) {
        var left = Math.max(0, Math.floor(box.x * sx));
        var top = Math.max(0, Math.floor(box.y * sy));
        context.fillRect(left, top, Math.min(canvas.width, Math.ceil((box.x + box.w) * sx)) - left, Math.min(canvas.height, Math.ceil((box.y + box.h) * sy)) - top);
      });
      var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', QUALITY); });
      if (!blob) throw new Error('redact');
      return { bytes: new Uint8Array(await blob.arrayBuffer()), ptW: base.width, ptH: base.height };
    } finally {
      task.destroy();
    }
  }

  // Une page du document `out` (pdf-lib) qui n'est que l'image de `plain` avec ses zones en noir ; rend la page, que moteur.js tourne ensuite comme les autres.
  async function addPage(out, ctx, plain, boxes) {
    var key = ctx.cache ? keyOf(plain, boxes) : '';
    var made = key && ctx.cache.items[key];
    if (!made) {
      made = await rasterize(ctx, plain, boxes);
      if (key && ctx.cache.bytes + made.bytes.byteLength <= CACHE_LIMIT) { ctx.cache.items[key] = made; ctx.cache.bytes += made.bytes.byteLength; }
    }
    var image = await out.embedJpg(made.bytes);
    var page = out.addPage([made.ptW, made.ptH]);
    page.drawImage(image, { x: 0, y: 0, width: made.ptW, height: made.ptH });
    return page;
  }

  window.GfsRedact = Object.freeze({ addPage: addPage, DPI: DPI });
}());

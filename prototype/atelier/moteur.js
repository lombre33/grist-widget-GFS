// Le moteur de l'atelier PDF de GFS (voir js/atelier/atelier-frame.js) : il attend de GFS un port privé, charge pdf-lib (le CDN d'abord, avec son empreinte ; la copie de GFS quand
// le CDN ne répond pas ou que le fichier n'est pas celui du catalogue) et pdf.js (la copie de GFS seule : contrats 2.6, point 12), puis travaille pour GFS. Script classique : un
// module de ce cadre isolé demanderait une autorisation d'origine (CORS) à la page qui le sert (pdf.js, lui, se charge par une balise `type="module"` avec son empreinte, comme dans
// les cadres des apps).
//
// Ce que GFS envoie, par le port (chaque message est contrôlé ici, jamais pris tel quel) :
//   { type: 'open', src, bytes }                       un PDF (`src` : son numéro chez GFS, `bytes` : un ArrayBuffer transféré)
//   { type: 'thumb', req, src, page, rot, width }       la vignette de la page `page` (à partir de 0) du PDF `src`, tournée de `rot` degrés en plus de la sienne, large de `width` pixels
//   { type: 'cancel', req }                             une vignette qui n'est plus demandée (rien si elle est déjà partie)
//   { type: 'build', req, pages, meta, marks, tokens, compress }  le PDF fait de `pages` : [{ src, page, rot, edits }] ou [{ blank: true, w, h, rot, edits }] (`edits` : ce que la
//                                                       personne a posé sur la page, texte, formes, surlignage : atelier/edits.js, et les retouches du texte déjà écrit
//                                                       { k: 'retext', key, was, now, align } : atelier/retext-write.js) ; `meta` : { title, author, subject, keywords,
//                                                       producer } ; `marks` (facultatif) : { items: [{ text, h, v, size, gray, from, first, row }], watermark: { text, size, opacity,
//                                                       angle, gray } } (numéros, en-tête, pied, filigrane : js/atelier/atelier-marks.js) ; `tokens` : { date, title } ; `compress` (facultatif) :
//                                                       'light' | 'medium' | 'strong' (atelier/compress.js). Un formulaire rempli ({ k: 'field', name, value } : atelier/forms.js) est rempli dans une
//                                                       relecture à part du PDF puis aplati ; une page qui porte une zone { k: 'redact' } est refaite en image dans le PDF fabriqué
//                                                       (build et measure ; atelier/redact.js) : rien de ce qui est sous le noir n'y passe ; l'aperçu et les images de pages ne dessinent que le noir
//   { type: 'measure', req, pages, marks, tokens }      le poids que ferait ce PDF sans compression et à chacun des trois niveaux (il est fabriqué quatre fois, rien n'est rendu que les poids)
//   { type: 'preview', req, pages, marks, tokens, at, total, width }   l'aperçu d'UNE page avec ses repères : `at` est son rang dans le document, `total` le nombre de pages
//   { type: 'render', req, pages, marks, tokens, at, total, dpi, format }   une page (comme `preview`) rendue en image : `dpi` (36 à 300), `format` 'png' | 'jpeg'
//   { type: 'images', req, images }                     des images (ArrayBuffer transférés, `[{ bytes }]`) mises en PDF, une page chacune (atelier/images.js)
//   { type: 'lines', req, src, page }                   les lignes de texte de la page `page` du PDF `src` (lot 4d : modifier le texte déjà écrit, atelier/retext-lines.js)
//   { type: 'picture', req, bytes }                     une image à poser sur une page (lot 4b : ArrayBuffer transféré), préparée et rendue (atelier/pictures.js)
//   { type: 'fields', req, src, page }                  les champs de formulaire de la page `page` du PDF `src` (lot 4c, atelier/forms.js)
//   { type: 'document', req, src }                      le PDF `src` en fichier Word (« Ouvrir comme document dans Publipostage+ », atelier/docconv.js ; la copie de `docx` se charge ici au premier besoin)
//   { type: 'close', src }                              oublier un PDF
// Ce que le moteur rend :
//   { type: 'ready' }                                   pdf-lib et pdf.js sont chargés ; { type: 'fail', reason: 'library', which }  l'un des deux n'est pas venu ;
//   { type: 'opened', src, pages, w, h }                le PDF est lu : son nombre de pages, la taille (en points) de la première ;
//   { type: 'refused', src, reason }                    'password' (PDF protégé), 'damaged' (illisible), 'big' (au-delà de ce que le navigateur porte) ;
//   { type: 'thumb', req, bitmap, w, h }                la vignette (ImageBitmap transféré), ou { type: 'thumb', req, failed: true } ;
//   { type: 'built', req, bytes }                       le PDF fabriqué (ArrayBuffer transféré), ou { type: 'built', req, failed: reason } ;
//   { type: 'measured', req, level, size, images, reduced }  le poids (en octets) au niveau 'none', 'light', 'medium' ou 'strong', et le nombre d'images du PDF et de celles qui sont refaites ; un
//                                                       message par niveau, dans cet ordre, puis { type: 'measured', req, done: true } (ou `failed: true`, ou `cancelled: true`) ;
//   { type: 'preview', req, bitmap, w, h, pw, ph, retexts }  l'aperçu (ImageBitmap transféré ; pw et ph : la taille de la page en points ; `retexts` : pour chaque retouche du texte
//                                                       déjà écrit, { key, status: 'ok' | 'skipped', reason, warns }), ou { type: 'preview', req, failed: true } ;
//   { type: 'lines', req, w, h, mismatch, lines, paras }  les lignes de la page : [{ key, text, size, color, editable, reason, oneOp, box: { x, y, w, h } | null }] dans la page vue
//                                                       (points, origine en haut à gauche), et ses paragraphes (lot 4d-2, atelier/retext-para.js) : [{ key ('p/' + la clé de la première
//                                                       ligne), text, lineKeys, box, size, color, justified, count }], ou { type: 'lines', req, failed: true } ;
//   { type: 'rendered', req, bytes, mime, w, h }        l'image de la page (ArrayBuffer transféré), ou { type: 'rendered', req, failed: true } ;
//   { type: 'imaged', req, bytes }                      le PDF des images (ArrayBuffer transféré), ou { type: 'imaged', req, failed: true, index } (le rang de l'image refusée) ;
//   { type: 'fields', req, w, h, fields }               les champs de la page (points, origine en haut à gauche : { name, kind, x, y, w, h, value, option, options, ..., lock }), ou { failed: true } ;
//   { type: 'pictured', req, bytes, mime, w, h, preview, previewMime }  une image à poser sur une page, prête (atelier/pictures.js ; ArrayBuffer transférés), ou { type: 'pictured', req, failed: true } ;
//   { type: 'document', req, buffer, report }           le fichier Word (ArrayBuffer transféré) et ce qu'il garde et perd (atelier/docconv.js), ou { type: 'document', req, failed: true, reason }.
// Les images posées sur les pages (lot 4b) arrivent dans `pics` d'un message `preview`, `render`, `build` ou `measure` : [{ ref, mime, bytes }], une fois par image et par moteur.
// Rien de ce qui arrive n'est du HTML : le cadre n'écrit rien dans sa page.
(function () {
  'use strict';

  var MAX_BYTES = 400 * 1024 * 1024;
  var MAX_PAGES = 5000;
  var MAX_WIDTH = 2400;
  var MAX_TEXT = 300;
  var MARGIN = 28;
  var MAX_IMAGES = 300;
  var MAX_PIXELS_SIDE = 9000; // une page rendue en image ne dépasse pas ce nombre de pixels de côté (une grande page est réduite)
  var ROTATIONS = [0, 90, 180, 270];
  var state = { port: null, status: 'loading', pdfjs: null, sources: {}, queue: [], running: false, outbox: [], which: '', pending: {}, pics: {}, picsCount: 0, picsBytes: 0 };
  var lib = readLibrary();

  function readLibrary() {
    try { return JSON.parse(document.getElementById('atelier-lib').textContent); } catch (error) { return null; }
  }

  function send(message, transfer) {
    if (state.port) state.port.postMessage(message, transfer || []);
    else state.outbox.push([message, transfer || []]);
  }

  var text = function (value) { return String(value === undefined || value === null ? '' : value).slice(0, MAX_TEXT); };
  var whole = function (value, min, max) { return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max; };

  // ---------- les bibliothèques ----------

  function load(source, asModule) {
    return new Promise(function (resolve, reject) {
      var node = document.createElement('script');
      if (asModule) node.type = 'module';
      node.src = source.src;
      node.integrity = source.integrite;
      node.crossOrigin = 'anonymous';
      node.onload = resolve;
      node.onerror = function () { node.remove(); reject(new Error(source.src)); };
      document.head.appendChild(node);
    });
  }

  function loadPdfLib(entry) {
    return load({ src: entry.cdn.src, integrite: entry.cdn.integrite }).catch(function () {
      return load({ src: entry.copie.chemin, integrite: entry.copie.integrite });
    }).then(function () {
      if (!window.PDFLib || typeof window.PDFLib.PDFDocument !== 'function') throw new Error('pdf-lib');
    });
  }

  function loadPdfjs(entry) {
    return load({ src: entry.copie.chemin, integrite: entry.copie.integrite }, true).then(function () {
      var packages = window.GfsPaquets && window.GfsPaquets.pdfjs;
      state.pdfjs = packages && packages.modules ? packages.modules['pdfjs-dist/build/pdf.min.mjs'] : null;
      if (!state.pdfjs || typeof state.pdfjs.getDocument !== 'function') throw new Error('pdf.js');
    });
  }

  function announce(status) {
    state.status = status;
    send(status === 'ready' ? { type: 'ready' } : { type: 'fail', reason: 'library', which: state.which });
  }

  function start() {
    if (!lib || !lib.pdflib || !lib.pdfjs) { announce('fail'); return; }
    var steps = [['pdflib', loadPdfLib(lib.pdflib)], ['pdfjs', loadPdfjs(lib.pdfjs)]];
    Promise.all(steps.map(function (step) {
      return step[1].catch(function (error) { state.which = state.which || step[0]; throw error; });
    })).then(function () { announce('ready'); }, function () { announce('fail'); });
  }

  // ---------- ouvrir ----------

  function reasonOf(error) {
    var name = error && error.name;
    return name === 'PasswordException' ? 'password' : 'damaged';
  }

  async function open(message) {
    var src = message.src;
    if (!whole(src, 1, 1e9) || !(message.bytes instanceof ArrayBuffer) || message.bytes.byteLength === 0) return;
    if (message.bytes.byteLength > MAX_BYTES) { send({ type: 'refused', src: src, reason: 'big' }); return; }
    forget(src);
    try {
      var task = state.pdfjs.getDocument({ data: new Uint8Array(message.bytes.slice(0)), verbosity: 0, isEvalSupported: false });
      var doc = await task.promise;
      var first = await doc.getPage(1);
      var view = first.getViewport({ scale: 1 });
      state.sources[src] = { doc: doc, task: task, bytes: message.bytes, built: null, pages: doc.numPages };
      send({ type: 'opened', src: src, pages: doc.numPages, w: Math.round(view.width * 100) / 100, h: Math.round(view.height * 100) / 100 });
    } catch (error) {
      send({ type: 'refused', src: src, reason: reasonOf(error) });
    }
  }

  function forget(src) {
    var one = state.sources[src];
    if (!one) return;
    delete state.sources[src];
    try { one.task.destroy(); } catch (error) { /* déjà détruit */ }
  }

  // ---------- les vignettes ----------

  // Une vignette à la fois : pdf.js tourne dans la page (faux Worker), des pages dessinées ensemble ne gagneraient rien.
  function enqueue(job) {
    state.queue.push(job);
    if (!state.running) drain();
  }

  async function drain() {
    state.running = true;
    while (state.queue.length) await state.queue.shift()();
    state.running = false;
  }

  async function thumb(message) {
    var one = state.sources[message.src];
    var failed = function () { send({ type: 'thumb', req: message.req, failed: true }); };
    if (!one || !whole(message.page, 0, one.pages - 1)) { failed(); return; }
    try {
      var page = await one.doc.getPage(message.page + 1);
      var rotation = (page.rotate + message.rot) % 360;
      var base = page.getViewport({ scale: 1, rotation: rotation });
      var viewport = page.getViewport({ scale: message.width / base.width, rotation: rotation });
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      var context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas, canvasContext: context, viewport: viewport }).promise;
      page.cleanup();
      var bitmap = await createImageBitmap(canvas);
      send({ type: 'thumb', req: message.req, bitmap: bitmap, w: canvas.width, h: canvas.height }, [bitmap]);
    } catch (error) {
      failed();
    }
  }

  function askThumb(message) {
    if (!whole(message.req, 1, 1e12) || !whole(message.src, 1, 1e9) || !whole(message.page, 0, 1e6) || ROTATIONS.indexOf(message.rot) < 0 ||
        !whole(message.width, 16, MAX_WIDTH)) return;
    state.pending[message.req] = message;
    enqueue(function () {
      delete state.pending[message.req];
      return message.cancelled ? Promise.resolve() : thumb(message);
    });
  }

  function askPreview(message) {
    state.pending[message.req] = message;
    enqueue(function () {
      delete state.pending[message.req];
      return message.cancelled ? Promise.resolve() : preview(message);
    });
  }

  function cancel(message) {
    var job = state.pending[message.req];
    if (job) job.cancelled = true;
  }

  // ---------- fabriquer ----------

  // Les pages demandées, contrôlées une à une : { src, page, rot } d'un PDF ouvert, ou une page vierge { blank, w, h, rot }. Rend la liste, ou null quand l'une n'est pas valable.
  function pagesOf(list) {
    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_PAGES) return null;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var each = list[i];
      if (!each || typeof each !== 'object' || ROTATIONS.indexOf(each.rot) < 0) return null;
      var forms = window.GfsForms.split(each.edits); // le formulaire rempli (lot 4c) d'un côté
      var fills = window.GfsForms.clean(forms.fills);
      var parts = window.GfsRetext.split(forms.rest); // les retouches du texte déjà écrit (lot 4d) d'un côté, les ajouts (lot 4a) de l'autre
      if (fills === null) return null;
      var edits = window.GfsEdits ? window.GfsEdits.clean(parts.others) : (parts.others ? null : []);
      if (edits === null || parts.retexts === null) return null;
      var zones = edits.filter(function (edit) { return edit.k === 'redact'; }); // les zones à caviarder (lot 4b-2)
      if (each.blank === true) {
        if (!(each.w >= 10 && each.w <= 14400 && each.h >= 10 && each.h <= 14400)) return null;
        out.push({ blank: true, w: each.w, h: each.h, rot: each.rot, edits: edits, retexts: [], redacts: zones, fills: [] });
      } else {
        var one = state.sources[each.src];
        if (!one || !whole(each.page, 0, one.pages - 1)) return null;
        out.push({ src: each.src, page: each.page, rot: each.rot, edits: edits, retexts: parts.retexts, redacts: zones, fills: fills });
      }
    }
    return out;
  }

  async function libraryDocument(one) {
    if (!one.built) one.built = await window.PDFLib.PDFDocument.load(one.bytes, { updateMetadata: false, throwOnInvalidObject: false });
    return one.built;
  }

  // Les pages d'un même PDF se copient ensemble, par tour : une page voulue deux fois est copiée au tour suivant (pdf-lib ne pose pas deux fois la même page), et les ressources
  // partagées (polices, images) ne sont copiées qu'une fois par tour : le PDF fabriqué ne pèse pas une copie de plus par page.
  async function copyRounds(out, pages) {
    var seen = {};
    var rounds = {};
    pages.forEach(function (each, index) {
      if (each.blank || each.refaite) return; // une page refaite en image n'est pas copiée : copiée puis laissée de côté, elle resterait dans le fichier
      var key = each.src + ':' + each.page;
      var round = seen[key] = (seen[key] || 0) + 1;
      var groupKey = each.src + '/' + round;
      var group = rounds[groupKey] = rounds[groupKey] || { src: each.src, wanted: [], fills: [] };
      group.wanted.push({ index: index, page: each.page });
      group.fills = group.fills.concat(each.fills); // un formulaire rempli (lot 4c) : le PDF est relu à part, rempli, aplati (atelier/forms.js)
    });
    var copied = [];
    var keys = Object.keys(rounds);
    for (var k = 0; k < keys.length; k++) {
      var group = rounds[keys[k]];
      var from = group.fills.length ? await window.GfsForms.document(window.PDFLib, state.sources[group.src], group.fills) : await libraryDocument(state.sources[group.src]);
      var made = await out.copyPages(from, group.wanted.map(function (item) { return item.page; }));
      group.wanted.forEach(function (item, at) { copied[item.index] = made[at]; });
    }
    return copied;
  }

  // ---------- les repères : numéros, en-tête, pied, filigrane ----------

  var num = function (value, min, max) { return typeof value === 'number' && isFinite(value) && value >= min && value <= max; };

  // Les repères demandés, contrôlés un à un : { items, watermark }, null quand il n'y en a pas, false quand l'un n'est pas valable.
  function marksOf(raw) {
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== 'object' || !Array.isArray(raw.items || []) || (raw.items || []).length > 12) return false;
    var out = { items: [], watermark: null };
    var list = raw.items || [];
    for (var i = 0; i < list.length; i++) {
      var each = list[i];
      if (!each || typeof each.text !== 'string' || ['l', 'c', 'r'].indexOf(each.h) < 0 || ['t', 'b'].indexOf(each.v) < 0 || !num(each.size, 4, 100) || !num(each.gray, 0, 1) ||
          !whole(each.from, 0, MAX_PAGES) || !whole(each.first, 0, 1e6) || !whole(each.row, 0, 3)) return false;
      out.items.push({ text: text(each.text), h: each.h, v: each.v, size: each.size, gray: each.gray, from: each.from, first: each.first, row: each.row });
    }
    var mark = raw.watermark;
    if (mark) {
      if (typeof mark.text !== 'string' || !num(mark.size, 8, 300) || !num(mark.opacity, 0.02, 1) || [0, 45].indexOf(mark.angle) < 0 || !num(mark.gray, 0, 1)) return false;
      out.watermark = { text: text(mark.text), size: mark.size, opacity: mark.opacity, angle: mark.angle, gray: mark.gray };
    }
    return out;
  }

  // La page telle qu'on la voit : sa taille tournée, et de quoi passer d'un point vu (origine en bas à gauche de la page tournée) au point du PDF.
  function viewOf(page) {
    var box = page.getCropBox ? page.getCropBox() : page.getMediaBox();
    var turn = ((page.getRotation().angle % 360) + 360) % 360;
    var sideways = turn % 180 !== 0;
    return { x: box.x, y: box.y, W: box.width, H: box.height, r: turn, w: sideways ? box.height : box.width, h: sideways ? box.width : box.height };
  }

  function toUser(view, vx, vy) {
    if (view.r === 90) return [view.x + view.W - vy, view.y + vx];
    if (view.r === 180) return [view.x + view.W - vx, view.y + view.H - vy];
    if (view.r === 270) return [view.x + vy, view.y + view.H - vx];
    return [view.x + vx, view.y + vy];
  }

  var fill = function (value, tokens) {
    return String(value).replace(/\{(n|total|date|title)\}/g, function (all, name) { return String(tokens[name] === undefined ? '' : tokens[name]); });
  };

  // Écrit les repères sur chaque page de `out`. Les caractères que la police ne sait pas écrire deviennent « ? » (rien ne casse). `context` : { offset (le rang de la
  // première page dans le document), total }.
  async function drawMarks(PDFLib, out, marks, tokens, context) {
    var font = await out.embedFont(PDFLib.StandardFonts.Helvetica);
    var allowed = {};
    font.getCharacterSet().forEach(function (code) { allowed[code] = true; });
    var safe = function (value) { var made = ''; Array.from(String(value)).forEach(function (ch) { made += allowed[ch.codePointAt(0)] ? ch : '?'; }); return made; };
    out.getPages().forEach(function (page, index) {
      var at = context.offset + index;
      var view = viewOf(page);
      var put = function (value, size, vx, vy, turn, gray, opacity) {
        var point = toUser(view, vx, vy);
        page.drawText(value, { x: point[0], y: point[1], size: size, font: font, color: PDFLib.rgb(gray, gray, gray), opacity: opacity, rotate: PDFLib.degrees(turn + view.r) });
      };
      marks.items.forEach(function (item) {
        if (at < item.from) return;
        var value = safe(fill(item.text, { n: item.first + (at - item.from), total: context.total, date: tokens.date, title: tokens.title }));
        if (!value.trim()) return;
        var width = font.widthOfTextAtSize(value, item.size);
        var step = item.row * (item.size + 4);
        var vx = item.h === 'l' ? MARGIN : (item.h === 'r' ? view.w - MARGIN - width : (view.w - width) / 2);
        var vy = item.v === 'b' ? MARGIN + step : view.h - MARGIN - item.size - step;
        put(value, item.size, vx, vy, 0, item.gray, 1);
      });
      var mark = marks.watermark;
      if (!mark) return;
      var label = safe(mark.text);
      if (!label.trim()) return;
      var angle = mark.angle * Math.PI / 180;
      var size = mark.size;
      var long = font.widthOfTextAtSize(label, size);
      var room = mark.angle ? Math.min(view.w, view.h) * 1.2 : view.w * 0.85;
      if (long > room) { size = size * room / long; long = room; }
      var cx = view.w / 2;
      var cy = view.h / 2;
      put(label, size, cx - (long / 2) * Math.cos(angle) + 0.35 * size * Math.sin(angle), cy - (long / 2) * Math.sin(angle) - 0.35 * size * Math.cos(angle), mark.angle, mark.gray, mark.opacity);
    });
  }

  // Les retouches du texte déjà écrit d'une page (atelier/retext-write.js), faites sur la page copiée AVANT les ajouts et la rotation ; le rapport (rien n'est refusé en silence :
  // chaque retouche dit si elle est passée, et ce que la personne doit savoir) va dans `report`.
  async function retextPage(PDFLib, out, page, each, fonts, report) {
    var glyphs = await window.GfsRetext.glyphLists(state.pdfjs, state.sources[each.src].doc, each.page + 1);
    var done = await window.GfsRetext.apply({ PDFLib: PDFLib, view: viewOf(page) }, out, page, glyphs, each.retexts, fonts);
    if (report) done.forEach(function (item) { report.push(item); });
  }

  // Une page caviardée : la page seule (ses ajouts et ses retouches, sans les zones, sans rotation) est fabriquée, dessinée, noircie aux zones et mise dans `out` en image
  // (atelier/redact.js) ; la rotation de l'atelier s'ajoute ensuite comme pour les autres pages.
  async function redactedPage(out, each, options) {
    var plain = Object.assign({}, each, { rot: 0, refaite: false, redacts: [], edits: each.edits.filter(function (edit) { return edit.k !== 'redact'; }) });
    var ctx = { pdfjs: state.pdfjs, maxSide: MAX_PIXELS_SIDE, cache: options.rasterCache, makeOne: function (one) {
      return makePdf([one], {}, null, tokensOf(null), { offset: 0, total: 1 }, { report: [] });
    } };
    return window.GfsRedact.addPage(out, ctx, plain, each.redacts);
  }

  // Le PDF de `pages`, avec ses repères et ses informations : un Uint8Array. `options` (facultatif) : { compress ('light' | 'medium' | 'strong'), stats (un objet que la
  // compression remplit : { images, reduced, streams }), report (la liste que les retouches du texte remplissent), cancelled() }.
  async function makePdf(pages, meta, marks, tokens, context, options) {
    var PDFLib = window.PDFLib;
    var out = await PDFLib.PDFDocument.create({ updateMetadata: false });
    // Le PDF fabriqué (`options.redact`) refait en image toute page qui porte une zone à caviarder (atelier/redact.js) ; l'aperçu et les images de pages gardent la page et dessinent le noir.
    pages.forEach(function (each) { each.refaite = Boolean(options && options.redact && each.redacts.length); });
    var copied = await copyRounds(out, pages);
    var fonts = {};
    for (var index = 0; index < pages.length; index++) {
      var each = pages[index];
      var page = each.refaite ? await redactedPage(out, each, options) : each.blank ? out.addPage([each.w, each.h]) : out.addPage(copied[index]);
      if (each.retexts.length && !each.refaite) await retextPage(PDFLib, out, page, each, fonts, options && options.report);
      // Ce que la personne a posé s'écrit avant la rotation de l'atelier : ses points sont ceux de la page telle qu'elle s'affichait sans elle (atelier/edits.js).
      if (each.edits.length && !each.refaite) await window.GfsEdits.draw(PDFLib, out, page, each.edits, viewOf(page), toUser, fonts, state.pics);
      if (each.rot) page.setRotation(PDFLib.degrees((page.getRotation().angle + each.rot) % 360));
    }
    if (marks && (marks.items.length || marks.watermark)) await drawMarks(PDFLib, out, marks, tokens, context);
    if (meta.title) out.setTitle(text(meta.title));
    if (meta.author) out.setAuthor(text(meta.author));
    if (meta.subject) out.setSubject(text(meta.subject));
    if (meta.keywords) out.setKeywords(text(meta.keywords).split(',').map(function (word) { return word.trim(); }).filter(Boolean));
    if (meta.producer) out.setProducer(text(meta.producer));
    out.setCreationDate(new Date());
    out.setModificationDate(new Date());
    if (options && options.compress && window.GfsCompress) {
      await out.flush(); // les images posées (`embedJpg`, `embedPng`) ne sont dans le PDF qu'une fois « vidées » : sans cela la compression ne les voit pas
      Object.assign(options.stats || {}, await window.GfsCompress.squeeze(out, options.compress, { cancelled: options.cancelled }));
    }
    return out.save();
  }

  var tokensOf = function (raw) { return raw && typeof raw === 'object' ? { date: text(raw.date), title: text(raw.title) } : { date: '', title: '' }; };

  var LEVELS = ['light', 'medium', 'strong'];
  var compressOf = function (value) { return LEVELS.indexOf(value) >= 0 ? value : ''; };

  async function build(message) {
    var pages = pagesOf(message.pages);
    var marks = marksOf(message.marks);
    if (!pages || marks === false) { send({ type: 'built', req: message.req, failed: pages ? 'marks' : 'pages' }); return; }
    try {
      var meta = message.meta && typeof message.meta === 'object' ? message.meta : {};
      var bytes = await makePdf(pages, meta, marks, tokensOf(message.tokens), { offset: 0, total: pages.length }, { compress: compressOf(message.compress), redact: true });
      var buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      send({ type: 'built', req: message.req, bytes: buffer }, [buffer]);
    } catch (error) {
      send({ type: 'built', req: message.req, failed: String(error && error.name || 'build') });
    }
  }

  // Le poids du PDF sans compression, puis à chaque niveau : le PDF est fabriqué pour de bon (le poids vrai, pas une estimation), un message par niveau. Une demande
  // annulée s'arrête entre deux images.
  async function measure(message) {
    var finish = function (extra) { delete state.pending[message.req]; send(Object.assign({ type: 'measured', req: message.req }, extra)); };
    var pages = pagesOf(message.pages);
    var marks = marksOf(message.marks);
    if (!pages || marks === false) { finish({ failed: true }); return; }
    var levels = [''].concat(LEVELS);
    var rasterCache = { items: {}, bytes: 0 }; // une page caviardée n'est refaite qu'une fois pour les quatre poids
    try {
      for (var i = 0; i < levels.length; i++) {
        if (message.cancelled) { finish({ cancelled: true }); return; }
        var stats = {};
        var bytes = await makePdf(pages, {}, marks, tokensOf(message.tokens), { offset: 0, total: pages.length },
          { compress: levels[i], stats: stats, redact: true, rasterCache: rasterCache, cancelled: function () { return Boolean(message.cancelled); } });
        send({ type: 'measured', req: message.req, level: levels[i] || 'none', size: bytes.byteLength, images: stats.images || 0, reduced: stats.reduced || 0 });
      }
      finish({ done: true });
    } catch (error) {
      finish(error && error.name === 'Cancelled' ? { cancelled: true } : { failed: true });
    }
  }

  // Une page avec ses repères, dessinée sur un canevas : la page est fabriquée seule (avec son rang et le nombre de pages du document), puis pdf.js la dessine à
  // l'échelle que donne `scaleOf(vue de base)`. Rend le canevas, ou null quand la demande n'est pas valable ; une erreur remonte.
  async function drawPage(message, scaleOf) {
    var pages = pagesOf(message.pages);
    var marks = marksOf(message.marks);
    if (!pages || pages.length !== 1 || marks === false || !whole(message.at, 0, MAX_PAGES) || !whole(message.total, 1, MAX_PAGES)) return null;
    var report = [];
    var bytes = await makePdf(pages, {}, marks, tokensOf(message.tokens), { offset: message.at, total: message.total }, { report: report });
    var task = state.pdfjs.getDocument({ data: bytes, verbosity: 0, isEvalSupported: false });
    try {
      var page = await (await task.promise).getPage(1);
      var base = page.getViewport({ scale: 1 });
      var viewport = page.getViewport({ scale: scaleOf(base) });
      var canvas = document.createElement('canvas');
      canvas.gfsPoints = { w: base.width, h: base.height }; // la taille de la page en points : l'éditeur d'ajouts en a besoin (lot 4)
      canvas.gfsReport = report; // ce que les retouches du texte ont donné (atelier/retext-write.js)
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      var context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas, canvasContext: context, viewport: viewport }).promise;
      return canvas;
    } finally {
      task.destroy();
    }
  }

  // L'aperçu d'une page avec ses repères : le dessin, rendu en ImageBitmap.
  async function preview(message) {
    var failed = function () { send({ type: 'preview', req: message.req, failed: true }); };
    try {
      var canvas = await drawPage(message, function (base) { return message.width / base.width; });
      if (!canvas) { failed(); return; }
      var bitmap = await createImageBitmap(canvas);
      send({ type: 'preview', req: message.req, bitmap: bitmap, w: canvas.width, h: canvas.height, pw: canvas.gfsPoints.w, ph: canvas.gfsPoints.h, retexts: canvas.gfsReport }, [bitmap]);
    } catch (error) {
      console.warn('GFS atelier : l\'aperçu a échoué', error && error.name, error && error.message);
      failed();
    }
  }

  // Une page en image (PNG ou JPEG) à `dpi` points par pouce ; une grande page est réduite pour ne pas dépasser MAX_PIXELS_SIDE.
  async function render(message) {
    var failed = function () { send({ type: 'rendered', req: message.req, failed: true }); };
    try {
      var canvas = await drawPage(message, function (base) {
        return Math.min(message.dpi / 72, MAX_PIXELS_SIDE / Math.max(base.width, base.height));
      });
      if (!canvas) { failed(); return; }
      var mime = message.format === 'jpeg' ? 'image/jpeg' : 'image/png';
      var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, mime, 0.92); });
      if (!blob) { failed(); return; }
      var buffer = await blob.arrayBuffer();
      send({ type: 'rendered', req: message.req, bytes: buffer, mime: mime, w: canvas.width, h: canvas.height }, [buffer]);
    } catch (error) {
      console.warn('GFS atelier : l\'image de la page a échoué', error && error.name, error && error.message);
      failed();
    }
  }

  // Des images mises en PDF (atelier/images.js) : le PDF rendu, ou l'échec avec le rang de l'image qui n'a pas passé.
  async function imagesToPdf(message) {
    var list = message.images;
    var total = 0;
    var valid = Array.isArray(list) && list.length > 0 && list.length <= MAX_IMAGES && list.every(function (each) {
      var ok = each && each.bytes instanceof ArrayBuffer && each.bytes.byteLength > 0;
      if (ok) total += each.bytes.byteLength;
      return ok;
    }) && total <= MAX_BYTES;
    if (!valid || !window.GfsImages) { send({ type: 'imaged', req: message.req, failed: true, index: -1 }); return; }
    try {
      var bytes = await window.GfsImages.make(list.map(function (each) { return new Uint8Array(each.bytes); }));
      var buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      send({ type: 'imaged', req: message.req, bytes: buffer }, [buffer]);
    } catch (error) {
      send({ type: 'imaged', req: message.req, failed: true, index: Number.isInteger(error && error.index) ? error.index : -1 });
    }
  }

  // ---------- les images posées sur les pages (lot 4b) ----------

  var MAX_PICS = 60;
  var MAX_PICS_BYTES = 120 * 1024 * 1024;

  // Les images que GFS donne avec une demande : chacune contrôlée (une référence courte, PNG ou JPEG, des octets) et gardée une fois sous sa référence ; ce qui ne passe pas
  // est ignoré (l'image manquera au dessin, jamais un message refusé en entier).
  function takePics(message) {
    if (!Array.isArray(message.pics)) return;
    message.pics.slice(0, MAX_PICS).forEach(function (each) {
      var ok = each && typeof each.ref === 'string' && /^[a-z0-9]{1,24}$/.test(each.ref) && (each.mime === 'image/png' || each.mime === 'image/jpeg') && each.bytes instanceof ArrayBuffer;
      if (!ok || state.pics[each.ref] || state.picsCount >= MAX_PICS || state.picsBytes + each.bytes.byteLength > MAX_PICS_BYTES) return;
      state.pics[each.ref] = { bytes: new Uint8Array(each.bytes), mime: each.mime };
      state.picsCount++;
      state.picsBytes += each.bytes.byteLength;
    });
  }

  // Une image à poser sur une page, préparée (atelier/pictures.js) : droite, pas trop grande, avec son aperçu.
  async function preparePicture(message) {
    var failed = function () { send({ type: 'pictured', req: message.req, failed: true }); };
    if (!(message.bytes instanceof ArrayBuffer) || !window.GfsPictures) { failed(); return; }
    try {
      var done = await window.GfsPictures.prepare(new Uint8Array(message.bytes));
      var buffer = function (bytes) { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); };
      var full = buffer(done.bytes);
      var small = buffer(done.preview);
      send({ type: 'pictured', req: message.req, bytes: full, mime: done.mime, w: done.w, h: done.h, preview: small, previewMime: done.previewMime }, [full, small]);
    } catch (error) {
      failed();
    }
  }

  // ---------- les lignes de texte d'une page (lot 4d) ----------

  // Les lignes de texte de la page `page` du PDF `src`, telles qu'on peut les choisir (atelier/retext-lines.js) : leur texte, leur boîte dans la page vue, si on peut les
  // réécrire (sinon pourquoi). Rien n'est modifié : la page est lue dans le PDF d'origine.
  async function lines(message) {
    var one = state.sources[message.src];
    var failed = function () { send({ type: 'lines', req: message.req, failed: true }); };
    if (!one || !whole(message.page, 0, one.pages - 1)) { failed(); return; }
    try {
      var page = (await libraryDocument(one)).getPage(message.page);
      var view = viewOf(page);
      var read = window.GfsRetext.read(window.PDFLib, page, await window.GfsRetext.glyphLists(state.pdfjs, one.doc, message.page + 1));
      var GR = window.GfsRetext;
      var paras = GR.paragraphs(read, view).map(function (para) { return GR.describePara(para, read.recs, view); }).filter(Boolean);
      send({ type: 'lines', req: message.req, w: view.w, h: view.h, mismatch: read.mismatch, lines: read.lines.map(function (line) { return GR.describe(line, read.recs, view); }), paras: paras });
    } catch (error) {
      console.warn('GFS atelier : la lecture du texte de la page a échoué', error && error.name, error && error.message);
      failed();
    }
  }

  // ---------- le canal ----------

  function receive(message) {
    if (!message || typeof message !== 'object' || state.status !== 'ready') return;
    takePics(message);
    if (message.type === 'open') void open(message);
    else if (message.type === 'thumb') askThumb(message);
    else if (message.type === 'cancel') cancel(message);
    else if (message.type === 'build' && whole(message.req, 1, 1e12)) enqueue(function () { return build(message); });
    else if (message.type === 'measure' && whole(message.req, 1, 1e12)) { state.pending[message.req] = message; enqueue(function () { return measure(message); }); }
    else if (message.type === 'preview' && whole(message.req, 1, 1e12) && whole(message.width, 16, MAX_WIDTH)) askPreview(message);
    else if (message.type === 'render' && whole(message.req, 1, 1e12) && whole(message.dpi, 36, 300) && ['png', 'jpeg'].indexOf(message.format) >= 0) {
      enqueue(function () { return render(message); });
    } else if (message.type === 'images' && whole(message.req, 1, 1e12)) enqueue(function () { return imagesToPdf(message); });
    else if (message.type === 'lines' && whole(message.req, 1, 1e12)) enqueue(function () { return lines(message); });
    else if (message.type === 'picture' && whole(message.req, 1, 1e12)) enqueue(function () { return preparePicture(message); });
    else if (message.type === 'fields' && whole(message.req, 1, 1e12)) enqueue(function () { return window.GfsForms.answer(state, message, send); });
    else if (message.type === 'document' && whole(message.req, 1, 1e12)) enqueue(function () { return window.GfsDocConv.answer(state, message, send, { load: load, lib: lib, view: viewOf }); });
    else if (message.type === 'close' && whole(message.src, 1, 1e9)) forget(message.src);
  }

  // Seule la page qui contient ce cadre peut lui donner le port ; une fois reçu, plus rien d'autre n'est écouté. Le port est remis à chaque chargement du cadre : le cadre qu'on retire
  // de la page puis qu'on y remet repart de zéro.
  window.addEventListener('message', function onMessage(event) {
    if (event.source !== window.parent || !event.data || event.data.gfs !== 'atelier' || !event.ports || !event.ports[0]) return;
    window.removeEventListener('message', onMessage);
    state.port = event.ports[0];
    state.port.onmessage = function (reply) { receive(reply.data); };
    state.outbox.splice(0).forEach(function (entry) { state.port.postMessage(entry[0], entry[1]); });
    if (state.status !== 'loading') announce(state.status);
  });

  start();
}());

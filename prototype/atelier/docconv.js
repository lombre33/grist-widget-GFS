// « Ouvrir un PDF comme document dans Publipostage+ » (lot 1, décidé le 11/12) : le moteur de l'atelier lit un PDF et en écrit un fichier Word, que Publipostage+ relit par son importation
// de Word. Script classique (`window.GfsDocConv`), chargé après les modules `docconv-*.js` et avant `moteur.js`, dans le cadre isolé de l'atelier.
//
// Message `document` : { type: 'document', req, src } → réponse { type: 'document', req, buffer (le .docx, transféré), report } ou { type: 'document', req, failed: true, reason }.
// Raisons : 'notext' (aucun texte : un scan ou un dessin), 'big' (plus de MAX_PAGES pages), 'library' (la bibliothèque `docx` ne se charge pas), 'error' (autre échec).
//
// `report` dit ce que le fichier garde et ce qu'il perd, pour la fenêtre de compte rendu : { pages, words, headings, lists, links, tabs, header, footer, fonts: [{ from, to }],
//   lost: { images, tables, columns, rotated, mismatch, pale }, slides }. Au lot 1 le fichier n'a ni tableau, ni image, ni colonne côte à côte : `lost` les compte pour le dire.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var MAX_PAGES = 300;
  var MAX_FONTS = 8; // le compte rendu nomme les polices remplacées, huit au plus
  var SLIDE_RATIO = 1.3; // une page plus large que haute de 30 % et peu fournie ressemble à une diapositive
  var SLIDE_WORDS = 70;

  var whole = function (value, min, max) { return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max; };

  // Un quadrillage de traits (au moins trois traits posés et deux debout) : un tableau à bordures, que le lot 1 ne reprend pas.
  function gridsOf(pages) {
    return pages.filter(function (pg) {
      var h = pg.rules.filter(function (r) { return r.h; }).length;
      var v = pg.rules.filter(function (r) { return r.v; }).length;
      return h >= 3 && v >= 2;
    }).length;
  }

  var wordsIn = function (pg) { return pg.lines.reduce(function (n, l) { return n + (l.text.match(/\S+/g) || []).length; }, 0); };

  // Les pages ressemblent-elles à des diapositives (paysage, peu de mots par page) ?
  function slidesLike(pages) {
    var counts = pages.map(wordsIn).sort(function (a, b) { return a - b; });
    var landscape = pages.every(function (pg) { return pg.w / pg.h >= SLIDE_RATIO; });
    return pages.length >= 2 && landscape && counts[Math.floor(counts.length / 2)] < SLIDE_WORDS;
  }

  function reportOf(pages, model, written) {
    var words = 0;
    model.pages.forEach(function (pg) { pg.blocks.forEach(function (b) { b.lines.forEach(function (l) { words += (l.text.match(/\S+/g) || []).length; }); }); });
    var fonts = Object.keys(written.report.fonts).slice(0, MAX_FONTS).map(function (from) { return { from: from, to: written.report.fonts[from] }; });
    return {
      pages: pages.length, words: words, headings: written.report.headings, lists: written.report.lists, links: written.report.links, tabs: written.report.tabs,
      header: !!model.header, footer: !!model.footer, fonts: fonts,
      lost: {
        images: pages.reduce(function (n, pg) { return n + pg.images; }, 0), tables: gridsOf(pages), columns: model.pages.filter(function (pg) { return pg.columns; }).length,
        rotated: pages.reduce(function (n, pg) { return n + pg.rotated; }, 0), mismatch: pages.filter(function (pg) { return pg.mismatch; }).length, pale: written.report.pale
      },
      slides: slidesLike(pages)
    };
  }

  // Le fichier Word du PDF ouvert : `env` : { PDFLib, pdfjs, doc (pdf.js), lib (pdf-lib), view, D (docx) } → { buffer, report } ou { failed: true, reason }.
  async function convert(env) {
    if (env.doc.numPages > MAX_PAGES) return { failed: true, reason: 'big' };
    var pages = [];
    for (var n = 1; n <= env.doc.numPages; n++) pages.push(await NS.readPage(env, n));
    if (!pages.some(function (pg) { return pg.lines.length; })) return { failed: true, reason: 'notext', images: pages.reduce(function (sum, pg) { return sum + pg.images; }, 0) };
    var model = NS.analyse(pages);
    var written = await NS.write(env.D, model, pages);
    return { buffer: written.buffer, report: reportOf(pages, model, written) };
  }

  // La bibliothèque `docx` : une copie de GFS, du même site que le cadre (sa politique de sécurité n'admet rien d'autre), chargée une fois.
  async function docxLibrary(helpers) {
    if (window.docx && window.docx.Document) return window.docx;
    var entry = helpers.lib && helpers.lib.docx && helpers.lib.docx.copie;
    if (!entry) throw new Error('docx');
    await helpers.load({ src: entry.chemin, integrite: entry.integrite });
    if (!window.docx || typeof window.docx.Document !== 'function') throw new Error('docx');
    return window.docx;
  }

  // Répond au message `document`. `state` : l'état du moteur (sources ouvertes, pdf.js) ; `helpers` : { load, lib, view } du moteur.
  async function answer(state, message, send, helpers) {
    var one = state.sources[message.src];
    var failed = function (reason) { send({ type: 'document', req: message.req, failed: true, reason: reason }); };
    if (!one || !whole(message.req, 1, 1e12)) { failed('error'); return; }
    var D;
    try { D = await docxLibrary(helpers); } catch (error) { failed('library'); return; }
    try {
      if (!one.built) one.built = await window.PDFLib.PDFDocument.load(one.bytes, { updateMetadata: false, throwOnInvalidObject: false });
      var done = await convert({ PDFLib: window.PDFLib, pdfjs: state.pdfjs, doc: one.doc, lib: one.built, view: helpers.view, D: D });
      if (done.failed) { send({ type: 'document', req: message.req, failed: true, reason: done.reason, images: done.images || 0 }); return; }
      send({ type: 'document', req: message.req, buffer: done.buffer, report: done.report }, [done.buffer]);
    } catch (error) {
      console.warn('GFS atelier : la conversion du PDF en document a échoué', error && error.name, error && error.message);
      failed('error');
    }
  }

  NS.convert = convert;
  NS.answer = answer;
}());

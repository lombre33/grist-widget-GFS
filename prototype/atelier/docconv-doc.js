// Le fichier Word d'un modèle de document (« Ouvrir un PDF comme document dans Publipostage+ », lots 1 et 2) : la page (format, marges), les sauts de page, l'en-tête et le pied, les listes, puis le
// fichier lui-même, écrit par la bibliothèque `docx` (`D`, passée par `docconv.js` : une copie de GFS, chargée au premier besoin). Script classique (`window.GfsDocConv`).
//
// Sauts de page : le PDF d'origine a ses pages, le document les reflue. Un saut est posé au début d'une page seulement quand la page d'avant n'était pas pleine (plus de 3,84 fois le corps libres
// au-dessus de la marge basse) : une page pleine qui prend une ligne de plus dans le document ferait sinon une page de plus (mesuré : 30 pages restent 30 ; avec tous les sauts 40, sans 12).
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var FREE_LINES = 3.2 * 1.2; // fois le corps : la place libre en bas d'une page qui justifie un saut
  var MIN_MARGIN = 20; // points : en dessous, Word et les imprimantes rognent
  var tw = function (pt) { return Math.round(pt * 20); };

  function pageOf(D, model) {
    var m = model.margins;
    var landscape = model.w > model.h;
    var size = landscape ? { width: tw(model.h), height: tw(model.w), orientation: D.PageOrientation.LANDSCAPE } : { width: tw(model.w), height: tw(model.h) };
    var margin = { top: tw(Math.max(MIN_MARGIN, m.top)), bottom: tw(Math.max(MIN_MARGIN, m.bottom)), left: tw(Math.max(0, m.left)), right: tw(Math.max(0, m.right)), header: tw(20), footer: tw(20) };
    if (model.header) margin.header = tw(Math.max(10, model.header[0].y - model.header[0].size));
    if (model.footer) margin.footer = tw(Math.max(10, model.h - model.footer[model.footer.length - 1].y - 4));
    return { size: size, margin: margin };
  }

  // La page `pi` commence-t-elle par un saut ? Oui quand la précédente n'était pas pleine (ou n'a pas de texte).
  function breakBefore(model, pi) {
    if (pi === 0) return false;
    var last = -Infinity;
    model.pages[pi - 1].blocks.forEach(function (b) { last = Math.max(last, b.t === 'p' ? b.baseLast : b.bottom); });
    return (model.h - model.margins.bottom) - last > FREE_LINES * model.body;
  }

  function bodyOf(ctx, model) {
    var out = [];
    model.pages.forEach(function (pg, pi) { Array.prototype.push.apply(out, NS.emitBlocks(ctx, pg.blocks, breakBefore(model, pi))); });
    if (!out.length) out.push(new ctx.D.Paragraph({ children: [] }));
    return out;
  }

  // Les listes : trois niveaux de puces et trois niveaux de numéros.
  // `custom` : les listes à la mesure d'un point ({ nom: { kind, left, hang } }, docconv-write.js `listReference`) : le premier niveau a leur retrait, les suivants ceux de tout le monde.
  function numberingOf(D, custom) {
    var level = function (n, fmt, text, left, hang) {
      return { level: n, format: fmt, text: text, alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: tw(left === undefined ? 36 * (n + 1) : left), hanging: tw(hang || 18) } } } };
    };
    var LF = D.LevelFormat;
    var bullets = function (left, hang) { return [level(0, LF.BULLET, '•', left, hang), level(1, LF.BULLET, '◦'), level(2, LF.BULLET, '▪')]; };
    var numbers = function (left, hang) { return [level(0, LF.DECIMAL, '%1.', left, hang), level(1, LF.LOWER_LETTER, '%2.'), level(2, LF.LOWER_ROMAN, '%3.')]; };
    var config = [{ reference: 'puces', levels: bullets() }, { reference: 'nombres', levels: numbers() }];
    Object.keys(custom || {}).forEach(function (name) {
      var c = custom[name];
      config.push({ reference: name, levels: c.kind === 'bullet' ? bullets(c.left, c.hang) : numbers(c.left, c.hang) });
    });
    return { config: config };
  }

  function linksByPage(pages) {
    var by = {};
    pages.forEach(function (p) { by[p.n] = p.links; });
    return by;
  }

  // Le fichier : { buffer (ArrayBuffer), report: { headings, lists, links, tabs, fonts: { police du PDF: police du document } } }.
  async function write(D, model, pages) {
    var m = model.margins;
    var ctx = {
      D: D, fonts: {}, lists: {}, notes: {}, links: linksByPage(pages), report: { headings: 0, lists: 0, links: 0, tabs: 0, pale: 0, images: 0, tables: 0, columns: 0, notes: 0 }, marginTop: Math.max(MIN_MARGIN, m.top),
      box: { x0: m.left, x1: model.w - m.right }, maxHeight: Math.max(40, model.h - Math.max(MIN_MARGIN, m.top) - Math.max(MIN_MARGIN, m.bottom) - 6)
    };
    var children = bodyOf(ctx, model);
    var section = { properties: { page: pageOf(D, model) }, children: children };
    section.headers = NS.edgeOf(ctx, model.header, false, model);
    section.footers = NS.edgeOf(ctx, model.footer, true, model);
    var doc = new D.Document({ numbering: numberingOf(D, ctx.lists), footnotes: ctx.notes, sections: [section], creator: '' });
    var buffer = await D.Packer.toArrayBuffer(doc);
    return { buffer: buffer, report: Object.assign(ctx.report, { fonts: ctx.fonts }) };
  }

  NS.write = write;
}());

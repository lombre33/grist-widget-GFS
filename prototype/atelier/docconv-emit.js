// Les tableaux, les images et les colonnes côte à côte du fichier Word (« Ouvrir un PDF comme document dans Publipostage+ », lot 2). Script classique (`window.GfsDocConv`) ; la bibliothèque
// `docx` (`ctx.D`) lui est passée, il n'importe rien. Chaque bloc du modèle (`t` : 'p', 'img', 'table', 'cols') devient un ou plusieurs éléments du corps, de la cellule ou de la colonne.
//
// Word ne met pas d'espace avant un tableau : l'écart avec ce qui précède va dans le paragraphe d'avant (`gapAfter`). Deux tableaux de suite se fondraient en un : un paragraphe d'une ligne
// les sépare, et finit toute cellule qui se terminerait sur un tableau. Une page qui commence par un tableau commence par un paragraphe d'un point qui porte le saut de page.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var DARK = 0.6; // un fond plus sombre que cela garde le texte clair
  var BORDER = 6; // huitièmes de point : un trait de 0,75 point

  var tw = function (pt) { return Math.round(pt * 20); };
  var hex6 = function (c) { return c.map(function (v) { var n = Math.max(0, Math.min(255, Math.round(v * 255))); return (n < 16 ? '0' : '') + n.toString(16); }).join('').toUpperCase(); };
  var luminance = function (c) { return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; };
  var NONE = function (D) { return { style: D.BorderStyle.NONE, size: 0, color: 'auto' }; };
  var isTable = function (b) { return b.t === 'table' || b.t === 'cols'; };

  // Un paragraphe d'une hauteur fixe (d'au moins un point) : sépare deux tableaux, ferme une cellule, ou porte un saut de page.
  function spacer(D, height, pageBreak) {
    return new D.Paragraph({
      pageBreakBefore: pageBreak || undefined, spacing: { before: 0, after: 0, line: Math.max(20, tw(height)), lineRule: D.LineRuleType.EXACT }, children: [new D.TextRun({ text: '', size: 2 })]
    });
  }

  // Publipostage+ ne lit pas le retrait d'un tableau (`w:tblInd`) : un tableau qui ne commence pas à la marge commence par une colonne vide de la largeur de ce retrait (à moins de 1,5 point : rien).
  var MIN_LEAD_COLUMN = 1.5;
  var leadOf = function (from, ctx) { var gap = from - ctx.box.x0; return gap >= MIN_LEAD_COLUMN ? tw(gap) : 0; };
  function leadCell(D, width) {
    var none = NONE(D);
    return new D.TableCell({
      children: [spacer(D, 1)], width: { size: width, type: D.WidthType.DXA }, margins: { top: 0, bottom: 0, left: 0, right: 0 }, borders: { top: none, bottom: none, left: none, right: none }
    });
  }

  // Une cellule a toujours un paragraphe.
  var inCell = function (D, kids) { return kids.length ? kids : [new D.Paragraph({ children: [] })]; };

  // ---------- une image ----------

  function imageFor(ctx, b, prev, first, pageStart) {
    var D = ctx.D;
    var box = ctx.box;
    var w = b.x1 - b.x0;
    var h = b.y1 - b.y0;
    var centered = Math.abs((b.x0 + b.x1) / 2 - (box.x0 + box.x1) / 2) < 6;
    var indent = centered ? 0 : Math.max(0, b.x0 - box.x0);
    var fit = Math.min(1, Math.max(10, box.x1 - box.x0 - indent) / w, ctx.maxHeight / h);
    var before = (first || !prev) ? b.top - ctx.marginTop : b.top - prev.bottom;
    ctx.report.images += 1;
    return new D.Paragraph({
      alignment: centered ? D.AlignmentType.CENTER : D.AlignmentType.LEFT, indent: centered || !indent ? undefined : { left: tw(indent) }, pageBreakBefore: pageStart || undefined,
      spacing: { before: tw(Math.max(0, before)), after: tw(Math.max(0, b.gapAfter || 0)) },
      run: { size: 2 }, // une marque d'un point : la ligne de l'image n'a pas d'air sous elle (celle d'un texte de 10 points en ajoutait 4)
      children: [new D.ImageRun({
        type: b.file.type, data: b.file.data, transformation: { width: Math.max(1, Math.round(w * fit * 96 / 72)), height: Math.max(1, Math.round(h * fit * 96 / 72)) }
      })]
    });
  }

  // ---------- un tableau ----------

  function cellFor(ctx, c, t) {
    var D = ctx.D;
    var dark = !!c.fill && luminance(c.fill) < DARK;
    var flush = t.pad === 0; // un tableau sans bordure : ni marge ni retrait dans les cases, le texte est au bord
    var padX = flush ? 0 : NS.CELL.x;
    var padY = flush ? 0 : NS.CELL.y;
    var over = c.c0 === 0 ? Math.max(0, ctx.box.x0 - t.xs[0]) : 0; // un tableau qui dépasse la marge à gauche : sa première colonne est rognée, le texte reste à sa place
    var sub = Object.assign({}, ctx, { box: { x0: c.x0 + padX + over, x1: c.x1 - padX }, marginTop: c.y0 + padY, onDark: dark });
    var kids = inCell(D, NS.emitBlocks(sub, c.blocks, false));
    var span = c.c1 - c.c0;
    var rows = c.r1 - c.r0;
    return new D.TableCell({
      children: kids, columnSpan: span > 1 ? span : undefined, rowSpan: rows > 1 ? rows : undefined, width: { size: tw(c.x1 - c.x0), type: D.WidthType.DXA },
      margins: { top: tw(padY), bottom: tw(padY), left: tw(padX), right: tw(padX) },
      borders: t.borderless ? { top: NONE(D), bottom: NONE(D), left: NONE(D), right: NONE(D) } : undefined,
      shading: c.fill ? { type: D.ShadingType.CLEAR, fill: hex6(c.fill), color: 'auto' } : undefined, verticalAlign: D.VerticalAlign.TOP
    });
  }

  // Les marges d'un tableau : aucune (le texte est au bord de la case, ses retraits disent sa place) ou celles du niveau « Compact ».
  function tableMargins(D, flush) {
    var x = flush ? 0 : tw(NS.CELL.x);
    var y = flush ? 0 : tw(NS.CELL.y);
    return { marginUnitType: D.WidthType.DXA, top: y, bottom: y, left: x, right: x };
  }

  function tableFor(ctx, t) {
    var D = ctx.D;
    var lead = leadOf(t.box.x0, ctx);
    var widths = (lead ? [lead] : []).concat(t.xs.slice(1).map(function (x, i) { return tw(x - t.xs[i]); }));
    var over = Math.max(0, ctx.box.x0 - t.xs[0]);
    if (over && !lead) widths[0] = Math.max(tw(10), widths[0] - tw(over)); // Publipostage+ ne sait pas faire sortir un tableau de la marge (Word : retrait négatif)
    var rows = [];
    for (var i = 0; i < t.ys.length - 1; i++) {
      var cells = t.cells.filter(function (c) { return c.r0 === i; }).sort(function (a, b) { return a.c0 - b.c0; }).map(function (c) { return cellFor(ctx, c, t); });
      if (lead) cells.unshift(leadCell(D, lead));
      rows.push(new D.TableRow({ children: cells, height: { value: tw(t.ys[i + 1] - t.ys[i]), rule: D.HeightRule.ATLEAST } }));
    }
    ctx.report.tables += 1;
    var line = t.borderless ? NONE(D) : { style: D.BorderStyle.SINGLE, size: BORDER, color: '000000' };
    return new D.Table({
      rows: rows, columnWidths: widths, width: { size: widths.reduce(function (a, b) { return a + b; }, 0), type: D.WidthType.DXA }, layout: D.TableLayoutType.FIXED,
      borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
      margins: tableMargins(D, t.pad === 0) // Publipostage+ ne lit que les marges du tableau (« Sans marge », « Compact »)
    });
  }

  // ---------- des colonnes côte à côte ----------

  // Les bords des cellules : de la gauche de la première colonne (ou de son fond) à la droite de la page, chaque colonne gardant l'air qui la sépare de la suivante.
  function edgesOf(ctx, b) {
    var cols = b.cols;
    var edges = [];
    cols.forEach(function (c, i) {
      var front = c.fill ? c.fill.rect.x0 : c.box.x0;
      var prev = cols[i - 1];
      if (!i) edges.push(Math.max(ctx.box.x0, Math.min(front, c.box.x0)));
      else edges.push(prev.fill ? prev.fill.rect.x1 : (c.fill ? c.fill.rect.x0 : (prev.box.x1 + c.box.x0) / 2));
    });
    var last = cols[cols.length - 1];
    edges.push(Math.max(last.fill ? last.fill.rect.x1 : last.box.x1, Math.min(ctx.box.x1, last.box.x1 + 80)));
    return edges;
  }

  function colsFor(ctx, b) {
    var D = ctx.D;
    var edges = edgesOf(ctx, b);
    var none = { style: D.BorderStyle.NONE, size: 0, color: 'auto' };
    var cells = b.cols.map(function (c, i) {
      // Sans marge dans la case : le texte y est placé par les retraits de ses paragraphes (l'écart entre le bord de la case et celui de la colonne de texte).
      var sub = Object.assign({}, ctx, { box: { x0: edges[i], x1: edges[i + 1] }, marginTop: b.top, onDark: !!c.fill && luminance(c.fill.color) < DARK });
      var kids = inCell(D, NS.emitBlocks(sub, c.blocks, false));
      return new D.TableCell({
        children: kids, width: { size: tw(edges[i + 1] - edges[i]), type: D.WidthType.DXA }, verticalAlign: D.VerticalAlign.TOP,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        shading: c.fill ? { type: D.ShadingType.CLEAR, fill: hex6(c.fill.color), color: 'auto' } : undefined, borders: { top: none, bottom: none, left: none, right: none }
      });
    });
    ctx.report.columns += 1;
    var lead = leadOf(edges[0], ctx);
    var widths = (lead ? [lead] : []).concat(edges.slice(1).map(function (x, i) { return tw(x - edges[i]); }));
    if (lead) cells.unshift(leadCell(D, lead));
    return new D.Table({
      rows: [new D.TableRow({ children: cells })], columnWidths: widths, width: { size: widths.reduce(function (a, c) { return a + c; }, 0), type: D.WidthType.DXA }, layout: D.TableLayoutType.FIXED,
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none }, margins: tableMargins(D, true)
    });
  }

  // ---------- la suite des blocs ----------

  // L'espace entre un paragraphe (ou une image) et ce qui le suit quand Word n'en met pas : devant un tableau ou un filet, il va dans le paragraphe d'avant.
  var gapAfter = function (b, next) { return next && (isTable(next) || next.t === 'rule') ? Math.max(0, next.top - b.bottom) : 0; };

  // Les éléments du corps pour `blocks` : `pageStart` : le premier commence une page (saut de page).
  function emitBlocks(ctx, blocks, pageStart) {
    var D = ctx.D;
    var out = [];
    blocks.forEach(function (b, i) {
      var prev = i ? blocks[i - 1] : null;
      var next = blocks[i + 1];
      var starts = i === 0 && pageStart;
      if (b.t === 'rule') { out.push.apply(out, NS.ruleElements(ctx, b, prev, starts, isTable(prev || {}) ? spacer : null)); return; }
      if (!isTable(b)) {
        b.gapAfter = gapAfter(b, next);
        out.push(b.t === 'p' ? NS.paragraphFor(ctx, b, prev, i === 0, starts) : imageFor(ctx, b, prev, i === 0, starts));
        return;
      }
      if (prev && isTable(prev)) out.push(spacer(D, Math.max(0, b.top - prev.bottom)));
      else if (starts) out.push(spacer(D, 0, true));
      out.push(b.t === 'table' ? tableFor(ctx, b) : colsFor(ctx, b));
    });
    if (blocks.length && isTable(blocks[blocks.length - 1])) out.push(spacer(D, 0));
    return out;
  }

  NS.emitBlocks = emitBlocks;
}());

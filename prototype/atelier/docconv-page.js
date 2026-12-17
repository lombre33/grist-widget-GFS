// Des pages lues au modèle du document (« Ouvrir un PDF comme document dans Publipostage+ », lots 1 et 2) : la taille du corps, l'en-tête et le pied de page (les lignes qui se répètent en haut
// et en bas des pages), les marges, puis, page par page, les tableaux, les images, l'ordre de lecture, les colonnes côte à côte et les paragraphes. Script classique (`window.GfsDocConv`), sans bibliothèque.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var HEAD_ZONE = 0.09; // l'en-tête : le haut de la page, 9 %
  var FOOT_ZONE = 0.92; // le pied : au-delà de 92 % de la hauteur
  var PAGE_NUMBER = /^\s*(page\s*)?\d+(\s*(\/|sur)\s*\d+)?\s*$/i;

  // ---------- la taille du corps ----------

  // La taille la plus fréquente, pesée par le nombre de lettres.
  function bodySize(pages) {
    var weight = {};
    pages.forEach(function (pg) {
      pg.lines.forEach(function (l) {
        l.runs.forEach(function (r) { var k = Math.round(r.size * 2) / 2; weight[k] = (weight[k] || 0) + r.text.length; });
      });
    });
    var best = 0;
    var size = 11;
    Object.keys(weight).forEach(function (k) { if (weight[k] > best) { best = weight[k]; size = Number(k); } });
    return size;
  }

  // ---------- en-tête et pied de page ----------

  var edgeOf = function (pg, l) { return l.y < pg.h * HEAD_ZONE ? 'h' : (l.y > pg.h * FOOT_ZONE ? 'f' : null); };
  var shape = function (text) { return text.replace(/\d+/g, '#').trim(); };

  // Une ligne du haut ou du bas qui se répète sur au moins deux pages (les chiffres comptent pour un seul signe), ou un numéro de page, quitte le corps du texte.
  function takeEdges(pages) {
    var seen = {};
    pages.forEach(function (pg) {
      pg.lines.forEach(function (l) {
        var e = edgeOf(pg, l);
        if (!e) return;
        var key = e + shape(l.text);
        (seen[key] = seen[key] || {})[pg.n] = true;
      });
    });
    var many = pages.length >= 2;
    pages.forEach(function (pg) {
      pg.header = [];
      pg.footer = [];
      pg.lines = pg.lines.filter(function (l) {
        var e = edgeOf(pg, l);
        if (!e) return true;
        var repeated = many && Object.keys(seen[e + shape(l.text)]).length >= 2;
        if (!repeated && !(many && PAGE_NUMBER.test(l.text))) return true;
        (e === 'h' ? pg.header : pg.footer).push(l);
        return false;
      });
    });
    var firstWith = function (key) { var found = pages.filter(function (p) { return p[key].length; })[0]; return found ? found[key] : null; };
    return { header: firstWith('header'), footer: firstWith('footer') };
  }

  // ---------- les marges ----------

  var quantile = function (a, p) { var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; };

  // Les marges du texte : à gauche le 5e centile des débuts de ligne, à droite le 95e des fins ; en haut et en bas le texte le plus haut et le plus bas. Une marge que le texte seul
  // n'explique pas (un tableau ou une image plus large) est ramenée à celle de l'autre côté.
  function marginsOf(pages) {
    var x0s = [];
    var x1s = [];
    var tops = [];
    var bottoms = [];
    pages.forEach(function (pg) {
      if (!pg.lines.length) return;
      pg.lines.forEach(function (l) { x0s.push(l.x0); x1s.push(l.x1); });
      tops.push(Math.min.apply(null, pg.lines.map(NS.lineTop)));
      bottoms.push(Math.max.apply(null, pg.lines.map(NS.lineBottom)));
    });
    var w = pages[0].w;
    var h = pages[0].h;
    var m = { left: quantile(x0s, 0.05), right: w - quantile(x1s, 0.95), top: Math.min.apply(null, tops), bottom: h - Math.max.apply(null, bottoms) };
    if (m.right > Math.max(m.left * 1.6, 70)) m.right = m.left;
    if (m.bottom > Math.max(100, m.top * 1.6)) m.bottom = Math.max(m.top, 56);
    return m;
  }

  // ---------- une page ----------

  var MAX_COLUMNS = 4; // plus de colonnes que cela ne se posent pas côte à côte : elles se lisent l'une après l'autre
  var BACKDROP = 0.9; // un fond qui prend plus de 90 % de la page est le papier, pas une colonne colorée
  var byRow = function (a, b) { return a.y0 - b.y0 || a.x0 - b.x0; };

  function itemOf(l) { return { l: l, x0: l.x0, x1: l.x1, y0: NS.lineTop(l), y1: NS.lineBottom(l) }; }
  function blockItem(b, box) { return { block: b, x0: box.x0, x1: box.x1, y0: box.y0, y1: box.y1 }; }
  function tableItem(t) { t.top = t.box.y0; t.bottom = t.box.y1; return blockItem(t, t.box); }
  function picItem(pic) {
    var b = { t: 'img', file: pic.file, x0: pic.x0, x1: pic.x1, y0: pic.y0, y1: pic.y1, top: pic.y0, bottom: pic.y1 };
    return blockItem(b, pic);
  }

  // Le contenu de chaque case d'un tableau : ses paragraphes et ses images (`cell.blocks`).
  function cellBlocks(t, body, state) {
    t.cells.forEach(function (c) {
      var items = (c.lines || []).map(itemOf).concat((c.pics || []).map(picItem)).sort(byRow);
      var pad = t.pad === undefined ? NS.CELL.x : t.pad; // un tableau sans bordure n'a pas de marge dans ses cases : le texte arrive au bord
      c.blocks = NS.paragraphs(items, { x0: c.x0 + pad, x1: c.x1 - pad }, body);
      NS.markLists(c.blocks, state);
    });
  }

  // Le fond plein qui s'étend derrière une colonne (la colonne latérale colorée d'un CV) : le plus petit rectangle plein qui contient toute la colonne ; { color, rect }, ou null.
  function backdropOf(rects, area, box, top, bottom, page) {
    var size = function (r) { return (r.x1 - r.x0) * (r.y1 - r.y0); };
    var found = rects.filter(function (r) {
      return r.fill && r.x0 <= box.x0 + 2 && r.x1 >= box.x1 - 2 && r.y0 <= top + 2 && r.y1 >= bottom - 2 && size(r) < BACKDROP * page.w * page.h && r.x1 - r.x0 <= area.x1 - area.x0 + 2 * (box.x1 - box.x0);
    }).sort(function (a, b) { return size(a) - size(b); })[0];
    return found ? { color: found.fill, rect: found } : null;
  }

  // Des colonnes côte à côte : { t: 'cols', cols: [{ box, blocks, fill }], box, top, bottom }.
  function colsBlock(set, body, state, pg, area) {
    var cols = set.map(function (g) {
      var blocks = NS.paragraphs(g.items, g.box, body);
      NS.markLists(blocks, state);
      return { box: g.box, blocks: blocks };
    });
    var top = Math.min.apply(null, cols.map(function (c) { return c.blocks.length ? c.blocks[0].top : 1e9; }));
    var bottom = Math.max.apply(null, cols.map(function (c) { return c.blocks.length ? c.blocks[c.blocks.length - 1].bottom : -1e9; }));
    cols.forEach(function (c) { c.fill = backdropOf(pg.rects, area, c.box, top, bottom, pg); });
    return { t: 'cols', cols: cols, box: { x0: cols[0].box.x0, x1: cols[cols.length - 1].box.x1 }, top: top, bottom: bottom };
  }

  // Les blocs d'une page d'après ses groupes de lecture : les colonnes d'un même ensemble ne font qu'un bloc `cols` (si elles sont assez peu nombreuses).
  function placeGroups(groups, body, state, pg, area) {
    var blocks = [];
    var flat = false;
    var i = 0;
    while (i < groups.length) {
      var g = groups[i];
      var set = [g];
      i += 1;
      while (g.column && i < groups.length && groups[i].column && groups[i].set === g.set) { set.push(groups[i]); i += 1; }
      if (g.column && set.length <= MAX_COLUMNS) { blocks.push(colsBlock(set, body, state, pg, area)); continue; }
      flat = flat || g.column;
      set.forEach(function (one) { Array.prototype.push.apply(blocks, NS.paragraphs(one.items, one.box, body)); });
    }
    return { blocks: blocks, flat: flat };
  }

  // Les blocs d'une page, dans l'ordre de lecture : paragraphes, tableaux, images, colonnes côte à côte. `state` : { n }, le compte des listes numérotées du document.
  function pageBlocks(pg, body, box, state) {
    var lines = NS.takeNotes(NS.mergeScripts(pg.lines), pg);
    var found = NS.findTables(pg);
    var readable = NS.readableTables(found, lines);
    readable.forEach(function (t) { t.rules.forEach(function (r) { if (r.source) r.source.used = true; }); });
    NS.underlines(lines, pg.rules);
    var inRules = NS.intoTables(lines, readable);
    var pics = NS.picsIntoTables(pg.pics, readable);
    var ruled = NS.withContent(readable);
    var grids = NS.textGrids(inRules, box);
    var free = grids.free;
    var tables = ruled.concat(grids.tables);
    tables.forEach(function (t) { cellBlocks(t, body, state); });
    var groups = NS.readingOrder(free.map(itemOf).concat(tables.map(tableItem), pics.map(picItem)), body, box);
    var placed = placeGroups(groups, body, state, pg, box);
    var holes = found.filter(function (t) { return readable.indexOf(t) < 0; }).map(function (t) { return t.box; });
    placed.blocks = NS.withRules(placed.blocks, pg.rules, box, holes);
    placed.blocks.forEach(function (b) { b.pageIndex = pg.n - 1; });
    return { n: pg.n, w: pg.w, h: pg.h, blocks: placed.blocks, columns: placed.flat, tablesLost: found.length - ruled.length, tables: tables.length, images: pics.length };
  }

  // Les paragraphes du corps du texte (hors cases de tableau), colonnes comprises : ceux qui peuvent être des titres.
  function bodyParagraphs(blocks, out) {
    blocks.forEach(function (b) {
      if (b.t === 'p') out.push(b); else if (b.t === 'cols') b.cols.forEach(function (c) { bodyParagraphs(c.blocks, out); });
    });
    return out;
  }

  // Le modèle : { body, w, h, margins, header, footer, pages: [{ n, w, h, blocks, columns, tablesLost }] }. `pages` : les pages lues (docconv-read.js), modifiées (l'en-tête et le pied en sortent).
  function analyse(pages) {
    var body = bodySize(pages);
    var edges = takeEdges(pages);
    var margins = marginsOf(pages);
    var box = { x0: margins.left, x1: pages[0].w - margins.right };
    var model = { body: body, w: pages[0].w, h: pages[0].h, margins: margins, header: edges.header, footer: edges.footer, pages: [] };
    var state = { n: 0 };
    pages.forEach(function (pg) { model.pages.push(pageBlocks(pg, body, box, state)); });
    var all = [];
    var flow = [];
    model.pages.forEach(function (pg) { bodyParagraphs(pg.blocks, all); Array.prototype.push.apply(flow, pg.blocks); });
    NS.markHeadings(all, body);
    NS.markLists(flow, state);
    model.margins.top = Math.min(model.margins.top, Math.min.apply(null, flow.map(function (b) { return b.top; }).filter(isFinite)));
    return model;
  }

  NS.analyse = analyse;
}());

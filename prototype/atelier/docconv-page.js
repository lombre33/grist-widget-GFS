// Des pages lues au modèle du document (« Ouvrir un PDF comme document dans Publipostage+ », lot 1) : la taille du corps, l'en-tête et le pied de page (les lignes qui se répètent en haut et
// en bas des pages), les marges, puis, page par page, l'ordre de lecture et les paragraphes. Script classique (`window.GfsDocConv`), sans bibliothèque.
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

  function itemOf(l) { return { l: l, x0: l.x0, x1: l.x1, y0: NS.lineTop(l), y1: NS.lineBottom(l) }; }

  // Les paragraphes d'une page, dans l'ordre de lecture ; `columns` : la page a des colonnes (remises à la suite).
  function pageBlocks(pg, body, box) {
    var lines = NS.mergeScripts(pg.lines);
    NS.underlines(lines, pg.rules);
    var groups = NS.readingOrder(lines.map(itemOf), body, box);
    var blocks = [];
    groups.forEach(function (g) { Array.prototype.push.apply(blocks, NS.paragraphs(g.items, g.box, body)); });
    blocks.forEach(function (b) { b.pageIndex = pg.n - 1; });
    return { n: pg.n, w: pg.w, h: pg.h, blocks: blocks, columns: groups.some(function (g) { return g.column; }) };
  }

  // Le modèle : { body, w, h, margins, header, footer, pages: [{ n, w, h, blocks, columns }] }. `pages` : les pages lues (docconv-read.js), modifiées (l'en-tête et le pied en sortent).
  function analyse(pages) {
    var body = bodySize(pages);
    var edges = takeEdges(pages);
    var margins = marginsOf(pages);
    var box = { x0: margins.left, x1: pages[0].w - margins.right };
    var model = { body: body, w: pages[0].w, h: pages[0].h, margins: margins, header: edges.header, footer: edges.footer, pages: [] };
    pages.forEach(function (pg) { model.pages.push(pageBlocks(pg, body, box)); });
    var all = [];
    model.pages.forEach(function (pg) { Array.prototype.push.apply(all, pg.blocks); });
    NS.markHeadings(all, body);
    NS.markLists(all);
    return model;
  }

  NS.analyse = analyse;
}());

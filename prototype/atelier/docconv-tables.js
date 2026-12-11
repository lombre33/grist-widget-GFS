// Les tableaux à bordures d'une page (« Ouvrir un PDF comme document dans Publipostage+ », lot 2) : les traits fins (et les cadres tracés) qui se touchent forment une grille ; les rangées
// et les colonnes sont les positions où les traits se répètent ; une case est fermée à droite et en bas par un trait (sinon elle fusionne avec la voisine) ; un fond plein sous la case
// la colore ; un bandeau plein posé contre le haut de la grille est une rangée de plus. Script classique (`window.GfsDocConv`), sans bibliothèque.
//
// Une grille dont une ligne de texte déborde de sa case, ou qui a trop de traits (un dessin, une carte), n'est pas reprise : la page garde son texte, le compte rendu dit le tableau perdu.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var TOUCH = 1.5; // points : deux traits qui se touchent à cet écart près se suivent
  var SNAP = 1.8; // points : des traits posés à cet écart près sont sur la même ligne
  var CLOSE = 2; // points : un trait longe le bord d'une case à cet écart près
  var MAX_RULES = 1500; // au-delà, la page dessine, elle ne tabule
  var MIN_WIDTH = 30;
  var MIN_HEIGHT = 12;
  var BAND_MIN = 8; // un bandeau plein mesure de 8 à 80 points de haut
  var BAND_MAX = 80;
  var WHITE = 0.97;
  var FRAME = 0.6; // un cadre d'une case plus haut que 60 % de la page est un filet de page

  var isWhite = function (c) { return c[0] > WHITE && c[1] > WHITE && c[2] > WHITE; };

  // Les traits de la page, avec les quatre côtés de chaque cadre tracé (un rectangle sans fond).
  function gridRules(pg) {
    var rules = pg.rules.map(function (r) { return { h: r.h, v: r.v, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, source: r }; });
    pg.rects.forEach(function (r) {
      if (!r.stroked || r.x1 - r.x0 <= 12 || r.y1 - r.y0 <= 8 || r.points < 4) return;
      rules.push({ h: true, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y0 }, { h: true, x0: r.x0, x1: r.x1, y0: r.y1, y1: r.y1 });
      rules.push({ v: true, x0: r.x0, x1: r.x0, y0: r.y0, y1: r.y1 }, { v: true, x0: r.x1, x1: r.x1, y0: r.y0, y1: r.y1 });
    });
    return rules;
  }

  // Les groupes de traits qui se touchent (composantes connexes).
  function groupsOf(rules) {
    var parent = rules.map(function (r, i) { return i; });
    var find = function (i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    var touch = function (a, b) { return a.x0 - TOUCH <= b.x1 && b.x0 - TOUCH <= a.x1 && a.y0 - TOUCH <= b.y1 && b.y0 - TOUCH <= a.y1; };
    for (var i = 0; i < rules.length; i++) {
      for (var j = i + 1; j < rules.length; j++) { if (touch(rules[i], rules[j])) parent[find(i)] = find(j); }
    }
    var by = {};
    rules.forEach(function (r, i) { (by[find(i)] = by[find(i)] || []).push(r); });
    return Object.keys(by).map(function (k) { return by[k]; });
  }

  // Les positions où des valeurs se répètent (à SNAP près) : la moyenne de chaque paquet, rangée.
  function cluster(values) {
    var out = [];
    values.slice().sort(function (a, b) { return a - b; }).forEach(function (v) {
      var last = out[out.length - 1];
      if (!last || v - last.max > SNAP) out.push({ max: v, sum: v, n: 1 }); else { last.max = v; last.sum += v; last.n += 1; }
    });
    return out.map(function (c) { return c.sum / c.n; });
  }

  // Un bandeau plein (en-tête sans trait) posé contre le haut de la grille : une rangée de plus. Rend les rectangles qui le font, ou null.
  function bandOf(rects, xs, top) {
    var left = xs[0];
    var right = xs[xs.length - 1];
    var band = rects.filter(function (r) {
      return r.fill && r.y1 - r.y0 > BAND_MIN && r.y1 - r.y0 < BAND_MAX && Math.abs(r.y1 - top) < 3 && r.x0 >= left - 4 && r.x1 <= right + 4 && r.x1 - r.x0 > 6;
    }).sort(function (a, b) { return a.x0 - b.x0; });
    var covered = band.reduce(function (sum, r) { return sum + r.x1 - r.x0; }, 0);
    return band.length && covered >= 0.9 * (right - left) ? band : null;
  }

  // Les cases : une case s'étend à droite et en bas jusqu'au trait qui la ferme.
  function cellsOf(xs, ys, h, v, band) {
    var hasV = function (x, ya, yb) { return v.some(function (r) { return Math.abs(r.x0 - x) < CLOSE && r.y0 <= ya + CLOSE && r.y1 >= yb - CLOSE; }); };
    var hasH = function (y, xa, xb) { return h.some(function (r) { return Math.abs(r.y0 - y) < CLOSE && r.x0 <= xa + CLOSE && r.x1 >= xb - CLOSE; }); };
    var cells = [];
    var taken = {};
    for (var i = 0; i < ys.length - 1; i++) {
      for (var j = 0; j < xs.length - 1; j++) {
        if (taken[i + ',' + j]) continue;
        if (band && i === 0) {
          taken[i + ',' + j] = true;
          var piece = band.filter(function (r) { return Math.abs(r.x0 - xs[j]) < 4; })[0] || band[0];
          cells.push({ r0: 0, r1: 1, c0: j, c1: j + 1, x0: xs[j], x1: xs[j + 1], y0: ys[0], y1: ys[1], fill: piece.fill });
          continue;
        }
        var j1 = j + 1;
        while (j1 < xs.length - 1 && !hasV(xs[j1], ys[i], ys[i + 1])) j1++;
        var i1 = i + 1;
        while (i1 < ys.length - 1 && !hasH(ys[i1], xs[j], xs[j1])) i1++;
        for (var a = i; a < i1; a++) { for (var b = j; b < j1; b++) taken[a + ',' + b] = true; }
        cells.push({ r0: i, r1: i1, c0: j, c1: j1, x0: xs[j], x1: xs[j1], y0: ys[i], y1: ys[i1] });
      }
    }
    return cells;
  }

  // Le fond d'une case : le plus petit rectangle plein, posé dans le tableau, qui recouvre le centre de la case et au moins 60 % de sa surface (un fond de case, de rangée ou de colonne).
  function fillCells(cells, rects, box) {
    var size = function (r) { return (r.x1 - r.x0) * (r.y1 - r.y0); };
    var within = rects.filter(function (r) {
      return r.fill && r.x1 - r.x0 > 2.6 && r.y1 - r.y0 > 2.6 && r.x0 >= box.x0 - 3 && r.x1 <= box.x1 + 3 && r.y0 >= box.y0 - 3 && r.y1 <= box.y1 + 3;
    });
    cells.forEach(function (c) {
      if (c.fill) return;
      var cx = (c.x0 + c.x1) / 2;
      var cy = (c.y0 + c.y1) / 2;
      var area = (c.x1 - c.x0) * (c.y1 - c.y0);
      var found = within.filter(function (r) { return cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1 && size(r) >= 0.6 * area; }).sort(function (a, b) { return size(a) - size(b); })[0];
      if (found && !isWhite(found.fill)) c.fill = found.fill;
    });
  }

  function tableOf(group, rects) {
    var h = group.filter(function (r) { return r.h; });
    var v = group.filter(function (r) { return r.v; });
    if (h.length < 2 || v.length < 2) return null;
    var ys = cluster(h.map(function (r) { return r.y0; }));
    var xs = cluster(v.map(function (r) { return r.x0; }));
    if (ys.length < 2 || xs.length < 2) return null;
    var band = bandOf(rects, xs, ys[0]);
    if (band) ys.unshift(Math.min.apply(null, band.map(function (r) { return r.y0; })));
    var box = { x0: xs[0], x1: xs[xs.length - 1], y0: ys[0], y1: ys[ys.length - 1] };
    if (box.x1 - box.x0 < MIN_WIDTH || box.y1 - box.y0 < MIN_HEIGHT) return null;
    var cells = cellsOf(xs, ys, h, v, band);
    fillCells(cells, rects, box);
    return { t: 'table', xs: xs, ys: ys, cells: cells, box: box, rules: group };
  }

  // Un cadre d'une seule case qui prend la page (un filet de page) n'est pas un tableau.
  var pageFrame = function (t, pg) { return t.xs.length === 2 && t.ys.length === 2 && t.box.y1 - t.box.y0 > FRAME * pg.h; };

  // Les grilles de la page : [{ t: 'table', xs, ys, cells, box, rules }]. `rules` : les traits du tableau (ils ne soulignent rien).
  function findTables(pg) {
    var rules = gridRules(pg);
    if (rules.length > MAX_RULES || !rules.length) return [];
    return groupsOf(rules).map(function (g) { return tableOf(g, pg.rects); }).filter(function (t) { return t && !pageFrame(t, pg); });
  }

  // ---------- le texte dans les cases ----------

  var centre = function (l) { return { x: (l.x0 + l.x1) / 2, y: l.y - 0.3 * l.size }; };
  var inside = function (t, c) { return c.x >= t.box.x0 - 2 && c.x <= t.box.x1 + 2 && c.y >= t.box.y0 - 2 && c.y <= t.box.y1 + 2; };
  var cellAt = function (t, c) { return t.cells.filter(function (k) { return c.x >= k.x0 - 1 && c.x <= k.x1 + 1 && c.y >= k.y0 - 1 && c.y <= k.y1 + 1; })[0]; };

  // Les grilles dont aucune ligne ne déborde de sa case (une ligne dans la grille qui n'est dans aucune case, ou plus large que sa case : ce n'est pas un tableau).
  function readable(tables, lines) {
    return tables.filter(function (t) {
      return !lines.some(function (l) {
        var c = centre(l);
        if (!inside(t, c)) return false;
        var cell = cellAt(t, c);
        return !cell || l.x1 - l.x0 > cell.x1 - cell.x0 + 3;
      });
    });
  }

  // Range chaque ligne dans la case qui la contient (`cell.lines`) ; rend les lignes hors tableau.
  function intoTables(lines, tables) {
    var free = [];
    lines.forEach(function (l) {
      var c = centre(l);
      var t = tables.filter(function (k) { return inside(k, c); })[0];
      var cell = t && cellAt(t, c);
      if (cell) (cell.lines = cell.lines || []).push(l); else free.push(l);
    });
    return free;
  }

  // Les grilles qui portent du texte ou une image : une grille sans rien dedans est un dessin (le quadrillage d'un graphique), pas un tableau. À appeler après `intoTables` et `picsIntoTables`.
  function withContent(tables) {
    return tables.filter(function (t) { return t.cells.some(function (c) { return (c.lines && c.lines.length) || (c.pics && c.pics.length); }); });
  }

  // Range chaque image dans la case qui la contient (`cell.pics`) ; rend les images hors tableau.
  function picsIntoTables(pics, tables) {
    return pics.filter(function (pic) {
      var c = { x: (pic.x0 + pic.x1) / 2, y: (pic.y0 + pic.y1) / 2 };
      var t = tables.filter(function (k) { return inside(k, c); })[0];
      var cell = t && cellAt(t, c);
      if (cell) (cell.pics = cell.pics || []).push(pic);
      return !cell;
    });
  }

  NS.findTables = findTables;
  NS.withContent = withContent;
  NS.picsIntoTables = picsIntoTables;
  NS.readableTables = readable;
  NS.intoTables = intoTables;
}());

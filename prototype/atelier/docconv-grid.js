// Les tableaux sans bordure (« Ouvrir un PDF comme document dans Publipostage+ », lot 3) : des rangées de petits textes alignés en colonnes, sans un seul trait (le tableau récapitulatif d'un
// guide, les lignes « Nom : ____ » d'un formulaire, un sommaire à numéros de page), deviennent un vrai tableau sans bordure, colonne par colonne. Avant, ces lignes se lisaient en paragraphes à
// tabulations ; l'importeur de Publipostage+ ne fait des colonnes que d'un paragraphe sans retrait et dont les textes tiennent dans l'écart des crans (mesuré à l'estime) : le reste devenait
// « tabulations de largeur standard » et les colonnes disparaissaient. Script classique (`window.GfsDocConv`), sans bibliothèque.
//
// Une rangée est une suite de lignes sur la même ligne de base (docconv-read.js les coupe aux gouttières). Des rangées qui se suivent, de même forme et alignées (début ou fin de colonne à
// 3 points près), font un tableau : `{ t: 'table', xs, ys, cells, box, borderless: true, pad: 0 }`, de la même forme que celui des grilles à filets (docconv-tables.js), lu et écrit par le
// même chemin. Les bords de colonne tombent là où le texte commence (colonne à gauche) ou finit (colonne à droite) : sans marge dans les cases, le texte arrive à la même place que dans le PDF.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var SAME_ROW = 0.2; // fois la taille : l'écart de ligne de base de deux lignes d'une même rangée
  var MAX_PITCH = 3; // fois la taille : au-delà, deux rangées ne se suivent plus
  var TOLERANCE = 3; // points : l'écart toléré entre les débuts (ou les fins) d'une même colonne
  var SHORT_CELL = 30; // caractères, en moyenne : des textes plus longs sont des colonnes de texte, pas des cases
  var MAX_COLUMNS = 8;
  var MIN_ROWS = 2; // une rangée seule n'est pas un tableau : elle reste un paragraphe à tabulations
  var SAME_SIZE = 0.6; // points : la taille d'une ligne qui prolonge une colonne
  var NEXT_LINE = 1.35; // fois l'écart entre rangées : au-delà, la ligne d'à côté n'est plus la suivante
  var AGREE = 0.7; // la part des rangées qui s'alignent sur le même bord pour que la colonne ait un bord
  var MARKER = /^(?:\(?\d{1,3}[.)]|\(?[a-z][.)]|[ivxIVX]{1,5}[.)]|[•▪◦●○■□‣⁃·∙–—\-*o]|[\uF000-\uF0FF])$/;

  var span = function (a, from) { return a.reduce(function (m, v) { return Math.min(m, v[from]); }, 1e9); };
  var reach = function (a, to) { return a.reduce(function (m, v) { return Math.max(m, v[to]); }, -1e9); };

  // ---------- les rangées ----------

  // Les lignes sur une même ligne de base, de gauche à droite, de haut en bas : [{ y, size, lines }].
  function rowsOf(lines) {
    var sorted = lines.slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; });
    var rows = [];
    sorted.forEach(function (l) {
      var row = rows[rows.length - 1];
      if (row && Math.abs(row.y - l.y) < SAME_ROW * Math.max(row.size, l.size)) { row.lines.push(l); row.size = Math.max(row.size, l.size); } else rows.push({ y: l.y, size: l.size, lines: [l] });
    });
    rows.forEach(function (r) { r.lines.sort(function (a, b) { return a.x0 - b.x0; }); });
    return rows;
  }

  // Une rangée qui peut être celle d'un tableau : au moins deux morceaux qui ne se chevauchent pas, et qui ne commence pas par une puce ou un numéro seul (une liste).
  function isCandidate(r) {
    var ls = r.lines;
    if (ls.length < 2 || ls.length > MAX_COLUMNS || ls[0].bullet !== undefined || MARKER.test(ls[0].text.trim())) return false;
    return ls.every(function (l, i) { return !i || l.x0 >= ls[i - 1].x1; });
  }

  // Les suites de rangées candidates qui se suivent de près.
  function runsOf(rows) {
    var runs = [];
    var cur = [];
    var flush = function () { if (cur.length) runs.push(cur); cur = []; };
    rows.forEach(function (r) {
      if (!isCandidate(r)) { flush(); return; }
      var prev = cur[cur.length - 1];
      if (prev && r.y - prev.y > MAX_PITCH * Math.max(r.size, prev.size)) flush();
      cur.push(r);
    });
    flush();
    return runs;
  }

  // ---------- les colonnes ----------

  // Le nombre de morceaux le plus fréquent des rangées de la suite (le plus grand à égalité).
  function usualCount(run) {
    var counts = {};
    run.forEach(function (r) { counts[r.lines.length] = (counts[r.lines.length] || 0) + 1; });
    return Number(Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || b - a; })[0]);
  }

  // Le bord d'une colonne : 'left' quand la plupart des débuts tombent au même endroit, 'right' quand ce sont les fins, null sinon. Une seule rangée : à droite si elle touche la marge.
  function edgeOf(lines, box) {
    if (lines.length === 1) return Math.abs(lines[0].x1 - box.x1) <= TOLERANCE && lines[0].x0 > box.x0 + 2 * TOLERANCE ? 'right' : 'left';
    var near = function (key) {
      var s = lines.map(function (l) { return l[key]; }).sort(function (a, b) { return a - b; });
      var mid = s[Math.floor(s.length / 2)];
      return s.filter(function (v) { return Math.abs(v - mid) <= TOLERANCE; }).length / s.length;
    };
    if (near('x0') >= AGREE) return 'left';
    return near('x1') >= AGREE ? 'right' : null;
  }

  // Les colonnes d'après les rangées de la forme habituelle : [{ x0, x1, edge }] ou null quand elles se chevauchent ou n'ont aucun bord.
  function columnsOf(run, box) {
    var n = usualCount(run);
    var full = run.filter(function (r) { return r.lines.length === n; });
    if (n < 2) return null;
    var cols = [];
    for (var j = 0; j < n; j++) {
      var ls = full.map(function (r) { return r.lines[j]; });
      var col = { x0: span(ls, 'x0'), x1: reach(ls, 'x1'), edge: edgeOf(ls, box) };
      if (!col.edge || (cols.length && cols[cols.length - 1].x1 >= col.x0 - 1)) return null;
      cols.push(col);
    }
    return cols;
  }

  // Les colonnes où tombe un morceau : de la première qu'il touche à la dernière, ou null quand il n'en touche aucune.
  function reaching(cols, l) {
    var first = -1;
    var last = -1;
    cols.forEach(function (c, j) {
      if (l.x0 < c.x1 + 1 && l.x1 > c.x0 - 1) { if (first < 0) first = j; last = j; }
    });
    return first < 0 ? null : { c0: first, c1: last + 1 };
  }

  // Les cases de chaque rangée, une par morceau (qui peut s'étendre sur plusieurs colonnes), et une vide pour chaque colonne que la rangée n'atteint pas : [[{ c0, c1, l }]] ou null.
  function placeAll(run, cols) {
    var out = [];
    for (var i = 0; i < run.length; i++) {
      var row = [];
      var at = 0;
      var lines = run[i].lines;
      for (var k = 0; k < lines.length; k++) {
        var hit = reaching(cols, lines[k]);
        if (!hit || hit.c0 < at) return null;
        for (; at < hit.c0; at++) row.push({ c0: at, c1: at + 1 });
        row.push({ c0: hit.c0, c1: hit.c1, l: lines[k] });
        at = hit.c1;
      }
      for (; at < cols.length; at++) row.push({ c0: at, c1: at + 1 });
      out.push(row);
    }
    return out;
  }

  // ---------- les bords du tableau ----------

  // Les limites verticales des colonnes : le texte d'une colonne à gauche commence au bord de sa case, celui d'une colonne à droite y finit ; entre une colonne à droite et une colonne à gauche
  // le bord est celui de la première (la seconde se décale par un retrait) ; entre deux colonnes sans bord imposé, au milieu de l'écart.
  function edgesOf(cols, placed, box) {
    cols.forEach(function (c, j) {
      var mine = [];
      placed.forEach(function (row) { row.forEach(function (p) { if (p.l && p.c0 === j) mine.push(p.l); }); });
      c.left = mine.length ? span(mine, 'x0') : c.x0;
      c.right = mine.length ? reach(mine, 'x1') : c.x1;
    });
    var xs = [cols[0].left];
    for (var j = 0; j < cols.length - 1; j++) {
      var a = cols[j];
      var b = cols[j + 1];
      xs.push(a.edge === 'right' ? a.right : (b.edge === 'left' ? b.left : (a.right + b.left) / 2));
    }
    var last = cols[cols.length - 1];
    xs.push(last.edge === 'right' ? last.right : Math.max(last.right, box.x1));
    return xs;
  }

  // Toute ligne tient-elle dans ses cases ? (à un demi-point près)
  function fits(placed, xs) {
    return placed.every(function (row) { return row.every(function (p) { return !p.l || (p.l.x0 >= xs[p.c0] - 0.5 && p.l.x1 <= xs[p.c1] + 0.5); }); }) && xs.every(function (x, i) { return !i || x > xs[i - 1] + 1; });
  }

  // ---------- un tableau ----------

  function tableOf(run, box) {
    var cols = columnsOf(run, box);
    var placed = cols && placeAll(run, cols);
    if (!placed) return null;
    var xs = edgesOf(cols, placed, box);
    var ys = run.map(function (r) { return span(r.lines.map(function (l) { return { v: NS.lineTop(l) }; }), 'v'); });
    ys.push(reach(run[run.length - 1].lines.map(function (l) { return { v: NS.lineBottom(l) }; }), 'v'));
    if (!fits(placed, xs) || ys.some(function (y, i) { return i && y <= ys[i - 1] + 1; })) return null;
    var cells = [];
    placed.forEach(function (row, i) {
      row.forEach(function (p) { cells.push({ r0: i, r1: i + 1, c0: p.c0, c1: p.c1, x0: xs[p.c0], x1: xs[p.c1], y0: ys[i], y1: ys[i + 1], lines: p.l ? [p.l] : [] }); });
    });
    return { t: 'table', xs: xs, ys: ys, cells: cells, box: { x0: xs[0], x1: xs[xs.length - 1], y0: ys[0], y1: ys[ys.length - 1] }, rules: [], borderless: true, pad: 0, cols: cols };
  }

  // Une colonne de texte qui se prolonge au-dessus ou au-dessous de la suite (une colonne latérale de CV, des colonnes de texte dont deux lignes tombent sur la même ligne de base) n'est pas un
  // tableau : une ligne de la même taille, à un interligne de la première ou de la dernière rangée, qui commence ou finit au bord d'une colonne, la prolonge.
  function continued(run, cols, lines) {
    var pitches = run.slice(1).map(function (r, i) { return r.y - run[i].y; }).sort(function (a, b) { return a - b; });
    var pitch = pitches[Math.floor(pitches.length / 2)];
    var first = run[0];
    var last = run[run.length - 1];
    var mine = [];
    run.forEach(function (r) { Array.prototype.push.apply(mine, r.lines); });
    return lines.some(function (l) {
      if (mine.indexOf(l) >= 0 || Math.abs(l.size - first.size) > SAME_SIZE) return false;
      var near = function (gap) { return gap > 0.3 * pitch && gap <= NEXT_LINE * pitch; };
      if (!near(first.y - l.y) && !near(l.y - last.y)) return false;
      return cols.some(function (c) { return c.edge === 'left' ? Math.abs(l.x0 - c.x0) <= TOLERANCE : Math.abs(l.x1 - c.x1) <= TOLERANCE; });
    });
  }

  // Des textes courts : la longueur moyenne des morceaux ne dépasse pas SHORT_CELL.
  function shortText(run) {
    var chars = 0;
    var count = 0;
    run.forEach(function (r) { r.lines.forEach(function (l) { chars += l.text.length; count += 1; }); });
    return chars / count <= SHORT_CELL;
  }

  // Les lignes libres d'une page (hors tableaux à filets) : { tables (sans bordure), free (les lignes qui restent) }. `box` : la zone de texte de la page, { x0, x1 }.
  function textGrids(lines, box) {
    var tables = [];
    var used = [];
    runsOf(rowsOf(lines)).forEach(function (run) {
      var t = run.length >= MIN_ROWS && shortText(run) && tableOf(run, box);
      if (!t || continued(run, t.cols, lines)) return;
      delete t.cols;
      tables.push(t);
      run.forEach(function (r) { Array.prototype.push.apply(used, r.lines); });
    });
    return { tables: tables, free: lines.filter(function (l) { return used.indexOf(l) < 0; }) };
  }

  NS.textGrids = textGrids;
}());

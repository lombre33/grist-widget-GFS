// Des lignes aux paragraphes (« Ouvrir un PDF comme document dans Publipostage+ », lot 1) : quelles lignes n'en font qu'un, son alignement (gauche, centré, droite, justifié), ses retraits,
// les listes (puces et numéros), les titres. Script classique (`window.GfsDocConv`), sans bibliothèque. Un bloc déjà fait (`block` : tableau, image) passe tel quel, entre deux paragraphes.
//
// Une ligne rejoint le paragraphe en cours quand elle a la même taille et que l'écart avec la précédente ne dépasse pas 1,25 fois celui des deux premières lignes (1,65 fois sa taille
// pour la deuxième). Une ligne qui commence par une puce ou un numéro ouvre toujours un paragraphe. Une ligne qui finit loin avant la marge ne se prolonge pas.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var BULLET = /^(?:[•▪◦●○■□‣⁃·∙–—\-*o]|[\uF000-\uF0FF])\s+\S/;
  var BULLET_MARK = /^\s*(?:[•▪◦●○■□‣⁃·∙–—\-*o]|[\uF000-\uF0FF])\s*/;
  var NUMBER = /^(\(?\d{1,3}[.)]|\(?[a-z][.)]|[ivxIVX]{1,5}[.)])\s+\S/;
  var NUMBER_MARK = /^\s*\S+\s+/;
  var BIG = 1.12; // une ligne plus grande que le corps de 12 % n'est pas une ligne de liste
  var SHORT_LINE = 30; // caractères : une ligne plus courte, qui finit loin de la marge, ne se prolonge pas
  var HEADING = 1.18; // un titre est plus grand que le corps de 18 %, ou en gras et plus grand de 8 %
  var HEADING_BOLD = 1.08;

  var median = function (a) { var s = a.slice().sort(function (p, q) { return p - q; }); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  var top = function (l) { return l.y - 0.82 * l.size; };
  var bottom = function (l) { return l.y + 0.28 * l.size; };

  // ---------- les lignes d'un même paragraphe ----------

  // Deux morceaux de la même ligne de base (coupés à une gouttière) ne font qu'une ligne, avec une tabulation.
  function rowsOf(items) {
    var rows = [];
    items.forEach(function (it) {
      var prev = rows[rows.length - 1];
      if (prev && prev.l && it.l && Math.abs(prev.l.y - it.l.y) < 0.2 * Math.max(prev.l.size, it.l.size) && it.l.x0 > prev.l.x1) {
        prev.tabbed = (prev.tabbed || []).concat([it.l]);
        prev.x1 = Math.max(prev.x1, it.x1);
      } else rows.push(it);
    });
    return rows;
  }

  function listOf(l, body) {
    if (l.size >= body * BIG) return null;
    if (l.bullet !== undefined) return { kind: 'bullet', x: l.bullet, drawn: true };
    var t = l.text.trim();
    if (BULLET.test(l.text.replace(/^\s+/, '')) || /^[\uF000-\uF0FF]/.test(t)) return { kind: 'bullet' };
    if (NUMBER.test(t) && !/^\d+\.\d/.test(t)) return { kind: 'number' };
    return null;
  }

  // La ligne précédente finit-elle seule ? Elle finit loin avant la marge (de plus de 35 % de la largeur, ou de plus de 18 % quand elle est courte) et la suivante repart du même bord :
  // un bloc de lignes courtes (adresse, signature, éléments sans puce) ou des paragraphes d'une ligne, pas un paragraphe qui se prolonge.
  function endsAlone(cur, prev, l, box, body) {
    var width = box.x1 - box.x0;
    var sameStart = l.x0 - box.x0 < 2 || Math.abs(l.x0 - prev.x0) < 2;
    var short = box.x1 - prev.x1;
    if (cur.list || !sameStart || short <= 0.18 * width) return false;
    return short > 0.35 * width || (prev.text.length < SHORT_LINE && l.size < body * BIG);
  }

  // La ligne prolonge-t-elle le paragraphe `cur` ?
  function joins(cur, it, box, body) {
    if (!cur || it.tabbed || cur.tabbed) return false;
    var l = it.l;
    var prev = cur.lines[cur.lines.length - 1];
    var pitch = l.y - prev.y;
    var lead = cur.lines.length > 1 ? cur.lines[1].y - cur.lines[0].y : null;
    var limit = lead ? lead * 1.25 : 1.65 * l.size;
    var hanging = cur.list ? l.x0 > cur.lines[0].x0 - 0.5 : true;
    return Math.abs(l.size - prev.size) < 0.6 && pitch > 0 && pitch <= limit && hanging && !endsAlone(cur, prev, l, box, body);
  }

  // Retire le marqueur (puce ou numéro) de la première ligne : la liste du document le refait.
  function withoutMark(line, list) {
    var m = line.text.match(list.kind === 'bullet' ? BULLET_MARK : NUMBER_MARK);
    var cut = m ? m[0].length : 0;
    if (!cut) return line;
    var runs = [];
    var left = cut;
    line.runs.forEach(function (r) {
      if (left >= r.text.length) { left -= r.text.length; return; }
      if (left > 0) { runs.push(Object.assign({}, r, { text: r.text.slice(left), px: r.px.slice(left), virt: r.virt.slice(left) })); left = 0; } else runs.push(r);
    });
    return Object.assign({}, line, { runs: runs, text: runs.map(function (r) { return r.text; }).join('') });
  }

  // Où commence le texte d'un point de liste (après son marqueur) : la première lettre, ou le début de la ligne.
  function textStart(line) {
    var run = line.runs[0];
    return run && run.px && run.px.length ? run.px[0][0] : line.x0;
  }

  function paragraphsOf(items, box, body) {
    var blocks = [];
    var cur = null;
    rowsOf(items).forEach(function (it) {
      if (it.block) {
        if (cur) blocks.push(cur);
        cur = null;
        blocks.push(it.block);
        return;
      }
      var list = listOf(it.l, body);
      if (!list && joins(cur, it, box, body)) { cur.lines.push(it.l); return; }
      if (cur) blocks.push(cur);
      cur = { t: 'p', lines: [it.l], list: list ? { kind: list.kind, x: list.drawn ? list.x : it.l.x0 } : null, tabbed: it.tabbed || null, box: box };
      if (list && !list.drawn) cur.lines[0] = withoutMark(it.l, list);
      if (list) cur.list.textX = textStart(cur.lines[0]);
    });
    if (cur) blocks.push(cur);
    return blocks;
  }

  // ---------- alignement, retraits, écarts ----------

  function alignOf(lines, box) {
    var width = box.x1 - box.x0;
    var tol = 0.012 * width + 1.5;
    var first = lines[0];
    var last = lines[lines.length - 1];
    var body = lines.slice(0, Math.max(1, lines.length - 1));
    var rightFlush = lines.length > 1 && body.every(function (l) { return Math.abs(l.x1 - box.x1) <= tol; });
    var leftFlush = Math.abs(first.x0 - box.x0) <= tol || Math.abs(last.x0 - box.x0) <= tol;
    var centered = lines.every(function (l) { return Math.abs((l.x0 + l.x1) / 2 - (box.x0 + box.x1) / 2) <= tol + 1; }) && !leftFlush;
    var rightEdge = lines.every(function (l) { return Math.abs(l.x1 - box.x1) <= tol && l.x0 > box.x0 + 3 * tol; }) && !leftFlush;
    if (centered) return 'center';
    if (rightEdge) return 'right';
    return rightFlush ? 'justify' : 'left';
  }

  function finish(p) {
    var lines = p.lines;
    var first = lines[0];
    var last = lines[lines.length - 1];
    p.align = alignOf(lines, p.box);
    var flat = p.align === 'left' || p.align === 'justify';
    p.size = median(lines.map(function (l) { return l.size; }));
    p.pitch = lines.length > 1 ? median(lines.slice(1).map(function (l, i) { return l.y - lines[i].y; })) : null;
    p.indentLeft = Math.max(0, flat ? (lines.length > 1 ? lines[1].x0 : first.x0) - p.box.x0 : 0);
    p.indentFirst = lines.length > 1 && flat ? first.x0 - lines[1].x0 : 0;
    p.baseFirst = first.y;
    p.baseLast = last.y;
    // Le haut et le bas de ses lignes comme Publipostage+ les pose (docconv-metrics.js) : une seule ligne a l'interligne d'une ligne seule.
    var box = NS.boxOfLine(first, p.pitch);
    p.top = first.y - box.base;
    p.bottom = last.y + box.h - box.base;
    p.lineH = box.h;
    return p;
  }

  // ---------- titres et listes ----------

  function isHeadingCandidate(p, body) {
    var allBold = p.lines.every(function (l) { return l.runs.every(function (r) { return r.bold; }); });
    var big = p.size >= body * HEADING || (allBold && p.size >= body * HEADING_BOLD && p.lines.length === 1);
    return big && p.lines.length <= 3 && p.lines.map(function (l) { return l.text; }).join(' ').length < 140 && !p.list;
  }

  // Les titres : une taille nettement plus grande que le corps ; les trois plus grandes tailles font les niveaux 1, 2 et 3.
  function markHeadings(blocks, body) {
    var sizes = [];
    var rounded = function (p) { return Math.round(p.size * 2) / 2; };
    blocks.forEach(function (p) {
      if (p.t !== 'p') return;
      p.cand = isHeadingCandidate(p, body);
      if (p.cand && sizes.indexOf(rounded(p)) < 0) sizes.push(rounded(p));
    });
    sizes.sort(function (a, b) { return b - a; });
    blocks.forEach(function (p) { if (p.t === 'p' && p.cand) p.heading = Math.min(3, sizes.indexOf(rounded(p)) + 1); });
  }

  // Les listes qui se suivent : le niveau (retrait du marqueur) et le numéro de liste (une nouvelle liste numérotée recommence à 1). `state` : { n } partagé par tous les appels du document,
  // pour que deux listes numérotées de deux endroits (une colonne, une case de tableau) n'aient jamais le même numéro de liste.
  function markLists(blocks, state) {
    var run = [];
    var shared = state || { n: 0 };
    var close = function () {
      var base = run.reduce(function (m, p) { return Math.min(m, p.list.x); }, 1e9);
      run.forEach(function (p) { var d = p.list.x - base; p.list.level = d > 40 ? 2 : (d > 8 ? 1 : 0); });
      run = [];
    };
    blocks.forEach(function (p, i) {
      if (p.t !== 'p' || !p.list) { close(); return; }
      var before = blocks[i - 1];
      if (p.list.kind === 'number' && !(before && before.t === 'p' && before.list && before.list.kind === 'number')) shared.n += 1;
      p.list.instance = shared.n || 1;
      run.push(p);
    });
    close();
  }

  NS.paragraphs = function (items, box, body) { return paragraphsOf(items, box, body).map(function (b) { return b.t === 'p' ? finish(b) : b; }); };
  NS.markHeadings = markHeadings;
  NS.markLists = markLists;
  NS.median = median;
  NS.lineTop = top;
  NS.lineBottom = bottom;
}());

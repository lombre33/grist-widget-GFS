// Lire une page du PDF pour en faire un document (« Ouvrir un PDF comme document dans Publipostage+ », lot 1, décidé le 11/12). Script classique (`window.GfsDocConv`), dans le cadre isolé de
// l'atelier : il se sert de pdf.js, de pdf-lib et de la lecture des lettres de l'atelier (`window.GfsRetext`), jamais du réseau.
//
// Une page donne : ses lignes de texte (avec leurs suites de style : police, taille, couleur, gras, italique), les traits fins (pour les soulignements et les tableaux), les rectangles
// (fonds et cadres), les liens, les images (leur place ; leurs octets sont lus par `docconv-images.js`) et le nombre de lignes qu'on ne lit pas (texte penché). Tout est dans le repère
// de la page vue : points, origine en haut à gauche, y vers le bas.
//
// Les lignes sont coupées aux « gouttières » : un blanc large qui se répète d'une ligne à l'autre (colonnes, tableaux sans bordure) ou plus large que 2,2 fois la taille. Une ligne n'est jamais
// coupée juste après un marqueur de liste (trois lettres ou moins avant le blanc).
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var THIN = 2.6; // un trait plus fin que cela (points) est un trait, pas un cadre
  var MIN_IMAGE = 8; // une image plus petite que cela (points) n'est pas comptée : puce, filet
  var GUTTER_MATES = 3; // un blanc large se répète sur au moins trois lignes pour être une gouttière
  var SKEW = 0.02; // le sinus de l'angle au-delà duquel une ligne est penchée
  var MIN_DOT = 1.5; // une puce dessinée mesure de 1,5 à 8 points de côté
  var MAX_DOT = 8;
  var MAX_RECTS = 4000; // une page qui dessine plus de formes (une carte, un graphique) n'en garde que les premières
  var WHITE = 0.97; // un fond plus clair que cela est le papier : on ne le garde pas

  var hex = function (rgb) {
    return '#' + rgb.map(function (v) { var n = Math.max(0, Math.min(255, Math.round(v * 255))); return (n < 16 ? '0' : '') + n.toString(16); }).join('');
  };

  // ---------- les suites de lettres (runs) ----------

  function startRun(e, rec, key) {
    var family = (rec.info && rec.info.family) || {};
    return {
      key: key, text: '', px: [], virt: [], size: e.size, color: hex(rec.fill), bold: !!family.bold, italic: !!family.italic, mono: !!family.mono, serif: !!family.serif,
      base: rec.info && rec.info.base, x0: e.vx, x1: e.vx
    };
  }

  function addChars(run, e) {
    String(e.ch).split('').forEach(function (c) { run.text += c; run.px.push([e.vx, e.vx + e.w]); run.virt.push(false); });
    run.x1 = Math.max(run.x1, e.vx + e.w);
  }

  function addBlank(run, e) {
    run.text += ' ';
    run.px.push([e.vx, e.vx + e.w]);
    run.virt.push(true);
    run.x1 = e.vx + e.w;
  }

  // Les lettres d'une ligne en suites de même style.
  function runsOf(els, recs, fallback) {
    var runs = [];
    els.forEach(function (e) {
      var rec = recs[e.ri !== undefined ? e.ri : fallback];
      if (e.virt) {
        if (runs.length) addBlank(runs[runs.length - 1], e);
        return;
      }
      var key = [rec.info && rec.info.base, Math.round(e.size * 10), hex(rec.fill)].join('|');
      var last = runs[runs.length - 1];
      if (!last || last.key !== key) { last = startRun(e, rec, key); runs.push(last); }
      addChars(last, e);
    });
    return normalize(runs);
  }

  // Une seule espace entre deux mots, pas d'espace en bord de ligne.
  function normalize(runs) {
    var afterSpace = true;
    runs.forEach(function (r) {
      var text = '';
      var px = [];
      var virt = [];
      for (var i = 0; i < r.text.length; i++) {
        var blank = /\s/.test(r.text[i]);
        if (blank && afterSpace) continue;
        text += blank ? ' ' : r.text[i];
        px.push(r.px[i]);
        virt.push(r.virt[i]);
        afterSpace = blank;
      }
      r.text = text;
      r.px = px;
      r.virt = virt;
    });
    var kept = runs.filter(function (r) { return r.text.length; });
    var last = kept[kept.length - 1];
    if (last && last.text.slice(-1) === ' ') { last.text = last.text.slice(0, -1); last.px.pop(); last.virt.pop(); }
    kept.forEach(function (r) {
      if (!r.px.length) return;
      r.x0 = r.px[0][0];
      r.x1 = r.px.reduce(function (m, p) { return Math.max(m, p[1]); }, 0);
    });
    return kept;
  }

  // ---------- couper aux gouttières ----------

  function gapCandidates(lines) {
    var found = [];
    lines.forEach(function (l, li) {
      l.els.forEach(function (e, ei) {
        if (!e.virt || ei === 0 || ei === l.els.length - 1 || e.w < 0.9 * e.size) return;
        var before = l.els.slice(0, ei).filter(function (x) { return !x.virt; }).length;
        if (before > 3) found.push({ li: li, ei: ei, c: e.vx + e.w / 2, w: e.w, size: e.size });
      });
    });
    return found;
  }

  function chosenCuts(found) {
    var cuts = {};
    found.forEach(function (c) {
      if (c.w >= 2.2 * c.size) { cuts[c.li + ':' + c.ei] = true; return; }
      var mates = {};
      found.forEach(function (d) { if (Math.abs(d.c - c.c) < 3 && Math.abs(d.w - c.w) < 4) mates[d.li] = true; });
      if (Object.keys(mates).length >= GUTTER_MATES) cuts[c.li + ':' + c.ei] = true;
    });
    return cuts;
  }

  // Les morceaux de ligne : { l (la ligne d'origine), els }.
  function cutLines(lines) {
    var cuts = chosenCuts(gapCandidates(lines));
    var out = [];
    lines.forEach(function (l, li) {
      var piece = [];
      l.els.forEach(function (e, ei) {
        if (cuts[li + ':' + ei]) {
          if (piece.length) out.push({ l: l, els: piece });
          piece = [];
        } else piece.push(e);
      });
      if (piece.length) out.push({ l: l, els: piece });
    });
    return out;
  }

  // ---------- le texte de la page ----------

  function slanted(l, view) {
    var turn = l.ang - view.r * Math.PI / 180;
    return Math.abs(Math.sin(turn)) > SKEW || Math.cos(turn) < 0;
  }

  // Une lettre que la police du PDF numérote comme l'espace (code 32 : les polices réduites de LibreOffice le font pour la première lettre utilisée) n'est pas une espace, mais la lecture
  // ne pose pas de blanc devant elle : on le pose, d'après l'écart.
  function restoreBlanks(els) {
    var out = [];
    els.forEach(function (e) {
      var prev = out[out.length - 1];
      if (e.sp && !e.virt && /\S/.test(e.ch) && prev && !prev.sp) {
        var gap = e.vx - (prev.vx + prev.w);
        if (gap > 0.16 * e.size) out.push({ virt: true, ch: ' ', sp: true, x: prev.x + prev.w, y: prev.y, vx: prev.vx + prev.w, vy: prev.vy, w: gap, size: e.size });
      }
      out.push(e);
    });
    return out;
  }

  function lineOf(piece, recs, n) {
    var runs = runsOf(piece.els, recs, piece.l.first.ri);
    var text = runs.map(function (r) { return r.text; }).join('');
    if (!text.trim()) return null;
    var real = piece.els.filter(function (e) { return !e.virt; })[0] || piece.l.first;
    return {
      text: text, runs: runs, page: n, y: real.vy,
      x0: Math.min.apply(null, runs.map(function (r) { return r.x0; })), x1: Math.max.apply(null, runs.map(function (r) { return r.x1; })),
      size: Math.max.apply(null, runs.map(function (r) { return r.size; }))
    };
  }

  async function readText(env, n, libPage, view, out) {
    var GR = window.GfsRetext;
    var read = GR.read(env.PDFLib, libPage, await GR.glyphLists(env.pdfjs, env.doc, n));
    out.mismatch = !!read.mismatch;
    var upright = read.lines.filter(function (l) {
      if (slanted(l, view)) { out.rotated++; return false; }
      return true;
    });
    upright.forEach(function (l) {
      l.els.forEach(function (e) { var p = GR.toView(view, e.x, e.y); e.vx = p[0]; e.vy = p[1]; });
      l.els = restoreBlanks(l.els);
    });
    cutLines(upright).forEach(function (piece) {
      var line = lineOf(piece, read.recs, n);
      if (line) out.lines.push(line);
    });
  }

  // ---------- traits fins et images ----------

  var mul = function (m, n) {
    return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  };

  // Les sous-chemins d'un tracé de pdf.js : 0 début, 1 segment, 2 courbe de Bézier (6 nombres), 3 courbe (4 nombres), le reste ferme.
  function subpaths(d, ctm, view) {
    var subs = [];
    var cur = null;
    var point = function (x, y) {
      var user = [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
      return window.GfsRetext.toView(view, user[0], user[1]);
    };
    var k = 0;
    while (k < d.length) {
      var c = d[k];
      if (c === 0) { cur = { pts: [point(d[k + 1], d[k + 2])], curved: false }; subs.push(cur); k += 3; } else if (c === 1) { if (cur) cur.pts.push(point(d[k + 1], d[k + 2])); k += 3; } else if (c === 2) {
        if (cur) { cur.curved = true; cur.pts.push(point(d[k + 1], d[k + 2]), point(d[k + 3], d[k + 4]), point(d[k + 5], d[k + 6])); }
        k += 7;
      } else if (c === 3) k += 5; else k += 1;
    }
    return subs;
  }

  // Un sous-chemin droit et fin est un trait : { h, x0, x1, y0, y1 } pour un trait posé, { v, … } pour un trait debout.
  function ruleOf(sub) {
    if (sub.curved || sub.pts.length < 2) return null;
    var xs = sub.pts.map(function (p) { return p[0]; });
    var ys = sub.pts.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs);
    var x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys);
    var y1 = Math.max.apply(null, ys);
    if (y1 - y0 <= THIN && x1 - x0 > 6) return { h: true, x0: x0, x1: x1, y0: (y0 + y1) / 2, y1: (y0 + y1) / 2, thick: y1 - y0 };
    if (x1 - x0 <= THIN && y1 - y0 > 6) return { v: true, x0: (x0 + x1) / 2, x1: (x0 + x1) / 2, y0: y0, y1: y1, thick: x1 - x0 };
    return null;
  }

  // Une petite forme pleine, à peu près carrée ou ronde : la puce d'une liste que le PDF dessine au lieu de l'écrire (les PDF faits par un navigateur).
  function dotOf(sub) {
    if (sub.pts.length < 3) return null;
    var xs = sub.pts.map(function (p) { return p[0]; });
    var ys = sub.pts.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs);
    var x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys);
    var y1 = Math.max.apply(null, ys);
    var w = x1 - x0;
    var h = y1 - y0;
    if (w < MIN_DOT || h < MIN_DOT || w > MAX_DOT || h > MAX_DOT || Math.abs(w - h) > 0.4 * Math.max(w, h)) return null;
    return { x0: x0, x1: x1, y0: y0, y1: y1 };
  }

  var FILLS = ['fill', 'eoFill', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke'];
  var STROKES = ['stroke', 'closeStroke', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke'];
  var isOp = function (OPS, names, paint) { return names.some(function (k) { return OPS[k] === paint; }); };

  // Le rectangle (ou la forme à angles droits) d'un sous-chemin droit : { x0, y0, x1, y1, fill (#rrggbb ou null), stroked, points }.
  function rectOf(sub, filled, stroked, st) {
    if (sub.curved || sub.pts.length < 2) return null;
    var xs = sub.pts.map(function (p) { return p[0]; });
    var ys = sub.pts.map(function (p) { return p[1]; });
    var r = { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys), fill: null, stroked: stroked, points: sub.pts.length };
    if (r.x1 - r.x0 <= 0.2 && r.y1 - r.y0 <= 0.2) return null;
    var tilted = sub.pts.some(function (p, i) { var q = sub.pts[(i + 1) % sub.pts.length]; return Math.abs(p[0] - q[0]) > 0.5 && Math.abs(p[1] - q[1]) > 0.5; });
    if (tilted) return null;
    if (filled && st.fill.some(function (v) { return v < WHITE; })) r.fill = st.fill.slice();
    return r;
  }

  function paintedPath(args, OPS, st, view, out) {
    var paint = args[0];
    var data = args[1] && args[1][0];
    if (!data || paint === OPS.endPath || paint === OPS.clip || paint === OPS.eoClip) return;
    var filled = isOp(OPS, FILLS, paint);
    var stroked = isOp(OPS, STROKES, paint);
    subpaths(data, st.ctm, view).forEach(function (sub) {
      var rule = ruleOf(sub);
      if (rule) out.rules.push(rule);
      var dot = filled && dotOf(sub);
      if (dot) out.dots.push(dot);
      var rect = out.rects.length < MAX_RECTS && (filled || stroked) && rectOf(sub, filled, stroked, st);
      if (rect && (rect.fill || stroked)) out.rects.push(rect);
    });
  }

  // La couleur de remplissage d'un opérateur pdf.js : « #rrggbb », ou des octets, ou un niveau de gris.
  function fillOf(fn, args, OPS) {
    var a = args || [];
    if (typeof a[0] === 'string') return [1, 3, 5].map(function (k) { return parseInt(a[0].slice(k, k + 2), 16) / 255; });
    if (fn === OPS.setFillGray) return [a[0] / 255, a[0] / 255, a[0] / 255];
    return [a[0] / 255, a[1] / 255, a[2] / 255];
  }

  // Une image peinte : sa boîte (l'image unité passée à la matrice courante) dans le repère de la page vue.
  function pictureOf(args, st, view) {
    var corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(function (c) {
      return window.GfsRetext.toView(view, st.ctm[0] * c[0] + st.ctm[2] * c[1] + st.ctm[4], st.ctm[1] * c[0] + st.ctm[3] * c[1] + st.ctm[5]);
    });
    var xs = corners.map(function (p) { return p[0]; });
    var ys = corners.map(function (p) { return p[1]; });
    var box = { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
    // Une image dans le flux de la page (« inline ») porte ses octets : pdf.js la donne à la place de son nom.
    return Object.assign(box, args[0] && typeof args[0] === 'object' ? { inline: args[0], w: args[0].width, h: args[0].height } : { id: args[0], w: args[1], h: args[2] });
  }

  var bigEnough = function (ctm) { return Math.hypot(ctm[0], ctm[1]) >= MIN_IMAGE && Math.hypot(ctm[2], ctm[3]) >= MIN_IMAGE; };

  function stepRules(fn, args, OPS, st, view, out) {
    if (fn === OPS.save) st.stack.push({ ctm: st.ctm.slice(), fill: st.fill.slice() });
    else if (fn === OPS.restore) { if (st.stack.length) { var back = st.stack.pop(); st.ctm = back.ctm; st.fill = back.fill; } } else if (fn === OPS.transform) st.ctm = mul(args, st.ctm);
    else if (fn === OPS.setFillRGBColor || fn === OPS.setFillGray) st.fill = fillOf(fn, args, OPS);
    else if (fn === OPS.paintImageXObject || fn === OPS.paintJpegXObject || fn === OPS.paintInlineImageXObject) {
      if (bigEnough(st.ctm)) { out.images++; out.pics.push(pictureOf(args, st, view)); }
    } else if (fn === OPS.paintImageMaskXObject) {
      if (bigEnough(st.ctm)) { out.images++; out.masks++; }
    } else if (fn === OPS.constructPath) paintedPath(args, OPS, st, view, out);
  }

  async function readShapes(page, OPS, view, out) {
    var ops = await page.getOperatorList();
    var st = { ctm: [1, 0, 0, 1, 0, 0], fill: [0, 0, 0], stack: [] };
    ops.fnArray.forEach(function (fn, i) { stepRules(fn, ops.argsArray[i], OPS, st, view, out); });
  }

  // Une puce dessinée juste à gauche du début d'une ligne, à la hauteur de ses lettres : la ligne ouvre un élément de liste (`bullet` : l'abscisse de la puce).
  function markBullets(lines, dots) {
    if (!dots.length) return;
    lines.forEach(function (l) {
      var mid = l.y - 0.3 * l.size;
      var dot = dots.filter(function (d) {
        return d.x1 <= l.x0 - 0.15 * l.size && d.x0 >= l.x0 - 3.5 * l.size && Math.abs((d.y0 + d.y1) / 2 - mid) <= 0.4 * l.size && d.y1 - d.y0 <= 1.2 * l.size;
      })[0];
      if (dot) l.bullet = dot.x0;
    });
  }

  // ---------- liens ----------

  async function readLinks(page, view) {
    var GR = window.GfsRetext;
    var links = [];
    (await page.getAnnotations()).forEach(function (an) {
      var url = an.url || an.unsafeUrl;
      if (an.subtype !== 'Link' || !url || !an.rect) return;
      var a = GR.toView(view, an.rect[0], an.rect[1]);
      var b = GR.toView(view, an.rect[2], an.rect[3]);
      links.push({ url: url, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
    });
    return links;
  }

  // La page `n` (à partir de 1) : { n, w, h, lines, rules, rects, dots, links, images (le nombre), masks (images en masque, qu'on ne reprend pas), pics (leurs places et octets), rotated, mismatch }. `env` : { PDFLib, pdfjs, doc (pdf.js), lib (pdf-lib), view (la page vue) }.
  async function readPage(env, n) {
    var page = await env.doc.getPage(n);
    var libPage = env.lib.getPage(n - 1);
    var view = env.view(libPage);
    var out = { n: n, w: view.w, h: view.h, lines: [], rules: [], rects: [], dots: [], links: [], images: 0, masks: 0, pics: [], rotated: 0, mismatch: false };
    await readText(env, n, libPage, view, out);
    await readShapes(page, env.pdfjs.OPS, view, out);
    markBullets(out.lines, out.dots);
    out.links = await readLinks(page, view);
    if (NS.readPictures) await NS.readPictures(env, page, out);
    return out;
  }

  NS.readPage = readPage;
}());

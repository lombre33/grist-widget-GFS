// Modifier le texte DÉJÀ écrit (lot 4d) : lire ce qu'une page écrit. Le flux de contenu (retext-parse.js) est rejoué opération après opération : l'état du texte (matrice, police, taille,
// espacements, couleur) dit où chaque lettre tombe sur la page. Le texte de chaque lettre vient de pdf.js (la liste `getOperatorList`, dans l'ordre : la k-ième opération qui montre du
// texte du flux est la k-ième de pdf.js, sinon rien n'est lu) ; sa largeur, du dictionnaire de police du PDF (retext-fonts.js). Les lettres d'une même ligne (même ligne de base,
// espaces compris) forment une ligne : c'est ce que la personne choisit et réécrit. Script classique (`window.GfsRetext`).
//
// Une lettre : { ri, gi, ch, sp, x, y, w, size } (page : points, repère du PDF) ; une « espace virtuelle » { virt: true } comble un écart que le PDF laisse sans espace.
// Une ligne : { key, text, els, x, y, size, ang, editable, reason, ... } (retext-lines.js la décrit à l'écran).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var SHOW = NS.SHOW;
  var ident = function () { return [1, 0, 0, 1, 0, 0]; };
  var mul = function (m, n) {
    return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  };
  var nums = function (args) { return args.filter(function (a) { return a.t === 'num'; }).map(function (a) { return a.v; }); };
  var nameIn = function (args) { var found = args.filter(function (a) { return a.t === 'name'; })[0]; return found ? found.v : ''; };
  var grey = function (a) { return [a[0], a[0], a[0]]; };
  var cmyk = function (a) { return [(1 - a[0]) * (1 - a[3]), (1 - a[1]) * (1 - a[3]), (1 - a[2]) * (1 - a[3])]; };
  var colour = function (a) { return a.length === 1 ? grey(a) : (a.length === 3 ? a.slice() : (a.length === 4 ? cmyk(a) : null)); };
  var paint = function (s, a) { var made = colour(a); if (made) s.fill = made; };
  var moveTo = function (s, tx, ty) { s.tlm = mul([1, 0, 0, 1, tx, ty], s.tlm); s.tm = s.tlm.slice(); };

  // Ce que chaque opération change à l'état (les autres ne touchent pas au texte).
  var HANDLERS = {
    q: function (s) { s.stack.push({ ctm: s.ctm.slice(), keep: Object.assign({}, s.t) }); },
    Q: function (s) { var back = s.stack.pop(); if (back) { s.ctm = back.ctm; s.t = back.keep; } },
    cm: function (s, a) { s.ctm = mul(a, s.ctm); },
    BT: function (s) { s.tm = ident(); s.tlm = ident(); },
    Tf: function (s, a, o) { s.t.font = nameIn(o.args); s.t.fs = a[0]; },
    g: function (s, a) { s.t.fill = grey(a); },
    rg: function (s, a) { s.t.fill = a.slice(0, 3); },
    k: function (s, a) { s.t.fill = cmyk(a); },
    sc: function (s, a) { paint(s.t, a); },
    scn: function (s, a) { paint(s.t, a); },
    Tc: function (s, a) { s.t.tc = a[0]; },
    Tw: function (s, a) { s.t.tw = a[0]; },
    Tz: function (s, a) { s.t.th = a[0] / 100; },
    TL: function (s, a) { s.t.tl = a[0]; },
    Ts: function (s, a) { s.t.rise = a[0]; },
    Tr: function (s, a) { s.t.mode = a[0]; },
    Td: function (s, a) { moveTo(s, a[0], a[1]); },
    TD: function (s, a) { s.t.tl = -a[1]; moveTo(s, a[0], a[1]); },
    Tm: function (s, a) { s.tm = a.slice(0, 6); s.tlm = s.tm.slice(); },
    'T*': function (s) { moveTo(s, 0, -s.t.tl); }
  };

  var freshState = function () { return { ctm: ident(), stack: [], tm: ident(), tlm: ident(), t: { fs: 1, font: '', tc: 0, tw: 0, th: 1, tl: 0, rise: 0, mode: 0, fill: [0, 0, 0] } }; };

  // Les chaînes d'une opération qui montre du texte (dans l'ordre), et les nombres d'un TJ.
  function itemsOf(o) {
    if (o.op === 'TJ') return o.args[0] && o.args[0].items ? o.args[0].items : [];
    if (o.op === '"') return o.args.slice(2);
    return o.args.slice(0, 1);
  }

  // Les codes de chaque lettre de l'opération : `glyphs` lettres pour N octets, N/glyphs octets chacune (1 ou 2 en pratique). null quand le compte n'est pas entier.
  function codesOf(o, glyphs) {
    var strs = itemsOf(o).filter(function (i) { return i.t === 'str'; });
    var total = strs.reduce(function (sum, i) { return sum + i.v.length; }, 0);
    if (!glyphs || total % glyphs) return null;
    var size = total / glyphs;
    var out = [];
    strs.forEach(function (i) { for (var c = 0; c < i.v.length; c += size) out.push(i.v.subarray(c, c + size)); });
    return out;
  }

  var valueOf = function (bytes) { var v = 0; for (var k = 0; k < bytes.length; k++) v = v * 256 + bytes[k]; return v; };

  // Les lettres d'une opération qui montre du texte, avec leur place dans l'opération (`off`) et leur avancée (`w`), en unités de texte.
  function glyphsOf(t, o, list, info) {
    var plain = list.filter(function (e) { return typeof e !== 'number'; });
    var codes = codesOf(o, plain.length);
    var out = [];
    var off = 0;
    var at = 0;
    var broken = !codes || plain.some(function (e) { return !e || e.width === undefined; });
    list.forEach(function (e) {
      if (typeof e === 'number') { off -= e / 1000 * t.fs * t.th; out.push({ num: e }); return; }
      var bytes = codes ? codes[at++] : null;
      var gw = info.widthOf && bytes ? info.widthOf(valueOf(bytes)) : (e && e.width) || 0;
      var sp = !!(e && e.isSpace);
      var adv = (gw / 1000 * t.fs + t.tc + (sp ? t.tw : 0)) * t.th;
      out.push({ ch: e && e.unicode !== undefined ? e.unicode : '', off: off, w: adv, sp: sp, gw: gw, bytes: bytes });
      off += adv;
    });
    return { gl: out, adv: off, broken: broken };
  }

  // La lettre où l'opération `o` écrit, à la page : { x, y } (l'origine de la première lettre), `size` (la taille vraie, en points), `m` (la matrice texte × page).
  function show(s, o, a, index, list, fonts) {
    if (o.op === '\'' || o.op === '"') {
      if (o.op === '"') { s.t.tw = a[0]; s.t.tc = a[1]; }
      moveTo(s, 0, -s.t.tl);
    }
    var t = s.t;
    var info = fonts.of(t.font);
    var made = glyphsOf(t, o, list || [], info);
    var m = mul(s.tm, s.ctm);
    var base = mul([1, 0, 0, 1, 0, t.rise], m);
    var full = mul([t.fs * t.th, 0, 0, t.fs, 0, t.rise], m);
    s.tm = mul([1, 0, 0, 1, made.adv, 0], s.tm);
    return {
      opIndex: index, gl: made.gl, broken: made.broken, font: t.font, info: info, fs: t.fs, th: t.th, tc: t.tc, tw: t.tw, fill: t.fill.slice(), mode: t.mode,
      m: m, x: base[4], y: base[5], end: [base[4] + made.adv * m[0], base[5] + made.adv * m[1]], size: Math.hypot(full[2], full[3]), scale: Math.hypot(m[0], m[1]), ang: Math.atan2(m[1], m[0])
    };
  }

  // Une fiche par opération qui montre du texte, dans l'ordre du flux. `glyphLists[k]` : la liste de pdf.js de la k-ième ; `fonts` : retext-fonts.js.
  function interpret(ops, glyphLists, fonts) {
    var s = freshState();
    var out = [];
    var shown = 0;
    ops.forEach(function (o, index) {
      var a = nums(o.args);
      if (HANDLERS[o.op]) HANDLERS[o.op](s, a, o);
      else if (SHOW[o.op]) out.push(show(s, o, a, index, glyphLists[shown++], fonts));
    });
    return out;
  }

  // Les lettres d'une fiche, à la page : leur place (x, y), leur largeur (w) et leur taille.
  function elementsOf(recs) {
    var out = [];
    recs.forEach(function (r, ri) {
      var cos = r.m[0];
      var sin = r.m[1];
      var c = r.scale ? cos / r.scale : 1;
      var n = r.scale ? sin / r.scale : 0;
      r.gl.forEach(function (g, gi) {
        if (g.num !== undefined) return;
        var x = r.x + g.off * cos;
        var y = r.y + g.off * sin;
        out.push({ ri: ri, gi: gi, ch: g.ch, sp: g.sp, x: x, y: y, u: x * c + y * n, v: y * c - x * n, ang: r.ang, w: g.w * r.scale, size: r.size });
      });
    });
    return out;
  }

  // La ligne où cette lettre se range : même direction et même ligne de base (`v`, mesurée en travers du texte), et pas plus de trois fois sa taille après la fin de la ligne
  // (`u` : le long du texte ; un autre bloc est une autre ligne).
  function lineFor(lines, e) {
    return lines.filter(function (l) {
      return Math.abs(l.v - e.v) < 1.2 && Math.abs(l.ang - e.ang) < 0.02 && e.u >= l.uEnd - 0.5 * e.size && e.u <= l.uEnd + 3 * e.size;
    })[0];
  }

  // Deux lettres identiques l'une sur l'autre, sur la même ligne de base : le texte est écrit deux fois (gras simulé, ombre) ; les deux sont marquées (`dup`).
  function markDoubles(els) {
    els.forEach(function (e, k) {
      for (var j = k + 1; j < els.length && els[j].u - e.u < 0.35 * e.w; j++) {
        var f = els[j];
        if (f.ch === e.ch && e.ch.trim() && e.w > 0 && Math.abs(f.v - e.v) < 1.2 && Math.abs(f.ang - e.ang) < 0.02) { e.dup = true; f.dup = true; }
      }
    });
  }

  // Les lignes d'une page : les lettres rangées par position, un blanc virtuel là où le PDF laisse un écart sans espace.
  function buildLines(recs) {
    var els = elementsOf(recs).sort(function (p, q) { return p.u - q.u; });
    markDoubles(els);
    var lines = [];
    els.forEach(function (e) {
      var line = lineFor(lines, e);
      if (!line) { line = { v: e.v, ang: e.ang, els: [], uEnd: -1e9, size: e.size }; lines.push(line); }
      var last = line.els[line.els.length - 1];
      if (last && !last.sp && !e.sp && e.u - (last.u + last.w) > 0.16 * e.size) {
        var gap = e.u - (last.u + last.w);
        var c = Math.cos(e.ang);
        var n = Math.sin(e.ang);
        line.els.push({ virt: true, ch: ' ', sp: true, x: last.x + last.w * c, y: last.y + last.w * n, u: last.u + last.w, v: e.v, ang: e.ang, w: gap, size: e.size });
      }
      line.els.push(e);
      line.uEnd = Math.max(line.uEnd, e.u + e.w);
    });
    return lines;
  }

  NS.itemsOf = itemsOf;
  NS.interpret = interpret;
  NS.buildLines = buildLines;
}());

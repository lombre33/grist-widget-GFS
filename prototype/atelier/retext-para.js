// Modifier le texte DÉJÀ écrit (lot 4d-2) : les paragraphes d'une page. Un paragraphe est une suite d'au moins deux lignes que le texte a retournées à la ligne tout seul : même
// police, même taille, même couleur, alignées à gauche (la première peut être en retrait), à intervalles réguliers, et chaque ligne s'est arrêtée parce que le premier mot de la
// suivante n'y tenait plus. Tout ce qui n'est pas sûr reste des lignes (une adresse, une liste, un titre sur deux lignes à l'écriture variable, un texte centré) : on ne réunit
// jamais ce que la mise en page avait séparé. Le paragraphe s'écrit en un seul texte (les lignes bout à bout) que le moteur recoupera à la même largeur (retext-reflow.js).
// Script classique (`window.GfsRetext`).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var PITCH_MIN = 0.9; // l'écart entre deux lignes d'un paragraphe, en fois la taille
  var PITCH_MAX = 2.4;
  var DRIFT = 0.15; // de combien l'écart entre deux lignes peut dépasser le plus serré de la suite avant de compter pour un espace entre deux paragraphes
  var INDENT_MAX = 4; // le retrait de la première ligne, en fois la taille
  var LEFT_TOLERANCE = 0.8; // en points
  var JUSTIFIED_TOLERANCE = 0.6;
  var MAX_TEXT = 2800; // la retouche d'un paragraphe tient dans les 3000 caractères d'une retouche (atelier/retext-write.js) : un paragraphe plus long reste des lignes
  var MAX_KEY = 40; // la clé d'une retouche (retext-write.js `clean`, js/atelier/atelier-edits.js)
  var PAGE_SHARE = 0.5; // un paragraphe fait au moins la moitié de la largeur du texte de la page
  var MIN_WIDTH = 12; // la largeur d'un paragraphe, en fois la taille : plus étroit, ce n'est pas un texte qui se recoupe
  var SPACE = 0.28;
  var ASCENT = 0.82;

  var fix = function (n) { return Math.round(n * 100) / 100; };

  // La même écriture sur toute la ligne (police, taille, couleur, échelle, espacement des lettres), ou '' : un paragraphe n'a qu'une écriture.
  function styleOf(line, recs) {
    var sigs = {};
    line.real.forEach(function (e) {
      var r = recs[e.ri];
      sigs[[r.info.ref, fix(r.size), r.fill.map(function (v) { return Math.round(v * 255); }).join(','), fix(r.th), fix(r.tc), r.mode].join('|')] = true;
    });
    var all = Object.keys(sigs);
    return all.length === 1 ? all[0] : '';
  }

  // La largeur d'une espace dans cette ligne (celle que le PDF écrit, sinon la valeur de retext-plan.js) et celle du premier mot de la ligne.
  function spaceOf(line) {
    var gap = line.els.filter(function (e) { return e.sp && !e.virt && e.w > 0; })[0];
    return gap ? gap.w : SPACE * line.first.size;
  }

  function firstWord(line) {
    var end = line.first;
    for (var k = 0; k < line.els.length; k++) {
      var e = line.els[k];
      if (e.sp) break;
      end = e;
    }
    return end.u + end.w - line.first.u;
  }

  // Une autre ligne sur la même ligne de base : une cellule de tableau, une colonne, un numéro de page à droite. Ce n'est pas un texte qui se recoupe seul.
  function hasSibling(line, lines) {
    return lines.some(function (other) { return other !== line && Math.abs(other.v - line.v) < 1.2 && Math.abs(other.ang - line.ang) < 0.02 && other.els.some(function (e) { return !e.virt; }); });
  }

  // La ligne comme paragraphe en puissance : { line, sig, u0 (début), u1 (fin), v, size }, ou null (grisée, penchée, écriture mêlée, en tableau…).
  function candidate(line, recs, view, lines) {
    if (!line.editable || !line.real.length || hasSibling(line, lines)) return null;
    var turn = recs[line.first.ri].ang - view.r * Math.PI / 180;
    if (Math.abs(Math.sin(turn)) > 0.02 || Math.cos(turn) < 0) return null;
    var sig = styleOf(line, recs);
    if (!sig) return null;
    return { line: line, sig: sig, u0: line.first.u, u1: line.last.u + line.last.w, v: line.v, size: line.first.size };
  }

  // La ligne `it` suit-elle la dernière de la suite `chain` ? Même écriture, un écart de lignes raisonnable, le même bord gauche (ou plus à gauche, de moins d'un retrait : la ligne
  // d'avant était la première d'un paragraphe en retrait). Rend l'écart, ou -1.
  function follows(chain, it) {
    var last = chain[chain.length - 1];
    if (last.sig !== it.sig || Math.abs(last.line.ang - it.line.ang) > 0.02) return -1;
    var gap = last.v - it.v;
    if (gap < PITCH_MIN * it.size || gap > PITCH_MAX * it.size) return -1;
    var indent = last.u0 - it.u0;
    return indent >= -LEFT_TOLERANCE && indent <= INDENT_MAX * it.size ? gap : -1;
  }

  // Les suites de lignes qui se suivent (de haut en bas).
  function chainsOf(items) {
    var chains = [];
    items.forEach(function (it) {
      var best = null;
      chains.forEach(function (chain) {
        var gap = follows(chain, it);
        if (gap >= 0 && (!best || gap < best.gap)) best = { chain: chain, gap: gap };
      });
      if (best) best.chain.push(it); else chains.push([it]);
    });
    return chains;
  }

  // Une suite coupée là où l'écart entre deux lignes est plus grand que celui des lignes d'un même paragraphe (l'écart le plus serré de la suite, à peu près) : un espace entre
  // deux paragraphes.
  function byGap(chain) {
    var gaps = chain.slice(1).map(function (it, k) { return chain[k].v - it.v; });
    var tight = Math.min.apply(null, gaps.concat([Infinity]));
    var out = [];
    var cur = [chain[0]];
    for (var k = 1; k < chain.length; k++) {
      if (gaps[k - 1] > tight * (1 + DRIFT)) { out.push(cur); cur = []; }
      cur.push(chain[k]);
    }
    out.push(cur);
    return out;
  }

  // Une phrase qui finit au bout de la ligne et une ligne qui commence par une majuscule : deux phrases posées l'une sous l'autre (une signature, une adresse), pas une ligne
  // que la mise en page a coupée. Au pire un paragraphe se coupe en deux, jamais deux lignes voulues ne se réunissent.
  function sentenceBreak(prev, next) {
    return /[.!?:]$/.test(prev.text.trim()) && /^[\p{Lu}\d«“"(]/u.test(next.text.trim());
  }

  // Les paragraphes d'une suite : la ligne d'avant est pleine quand le premier mot de la suivante n'y tenait plus (jusqu'au bord droit de la suite) ; sinon, c'est une fin de
  // paragraphe.
  function split(chain) {
    var right = Math.max.apply(null, chain.map(function (it) { return it.u1; }));
    var out = [];
    var cur = [chain[0]];
    for (var k = 1; k < chain.length; k++) {
      var prev = chain[k - 1];
      var next = chain[k];
      if (prev.u1 + spaceOf(prev.line) + firstWord(next.line) > right + 0.5 && !sentenceBreak(prev.line, next.line)) cur.push(next);
      else { out.push(cur); cur = [next]; }
    }
    out.push(cur);
    return out.filter(function (group) { return group.length >= 2; });
  }

  // Les lignes bout à bout : une espace entre deux, sans espace après un trait d'union en fin de ligne (« disposi- » « tion »).
  function textOf(group) {
    var text = '';
    group.forEach(function (it, k) {
      var piece = it.line.text.trim();
      if (k && !/[\p{L}]-$/u.test(text)) text += ' ';
      text += piece;
    });
    return text;
  }

  // L'écart moyen entre deux mots d'une ligne (l'espace, ce que le PDF y ajoute par `Tw` ou par un décalage, et le vide entre deux morceaux), en points ; 0 quand la ligne n'a qu'un mot.
  function meanGap(line) {
    var gaps = [];
    var letters = line.real.filter(function (e) { return !e.sp; });
    for (var k = 1; k < letters.length; k++) {
      var gap = letters[k].u - (letters[k - 1].u + letters[k - 1].w);
      if (gap > 0.15 * letters[k - 1].size) gaps.push(gap);
    }
    return gaps.length ? gaps.reduce(function (sum, g) { return sum + g; }, 0) / gaps.length : 0;
  }

  // Un paragraphe justifié : toutes ses lignes pleines s'arrêtent au même bord droit, et (avec deux lignes seulement, où la première est toujours la plus longue) ses espaces sont
  // plus larges que celles de la dernière ligne. Au moindre doute, il ne l'est pas : un paragraphe qui ne l'était pas ne le devient jamais.
  function isJustified(group, right) {
    var body = group.slice(0, -1);
    if (!body.every(function (it) { return Math.abs(it.u1 - right) <= JUSTIFIED_TOLERANCE; })) return false;
    if (group.length >= 3) return true;
    var wide = meanGap(group[0].line);
    var natural = meanGap(group[group.length - 1].line);
    return wide > 0 && natural > 0 && wide > natural * 1.04 + 0.1;
  }

  function build(group, recs) {
    var lines = group.map(function (it) { return it.line; });
    var rest = group.slice(1);
    var right = Math.max.apply(null, group.map(function (it) { return it.u1; }));
    var pitch = (group[0].v - group[group.length - 1].v) / (group.length - 1);
    return {
      key: 'p/' + lines[0].key, lines: lines, text: textOf(group), left: rest[0].u0, right: right, pitch: pitch, justified: isJustified(group, right),
      size: group[0].size, ang: lines[0].ang, ref: recs[lines[group.length - 1].first.ri], tooNarrow: right - rest[0].u0 < MIN_WIDTH * group[0].size
    };
  }

  // La largeur du texte de la page : du bord gauche du plus à gauche au bord droit du plus long (une ligne de texte est plus longue que la moitié de cette largeur quand elle
  // s'est retournée à la ligne toute seule dans le corps de la page).
  function widthOf(lines) {
    var real = lines.filter(function (line) { return line.real.length; });
    if (!real.length) return 0;
    return Math.max.apply(null, real.map(function (line) { return line.last.u + line.last.w; })) - Math.min.apply(null, real.map(function (line) { return line.first.u; }));
  }

  // Les paragraphes de la page lue `read` ({ recs, lines }), vue par `view` : [{ key ('p/' + la clé de la première ligne), lines, text, left, right, pitch, justified, size, ang, ref }].
  function paragraphs(read, view) {
    if (read.mismatch) return [];
    var items = read.lines.map(function (line) { return candidate(line, read.recs, view, read.lines); }).filter(Boolean);
    var span = widthOf(read.lines);
    var out = [];
    chainsOf(items).forEach(function (chain) {
      byGap(chain).forEach(function (tight) {
        split(tight).forEach(function (group) {
          var one = build(group, read.recs);
          if (!one.tooNarrow && one.key.length <= MAX_KEY && one.text.length <= MAX_TEXT && one.right - one.left >= PAGE_SHARE * span) out.push(one);
        });
      });
    });
    return out;
  }

  // Le paragraphe pour l'écran : { key, text, lineKeys, box (la réunion des boîtes de ses lignes dans la page vue), size, color, editable: true, justified, count, pitch (l'écart entre deux lignes, en points) }.
  function describePara(para, recs, view) {
    var boxes = para.lines.map(function (line) { return NS.describe(line, recs, view).box; }).filter(Boolean);
    if (!boxes.length) return null;
    var x0 = Math.min.apply(null, boxes.map(function (b) { return b.x; }));
    var y0 = Math.min.apply(null, boxes.map(function (b) { return b.y; }));
    var x1 = Math.max.apply(null, boxes.map(function (b) { return b.x + b.w; }));
    var y1 = Math.max.apply(null, boxes.map(function (b) { return b.y + b.h; }));
    var first = NS.describe(para.lines[0], recs, view);
    return { key: para.key, text: para.text, lineKeys: para.lines.map(function (line) { return line.key; }), box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, size: first.size, color: first.color,
      editable: true, reason: '', oneOp: false, justified: para.justified, count: para.lines.length, pitch: para.pitch, para: true };
  }

  NS.paragraphs = paragraphs;
  NS.describePara = describePara;
  NS.ASCENT_OF = ASCENT;
}());

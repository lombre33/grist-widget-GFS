// Modifier le texte DÉJÀ écrit (lot 4d-2) : un paragraphe qui se réorganise. La personne retape le texte du paragraphe entier (retext-para.js le lui donne d'une seule pièce) ; ici, le
// texte est recoupé à la largeur d'origine, ligne après ligne, à l'écart d'origine entre les lignes (les lignes qui existaient déjà reprennent leur place exacte, les suivantes
// s'alignent dessous), dans la police du document quand toutes ses lettres y sont, sinon dans la police standard la plus proche. Un paragraphe justifié reste justifié (les espaces
// de chaque ligne pleine s'élargissent jusqu'au bord droit) ; la dernière ligne, et celle d'avant un retour à la ligne que la personne a tapé, restent à leur largeur naturelle.
// Toutes les lettres des anciennes lignes sont retirées du fichier, pas une n'est cachée. Ce qui pourrait mal tourner est dit : le paragraphe plus long qui passe sur le texte
// d'en dessous (`below`), le texte qui sort de la page (`edge`), une police voisine (`font`), des lettres remplacées par « ? » (`chars`). Script classique (`window.GfsRetext`).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var SPACE = 0.28; // l'espace que le document n'a jamais écrite, en fois la taille (le « -280 » de retext-plan.js)
  var DESCENT = 0.22;
  var MAX_STRETCH = 1.5; // une espace ne s'élargit pas de plus d'une fois et demie sa largeur : au-delà la ligne reste à sa largeur naturelle
  var fmt = function (n) { return (Math.round(n * 1000) / 1000).toString(); };
  var hexOf = function (bytes) { return '<' + Array.from(bytes, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('') + '>'; };
  var same = function (a, b) { return a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim(); };

  // La police du paragraphe : celle du document quand elle a toutes les lettres, sinon la police standard voisine. { reused, ref, width(mot), space, ... }
  async function faceOf(ctx, ref, text) {
    var table = ctx.table(ref.font);
    var chars = Array.from(text.replace(/\s/g, ''));
    if (chars.every(function (c) { return table.has(c); })) {
      return { reused: true, ref: ref, table: table, unit: ref.th * ref.scale, bad: false, width: function (word) { return NS.reusing(ref, table, word).w; }, space: NS.reusing(ref, table, ' ').w };
    }
    var std = await ctx.standard(NS.standardName(ref.info.family));
    var bad = false;
    var clean = function (word) {
      return Array.from(word).map(function (c) { if (std.allowed[c.codePointAt(0)]) return c; bad = true; return '?'; }).join('');
    };
    var face = { reused: false, ref: ref, std: std, clean: clean, width: function (word) { return std.font.widthOfTextAtSize(clean(word), ref.size); }, space: std.font.widthOfTextAtSize(' ', ref.size) };
    chars.forEach(function (c) { clean(c); });
    face.bad = bad;
    return face;
  }

  // Le texte coupé à la largeur : [{ words, w (largeur naturelle), avail (largeur permise), hard (dernière ligne d'un bloc : elle ne s'élargit pas) }]. Les retours à la ligne tapés
  // font des blocs ; un bloc vide est une ligne blanche. Seule la toute première ligne a le retrait d'origine.
  function wrap(text, face, firstAvail, restAvail) {
    var lines = [];
    text.split('\n').forEach(function (block) {
      var cur = null;
      block.split(/\s+/).filter(Boolean).forEach(function (word) {
        var w = face.width(word);
        if (cur && cur.w + face.space + w <= cur.avail + 0.01) { cur.words.push(word); cur.w += face.space + w; return; }
        if (cur) lines.push(cur);
        cur = { words: [word], w: w, avail: lines.length ? restAvail : firstAvail, hard: false };
      });
      if (cur) { cur.hard = true; lines.push(cur); } else lines.push({ words: [], w: 0, avail: lines.length ? restAvail : firstAvail, hard: true });
    });
    return lines;
  }

  // Les lignes d'un paragraphe dont le texte ne change pas, comme elles sont coupées dans le PDF (un paragraphe qu'on ne fait que déplacer garde ses retours à la ligne) : la
  // dernière ligne n'est pas justifiée, les autres le restent.
  function kept(para, face, firstAvail, restAvail) {
    return para.lines.map(function (line, k) {
      var words = line.text.split(/\s+/).filter(Boolean);
      var w = words.reduce(function (sum, word) { return sum + face.width(word); }, 0) + face.space * Math.max(0, words.length - 1);
      return { words: words, w: w, avail: k ? restAvail : firstAvail, hard: k === para.lines.length - 1, kept: true };
    }).filter(function (line) { return line.words.length; });
  }

  // Ce dont chaque espace d'une ligne s'élargit pour atteindre le bord droit (0 quand la ligne ne se justifie pas).
  function stretchOf(para, line, face, last) {
    if (!para.justified || line.hard || last || line.words.length < 2) return 0;
    var extra = (line.avail - line.w) / (line.words.length - 1);
    return extra > 0 && (line.kept || extra <= MAX_STRETCH * face.space) ? extra : 0; // une ligne qui garde sa coupure s'élargit autant que dans le PDF, quel qu'il soit
  }

  // Les morceaux du TJ d'une ligne en police du document : les mots, et entre eux l'espace du document (ou le nombre qui la remplace), élargie de `extra` points.
  function piecesOf(face, words, extra) {
    var ref = face.ref;
    var gap = extra / (ref.fs * face.unit) * 1000;
    var pieces = [];
    words.forEach(function (word, i) {
      if (i) {
        var seen = face.table.get(' ');
        if (seen) { pieces.push(hexOf(seen.bytes)); if (gap) pieces.push(fmt(-gap)); } else pieces.push(fmt(-(SPACE * 1000 + gap)));
      }
      NS.reusing(ref, face.table, word).pieces.forEach(function (piece) { pieces.push(piece); });
    });
    return pieces;
  }

  // Où chaque ligne commence (le repère du PDF) : les lignes d'origine reprennent leur place, les suivantes s'alignent dessous au même écart.
  function startOf(para, k) {
    var lines = para.lines;
    if (k < lines.length) return { x: lines[k].first.x, y: lines[k].first.y, u: lines[k].first.u };
    var last = lines[lines.length - 1].first;
    var c = Math.cos(para.ang);
    var n = Math.sin(para.ang);
    var down = (k - lines.length + 1) * para.pitch;
    var along = para.left - last.u;
    return { x: last.x + along * c + down * n, y: last.y + along * n - down * c, u: para.left };
  }

  // Les textes à poser pour une ligne : un seul (une ligne qui garde sa largeur naturelle ou en police du document), ou un par mot (police standard, ligne justifiée).
  function spansOf(para, face, line, at, extra) {
    var ref = face.ref;
    var c = Math.cos(para.ang);
    var n = Math.sin(para.ang);
    if (!line.words.length) return [];
    if (face.reused) return [{ rec: ref, px: at.x, py: at.y, pieces: piecesOf(face, line.words, extra), reused: true, blank: false, wNew: line.w + extra * (line.words.length - 1) }];
    if (!extra) return [{ rec: ref, px: at.x, py: at.y, other: { std: face.std, txt: face.clean(line.words.join(' ')) }, reused: false, blank: false, wNew: line.w }];
    var along = 0;
    return line.words.map(function (word) {
      var span = { rec: ref, px: at.x + along * c, py: at.y + along * n, other: { std: face.std, txt: face.clean(word) }, reused: false, blank: false, wNew: face.width(word) };
      along += face.width(word) + face.space + extra;
      return span;
    });
  }

  // Une ancienne ligne qui part toute entière : ses lettres, remplacées par leur propre largeur (ce qui suit dans la même opération ne bouge pas).
  function removal(ctx, line, index) {
    var els = line.real;
    var first = els[0];
    var last = els[els.length - 1];
    var rec = ctx.recs[first.ri];
    var wOld = last.u + last.w - first.u;
    return { index: index, els: els, first: first, last: last, rec: rec, ri: first.ri, text: '', blank: true, singleOp: els.every(function (e) { return e.ri === first.ri; }),
      endU: last.u + last.w, wOld: wOld, wNew: wOld, delta: 0 };
  }

  // Le texte d'en dessous : le haut de la ligne la plus proche, sous le paragraphe, dans sa colonne ; null quand il n'y en a pas.
  function nextBelow(read, para) {
    var last = para.lines[para.lines.length - 1];
    var mine = {};
    para.lines.forEach(function (line) { mine[line.key] = true; });
    var top = null;
    read.lines.forEach(function (line) {
      if (mine[line.key] || Math.abs(line.ang - para.ang) > 0.02 || line.v >= last.v - 0.5 * para.size) return;
      if (line.first.u >= para.right || line.last.u + line.last.w <= para.left) return;
      var edge = line.v + 0.82 * line.first.size;
      if (top === null || edge > top) top = edge;
    });
    return top;
  }

  // Ce que la personne doit savoir (voir l'en-tête).
  function warnings(ctx, read, para, face, shown, count, moved) {
    var warns = [];
    var ref = face.ref;
    if (!face.reused && ref.info.embedded) warns.push('font');
    if (face.bad) warns.push('chars');
    var view = ctx.view;
    var out = shown.some(function (s) {
      var at = ctx.toView(s.px, s.py);
      return at[0] < -0.5 || at[0] + s.wNew > view.w + 0.5 || at[1] + DESCENT * ref.size > view.h + 0.5;
    });
    if (out) warns.push('edge');
    if (!moved && count > para.lines.length) {
      var floor = para.lines[para.lines.length - 1].v - (count - para.lines.length) * para.pitch - DESCENT * para.size;
      var top = nextBelow(read, para);
      if (top !== null && floor < top) warns.push('below');
    }
    return warns;
  }

  // Le plan du paragraphe `para` (retext-para.js) pour `now` (le texte tapé, avec ses retours à la ligne) : { ok: true, spans, removed, leads, warns } comme `planLine`
  // (retext-plan.js), avec en plus les textes à poser (spans non blancs).
  async function planPara(ctx, read, para, now, move) {
    var unchanged = same(now, para.text) && now.indexOf('\n') < 0;
    if (unchanged && !move) return { ok: true, spans: [], removed: {}, leads: {}, warns: [] };
    var ref = Object.assign({}, para.ref, { tw: 0 });
    var face = await faceOf(ctx, ref, now);
    var first = para.right - para.lines[0].first.u;
    var lines = unchanged ? kept(para, face, first, para.right - para.left) : wrap(now, face, first, para.right - para.left);
    var spans = para.lines.map(function (line, k) { return removal(ctx, line, k); });
    var removed = {};
    spans.forEach(function (s) { s.els.forEach(function (e) { (removed[e.ri] = removed[e.ri] || {})[e.gi] = s.index; }); });
    var shown = [];
    lines.forEach(function (line, k) {
      var at = startOf(para, k);
      if (move) at = { x: at.x + move[0], y: at.y + move[1], u: at.u };
      spansOf(para, face, line, at, stretchOf(para, line, face, k === lines.length - 1)).forEach(function (s) { shown.push(s); spans.push(s); });
    });
    return { ok: true, spans: spans, removed: removed, leads: {}, warns: warnings(ctx, read, para, face, shown, lines.length, Boolean(move)) };
  }

  NS.planPara = planPara;
}());

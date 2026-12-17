// Modifier le texte DÉJÀ écrit (lot 4d) : ce qu'il faut faire pour qu'une ligne devienne la ligne que la personne a tapée. Pour chaque zone qui change (retext-diff.js) : quelles lettres
// partent, quel texte neuf vient, avec quelle police et de quelle largeur, où il se pose, et ce que cela déplace. Le texte neuf s'écrit dans la police du DOCUMENT quand toutes ses
// lettres y ont déjà été vues (un PDF n'embarque que les lettres qu'il utilise : c'est ce qui rend la chose possible), sinon dans la police standard la plus proche (Helvetica, Times
// ou Courier, en gras ou en italique comme l'original) et la ligne est dite « écrite autrement ». Les largeurs sont celles du PDF (retext-fonts.js). Rien n'est écrit ici : le plan se
// donne à retext-write.js. Script classique (`window.GfsRetext`).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var SPACE = 0.28; // la largeur d'une espace que le document n'a jamais écrite, en fois la taille (le « -280 » d'un TJ)
  var ASCENT = 0.82; // comme retext-lines.js : de quoi dire qu'un texte déplacé sort de la page
  var DESCENT = 0.22;
  var hexOf = function (bytes) { return '<' + Array.from(bytes, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('') + '>'; };

  // Les lettres vues dans la police `name` de la page : { lettre → { bytes, gw } } (la première vue).
  function observed(recs, name) {
    var table = new Map();
    recs.forEach(function (r) {
      if (r.font !== name || r.broken) return;
      r.gl.forEach(function (g) {
        if (g.bytes && g.ch && Array.from(g.ch).length === 1 && !table.has(g.ch)) table.set(g.ch, { bytes: g.bytes, gw: g.gw });
      });
    });
    return table;
  }

  // Le texte neuf dans la police du document : { pieces (le tableau d'un TJ), w (sa largeur en points) }, ou null quand une lettre manque.
  function reusing(rec, table, text) {
    var chars = Array.from(text);
    if (!chars.length || !chars.every(function (c) { return c === ' ' || table.has(c); })) return null;
    var pieces = [];
    var run = [];
    var w = 0;
    var unit = rec.th * rec.scale;
    chars.forEach(function (c) {
      if (c === ' ' && !table.has(' ')) {
        if (run.length) { pieces.push(hexOf(run)); run = []; }
        pieces.push('-280');
        w += SPACE * rec.fs * unit;
        return;
      }
      var g = table.get(c);
      run = run.concat(Array.from(g.bytes));
      w += (g.gw / 1000 * rec.fs + rec.tc + (c === ' ' ? rec.tw : 0)) * unit;
    });
    if (run.length) pieces.push(hexOf(run));
    return { pieces: pieces, w: w };
  }

  // Le texte neuf dans la police standard la plus proche : les lettres qu'elle ne sait pas écrire deviennent « ? ».
  async function standardly(ctx, rec, text) {
    var std = await ctx.standard(NS.standardName(rec.info.family));
    var txt = '';
    var bad = false;
    Array.from(text).forEach(function (c) { if (std.allowed[c.codePointAt(0)]) txt += c; else { txt += '?'; bad = true; } });
    return { std: std, txt: txt, bad: bad, w: std.font.widthOfTextAtSize(txt, rec.size) };
  }

  // Une zone de la ligne : les lettres qui partent, le texte qui vient, sa largeur.
  async function measure(ctx, line, zone, index) {
    var els = line.els.filter(function (e, k) { return !e.virt && line.offs[k] < zone.hi && line.offs[k] + e.ch.length > zone.lo; });
    if (!els.length) return null;
    var first = els[0];
    var last = els[els.length - 1];
    var rec = ctx.recs[first.ri];
    var span = { index: index, els: els, first: first, last: last, rec: rec, ri: first.ri, text: zone.text, blank: !zone.text.trim() };
    span.singleOp = els.every(function (e) { return e.ri === first.ri; });
    var range = line.els.filter(function (e, k) { return line.offs[k] < zone.hi && line.offs[k] + e.ch.length > zone.lo; }); // les écarts sans espace partent avec les mots
    span.endU = range[range.length - 1].u + range[range.length - 1].w;
    span.wOld = span.endU - range[0].u;
    var same = span.blank ? null : reusing(rec, ctx.table(rec.font), zone.text);
    if (same) Object.assign(span, { reused: true, pieces: same.pieces, wNew: same.w });
    else if (span.blank) Object.assign(span, { reused: false, wNew: 0 });
    else {
      var other = await standardly(ctx, rec, zone.text);
      Object.assign(span, { reused: false, other: other, wNew: other.w, bad: other.bad });
    }
    span.drawW = span.wNew; // la largeur de ce qui s'écrit, quoi que le flux en retienne (une zone qui reste garde sa largeur d'origine)
    if (zone.keep) span.wNew = span.wOld;
    span.delta = span.wNew - span.wOld;
    return span;
  }

  // Où chaque zone se pose : là où sa première lettre était, décalée de ce que les zones d'avant ont fait bouger ; centrée ou à droite quand la ligne tient dans une seule
  // opération (la ligne entière glisse alors de la moitié, ou de la totalité, de ce qu'elle a gagné). Rend ce dont la ligne glisse (`shift`, en points, vers la gauche).
  function place(spans, line, align) {
    var total = spans.reduce(function (sum, s) { return sum + s.delta; }, 0);
    var alignable = align !== 'left' && line.oneOp;
    var shift = alignable ? (align === 'center' ? total / 2 : total) : 0;
    var before = 0;
    spans.forEach(function (s) {
      var d = before - shift;
      s.px = s.first.x + d * Math.cos(s.rec.ang);
      s.py = s.first.y + d * Math.sin(s.rec.ang);
      before += s.delta;
    });
    return { shift: shift, total: total };
  }

  var REPOSITIONS = { Td: true, TD: true, Tm: true, 'T*': true, BT: true, ET: true };

  // L'opération `ri` reprend-elle là où la précédente finit (rien ne l'a replacée entre les deux) ? Alors elle suit son glissement.
  function continues(ctx, ri) {
    if (ri === 0) return false;
    var from = ctx.recs[ri - 1].opIndex;
    var to = ctx.recs[ri].opIndex;
    if (ctx.ops[to].op === '\'' || ctx.ops[to].op === '"') return false;
    for (var k = from + 1; k < to; k++) if (REPOSITIONS[ctx.ops[k].op]) return false;
    return true;
  }

  // Ce que chaque opération de la ligne doit glisser pour suivre : une zone plus large (ou plus étroite) pousse tout ce qui la suit. Une opération qui reprend là où la précédente
  // finit suit d'elle-même ; une autre, replacée par le PDF, reçoit un nombre au début de son TJ. Rend { rang de l'opération → glissement à ajouter, en points vers la droite }.
  function tails(ctx, line, spans, placed) {
    var order = [];
    line.real.forEach(function (e) { if (order.indexOf(e.ri) < 0) order.push(e.ri); });
    var end = {};
    var leads = {};
    order.forEach(function (ri) {
      var firstU = Math.min.apply(null, line.real.filter(function (e) { return e.ri === ri; }).map(function (e) { return e.u; }));
      var want = spans.filter(function (s) { return s.endU <= firstU + 0.01; }).reduce(function (sum, s) { return sum + s.delta; }, 0) - placed.shift;
      var auto = continues(ctx, ri) && end[ri - 1] !== undefined ? end[ri - 1] : 0;
      if (Math.abs(want - auto) > 0.01) leads[ri] = want - auto;
      end[ri] = want + spans.filter(function (s) { return s.last.ri === ri; }).reduce(function (sum, s) { return sum + s.delta; }, 0);
    });
    return leads;
  }

  // Ce qui reste de la ligne entre les rangs de caractères `from` et `to`, en morceaux d'une seule opération et sans écart (un écart que le PDF laisse sans espace finit un
  // morceau) : chaque mot garde ainsi sa police, sa taille, sa couleur et sa place d'origine quand la ligne est redessinée.
  function pieces(line, from, to) {
    var out = [];
    var last = -2;
    var cur = null;
    line.els.forEach(function (e, k) {
      if (e.virt || line.offs[k] < from || line.offs[k] >= to) return;
      if (!cur || e.ri !== cur.ri || last !== k - 1) { cur = { ri: e.ri, lo: line.offs[k], hi: 0 }; out.push(cur); }
      cur.hi = line.offs[k] + e.ch.length;
      last = k;
    });
    return out.map(function (p) { return { lo: p.lo, hi: p.hi, text: line.text.slice(p.lo, p.hi), keep: true }; });
  }

  // Les zones qui couvrent TOUTE la ligne : celles qui changent (`zones`) et, entre elles, ce qui reste.
  function tiled(line, zones) {
    var out = [];
    var at = 0;
    zones.forEach(function (z) {
      out.push.apply(out, pieces(line, at, z.lo));
      out.push(z);
      at = z.hi;
    });
    out.push.apply(out, pieces(line, at, line.text.length));
    return out;
  }

  // La ligne déplacée de `move` (le repère du PDF, des points) : chaque texte se pose plus loin, et toute la ligne est redessinée ; plus rien de ce qu'elle laisse dans le flux n'a à
  // suivre, chaque zone reprend donc sa largeur d'origine (le flux avance comme avant) et rien ne glisse.
  function carried(spans, move) {
    spans.forEach(function (s) {
      s.px += move[0];
      s.py += move[1];
      s.wNew = s.wOld;
      s.delta = 0;
    });
    return { shift: 0, total: 0 };
  }

  // Un texte déplacé sort-il de la page ? (de son début à sa fin, au-dessus de sa ligne de base et en dessous)
  function outside(ctx, spans) {
    return spans.some(function (s) {
      if (s.blank) return false;
      var from = ctx.toView(s.px, s.py);
      var to = ctx.toView(s.px + s.drawW * Math.cos(s.rec.ang), s.py + s.drawW * Math.sin(s.rec.ang));
      return Math.min(from[0], to[0]) < -0.5 || Math.max(from[0], to[0]) > ctx.view.w + 0.5 || from[1] - ASCENT * s.rec.size < -0.5 || from[1] + DESCENT * s.rec.size > ctx.view.h + 0.5;
    });
  }

  // Ce que la personne doit savoir : 'font' (écrit autrement), 'chars' (des lettres remplacées par « ? »), 'edge' (la ligne sort de la page).
  function warnings(ctx, line, spans, placed, moved) {
    var warns = [];
    var add = function (name) { if (warns.indexOf(name) < 0) warns.push(name); };
    spans.forEach(function (s) {
      if (!s.reused && !s.blank && s.rec.info.embedded) add('font'); // une police du document remplacée par une standard ; une police standard non embarquée reste la même
      if (s.bad) add('chars');
    });
    if (moved) { if (outside(ctx, spans)) add('edge'); return warns; }
    var rec = spans[0].rec;
    var cos = Math.cos(rec.ang);
    var sin = Math.sin(rec.ang);
    var move = placed.total - placed.shift;
    var startX = ctx.toView(line.first.x - placed.shift * cos, line.first.y - placed.shift * sin)[0];
    var endX = ctx.toView(line.last.x + line.last.w * cos + move * cos, line.last.y + line.last.w * sin + move * sin)[0];
    if (Math.min(startX, endX) < -0.5 || Math.max(startX, endX) > ctx.view.w + 0.5) add('edge');
    return warns;
  }

  // Le plan de la ligne `line` pour `now` (le texte tapé) : { ok: true, spans, removed (rang de l'opération → rang de la lettre → rang de la zone), leads (rang de l'opération →
  // glissement, en points), warns } ou { ok: false, reason }. `move` : [x, y] (le repère du PDF, des points) quand la ligne est aussi déplacée : elle est alors redessinée tout
  // entière, ce qui change et ce qui reste, chaque morceau à sa place d'origine plus ce déplacement.
  async function planLine(ctx, line, now, align, move) {
    var zones = NS.zones(line.text, now);
    if (!zones) return { ok: false, reason: 'empty' };
    if (!zones.length && !move) return { ok: true, spans: [], removed: {}, leads: {}, warns: [] };
    var all = move ? tiled(line, zones) : zones;
    var spans = [];
    for (var k = 0; k < all.length; k++) {
      var span = await measure(ctx, line, all[k], k);
      if (!span) return { ok: false, reason: 'nothing' };
      spans.push(span);
    }
    var placed = place(spans, line, align);
    if (move) placed = carried(spans, move);
    var removed = {};
    spans.forEach(function (s) {
      s.els.forEach(function (e) { (removed[e.ri] = removed[e.ri] || {})[e.gi] = s.index; });
    });
    return { ok: true, spans: spans, removed: removed, leads: tails(ctx, line, spans, placed), warns: warnings(ctx, line, spans, placed, Boolean(move)) };
  }

  NS.observed = observed;
  NS.reusing = reusing;
  NS.planLine = planLine;
}());

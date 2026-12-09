// Modifier le texte DÉJÀ écrit (lot 4d) : ce qu'il faut faire pour qu'une ligne devienne la ligne que la personne a tapée. Pour chaque zone qui change (retext-diff.js) : quelles lettres
// partent, quel texte neuf vient, avec quelle police et de quelle largeur, où il se pose, et ce que cela déplace. Le texte neuf s'écrit dans la police du DOCUMENT quand toutes ses
// lettres y ont déjà été vues (un PDF n'embarque que les lettres qu'il utilise : c'est ce qui rend la chose possible), sinon dans la police standard la plus proche (Helvetica, Times
// ou Courier, en gras ou en italique comme l'original) et la ligne est dite « écrite autrement ». Les largeurs sont celles du PDF (retext-fonts.js). Rien n'est écrit ici : le plan se
// donne à retext-write.js. Script classique (`window.GfsRetext`).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var SPACE = 0.28; // la largeur d'une espace que le document n'a jamais écrite, en fois la taille (le « -280 » d'un TJ)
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

  // Ce que la personne doit savoir : 'font' (écrit autrement), 'chars' (des lettres remplacées par « ? »), 'edge' (la ligne sort de la page).
  function warnings(ctx, line, spans, placed) {
    var warns = [];
    var add = function (name) { if (warns.indexOf(name) < 0) warns.push(name); };
    spans.forEach(function (s) {
      if (!s.reused && !s.blank && s.rec.info.embedded) add('font'); // une police du document remplacée par une standard ; une police standard non embarquée reste la même
      if (s.bad) add('chars');
    });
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
  // glissement, en points), warns } ou { ok: false, reason }.
  async function planLine(ctx, line, now, align) {
    var zones = NS.zones(line.text, now);
    if (!zones) return { ok: false, reason: 'empty' };
    if (!zones.length) return { ok: true, spans: [], removed: {}, leads: {}, warns: [] };
    var spans = [];
    for (var k = 0; k < zones.length; k++) {
      var span = await measure(ctx, line, zones[k], k);
      if (!span) return { ok: false, reason: 'nothing' };
      spans.push(span);
    }
    var placed = place(spans, line, align);
    var removed = {};
    spans.forEach(function (s) {
      s.els.forEach(function (e) { (removed[e.ri] = removed[e.ri] || {})[e.gi] = s.index; });
    });
    return { ok: true, spans: spans, removed: removed, leads: tails(ctx, line, spans, placed), warns: warnings(ctx, line, spans, placed) };
  }

  NS.observed = observed;
  NS.reusing = reusing;
  NS.planLine = planLine;
}());

// Modifier le texte DÉJÀ écrit (lot 4d) : écrire dans la page ce que retext-plan.js a décidé. Le flux de contenu de la page est recopié en retirant les lettres des mots changés
// (leur place est tenue par un nombre de crénage : tout ce qui suit, dans la même opération, suit le texte neuf) ; le texte neuf s'ajoute à la suite, en police du document
// (un petit bloc `BT … ET`) ou, faute de lettres, en police standard (pdf-lib). Rien n'est écrit dans le PDF d'origine : tout se passe sur la page copiée dans le PDF qu'on fabrique.
// Script classique (`window.GfsRetext`), qui n'a besoin que de pdf-lib, passé par le moteur.
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var MAX_RETEXTS = 300;
  var MAX_TEXT = 3000;
  var MAX_MOVE = 5000; // de combien de points un texte peut être déplacé (bien plus que n'importe quelle page)
  var ALIGNS = ['left', 'center', 'right'];
  var fmt = function (n) { return (Math.round(n * 1000) / 1000).toString(); };
  var unit = function (v) { return Math.max(0, Math.min(1, v)); };
  var encoder = new TextEncoder();

  // Un déplacement demandé : un nombre de points, 0 quand ce n'en est pas un.
  var moveOf = function (value) { return typeof value === 'number' && isFinite(value) ? Math.max(-MAX_MOVE, Math.min(MAX_MOVE, value)) : 0; };

  // Les retouches demandées, contrôlées une à une : [{ key, was, now, align, dx?, dy? }], ou null quand l'une n'est pas valable. `dx` et `dy` (seulement quand le texte est déplacé) : de combien de points
  // il l'est dans la page vue (vers la droite, vers le bas).
  function clean(raw) {
    if (!Array.isArray(raw) || raw.length > MAX_RETEXTS) return null;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var one = raw[i];
      var ok = one && typeof one.key === 'string' && one.key.length <= 40 && typeof one.was === 'string' && typeof one.now === 'string' && one.was.length <= MAX_TEXT && one.now.length <= MAX_TEXT;
      if (!ok) return null;
      var para = one.key.indexOf('p/') === 0; // un paragraphe garde les retours à la ligne que la personne a tapés
      var now = para ? one.now.replace(/\r\n?/g, '\n').replace(/\t+/g, ' ') : one.now.replace(/[\r\n\t]+/g, ' ');
      var made = { key: one.key, was: one.was, now: now, align: ALIGNS.indexOf(one.align) >= 0 && !para ? one.align : 'left' };
      if (moveOf(one.dx) || moveOf(one.dy)) { made.dx = moveOf(one.dx); made.dy = moveOf(one.dy); }
      out.push(made);
    }
    return out;
  }

  // La liste des ajouts d'une page, séparée : { others (ce qui est du lot 4a), retexts (les retouches contrôlées, ou null) }.
  function split(raw) {
    if (!Array.isArray(raw)) return { others: raw, retexts: [] };
    var mine = raw.filter(function (each) { return each && each.k === 'retext'; });
    return { others: raw.filter(function (each) { return !each || each.k !== 'retext'; }), retexts: clean(mine) };
  }

  // La suite des lettres d'une opération (et des nombres de son TJ), chaque lettre avec la zone qui la retire (`span`, undefined quand elle reste).
  function sequence(rec, o, removed) {
    var glyphs = [];
    rec.gl.forEach(function (g, i) { if (g.num === undefined) glyphs.push(i); });
    var width = glyphs.length && rec.gl[glyphs[0]].bytes ? rec.gl[glyphs[0]].bytes.length : 1;
    var seq = [];
    var k = 0;
    NS.itemsOf(o).forEach(function (item) {
      if (item.t === 'num') { seq.push({ n: item.v }); return; }
      if (item.t !== 'str') return;
      for (var c = 0; c < item.v.length; c += width) {
        var gi = glyphs[k++];
        seq.push({ gi: gi, bytes: item.v.subarray(c, c + width), span: removed[gi] });
      }
    });
    return seq;
  }

  var hexOf = function (bytes) { return '<' + Array.from(bytes, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('') + '>'; };

  // Le glyphe le plus proche de `from` dans le sens `step` (les nombres de crénage n'en sont pas).
  function nearGlyph(seq, from, step) {
    for (var k = from; k >= 0 && k < seq.length; k += step) if (seq[k].gi !== undefined) return seq[k];
    return null;
  }

  // L'opération réécrite : ses lettres gardées, un nombre à la place de chaque zone retirée (la largeur du texte neuf quand la zone est toute dans l'opération ; sinon l'ancienne
  // largeur de chaque lettre, et la différence sur la dernière), et un nombre au début quand l'opération doit glisser de `lead` points vers la droite pour suivre.
  function replacement(rec, o, removed, spans, lead) {
    var seq = sequence(rec, o, removed);
    var parts = [];
    var run = [];
    var current = -1;
    var flush = function () { if (run.length) { parts.push(hexOf(run)); run = []; } };
    seq.forEach(function (e, k) {
      if (e.n !== undefined) {
        var p = nearGlyph(seq, k - 1, -1);
        var q = nearGlyph(seq, k + 1, 1);
        var inside = p && q && p.span !== undefined && p.span === q.span && spans[p.span].singleOp;
        if (!inside) { flush(); parts.push(fmt(e.n)); }
        return;
      }
      if (e.span === undefined) { run = run.concat(Array.from(e.bytes)); current = -1; return; }
      flush();
      var s = spans[e.span];
      var adv = s.singleOp ? (e.span !== current ? s.wNew / rec.scale : 0) : rec.gl[e.gi].w + (s.last.gi === e.gi && s.last.ri === rec.index ? s.delta / rec.scale : 0);
      current = e.span;
      if (adv) parts.push(fmt(-adv * 1000 / (rec.fs * rec.th)));
    });
    flush();
    if (lead) parts.unshift(fmt(-lead / rec.scale * 1000 / (rec.fs * rec.th)));
    var a = o.args.filter(function (v) { return v.t === 'num'; }).map(function (v) { return v.v; });
    var move = o.op === '"' ? fmt(a[0]) + ' Tw ' + fmt(a[1]) + ' Tc T* ' : (o.op === '\'' ? 'T* ' : '');
    return move + '[' + parts.join(' ') + '] TJ';
  }

  // Le texte neuf, dans la police du document : un bloc isolé (`q … Q`) au même endroit, avec la même matrice, la même taille, les mêmes espacements et la même couleur.
  function block(s) {
    var r = s.rec;
    var tm = [r.m[0], r.m[1], r.m[2], r.m[3], s.px, s.py].map(fmt).join(' ');
    return 'q ' + r.fill.map(function (v) { return fmt(unit(v)); }).join(' ') + ' rg BT /' + r.font + ' ' + fmt(r.fs) + ' Tf ' + fmt(r.tc) + ' Tc ' + fmt(r.tw) + ' Tw ' +
      fmt(r.th * 100) + ' Tz ' + tm + ' Tm [' + s.pieces.join(' ') + '] TJ ET Q\n';
  }

  // Les coupes (début, fin, texte neuf) appliquées de la fin au début, puis le tout enveloppé (`q … Q`) : le texte ajouté part d'un état propre.
  function spliced(bytes, cuts, appended) {
    var made = bytes;
    cuts.sort(function (p, q) { return q.s - p.s; }).forEach(function (cut) {
      var ins = encoder.encode(cut.text);
      var next = new Uint8Array(made.length - (cut.e - cut.s) + ins.length);
      next.set(made.subarray(0, cut.s), 0);
      next.set(ins, cut.s);
      next.set(made.subarray(cut.e), cut.s + ins.length);
      made = next;
    });
    var head = encoder.encode('q\n');
    var tail = encoder.encode('\nQ\n' + appended);
    var all = new Uint8Array(head.length + made.length + tail.length);
    all.set(head, 0);
    all.set(made, head.length);
    all.set(tail, head.length + made.length);
    return all;
  }

  var contextOf = function (env, out, read, store) {
    var tables = {};
    return {
      recs: read.recs, ops: read.ops, view: env.view,
      table: function (font) { if (!tables[font]) tables[font] = NS.observed(read.recs, font); return tables[font]; },
      toView: function (x, y) { return NS.toView(env.view, x, y); },
      vector: function (dx, dy) { return NS.userVector(env.view, dx, dy); },
      standard: async function (name) {
        if (!store[name]) {
          var font = await out.embedFont(env.PDFLib.StandardFonts[name]);
          var allowed = {};
          font.getCharacterSet().forEach(function (code) { allowed[code] = true; });
          store[name] = { font: font, allowed: allowed };
        }
        return store[name];
      }
    };
  };

  // Les plans de chaque retouche, sans rien écrire : la liste des { retext, plan, line } ; une retouche qui ne passe pas porte sa raison.
  async function plans(ctx, read, retexts, report) {
    var used = {};
    var made = [];
    var paras = retexts.some(function (r) { return r.key.indexOf('p/') === 0; }) ? NS.paragraphs(read, ctx.view) : [];
    for (var i = 0; i < retexts.length; i++) {
      var each = retexts[i];
      var isPara = each.key.indexOf('p/') === 0;
      var line = (isPara ? paras : read.lines).filter(function (l) { return l.key === each.key; })[0];
      var fail = function (reason) { report.push({ key: each.key, status: 'skipped', reason: reason, warns: [] }); };
      if (!line || line.text !== each.was) { fail('changed'); continue; }
      if (!line.editable && !isPara) { fail(line.reason); continue; }
      var move = each.dx || each.dy ? ctx.vector(each.dx, each.dy) : null;
      var plan = isPara ? await NS.planPara(ctx, read, line, each.now, move) : await NS.planLine(ctx, line, each.now, each.align, move);
      if (!plan.ok) { fail(plan.reason); continue; }
      var touched = Object.keys(plan.removed).concat(Object.keys(plan.leads));
      if (touched.some(function (ri) { return used[ri]; })) { fail('shared'); continue; }
      touched.forEach(function (ri) { used[ri] = true; });
      report.push({ key: each.key, status: 'ok', reason: '', warns: plan.warns });
      made.push({ plan: plan, line: line });
    }
    return made;
  }

  // Les textes en police standard, après le nouveau flux (pdf-lib ajoute son texte à la suite de ce que la page contient). La police est posée une fois par suite de textes : avec
  // `font` à chaque appel, pdf-lib donnerait un nom de police neuf à chaque mot, et une page relue verrait une écriture différente par mot (donc plus de paragraphe).
  function drawAll(PDFLib, page, draws) {
    var original = page.font;
    var current = null;
    draws.forEach(function (s) {
      if (s.other.std.font !== current) { current = s.other.std.font; page.setFont(current); }
      page.drawText(s.other.txt, { x: s.px, y: s.py, size: s.rec.size, color: PDFLib.rgb(unit(s.rec.fill[0]), unit(s.rec.fill[1]), unit(s.rec.fill[2])),
        rotate: PDFLib.degrees(s.rec.ang * 180 / Math.PI) });
    });
    if (original) page.setFont(original); else if (current) page.resetFont();
  }

  // Applique `retexts` à `page` (une page de `out`, copiée du PDF d'origine) : rend le rapport [{ key, status: 'ok' | 'skipped', reason, warns }]. `env` : { PDFLib, view },
  // `glyphLists` : les lettres de pdf.js (retext-lines.js `glyphLists`), `store` : les polices standard déjà posées dans `out` (le même objet que celui des ajouts).
  async function apply(env, out, page, glyphLists, retexts, store) {
    var PDFLib = env.PDFLib;
    var report = [];
    var read = NS.read(PDFLib, page, glyphLists);
    if (read.mismatch) return retexts.map(function (r) { return { key: r.key, status: 'skipped', reason: 'codes', warns: [] }; });
    var ctx = contextOf(env, out, read, store);
    read.recs.forEach(function (r, k) { r.index = k; });
    var made = await plans(ctx, read, retexts, report);
    var cuts = [];
    var draws = [];
    var appended = '';
    made.forEach(function (item) {
      var spans = item.plan.spans;
      var touched = Object.keys(item.plan.removed).concat(Object.keys(item.plan.leads)).filter(function (ri, k, all) { return all.indexOf(ri) === k; });
      touched.forEach(function (ri) {
        var rec = read.recs[ri];
        var o = read.ops[rec.opIndex];
        cuts.push({ s: o.s, e: o.e, text: replacement(rec, o, item.plan.removed[ri] || {}, spans, item.plan.leads[ri] || 0) });
      });
      spans.forEach(function (s) {
        if (s.blank) return;
        if (s.reused) appended += block(s); else draws.push(s);
      });
    });
    if (!cuts.length) return report;
    page.node.set(PDFLib.PDFName.of('Contents'), out.context.register(out.context.flateStream(spliced(read.bytes, cuts, appended))));
    drawAll(PDFLib, page, draws);
    return report;
  }

  NS.clean = clean;
  NS.split = split;
  NS.apply = apply;
}());

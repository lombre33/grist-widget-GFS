// Modifier le texte DÉJÀ écrit (lot 4d) : les lignes d'une page, prêtes à être choisies. `read` lit une page (le flux, ses lettres, ses lignes, ce qu'on peut réécrire) ; `describe`
// la dit à l'écran, dans le repère de la page telle qu'on la voit (points, origine en haut à gauche, comme les ajouts du lot 4a : atelier/edits.js). Une ligne qu'on ne peut pas
// réécrire reste dans la liste avec sa raison (grisée à l'écran, jamais cachée) : 'empty' (rien que des blancs), 'invisible' (texte d'une reconnaissance de caractères, sous l'image
// d'un scan), 'type3' (police dessinée lettre par lettre), 'vertical' (écriture verticale), 'codes' (les lettres du PDF et celles de pdf.js ne se recoupent pas), 'overlap' (texte
// écrit deux fois l'un sur l'autre, gras simulé ou ombre), 'angle' (texte penché). Script classique (`window.GfsRetext`).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var SHOW = NS.SHOW;
  var ASCENT = 0.82; // le haut d'une ligne au-dessus de sa ligne de base, en fois sa taille (de quoi la montrer et la viser à la souris)
  var DESCENT = 0.22;

  // Les octets du flux de contenu de la page de pdf-lib (les morceaux mis bout à bout, un saut de ligne entre eux).
  function contentBytes(PDFLib, page) {
    var parts = [];
    var context = page.doc.context;
    var take = function (object) {
      var stream = context.lookup(object);
      if (stream instanceof PDFLib.PDFRawStream) parts.push(PDFLib.decodePDFRawStream(stream).decode());
      else if (stream && stream.contents) parts.push(stream.contents);
    };
    var contents = page.node.Contents();
    if (contents instanceof PDFLib.PDFArray) { for (var k = 0; k < contents.size(); k++) take(contents.get(k)); } else take(page.node.get(PDFLib.PDFName.of('Contents')));
    var total = parts.reduce(function (sum, p) { return sum + p.length + 1; }, 0);
    var all = new Uint8Array(total);
    var at = 0;
    parts.forEach(function (p) { all.set(p, at); at += p.length; all[at++] = 10; });
    return all;
  }

  // Le texte de la ligne et la place (en caractères) de chaque lettre dedans.
  function writeOut(line) {
    var at = 0;
    line.offs = line.els.map(function (e) { var here = at; at += e.ch.length; return here; });
    line.text = line.els.map(function (e) { return e.ch; }).join('');
  }

  // Pourquoi une ligne ne se réécrit pas ('' quand elle se réécrit).
  function whyNot(line, recs) {
    var real = line.els.filter(function (e) { return !e.virt; });
    if (!real.some(function (e) { return e.ch.trim(); })) return 'empty';
    var used = real.map(function (e) { return recs[e.ri]; });
    if (used.some(function (r) { return r.mode === 3; })) return 'invisible';
    if (used.some(function (r) { return r.info.type3; })) return 'type3';
    if (used.some(function (r) { return r.info.vertical; })) return 'vertical';
    if (used.some(function (r) { return r.broken; })) return 'codes';
    return real.some(function (e) { return e.dup; }) ? 'overlap' : '';
  }

  // Les repères d'une ligne : sa première lettre, sa clé (sa place dans le PDF : elle ne change pas tant que le PDF ne change pas), son état.
  function annotate(lines, recs) {
    var seen = {};
    lines.forEach(function (line) {
      writeOut(line);
      line.real = line.els.filter(function (e) { return !e.virt; });
      line.first = line.real[0];
      line.last = line.real[line.real.length - 1];
      var base = line.first.x.toFixed(1) + ',' + line.first.y.toFixed(1);
      seen[base] = (seen[base] || 0) + 1;
      line.key = seen[base] > 1 ? base + '#' + seen[base] : base;
      line.oneOp = line.real.every(function (e) { return e.ri === line.first.ri; });
      line.reason = whyNot(line, recs);
      line.editable = !line.reason;
    });
    lines.sort(function (p, q) { return q.v - p.v || p.first.u - q.first.u; });
  }

  // Lit la page `page` (pdf-lib) : { recs, lines, ops, bytes } ; `mismatch` quand pdf.js et le flux ne montrent pas le même nombre de textes (rien n'est lisible alors).
  function read(PDFLib, page, glyphLists) {
    var bytes = contentBytes(PDFLib, page);
    var ops = NS.parse(bytes);
    var shown = ops.filter(function (o) { return SHOW[o.op]; }).length;
    if (shown !== glyphLists.length) return { bytes: bytes, ops: ops, recs: [], lines: [], mismatch: true };
    var recs = NS.interpret(ops, glyphLists, NS.fontsOf(PDFLib, page));
    var lines = NS.buildLines(recs).filter(function (l) { return l.els.length; });
    annotate(lines, recs);
    return { bytes: bytes, ops: ops, recs: recs, lines: lines, mismatch: false };
  }

  // Les lettres que pdf.js voit, opération qui montre du texte après opération, dans l'ordre : `pdfjs` (la bibliothèque), `doc` (le PDF ouvert), `number` (la page, à partir de 1).
  // Sans les annotations (leur texte n'est pas dans le flux de la page).
  async function glyphLists(pdfjs, doc, number) {
    var page = await doc.getPage(number);
    var list = await page.getOperatorList({ annotationMode: 0 });
    var shows = {};
    ['showText', 'showSpacedText', 'nextLineShowText', 'nextLineSetSpacingShowText'].forEach(function (name) { shows[pdfjs.OPS[name]] = true; });
    var out = [];
    list.fnArray.forEach(function (fn, i) { if (shows[fn]) out.push(list.argsArray[i][0]); });
    page.cleanup();
    return out;
  }

  // Un point du PDF (x, y vers le haut) dans le repère de la page vue : [x, y vers le bas].
  function toView(view, ux, uy) {
    var vx = ux - view.x;
    var vy = uy - view.y;
    if (view.r === 90) { vx = uy - view.y; vy = view.x + view.W - ux; } else if (view.r === 180) { vx = view.x + view.W - ux; vy = view.y + view.H - uy; } else if (view.r === 270) {
      vx = view.y + view.H - uy;
      vy = ux - view.x;
    }
    return [vx, view.h - vy];
  }

  // Un déplacement dans la page vue (points, x vers la droite, y vers le bas) dit dans le repère du PDF : [x, y vers le haut]. Les rotations de page sont des quarts de tour, la
  // matrice de `toView` se renverse donc par ses deux colonnes.
  function userVector(view, dx, dy) {
    var o = toView(view, 0, 0);
    var a = toView(view, 1, 0);
    var b = toView(view, 0, 1);
    return [(a[0] - o[0]) * dx + (a[1] - o[1]) * dy, (b[0] - o[0]) * dx + (b[1] - o[1]) * dy];
  }

  var hex = function (rgb) { return '#' + rgb.map(function (v) { var n = Math.max(0, Math.min(255, Math.round(v * 255))); return (n < 16 ? '0' : '') + n.toString(16); }).join(''); };

  // La ligne pour l'écran : { key, text, x, y, w, h, size, color, editable, reason, oneOp }. `x`, `y`, `w`, `h` : la boîte de la ligne dans la page vue (null quand le texte est penché).
  function describe(line, recs, view) {
    var r = recs[line.first.ri];
    var out = { key: line.key, text: line.text, size: Math.round(line.first.size * 100) / 100, color: hex(r.fill), editable: line.editable, reason: line.reason, oneOp: line.oneOp, box: null };
    var turn = r.ang - view.r * Math.PI / 180;
    if (Math.abs(Math.sin(turn)) > 0.02 || Math.cos(turn) < 0) { out.editable = false; out.reason = out.reason || 'angle'; return out; }
    var a = toView(view, line.first.x, line.first.y);
    var dx = line.last.x + line.last.w * Math.cos(r.ang) - line.first.x;
    var dy = line.last.y + line.last.w * Math.sin(r.ang) - line.first.y;
    var size = line.first.size;
    out.box = { x: a[0], y: a[1] - ASCENT * size, w: Math.hypot(dx, dy), h: (ASCENT + DESCENT) * size };
    return out;
  }

  NS.read = read;
  NS.glyphLists = glyphLists;
  NS.describe = describe;
  NS.toView = toView;
  NS.userVector = userVector;
}());

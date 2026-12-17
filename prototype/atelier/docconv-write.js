// Du modèle de document aux paragraphes Word (« Ouvrir un PDF comme document dans Publipostage+ », lot 1) : polices, suites de lettres (gras, italique, souligné, couleur, exposant),
// liens, titres, listes, retraits, tabulations, en-tête et pied de page. Script classique (`window.GfsDocConv`) ; la bibliothèque `docx` (`D`) lui est passée, il n'importe rien.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var LINK_COLOR = '0000FF';
  var FAMILIES = [
    [/^(calibri|carlito)/i, 'Calibri'],
    [/^(arial|helvetica|arimo|liberation ?sans|nimbus ?sans|dejavu ?sans|verdana|tahoma|segoe|roboto|open ?sans|lato|inter|marianne)/i, 'Arial'],
    [/^(georgia|gelasio)/i, 'Georgia'],
    [/^(courier|consolas|lucida console|monaco|menlo|cousine|liberation ?mono|dejavu ?sans ?mono)/i, 'Courier New'],
    [/^(times|tinos|liberation ?serif|cambria|caladea|garamond|palatino|book|minion|dejavu ?serif|nimbus ?roman)/i, 'Times New Roman']
  ];

  var tw = function (pt) { return Math.round(pt * 20); };
  var hex6 = function (h) { return (h || '#000000').replace('#', '').toUpperCase(); };

  // Du texte presque blanc est écrit sur un fond (bandeau, colonne foncée) que le lot 1 ne reprend pas : il serait invisible sur la page blanche, il passe en noir.
  var PALE = 0.85;
  var inkOf = function (color) { return isPale(color) ? '000000' : hex6(color); };
  function isPale(color) {
    var c = hex6(color);
    var lum = (parseInt(c.slice(0, 2), 16) * 0.299 + parseInt(c.slice(2, 4), 16) * 0.587 + parseInt(c.slice(4, 6), 16) * 0.114) / 255;
    return lum >= PALE;
  }

  // La police de la liste de Publipostage+ la plus proche d'une police du PDF ; `fonts` retient ce qui a été remplacé ({ police du PDF: police du document }).
  function familyOf(run, fonts) {
    var base = String(run.base || '').replace(/^[A-Z]{6}\+/, '').replace(/[-,](bold|italic|oblique|regular|roman|bolditalic|boldoblique|mt|ps).*$/i, '').replace(/(MT|PS)$/, '');
    for (var i = 0; i < FAMILIES.length; i++) { if (FAMILIES[i][0].test(base)) return FAMILIES[i][1]; }
    var guess = run.mono ? 'Courier New' : (run.serif ? 'Times New Roman' : 'Arial');
    fonts[base || '?'] = guess;
    return guess;
  }

  // ---------- les suites de lettres ----------

  // Coupe une suite aux bords des liens ; rend [{ …suite, text, px, link }].
  function splitByLinks(run, ranges) {
    var out = [];
    var cur = null;
    run.px.forEach(function (p, i) {
      var mid = (p[0] + p[1]) / 2;
      var hit = ranges.filter(function (r) { return mid >= r.x0 - 0.5 && mid <= r.x1 + 0.5; })[0];
      var tag = hit ? hit.url : null;
      if (!cur || cur.link !== tag) { cur = Object.assign({}, run, { text: '', px: [], link: tag }); out.push(cur); }
      cur.text += run.text[i];
      cur.px.push(p);
    });
    return out;
  }

  // Les liens qui touchent une ligne : la ligne de base est dans la hauteur du lien.
  function linksOn(ctx, line) {
    return (ctx.links[line.page] || []).filter(function (k) { return line.y > k.y0 - 2 && line.y - 0.5 * line.size < k.y1 + 2 && line.y > k.y0 && line.y < k.y1 + 3; });
  }

  function textRun(D, r, font, extra, ctx) {
    var keep = ctx && ctx.onDark;
    if (ctx && !keep && isPale(r.color)) ctx.report.pale += 1;
    var o = {
      text: r.text, font: font, size: Math.round(r.size * 2), color: keep ? hex6(r.color) : inkOf(r.color), bold: r.bold || undefined, italics: r.italic || undefined,
      underline: r.underline ? {} : undefined, superScript: r.script === 'sup' || undefined, subScript: r.script === 'sub' || undefined
    };
    return new D.TextRun(Object.assign(o, extra || {}));
  }

  function runsFor(ctx, line) {
    var D = ctx.D;
    var links = linksOn(ctx, line);
    var out = [];
    line.runs.forEach(function (run) {
      (links.length ? splitByLinks(run, links) : [run]).forEach(function (r) {
        if (!r.text) return;
        var font = familyOf(r, ctx.fonts);
        if (!r.link) { out.push(textRun(D, r, font, null, ctx)); return; }
        ctx.report.links += 1;
        out.push(new D.ExternalHyperlink({ link: r.link, children: [textRun(D, r, font, { color: LINK_COLOR, underline: {} })] }));
      });
    });
    return out;
  }

  // ---------- un paragraphe ----------

  // L'espace avant un paragraphe : l'écart avec la ligne de base précédente moins l'interligne, ou avec le bas du tableau ou de l'image d'avant ; au début d'une page, d'une case ou d'une
  // colonne : l'écart avec le haut de la zone. L'espace après ne sert que devant un tableau (Word n'en met pas avant lui).
  function spacingOf(D, p, prev, first, ctx) {
    var pitch = p.pitch || (prev && prev.pitch) || p.size * 1.2;
    var before = p.top - ctx.marginTop;
    if (!first && prev) before = prev.t === 'p' ? p.baseFirst - prev.baseLast - pitch : p.top - prev.bottom;
    return { before: tw(Math.max(0, before)), after: tw(Math.max(0, p.gapAfter || 0)), line: tw(pitch), lineRule: D.LineRuleType.AT_LEAST };
  }

  function indentOf(p) {
    if (p.list || !(p.indentLeft || p.indentFirst)) return undefined;
    var o = { left: tw(p.indentLeft) };
    if (p.indentFirst > 0) o.firstLine = tw(p.indentFirst); else if (p.indentFirst < 0) o.hanging = tw(-p.indentFirst);
    return o;
  }

  var MIN_LEAD = 20; // points : sous ce retrait, Publipostage+ ne peut pas faire une colonne vide devant le texte (sa plus étroite en fait 19)

  // Une deuxième « morceau » sur la même ligne de base : tabulation, alignée à droite quand il touche la marge droite. Publipostage+ ne fait des colonnes que d'un paragraphe sans retrait :
  // un retrait devient une tabulation devant le texte, sur un cran à gauche (un retrait de moins de 20 points est perdu : une colonne vide plus étroite ne tient pas).
  function addTabs(D, p, ctx, o) {
    var stops = [];
    if (o.indent && !p.list) {
      if (p.indentLeft >= MIN_LEAD) {
        stops.push({ type: D.TabStopType.LEFT, position: tw(p.lines[0].x0 - p.box.x0) });
        o.children.unshift(new D.TextRun({ text: '\t' }));
      }
      o.indent = undefined;
    }
    p.tabbed.forEach(function (l) {
      var right = Math.abs(l.x1 - p.box.x1) < 4;
      stops.push({ type: right ? D.TabStopType.RIGHT : D.TabStopType.LEFT, position: tw((right ? l.x1 : l.x0) - p.box.x0) });
      o.children.push(new D.TextRun({ text: '\t' }));
      Array.prototype.push.apply(o.children, runsFor(ctx, l));
    });
    o.tabStops = stops;
    ctx.report.tabs += 1;
  }

  // `p` : le paragraphe du modèle ; `prev` : le précédent sur la même page ; `first` : le premier de la page ; `pageStart` : la page commence ici (saut de page).
  function paragraphFor(ctx, p, prev, first, pageStart) {
    var D = ctx.D;
    var o = { children: [], spacing: spacingOf(D, p, prev, first, ctx), indent: indentOf(p) };
    o.alignment = { left: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED }[p.align];
    if (p.heading) { o.heading = [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3][p.heading - 1]; ctx.report.headings += 1; }
    if (p.list) {
      ctx.report.lists += 1;
      o.numbering = { reference: p.list.kind === 'bullet' ? 'puces' : 'nombres', level: p.list.level || 0, instance: p.list.instance || 1 };
    }
    if (pageStart) o.pageBreakBefore = true;
    p.lines.forEach(function (l, i) {
      if (i > 0) o.children.push(new D.TextRun({ text: ' ', size: Math.round(l.size * 2) }));
      Array.prototype.push.apply(o.children, runsFor(ctx, l));
    });
    if (p.tabbed) addTabs(D, p, ctx, o);
    return new D.Paragraph(o);
  }

  // ---------- en-tête et pied de page ----------

  // Les nombres d'une ligne de pied de page : le premier est le numéro de la page, un second égal au nombre de pages (après « / » ou « sur ») est le total.
  function numberRuns(D, r, base, state) {
    var out = [];
    r.text.split(/(\d+)/).forEach(function (part) {
      if (!part) return;
      if (!/^\d+$/.test(part)) { out.push(new D.TextRun(Object.assign({ text: part }, base))); state.sep = /(\/|sur)\s*$/.test(part); return; }
      var total = state.count > 0 && state.sep && Number(part) === state.pages;
      out.push(new D.TextRun(Object.assign({ children: [total ? D.PageNumber.TOTAL_PAGES : D.PageNumber.CURRENT] }, base)));
      state.count += 1;
      state.sep = false;
    });
    return out;
  }

  function edgeParagraph(ctx, l, model) {
    var D = ctx.D;
    var edge = Math.abs((l.x0 + l.x1) / 2 - model.w / 2) < 8 ? D.AlignmentType.CENTER : (Math.abs(l.x1 - (model.w - model.margins.right)) < 8 ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT);
    var pageNo = /page|^\s*\d+\s*(\/|sur)|^\s*\d+\s*$/i.test(l.text);
    var state = { count: 0, sep: false, pages: model.pages.length };
    var children = [];
    l.runs.forEach(function (r) {
      var base = { font: familyOf(r, ctx.fonts), size: Math.round(r.size * 2), color: inkOf(r.color), bold: r.bold || undefined, italics: r.italic || undefined };
      if (pageNo) Array.prototype.push.apply(children, numberRuns(D, r, base, state)); else children.push(new D.TextRun(Object.assign({ text: r.text }, base)));
    });
    return new D.Paragraph({ alignment: edge, children: children });
  }

  // L'en-tête (ou le pied) du document : { default } pour `docx`, ou undefined quand il n'y en a pas.
  function edgeOf(ctx, lines, footer, model) {
    if (!lines || !lines.length) return undefined;
    var kids = lines.map(function (l) { return edgeParagraph(ctx, l, model); });
    return footer ? { default: new ctx.D.Footer({ children: kids }) } : { default: new ctx.D.Header({ children: kids }) };
  }

  NS.tw = tw;
  NS.paragraphFor = paragraphFor;
  NS.edgeOf = edgeOf;
}());

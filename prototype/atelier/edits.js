// Ce que la personne pose SUR une page (lot 4 de l'atelier PDF, demande du porteur du 08/12 : « modifier les PDF ») : du texte, des formes, un trait ou une flèche, un
// surlignage, une image (lot 4b : une image, ou la signature dessinée). Script classique chargé avant moteur.js (`window.GfsEdits`) ; il n'a besoin que de pdf-lib, que `moteur.js` lui passe. Rien de ce qui existe dans la page ne
// change : ce qui est posé s'ajoute par-dessus (le texte sous un rectangle plein reste dans le PDF : le caviardage vrai, `redact`, refait la page en image, lot 4b-2).
//
// Une modification est un petit objet, dans le repère DE LA PAGE TELLE QU'ELLE S'AFFICHE avant toute rotation de l'atelier : des points (1/72 de pouce), l'origine en haut à
// gauche, l'axe vertical vers le bas. Une page tournée dans l'atelier garde ses modifications dessus ; une page copiée emporte les siennes. Les types :
//   { k: 'text', x, y, w, size, color, text, bold, italic }   texte : (x, y) est son coin haut-gauche, `w` la largeur où il passe à la ligne, les `\n` sont des retours ;
//   { k: 'rect' | 'ellipse', x, y, w, h, stroke, fill, width }   forme : `stroke` et `fill` sont une couleur « #rrggbb » ou '' (rien), `width` l'épaisseur du trait ;
//   { k: 'line', x1, y1, x2, y2, color, width, arrow }          trait, avec une flèche au bout quand `arrow` est vrai ;
//   { k: 'hilite', x, y, w, h, color }                           surlignage : le jaune se mélange à ce qui est dessous (le texte reste lisible) ;
//   { k: 'image', x, y, w, h, ref }                              image : `ref` nomme une image que GFS a donnée au moteur (atelier/pictures.js, message `pics`), jamais ses octets ici ;
//   { k: 'redact', x, y, w, h }                                  zone à caviarder (lot 4b-2) : ici un rectangle noir (aperçus, pages en images) ; le PDF fabriqué refait la page en
//                                                                image avec le noir dessus (atelier/redact.js), car un rectangle noir seul laisse le texte dessous dans le PDF.
// `clean` contrôle tout (rien de ce qui arrive du plan, d'un brouillon ou d'un message n'est pris tel quel) ; `draw` écrit sur une page de pdf-lib.
(function () {
  'use strict';

  var MAX_EDITS = 300;
  var MAX_TEXT = 3000;
  var LIMIT = 100000; // les coordonnées restent dans cette boîte (une page est au plus 14 400 points de côté)
  var LINE_HEIGHT = 1.2; // la hauteur d'une ligne de texte, en fois sa taille : la même que celle du champ où la personne tape (js/atelier/atelier-edits.js)
  var BASELINE = 0.9465; // la ligne de base du texte sous son bord haut, en fois sa taille : ce que fait le navigateur pour une ligne de 1,2 en Arial/Helvetica
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var REF = /^[a-z0-9]{1,24}$/;

  var num = function (value, min, max) { return typeof value === 'number' && isFinite(value) && value >= min && value <= max; };
  var color = function (value) { return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : null; };
  var colorOrNone = function (value) { return value === '' ? '' : color(value); };
  var id = function (value) { return typeof value === 'string' && value.length <= 24 ? value : ''; };

  // Une modification contrôlée : une copie à elle, dans ses bornes, ou null quand elle n'est pas valable.
  function cleanOne(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var base = { k: raw.k, id: id(raw.id) };
    var fine = function (list) { return list.every(function (value) { return num(value, -LIMIT, LIMIT); }); };
    if (raw.k === 'text') {
      var ink = color(raw.color);
      if (typeof raw.text !== 'string' || !ink || !fine([raw.x, raw.y]) || !num(raw.w, 10, 14400) || !num(raw.size, 4, 200)) return null;
      return Object.assign(base, { x: raw.x, y: raw.y, w: raw.w, size: raw.size, color: ink, text: raw.text.slice(0, MAX_TEXT), bold: raw.bold === true, italic: raw.italic === true });
    }
    if (raw.k === 'rect' || raw.k === 'ellipse') {
      var stroke = colorOrNone(raw.stroke);
      var fill = colorOrNone(raw.fill);
      if (stroke === null || fill === null || !fine([raw.x, raw.y]) || !num(raw.w, 0.5, 14400) || !num(raw.h, 0.5, 14400) || !num(raw.width, 0.25, 40)) return null;
      return Object.assign(base, { x: raw.x, y: raw.y, w: raw.w, h: raw.h, stroke: stroke, fill: fill, width: raw.width });
    }
    if (raw.k === 'line') {
      var tint = color(raw.color);
      if (!tint || !fine([raw.x1, raw.y1, raw.x2, raw.y2]) || !num(raw.width, 0.25, 40)) return null;
      return Object.assign(base, { x1: raw.x1, y1: raw.y1, x2: raw.x2, y2: raw.y2, color: tint, width: raw.width, arrow: raw.arrow === true });
    }
    if (raw.k === 'hilite') {
      var wash = color(raw.color);
      if (!wash || !fine([raw.x, raw.y]) || !num(raw.w, 0.5, 14400) || !num(raw.h, 0.5, 14400)) return null;
      return Object.assign(base, { x: raw.x, y: raw.y, w: raw.w, h: raw.h, color: wash });
    }
    if (raw.k === 'redact') {
      if (!fine([raw.x, raw.y]) || !num(raw.w, 0.5, 14400) || !num(raw.h, 0.5, 14400)) return null;
      return Object.assign(base, { x: raw.x, y: raw.y, w: raw.w, h: raw.h });
    }
    if (raw.k === 'image') {
      if (typeof raw.ref !== 'string' || !REF.test(raw.ref) || !fine([raw.x, raw.y]) || !num(raw.w, 0.5, 14400) || !num(raw.h, 0.5, 14400)) return null;
      return Object.assign(base, { x: raw.x, y: raw.y, w: raw.w, h: raw.h, ref: raw.ref });
    }
    return null;
  }

  // La liste contrôlée : la liste vide quand il n'y a rien, null quand une modification n'est pas valable (la fabrication est refusée : rien n'est écrit de travers).
  function clean(raw) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.length > MAX_EDITS) return null;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var one = cleanOne(raw[i]);
      if (!one) return null;
      out.push(one);
    }
    return out;
  }

  var rgb = function (PDFLib, hex) {
    return PDFLib.rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  };

  var STYLES = { 'false:false': 'Helvetica', 'true:false': 'HelveticaBold', 'false:true': 'HelveticaOblique', 'true:true': 'HelveticaBoldOblique' };

  // Les polices dont les textes ont besoin, posées une fois par document : { 'Helvetica': { font, allowed } }.
  async function fontsFor(PDFLib, out, edits, store) {
    for (var i = 0; i < edits.length; i++) {
      if (edits[i].k !== 'text') continue;
      var name = STYLES[String(edits[i].bold) + ':' + String(edits[i].italic)];
      if (store[name]) continue;
      var font = await out.embedFont(PDFLib.StandardFonts[name]);
      var allowed = {};
      font.getCharacterSet().forEach(function (code) { allowed[code] = true; });
      store[name] = { font: font, allowed: allowed };
    }
  }

  // Le texte coupé en lignes de `width` points au plus : les retours à la ligne de la personne d'abord, puis le passage à la ligne par mots (un mot plus long que la
  // ligne est coupé où il déborde). Les caractères que la police ne sait pas écrire deviennent « ? ».
  function linesOf(entry, size, width, value) {
    var safe = function (text) {
      var made = '';
      Array.from(text).forEach(function (ch) { made += entry.allowed[ch.codePointAt(0)] ? ch : '?'; });
      return made;
    };
    var measure = function (text) { return entry.font.widthOfTextAtSize(text, size); };
    var lines = [];
    value.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n').forEach(function (raw) {
      var paragraph = safe(raw); // les retours à la ligne se coupent AVANT : « \n » n'est pas un caractère de la police
      var line = '';
      paragraph.split(' ').forEach(function (word) {
        var tryLine = line ? line + ' ' + word : word;
        if (measure(tryLine) <= width || !line) {
          line = tryLine;
          while (measure(line) > width && line.length > 1) {
            var cut = line.length - 1;
            while (cut > 1 && measure(line.slice(0, cut)) > width) cut--;
            lines.push(line.slice(0, cut));
            line = line.slice(cut);
          }
          return;
        }
        lines.push(line);
        line = word;
      });
      lines.push(line);
    });
    return lines;
  }

  // Les images que les modifications posent, mises dans le PDF une fois par document : store['image:' + ref]. `pics` : { ref: { bytes (Uint8Array), mime } } (moteur.js).
  async function picturesFor(out, edits, store, pics) {
    for (var i = 0; i < edits.length; i++) {
      var edit = edits[i];
      var key = 'image:' + edit.ref;
      if (edit.k !== 'image' || store[key] || !pics || !pics[edit.ref]) continue;
      var one = pics[edit.ref];
      store[key] = one.mime === 'image/png' ? await out.embedPng(one.bytes) : await out.embedJpg(one.bytes);
    }
  }

  // Écrit `edits` (contrôlées) sur `page`, une page de pdf-lib, AVANT que l'atelier la tourne. `view` : { x, y, W, H, r, w, h } (la page telle qu'elle s'affiche, moteur.js
  // `viewOf`), `toUser(view, vx, vy)` passe d'un point vu (origine en bas à gauche) au point du PDF, `store` : les polices et images déjà posées (un objet par document), `pics`
  // : les images que le moteur a reçues.
  async function draw(PDFLib, out, page, edits, view, toUser, store, pics) {
    if (!edits || !edits.length) return;
    await fontsFor(PDFLib, out, edits, store);
    await picturesFor(out, edits, store, pics);
    var at = function (x, y) { var p = toUser(view, x, view.h - y); return { x: p[0], y: p[1] }; };
    var turn = PDFLib.degrees(view.r);
    edits.forEach(function (edit) {
      if (edit.k === 'text') {
        var entry = store[STYLES[String(edit.bold) + ':' + String(edit.italic)]];
        linesOf(entry, edit.size, edit.w, edit.text).forEach(function (line, row) {
          if (!line.trim()) return;
          var p = at(edit.x, edit.y + edit.size * BASELINE + row * edit.size * LINE_HEIGHT);
          page.drawText(line, { x: p.x, y: p.y, size: edit.size, font: entry.font, color: rgb(PDFLib, edit.color), rotate: turn });
        });
      } else if (edit.k === 'image') {
        var picture = store['image:' + edit.ref];
        var base = at(edit.x, edit.y + edit.h);
        if (picture) page.drawImage(picture, { x: base.x, y: base.y, width: edit.w, height: edit.h, rotate: turn });
      } else if (edit.k === 'rect' || edit.k === 'hilite' || edit.k === 'redact') {
        var corner = at(edit.x, edit.y + edit.h);
        var shape = { x: corner.x, y: corner.y, width: edit.w, height: edit.h, rotate: turn };
        if (edit.k === 'hilite') { shape.color = rgb(PDFLib, edit.color); shape.blendMode = PDFLib.BlendMode.Multiply; }
        else if (edit.k === 'redact') shape.color = PDFLib.rgb(0, 0, 0);
        else {
          if (edit.fill) shape.color = rgb(PDFLib, edit.fill);
          if (edit.stroke) { shape.borderColor = rgb(PDFLib, edit.stroke); shape.borderWidth = edit.width; }
          if (!edit.fill && !edit.stroke) return;
        }
        page.drawRectangle(shape);
      } else if (edit.k === 'ellipse') {
        if (!edit.fill && !edit.stroke) return;
        var center = at(edit.x + edit.w / 2, edit.y + edit.h / 2);
        var oval = { x: center.x, y: center.y, xScale: edit.w / 2, yScale: edit.h / 2, rotate: turn };
        if (edit.fill) oval.color = rgb(PDFLib, edit.fill);
        if (edit.stroke) { oval.borderColor = rgb(PDFLib, edit.stroke); oval.borderWidth = edit.width; }
        page.drawEllipse(oval);
      } else if (edit.k === 'line') {
        var ink = rgb(PDFLib, edit.color);
        var line = function (x1, y1, x2, y2) {
          page.drawLine({ start: at(x1, y1), end: at(x2, y2), thickness: edit.width, color: ink, lineCap: PDFLib.LineCapStyle.Round });
        };
        line(edit.x1, edit.y1, edit.x2, edit.y2);
        var dx = edit.x2 - edit.x1;
        var dy = edit.y2 - edit.y1;
        var length = Math.sqrt(dx * dx + dy * dy);
        if (edit.arrow && length > 0) {
          var head = Math.min(length, Math.max(8, edit.width * 4.5));
          var angle = Math.atan2(dy, dx);
          [-1, 1].forEach(function (side) {
            var back = angle + Math.PI + side * 0.45;
            line(edit.x2, edit.y2, edit.x2 + head * Math.cos(back), edit.y2 + head * Math.sin(back));
          });
        }
      }
    });
  }

  window.GfsEdits = Object.freeze({ clean: clean, draw: draw, MAX_EDITS: MAX_EDITS, LINE_HEIGHT: LINE_HEIGHT, BASELINE: BASELINE });
}());

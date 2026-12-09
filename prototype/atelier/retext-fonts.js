// Modifier le texte déjà écrit (lot 4d) : ce que le PDF dit de ses polices. Les largeurs des lettres viennent du dictionnaire de police du PDF (`/Widths`, ou `/W` et `/DW` pour une
// police composée), comme le font les lecteurs : jamais de la largeur que pdf.js recalcule (mesuré le 08/12 : pour une police Type 1 convertie elle vaut le double, et la fin de la ligne
// partait de travers). Script classique (`window.GfsRetext`), qui n'a besoin que de pdf-lib, passé par le moteur.
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};

  var count = function (object) { return object && typeof object.asNumber === 'function' ? object.asNumber() : NaN; };
  var nameOf = function (object) { return object ? String(object).replace(/^\//, '') : ''; };

  // Les largeurs d'une police composée : `/DW` par défaut, `/W` : « c [w1 w2…] » ou « c1 c2 w ».
  function compositeWidths(PDFLib, descendant) {
    var dw = descendant.has(PDFLib.PDFName.of('DW')) ? count(descendant.lookup(PDFLib.PDFName.of('DW'))) : 1000;
    var table = {};
    var list = descendant.lookup(PDFLib.PDFName.of('W'));
    if (list instanceof PDFLib.PDFArray) {
      var items = list.asArray().map(function (item) { return list.context.lookup(item); });
      for (var i = 0; i < items.length;) {
        var first = count(items[i]);
        var next = items[i + 1];
        if (next instanceof PDFLib.PDFArray) {
          next.asArray().forEach(function (each, k) { table[first + k] = count(next.context.lookup(each)); });
          i += 2;
        } else {
          var width = count(items[i + 2]);
          for (var c = first; c <= count(next); c++) table[c] = width;
          i += 3;
        }
      }
    }
    return function (code) { return table[code] !== undefined ? table[code] : dw; };
  }

  // Les largeurs d'une police simple : `/Widths` à partir de `/FirstChar`, `/MissingWidth` ailleurs.
  function simpleWidths(PDFLib, dict) {
    var first = count(dict.lookup(PDFLib.PDFName.of('FirstChar')));
    var list = dict.lookup(PDFLib.PDFName.of('Widths'));
    if (!(list instanceof PDFLib.PDFArray) || isNaN(first)) return null;
    var widths = list.asArray().map(function (item) { return count(list.context.lookup(item)); });
    var descriptor = dict.lookup(PDFLib.PDFName.of('FontDescriptor'));
    var missing = descriptor instanceof PDFLib.PDFDict && descriptor.has(PDFLib.PDFName.of('MissingWidth')) ? count(descriptor.lookup(PDFLib.PDFName.of('MissingWidth'))) : 0;
    return function (code) { return code >= first && code - first < widths.length ? widths[code - first] : missing; };
  }

  // La famille la plus proche parmi les polices de base du PDF, d'après le nom de la police.
  function familyOf(base) {
    var name = base.replace(/^[A-Z]{6}\+/, '');
    return {
      bold: /bold|black|heavy|semibold|demi|medium/i.test(name),
      italic: /italic|oblique/i.test(name),
      mono: /courier|mono|consolas|typewriter/i.test(name),
      serif: /times|georgia|garamond|cambria|caladea|palatino|serif|bitter|minion|book/i.test(name) && !/sans/i.test(name)
    };
  }

  // Ce que le PDF dit de la police `name` de la page : { base, sub, embedded, subset, type3, vertical, widthOf(code) | null, family, ref }. Une police introuvable est dite inconnue (`unknown`).
  function fontInfo(PDFLib, page, name) {
    var none = { base: '?', sub: '?', embedded: false, subset: false, type3: false, vertical: false, unknown: true, widthOf: null, family: familyOf(''), ref: '?' };
    try {
      var fonts = page.node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict);
      var dict = fonts.lookup(PDFLib.PDFName.of(name), PDFLib.PDFDict);
      var held = fonts.get(PDFLib.PDFName.of(name));
      var base = nameOf(dict.get(PDFLib.PDFName.of('BaseFont')));
      var sub = nameOf(dict.get(PDFLib.PDFName.of('Subtype')));
      var real = sub === 'Type0' ? dict.lookup(PDFLib.PDFName.of('DescendantFonts')).lookup(0, PDFLib.PDFDict) : dict;
      var descriptor = real.lookup(PDFLib.PDFName.of('FontDescriptor'));
      var files = ['FontFile', 'FontFile2', 'FontFile3'];
      return {
        base: base, sub: sub, type3: sub === 'Type3', unknown: false, vertical: /-V$/.test(nameOf(dict.get(PDFLib.PDFName.of('Encoding')))),
        embedded: descriptor instanceof PDFLib.PDFDict && files.some(function (key) { return descriptor.has(PDFLib.PDFName.of(key)); }),
        subset: /^[A-Z]{6}\+/.test(base),
        widthOf: sub === 'Type0' ? compositeWidths(PDFLib, real) : simpleWidths(PDFLib, dict),
        family: familyOf(base),
        ref: held instanceof PDFLib.PDFRef ? held.toString() : name // la même police sous deux noms de ressource (pdf-lib en donne un neuf à chaque texte) reste la même
      };
    } catch (error) {
      return none;
    }
  }

  // Les polices d'une page, lues une fois : `of(name)`.
  function fontsOf(PDFLib, page) {
    var cache = {};
    return { of: function (name) { if (!cache[name]) cache[name] = fontInfo(PDFLib, page, name); return cache[name]; } };
  }

  // Le nom de la police de base du PDF (clé de `PDFLib.StandardFonts`) la plus proche de cette famille.
  function standardName(family) {
    var style = (family.bold ? 'Bold' : '') + (family.italic ? (family.mono ? 'Oblique' : (family.serif ? 'Italic' : 'Oblique')) : '');
    if (family.mono) return 'Courier' + style;
    if (family.serif) return family.bold || family.italic ? 'TimesRoman' + style : 'TimesRoman';
    return 'Helvetica' + style;
  }

  NS.fontsOf = fontsOf;
  NS.standardName = standardName;
}());

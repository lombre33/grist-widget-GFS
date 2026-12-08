// Modifier le texte DÉJÀ écrit d'une page (lot 4d de l'atelier PDF, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu déjà présent »).
// Premier morceau : le lecteur du flux de contenu d'une page. Il découpe le flux en opérations (leurs opérandes, leur opérateur, leur place en octets) sans rien interpréter ;
// ce que ces opérations font est dans retext-read.js, ce qui les réécrit dans retext-write.js. Script classique chargé avant moteur.js (`window.GfsRetext`), sans pdf-lib ni pdf.js.
//
// Une opération : { op: 'Tj', args: [valeur…], s, e } où `s` et `e` sont le début et la fin en octets (opérandes compris). Une valeur est { t: 'num', v }, { t: 'str', v: Uint8Array,
// hex }, { t: 'name', v }, { t: 'arr', items: [valeur…] } ou { t: 'dict', items }, avec leur place `s`, `e`. Une image en ligne (BI … ID … EI) est une seule opération 'BI'.
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var SPACES = [0, 9, 10, 12, 13, 32];
  var DELIMITERS = [0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25];
  var ESCAPES = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 };
  var NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;
  var SHOW = { Tj: true, TJ: true, '\'': true, '"': true };

  var isSpace = function (c) { return SPACES.indexOf(c) >= 0; };
  var isRegular = function (c) { return !isSpace(c) && DELIMITERS.indexOf(c) < 0; };
  var word = function (bytes, from, to) { var out = ''; for (var k = from; k < to; k++) out += String.fromCharCode(bytes[k]); return out; };

  // « ID » d'une image en ligne, puis son « EI » (précédé et suivi d'un blanc) : tout ce qui est entre eux est de la donnée.
  function endOfInlineImage(bytes, from) {
    var k = from;
    for (; k < bytes.length - 1; k++) if (bytes[k] === 73 && bytes[k + 1] === 68 && isSpace(bytes[k - 1] === undefined ? 32 : bytes[k - 1])) break;
    for (k += 2; k < bytes.length - 1; k++) {
      if (bytes[k] === 69 && bytes[k + 1] === 73 && isSpace(bytes[k - 1]) && (k + 2 >= bytes.length || isSpace(bytes[k + 2]))) return k + 2;
    }
    return bytes.length;
  }

  // Un lecteur sur `bytes` : `value()` rend la valeur suivante (un mot, un nombre, une chaîne…), null à la fin ; `at()` dit où il en est ; `jump(k)` le déplace.
  function reader(bytes) {
    var i = 0;
    var n = bytes.length;
    function skip() {
      while (i < n) {
        if (isSpace(bytes[i])) i++;
        else if (bytes[i] === 0x25) { while (i < n && bytes[i] !== 10 && bytes[i] !== 13) i++; } else break;
      }
    }
    function octal(out) { // `i` est sur le premier chiffre ; au plus trois chiffres
      var v = 0;
      var k = 0;
      while (k < 3 && bytes[i] >= 48 && bytes[i] <= 55) { v = v * 8 + bytes[i] - 48; i++; k++; }
      i--;
      out.push(v & 255);
    }
    function escaped(out) { // `i` est sur l'antislash
      i++;
      var d = bytes[i];
      if (ESCAPES[d] !== undefined) out.push(ESCAPES[d]);
      else if (d >= 48 && d <= 55) octal(out);
      else if (d === 10 || d === 13) { if (d === 13 && bytes[i + 1] === 10) i++; } else out.push(d);
    }
    function string() {
      var start = i;
      var depth = 0;
      var out = [];
      for (; i < n; i++) {
        var c = bytes[i];
        if (c === 0x5c) { escaped(out); continue; }
        if (c === 0x28) { depth++; if (depth === 1) continue; }
        if (c === 0x29) { depth--; if (depth === 0) { i++; break; } }
        out.push(c);
      }
      return { t: 'str', v: Uint8Array.from(out), hex: false, s: start, e: i };
    }
    function hexString() {
      var start = i;
      i++;
      var digits = '';
      while (i < n && bytes[i] !== 0x3e) { digits += String.fromCharCode(bytes[i]); i++; }
      i++;
      digits = digits.replace(/\s/g, '');
      if (digits.length % 2) digits += '0';
      var v = new Uint8Array(digits.length / 2);
      for (var k = 0; k < v.length; k++) v[k] = parseInt(digits.substr(k * 2, 2), 16) || 0;
      return { t: 'str', v: v, hex: true, s: start, e: i };
    }
    function plain() {
      var start = i;
      while (i < n && isRegular(bytes[i])) i++;
      var w = word(bytes, start, i);
      return NUMBER.test(w) ? { t: 'num', v: parseFloat(w), s: start, e: i } : { t: 'op', v: w, s: start, e: i };
    }
    function brackets(c, start) {
      var two = c === 0x3c && bytes[i + 1] === 0x3c ? 'dict<' : (c === 0x3e && bytes[i + 1] === 0x3e ? 'dict>' : '');
      if (two) { i += 2; return { t: two, s: start, e: i }; }
      if (c === 0x5b || c === 0x5d) { i++; return { t: c === 0x5b ? 'arr<' : 'arr>', s: start, e: i }; }
      if (c === 0x3c) return hexString();
      i++;
      return { t: 'junk', s: start, e: i };
    }
    function value() {
      skip();
      if (i >= n) return null;
      var c = bytes[i];
      var start = i;
      if (c === 0x28) return string();
      if (c === 0x2f) { i++; while (i < n && isRegular(bytes[i])) i++; return { t: 'name', v: word(bytes, start + 1, i), s: start, e: i }; }
      if (DELIMITERS.indexOf(c) >= 0) return brackets(c, start);
      return plain();
    }
    return { value: value, at: function () { return i; }, jump: function (k) { i = k; } };
  }

  // Un tableau ou un dictionnaire ouvert : ses valeurs jusqu'à sa fermeture, regroupées en un seul opérande.
  function group(read, open) {
    var close = open.t === 'arr<' ? 'arr>' : 'dict>';
    var items = [];
    for (;;) {
      var v = read.value();
      if (!v) return { t: open.t === 'arr<' ? 'arr' : 'dict', items: items, s: open.s, e: read.at() };
      if (v.t === close) return { t: open.t === 'arr<' ? 'arr' : 'dict', items: items, s: open.s, e: v.e };
      items.push(v.t === 'arr<' || v.t === 'dict<' ? group(read, v) : v);
    }
  }

  // Les opérations du flux `bytes` (Uint8Array), dans l'ordre.
  function parse(bytes) {
    var read = reader(bytes);
    var ops = [];
    var args = [];
    var start = -1;
    for (;;) {
      var v = read.value();
      if (!v) break;
      if (v.t === 'arr<' || v.t === 'dict<') v = group(read, v);
      if (v.t !== 'op') { if (start < 0) start = v.s; args.push(v); continue; }
      if (start < 0) start = v.s;
      if (v.v === 'BI') read.jump(endOfInlineImage(bytes, v.e));
      ops.push({ op: v.v, args: v.v === 'BI' ? [] : args, s: start, e: v.v === 'BI' ? read.at() : v.e });
      args = [];
      start = -1;
    }
    return ops;
  }

  NS.parse = parse;
  NS.SHOW = SHOW;
}());

// L'ordre de lecture d'une page (« Ouvrir un PDF comme document dans Publipostage+ », lot 1) : la coupe XY. On cherche des colonnes (un blanc plus large qu'un corps et un tiers, de haut en bas
// de la zone), sinon on coupe la zone en bandes (un blanc plus haut que le tiers du corps) et on recommence dans chaque bande ; les colonnes se lisent l'une après l'autre. Script classique (`window.GfsDocConv`).
// Les éléments sont des lignes (`l`) ou des blocs déjà faits (`block` : un tableau, une image). Un groupe de colonnes porte `set`, le numéro de son ensemble : les colonnes d'un même ensemble
// se posent côte à côte dans le document (lot 2).
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var BAND_GAP = 0.35; // fois le corps : le blanc vertical qui coupe une bande
  var COLUMN_GAP = 1.3; // fois le corps : le blanc horizontal qui coupe une colonne
  var SHORT_CELL = 30; // caractères : des lignes plus courtes en moyenne sont des cases, pas des lignes de colonne de texte
  var ROW_MATCH = 0.8; // la part des lignes d'une colonne qui ont leur voisine sur la même ligne de base dans l'autre, et réciproquement
  var ROW_TOLERANCE = 0.12; // fois le corps : l'écart toléré entre deux lignes de base voisines (les cases d'une rangée partagent la leur)

  // Découpe `items` (triés ici selon `from`) quand le blanc entre deux voisins dépasse `gap`.
  function cut(items, gap, from, to) {
    var sorted = items.slice().sort(function (a, b) { return a[from] - b[from]; });
    var parts = [];
    var cur = [];
    var far = -1e9;
    sorted.forEach(function (it) {
      if (cur.length && it[from] - far > gap) { parts.push(cur); cur = []; far = -1e9; }
      cur.push(it);
      far = Math.max(far, it[to]);
    });
    if (cur.length) parts.push(cur);
    return parts;
  }

  var byRow = function (a, b) { return a.y0 - b.y0 || a.x0 - b.x0; };

  // Des « colonnes » qui sont les cases d'un tableau sans bordure : des lignes courtes dont presque chaque ligne a sa voisine sur la même ligne de base dans l'autre colonne. On les lit
  // rangée par rangée (une ligne à tabulations), pas colonne par colonne.
  var isLine = function (it) { return !!it.l; };
  // Des colonnes tiennent debout quand chacune a deux lignes de texte au moins, ou quand l'une porte une image ou un tableau (un logo à côté d'une adresse, une figure à côté du texte)
  // et que les autres ont du texte ; ou quand ce ne sont que des images ou des tableaux, côte à côte.
  function sturdy(columns) {
    if (columns.every(function (c) { return c.every(function (it) { return !!it.block; }); })) return true; // deux images côte à côte
    if (columns.every(function (c) { return c.filter(isLine).length >= 2; })) return true;
    return columns.some(function (c) { return c.some(function (it) { return !!it.block; }); }) && columns.every(function (c) { return c.length >= 1; }) && columns.some(function (c) { return c.some(isLine); });
  }

  var linesOf = function (c) { return c.filter(isLine); };

  function tableLike(columns, body) {
    var chars = 0;
    var count = 0;
    columns.forEach(function (c) { linesOf(c).forEach(function (it) { chars += it.l.text.length; count += 1; }); });
    if (!count || chars / count >= SHORT_CELL) return false;
    var matched = function (from, to) {
      var mine = linesOf(from);
      var theirs = linesOf(to);
      return mine.filter(function (it) { return theirs.some(function (r) { return Math.abs(r.l.y - it.l.y) <= ROW_TOLERANCE * body; }); }).length >= ROW_MATCH * mine.length;
    };
    return columns.slice(1).every(function (c) { return matched(c, columns[0]) && matched(columns[0], c); });
  }

  // Les groupes de lignes, dans l'ordre de lecture : { items, box, column } (`column` : vrai quand le groupe est une colonne d'une page à plusieurs colonnes). Les colonnes se cherchent
  // d'abord, sur toutes les lignes : un blanc vertical qui traverse toute la page est une gouttière, même si des blancs horizontaux traversent aussi la page (une page de CV à colonne latérale).
  function regions(items, body, box, out) {
    if (!items.length) return out;
    var columns = cut(items, COLUMN_GAP * body, 'x0', 'x1');
    if (columns.length >= 2 && sturdy(columns) && !tableLike(columns, body)) {
      var set = out.length;
      columns.forEach(function (c) {
        var edge = { x0: Math.min.apply(null, c.map(function (i) { return i.x0; })), x1: Math.max.apply(null, c.map(function (i) { return i.x1; })) };
        out.push({ items: c.slice().sort(byRow), box: edge, column: true, set: set });
      });
      return out;
    }
    var bands = cut(items, BAND_GAP * body, 'y0', 'y1');
    if (bands.length > 1) {
      bands.forEach(function (band) { regions(band, body, box, out); });
      return out;
    }
    out.push({ items: items.slice().sort(byRow), box: box, column: false });
    return out;
  }

  // `items` : [{ l (la ligne), x0, x1, y0, y1 }] ; `body` : la taille du corps ; `box` : { x0, x1 }, la zone de texte de la page.
  NS.readingOrder = function (items, body, box) { return regions(items, body, box, []); };
}());

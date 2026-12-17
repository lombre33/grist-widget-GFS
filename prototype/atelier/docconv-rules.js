// Les filets d'une page (« Ouvrir un PDF comme document dans Publipostage+ », lot 3c). Un trait posé sur toute la largeur du texte, qui ne souligne rien et ne borde aucun tableau (le trait sous
// l'en-tête d'une lettre, entre deux parties), devient un bloc `rule` : Publipostage+ lit un paragraphe vide à filet en bas comme son trait horizontal, un bloc de 15,75 points (un pixel de trait,
// dix de blanc au-dessus et au-dessous) dont le trait est au milieu. Sa couleur et son épaisseur sont celles de Publipostage+ : elles ne sont pas reprises. Un trait court (un ornement), posé contre le texte
// ou dans un tableau n'est pas repris, sans le dire : le dire ferait ouvrir une fenêtre pour un ornement. Script classique (`window.GfsDocConv`), sans dépendance.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var HALF = 7.875; // points : la moitié du bloc de Publipostage+, de la haut du bloc au trait
  var SPAN = 0.85; // la part de la largeur du texte qu'un filet couvre (celui de Publipostage+ prend toute la largeur)
  var BORDER = 6; // huitièmes de point : le trait de 0,75 point
  var SLACK = 6; // points : de combien le bloc peut mordre sur ses voisins (le texte d'après redescend d'autant, `ctx.owed`)

  // Le bloc d'un filet, ou null : posé sur la largeur du texte, entre deux blocs de la page, sans en couper un, et sans mordre de plus de SLACK sur ses voisins.
  function ruleBlock(r, box, blocks, hole) {
    if (!r.h || r.used || r.x0 > box.x0 + (1 - SPAN) * (box.x1 - box.x0) || r.x1 < box.x1 - (1 - SPAN) * (box.x1 - box.x0)) return null;
    if (hole.some(function (t) { return r.y0 >= t.y0 - 1 && r.y0 <= t.y1 + 1 && r.x1 > t.x0 && r.x0 < t.x1; })) return null;
    var top = r.y0 - HALF;
    var bottom = r.y0 + HALF;
    var above = blocks.filter(function (b) { return b.top < r.y0; });
    var below = blocks.filter(function (b) { return b.top >= r.y0; });
    var cut = blocks.some(function (b) { return b.top < r.y0 && b.bottom > r.y0; });
    if (cut || !above.length || !below.length) return null;
    var before = above[above.length - 1];
    var after = below[0];
    if (before.bottom - top > SLACK || bottom - after.top > SLACK) return null;
    return { t: 'rule', top: top, bottom: bottom, y: r.y0, box: { x0: box.x0, x1: box.x1 } };
  }

  // Les éléments d'un filet : un paragraphe vide à filet en bas (Publipostage+ le lit comme son trait horizontal) ; après un tableau, `spacer` (celui de docconv-emit.js) pose l'écart ;
  // une page qui commence par lui porte le saut de page. `b.shift` : de combien le bloc de Publipostage+ mord sur ce qui précède, que le texte d'après rendra (docconv-write.js).
  NS.ruleElements = function (ctx, b, prev, starts, spacer) {
    var D = ctx.D;
    b.shift = prev && !spacer && !starts ? Math.max(0, prev.bottom - b.top) : 0;
    var rule = new D.Paragraph({
      pageBreakBefore: starts || undefined, spacing: { before: 0, after: 0 }, children: [],
      border: { bottom: { style: D.BorderStyle.SINGLE, size: BORDER, color: '999999', space: 1 } }
    });
    return spacer ? [spacer(D, Math.max(0, b.top - prev.bottom)), rule] : [rule];
  };

  // `blocks` (dans l'ordre de lecture) avec les filets de la page à leur place. `holes` : les cadres des grilles que la page n'a pas pu lire en tableau.
  NS.withRules = function (blocks, rules, box, holes) {
    var found = [];
    rules.slice().sort(function (a, b) { return a.y0 - b.y0; }).forEach(function (r) {
      var one = ruleBlock(r, box, blocks.concat(found), holes);
      if (one) found.push(one);
    });
    if (!found.length) return blocks;
    return blocks.concat(found).sort(function (a, b) { return a.top - b.top; });
  };
}());

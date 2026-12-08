// Modifier le texte DÉJÀ écrit (lot 4d) : ce qui change entre la ligne d'origine et la ligne que la personne a tapée. La comparaison se fait mot à mot (la plus longue suite de mots
// qui restent) : chaque suite de mots changés est une « zone » { lo, hi, text } (de `lo` à `hi` dans l'ancien texte, par ce `text`). Un mot ajouté s'accroche au mot voisin (le
// mot est réécrit avec lui) ; un mot retiré emporte une espace avec lui. Quand les zones se gênent ou que la ligne est trop longue pour être comparée, une seule zone couvre tout
// ce qui change. Script classique (`window.GfsRetext`).
(function () {
  'use strict';

  var NS = window.GfsRetext = window.GfsRetext || {};
  var MAX_CELLS = 90000;

  function words(text) {
    var out = [];
    var re = /\S+/g;
    var found = re.exec(text);
    while (found) { out.push({ w: found[0], s: found.index, e: found.index + found[0].length }); found = re.exec(text); }
    return out;
  }

  // Les mots qui restent : les couples [rang ancien, rang neuf] de la plus longue suite commune.
  function matches(a, b) {
    var t = [];
    var i;
    var j;
    for (i = 0; i <= a.length; i++) t.push(new Array(b.length + 1).fill(0));
    for (i = a.length - 1; i >= 0; i--) {
      for (j = b.length - 1; j >= 0; j--) t[i][j] = a[i].w === b[j].w ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
    var out = [];
    i = 0;
    j = 0;
    while (i < a.length && j < b.length) {
      if (a[i].w === b[j].w) { out.push([i, j]); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
    }
    return out;
  }

  // Une seule zone : du premier au dernier changement, élargie aux mots entiers.
  function single(old, neu) {
    var p = 0;
    while (p < old.length && p < neu.length && old[p] === neu[p]) p++;
    var q = 0;
    while (q < old.length - p && q < neu.length - p && old[old.length - 1 - q] === neu[neu.length - 1 - q]) q++;
    var lo = p;
    var hi = old.length - q;
    while (lo > 0 && old[lo - 1] !== ' ') lo--;
    while (hi < old.length && old[hi] !== ' ') hi++;
    return { lo: lo, hi: hi, text: neu.slice(lo, neu.length - (old.length - hi)) };
  }

  // La zone d'un trou entre deux mots qui restent : `g` = { i0, i1, j0, j1 } (les mots anciens i0..i1-1 deviennent les mots neufs j0..j1-1). null quand elle ne se pose pas.
  function zoneOf(old, neu, a, b, g, last) {
    var added = g.j1 > g.j0 ? neu.slice(b[g.j0].s, b[g.j1 - 1].e) : '';
    if (g.i1 > g.i0) {
      var lo = a[g.i0].s;
      var hi = a[g.i1 - 1].e;
      if (!added && g.i1 < a.length) hi = a[g.i1].s;
      else if (!added && g.i0 > 0) lo = a[g.i0 - 1].e;
      return { lo: lo, hi: hi, text: added };
    }
    var prev = a[g.i0 - 1];
    var next = a[g.i0];
    if (prev && !(last && last.hi > prev.s)) return { lo: prev.s, hi: prev.e, text: old.slice(prev.s, prev.e) + ' ' + added };
    if (next) return { lo: next.s, hi: next.e, text: added + ' ' + old.slice(next.s, next.e) };
    return null;
  }

  // Les zones de la ligne `old` devenue `neu` : [] quand rien ne change, null quand la ligne d'origine n'a aucun mot.
  function zones(old, neu) {
    var a = words(old);
    var b = words(neu);
    if (!a.length) return null;
    if (a.length * b.length > MAX_CELLS) return [single(old, neu)];
    var out = [];
    var i0 = 0;
    var j0 = 0;
    var cuts = matches(a, b).concat([[a.length, b.length]]);
    for (var k = 0; k < cuts.length; k++) {
      var g = { i0: i0, i1: cuts[k][0], j0: j0, j1: cuts[k][1] };
      if (g.i1 > g.i0 || g.j1 > g.j0) {
        var one = zoneOf(old, neu, a, b, g, out[out.length - 1]);
        if (!one || (out.length && one.lo < out[out.length - 1].hi)) return [single(old, neu)];
        out.push(one);
      }
      i0 = cuts[k][0] + 1;
      j0 = cuts[k][1] + 1;
    }
    return out;
  }

  NS.zones = zones;
}());

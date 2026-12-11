// Retoucher les lignes lues d'une page avant d'en faire des paragraphes (« Ouvrir un PDF comme document dans Publipostage+ », lot 1) : les exposants et les indices rejoignent la ligne qui
// les porte, les traits fins sous un texte le soulignent. Script classique (`window.GfsDocConv`), sans bibliothèque.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var SCRIPT_RATIO = 1.12; // la ligne porteuse est au moins 12 % plus grande que l'exposant
  var SCRIPT_MAX = 6; // un exposant ou un indice a six caractères au plus
  var TIGHT = 0.8; // un soulignement dépasse le texte souligné de moins de 0,8 fois la taille (un cadre de tableau le dépasse de plus)

  // ---------- exposants et indices ----------

  // Coupe les suites de la ligne à l'abscisse `x` ; rend la place où poser l'exposant.
  function splitRunAt(runs, x) {
    for (var k = 0; k < runs.length; k++) {
      var r = runs[k];
      var i = -1;
      for (var j = 0; j < r.px.length; j++) { if (r.px[j][0] >= x - 0.5) { i = j; break; } }
      if (i > 0) {
        var a = Object.assign({}, r, { text: r.text.slice(0, i), px: r.px.slice(0, i), virt: r.virt.slice(0, i) });
        var b = Object.assign({}, r, { text: r.text.slice(i), px: r.px.slice(i), virt: r.virt.slice(i) });
        a.x1 = a.px[a.px.length - 1][1];
        b.x0 = b.px[0][0];
        runs.splice(k, 1, a, b);
        return k + 1;
      }
      if (i === 0) return k;
    }
    return runs.length;
  }

  function hostOf(bases, l) {
    return bases.filter(function (b) {
      var gap = Math.abs(l.y - b.y);
      return b.size > l.size * SCRIPT_RATIO && l.text.length <= SCRIPT_MAX && l.x0 >= b.x0 - 1 && l.x1 <= b.x1 + 1 && gap <= b.size * 0.6 && gap >= 0.03 * b.size;
    })[0];
  }

  // Le PDF laisse une espace « virtuelle » là où l'exposant est posé : on la retire.
  function dropBlankUnder(host, l) {
    host.runs.forEach(function (r) {
      for (var i = r.px.length - 1; i >= 0; i--) {
        if (r.virt[i] && r.px[i][1] > l.x0 - 0.5 && r.px[i][0] < l.x1 + 0.5) { r.text = r.text.slice(0, i) + r.text.slice(i + 1); r.px.splice(i, 1); r.virt.splice(i, 1); }
      }
    });
  }

  function mergeScripts(lines) {
    var bases = [];
    lines.slice().sort(function (p, q) { return q.size - p.size; }).forEach(function (l) {
      var host = hostOf(bases, l);
      if (!host) { bases.push(l); return; }
      var up = l.y < host.y;
      l.runs.forEach(function (r) { r.script = up ? 'sup' : 'sub'; r.size = host.runs[0].size; });
      dropBlankUnder(host, l);
      var at = splitRunAt(host.runs, l.x0);
      host.runs.splice.apply(host.runs, [at, 0].concat(l.runs));
      host.text = host.runs.map(function (r) { return r.text; }).join('');
    });
    return bases;
  }

  // ---------- soulignement ----------

  // Un trait fin posé juste sous la ligne de base, au plus près du texte, souligne les lettres qu'il couvre.
  function underRules(l, r, rules) {
    return rules.filter(function (u) {
      if (!u.h || u.used || u.thick > 1.6) return false;
      if (u.y0 <= l.y - 0.05 * l.size || u.y0 >= l.y + 0.3 * l.size || u.x1 <= r.x0 || u.x0 >= r.x1) return false;
      return u.x0 >= r.x0 - TIGHT * l.size - 1 && u.x1 <= r.x1 + TIGHT * l.size + 1;
    });
  }

  function underlineRun(r, hits) {
    var out = [];
    var cur = null;
    r.px.forEach(function (p, k) {
      var mid = (p[0] + p[1]) / 2;
      var under = hits.some(function (u) { return mid >= u.x0 - 0.5 && mid <= u.x1 + 0.5; });
      if (!cur || cur.underline !== under) { cur = Object.assign({}, r, { text: '', px: [], virt: [], underline: under }); out.push(cur); }
      cur.text += r.text[k];
      cur.px.push(r.px[k]);
      cur.virt.push(r.virt[k]);
    });
    hits.forEach(function (u) { u.used = true; });
    return out;
  }

  function underlines(lines, rules) {
    lines.forEach(function (l) {
      var next = [];
      l.runs.forEach(function (r) {
        var hits = underRules(l, r, rules);
        if (hits.length && r.px) Array.prototype.push.apply(next, underlineRun(r, hits)); else next.push(r);
      });
      next.forEach(function (r) {
        if (!r.px || !r.px.length) return;
        r.x0 = r.px[0][0];
        r.x1 = r.px.reduce(function (m, p) { return Math.max(m, p[1]); }, 0);
      });
      l.runs = next.filter(function (r) { return r.text.length; });
    });
  }

  NS.mergeScripts = mergeScripts;
  NS.underlines = underlines;
}());

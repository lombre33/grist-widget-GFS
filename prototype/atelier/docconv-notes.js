// Les notes de bas de page (« Ouvrir un PDF comme document dans Publipostage+ », lot 3c). Un numéro en exposant dans le texte (`script: 'sup'`, des chiffres) dont la même ligne de numéro
// ouvre une note plus bas dans la page, devient un renvoi de note de bas de page : le texte de la note sort de la page (les lignes qui le portent sont retirées du flux) et suit le
// renvoi (`run.note`), comme Publipostage+ le lit (`footnoteReference` : il garde le texte de la note avec son renvoi). Sans cela le texte de la note restait à la suite du corps, en
// bas du texte, et tout ce qui venait après descendait de la hauteur du blanc qui la séparait. Script classique (`window.GfsDocConv`), sans dépendance.
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};
  var BOTTOM = 0.4; // la note est dans les 40 % du bas de la page
  var PITCH = 2.2; // fois la taille : l'écart d'une ligne de la note à la suivante

  var digits = function (run) { return run && run.script === 'sup' && /^\d{1,3}$/.test(run.text) ? run.text : null; };
  var markOf = function (line) { return digits(line.runs.filter(function (r) { return r.text; })[0]); };
  var bare = function (line) { return /^\d{1,3}$/.test(line.text.trim()) ? line.text.trim() : null; };

  // Les renvois du corps : { n, line, run } pour chaque exposant de chiffres, du haut vers le bas.
  function referencesOf(lines) {
    var out = [];
    lines.forEach(function (l) {
      l.runs.forEach(function (r, i) { if (digits(r) && !(i === 0 && markOf(l))) out.push({ n: r.text, line: l, run: r }); });
    });
    return out;
  }

  // Le début d'une note à la ligne `l`, ou null : { n, body (la ligne du texte), mark (la ligne du numéro quand il est seul, plus petit et levé à gauche du texte), skip (le numéro
  // en tête de la ligne quand il en fait partie) }.
  function startOf(lines, l) {
    var n = markOf(l);
    if (n) return { n: n, body: l, mark: null, skip: true };
    n = bare(l);
    if (!n) return null;
    var body = lines.filter(function (h) { return h !== l && h.size > l.size && h.y > l.y && h.y - l.y < h.size && h.x0 >= l.x1 - 1 && h.x0 - l.x1 < 8; })[0];
    return body ? { n: n, body: body, mark: l, skip: false } : null;
  }

  // Le texte d'une note : sa ligne (sans son numéro), puis les lignes qui la continuent (même retrait, serrées), jusqu'à la note suivante.
  function noteText(lines, start) {
    var first = start.body;
    var from = lines.indexOf(first);
    var own = first.runs.filter(function (r, i) { return i > 0 || !start.skip; }).map(function (r) { return r.text; }).join('');
    var taken = [first];
    var last = first;
    for (var i = from + 1; i < lines.length; i++) {
      var l = lines[i];
      if (markOf(l) || bare(l) || l.y - last.y > PITCH * l.size || l.x0 < first.x0 - 2) break;
      own += ' ' + l.text;
      taken.push(l);
      last = l;
    }
    return { text: own.replace(/\s+/g, ' ').trim(), taken: start.mark ? taken.concat([start.mark]) : taken, size: first.size };
  }

  // `lines` sans les lignes de notes ; chaque renvoi trouvé porte sa note (`run.note = { text, size }`).
  NS.takeNotes = function (lines, pg) {
    var sorted = lines.slice().sort(function (a, b) { return a.y - b.y || a.x0 - b.x0; });
    var refs = referencesOf(sorted);
    if (!refs.length) return lines;
    var drop = [];
    sorted.forEach(function (l) {
      var start = drop.indexOf(l) < 0 && l.y >= pg.h * (1 - BOTTOM) ? startOf(sorted, l) : null;
      if (!start) return;
      var ref = refs.filter(function (r) { return r.n === start.n && !r.run.note && r.line.y < l.y; })[0];
      var note = ref ? noteText(sorted, start) : null;
      if (!note || !note.text) return;
      ref.run.note = { text: note.text, size: note.size };
      drop = drop.concat(note.taken);
    });
    return lines.filter(function (l) { return drop.indexOf(l) < 0; });
  };
}());

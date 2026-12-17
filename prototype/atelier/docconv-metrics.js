// La hauteur des lignes, comme Publipostage+ les pose (« Ouvrir un PDF comme document dans Publipostage+ », lot 3b) : le papier d'un document se lit à la ligne de base du texte, pas au haut des
// lettres ; pour que chaque ligne retombe là où le PDF la met, il faut savoir où le texte se pose dans sa ligne. Script classique (`window.GfsDocConv`), sans bibliothèque ni dépendance.
//
// Le modèle (mesuré dans la vraie Publipostage+, fait 327) : une ligne mesure H = max(l'interligne du paragraphe, la ligne simple de la police × la taille) ; le texte y est centré sur le contenu de
// sa police (monté de l'ascendante, descendu de la descendante) : la ligne de base est à H / 2 + k × taille du haut de la ligne, avec k = (ascendante − descendante) / 2 de la police. L'interligne
// d'un paragraphe se compte en multiple de la taille de sa MARQUE de paragraphe : le paragraphe écrit donc une marque de la taille du texte, sans quoi une ligne de 11 points sous une marque de 10
// prend 10 % de plus (mesuré : 5 % de la page en trop).
(function () {
  'use strict';

  var NS = window.GfsDocConv = window.GfsDocConv || {};

  // La police de la liste de Publipostage+ la plus proche d'une police du PDF.
  var FAMILIES = [
    [/^(calibri|carlito)/i, 'Calibri'],
    [/^(arial|helvetica|arimo|liberation ?sans|nimbus ?sans|dejavu ?sans|verdana|tahoma|segoe|roboto|open ?sans|lato|inter|marianne)/i, 'Arial'],
    [/^(georgia|gelasio)/i, 'Georgia'],
    [/^(courier|consolas|lucida console|monaco|menlo|cousine|liberation ?mono|dejavu ?sans ?mono)/i, 'Courier New'],
    [/^(times|tinos|liberation ?serif|cambria|caladea|garamond|palatino|book|minion|dejavu ?serif|nimbus ?roman)/i, 'Times New Roman']
  ];

  // Pour chaque police : [la ligne simple (fraction de la taille), k = (ascendante − descendante) / 2] ; d'après les tables `hhea` des polices.
  var LINES = {
    'Arial': [1.1499, 0.3465], 'Times New Roman': [1.1499, 0.3375], 'Calibri': [1.2207, 0.3416], 'Georgia': [1.1362, 0.349], 'Courier New': [1.1328, 0.2663]
  };
  // Les marges des cases du niveau « Compact » de Publipostage+ (3 px de chaque côté, 1 px en haut et en bas) : l'importeur ne lit que les marges du TABLEAU (`w:tblCellMar`) et prend le niveau le
  // plus proche ; celui de Word (0 en haut, 5,4 points sur les côtés) tenait 4,8 points de moins que les cases du PDF et renvoyait à la ligne les montants près du bord (fait 327).
  NS.CELL = { x: 2.25, y: 0.75 };
  var SINGLE = 1.2; // l'interligne d'une ligne seule, en fraction de la taille

  // La police du document pour une suite de lettres du PDF ; `fonts` retient ce qui a été remplacé ({ police du PDF: police du document }).
  function familyOf(run, fonts) {
    var base = String(run.base || '').replace(/^[A-Z]{6}\+/, '').replace(/[-,](bold|italic|oblique|regular|roman|bolditalic|boldoblique|mt|ps).*$/i, '').replace(/(MT|PS)$/, '');
    for (var i = 0; i < FAMILIES.length; i++) { if (FAMILIES[i][0].test(base)) return FAMILIES[i][1]; }
    var guess = run.mono ? 'Courier New' : (run.serif ? 'Times New Roman' : 'Arial');
    fonts[base || '?'] = guess;
    return guess;
  }

  // La ligne d'un texte de taille `size` et d'interligne `pitch` (null : une ligne seule) : { h (sa hauteur), base (du haut de la ligne à la ligne de base) }.
  function lineBox(size, pitch, family) {
    var f = LINES[family] || LINES.Arial;
    var h = Math.max(pitch || SINGLE * size, f[0] * size);
    return { h: h, base: h / 2 + f[1] * size };
  }

  // La ligne d'une ligne lue du PDF : sa police est celle de sa première suite de lettres.
  function boxOfLine(l, pitch) {
    var run = l.runs.filter(function (r) { return r.text; })[0] || l.runs[0];
    return lineBox(l.size, pitch, run ? familyOf(run, {}) : 'Arial');
  }

  NS.familyOf = familyOf;
  NS.lineBox = lineBox;
  NS.boxOfLine = boxOfLine;
  // Le haut et le bas de la ligne `l` (de sa ligne de base `l.y`) : ce que le tableau sans bordure donne à sa rangée.
  NS.boxTop = function (l) { return l.y - boxOfLine(l).base; };
  NS.boxBottom = function (l) { var b = boxOfLine(l); return l.y + b.h - b.base; };
}());

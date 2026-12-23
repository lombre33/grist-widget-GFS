// Les touches d'un champ de script Python (console, lot 2) : Tab pour décaler, Entrée qui garde le retrait. Ce sont des fonctions pures : le texte, la
// sélection, et ce qui devient texte et sélection, ou `null` quand la touche n'a rien à faire ici et reste ce qu'elle est (le clavier ne reste jamais enfermé
// dans le champ : Tab y décale seulement quand le curseur est dans le retrait d'une ligne ou que plusieurs lignes sont choisies, partout ailleurs il passe au
// bouton suivant).

export const INDENT = '    ';

// Le début de la ligne qui contient `at`.
const lineStart = (text, at) => text.lastIndexOf('\n', at - 1) + 1;

// Les lignes que la sélection touche : de `from` (début de la première) à `to` (fin de la dernière, sans le retour à la ligne).
function span(text, start, end) {
  const from = lineStart(text, start);
  const after = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  return { from, to: after === -1 ? text.length : after };
}

const multi = (text, start, end) => text.slice(start, end).includes('\n');
const inIndent = (text, at) => /^ *$/.test(text.slice(lineStart(text, at), at));

// Tab (`back` faux) et Maj+Tab (`back` vrai). Rend { value, start, end } ou `null`.
export function tabEdit(text, start, end, back = false) {
  if (multi(text, start, end)) return shiftLines(text, start, end, back);
  if (start !== end) return null;
  if (!back) {
    if (!inIndent(text, start)) return null;
    const column = start - lineStart(text, start);
    const pad = ' '.repeat(INDENT.length - (column % INDENT.length));
    return { value: text.slice(0, start) + pad + text.slice(start), start: start + pad.length, end: start + pad.length };
  }
  const first = lineStart(text, start);
  if (!/^ /.test(text.slice(first))) return null;
  return shiftLines(text, start, end, true);
}

// Décale (ou ramène) chaque ligne touchée de quatre espaces ; la sélection suit.
function shiftLines(text, start, end, back) {
  const { from, to } = span(text, start, end);
  const lines = text.slice(from, to).split('\n');
  let first = 0;
  let total = 0;
  const shifted = lines.map((line, at) => {
    const cut = back ? Math.min(INDENT.length, line.length - line.trimStart().length) : 0;
    const made = back ? line.slice(cut) : INDENT + line;
    const delta = back ? -cut : INDENT.length;
    if (at === 0) first = delta;
    total += delta;
    return made;
  });
  if (back && total === 0) return null;
  const value = text.slice(0, from) + shifted.join('\n') + text.slice(to);
  const newStart = Math.max(from, start + first);
  return { value, start: newStart, end: Math.max(newStart, end + total) };
}

// Entrée : la nouvelle ligne garde le retrait de la précédente, et gagne quatre espaces quand celle-ci finit par « : ». Rend { value, start, end } ou `null`
// (rien à garder : l'Entrée du champ fait son retour à la ligne).
export function enterEdit(text, start, end) {
  const before = text.slice(lineStart(text, start), start);
  const indent = /^ */.exec(before)[0];
  const more = /:\s*$/.test(before.replace(/#.*$/, '')) ? INDENT : '';
  if (!indent && !more) return null;
  const insert = `\n${indent}${more}`;
  return { value: text.slice(0, start) + insert + text.slice(end), start: start + insert.length, end: start + insert.length };
}

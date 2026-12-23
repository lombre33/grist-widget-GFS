// Ce que la console SQL donne d'un résultat (contrats 6.4 point 45) : le texte d'une cellule, le tableau à coller (colonnes séparées par des tabulations) et le
// fichier CSV. Le CSV est celui de l'annuaire (js/annuaire/annuaire-mail.js `csvOf` : point-virgule, BOM, un texte que le tableur prendrait pour une formule
// précédé d'une
// apostrophe) : un seul CSV dans GFS, ouvert sans assistant par le tableur français.

import { csvOf, formulaSafe } from '../annuaire/annuaire-mail.js';

// Le texte d'une cellule : rien (`null`) reste vide, une liste ou un objet (une colonne « Liste de choix » rendue en texte JSON par Grist, ou un texte JSON)
// s'écrit tel que Grist l'a rendu, le reste en texte.
export function cellText(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

// Le tableau à coller : la ligne des colonnes, puis une ligne par ligne ; une tabulation ou un retour à la ligne d'une cellule devient un espace (le tableur
// verrait une colonne ou une ligne de plus), et une formule possible est précédée d'une apostrophe comme dans le CSV.
export function tsvOf(columns, rows) {
  const line = cells => cells.map(cell => formulaSafe(cell).replace(/\t/g, ' ')).join('\t');
  return [line(columns), ...rows.map(row => line(row.map(cellText)))].join('\n');
}

export function csvOfResult(columns, rows) {
  return csvOf(rows, columns.map((label, at) => ({ label, of: row => cellText(row[at]) })));
}

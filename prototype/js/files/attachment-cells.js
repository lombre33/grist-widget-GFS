// Ce que les colonnes « Pièces jointes » d'un document disent, lu dans les données que Grist rend (du code sans navigateur, essayé sous Node) : les numéros de
// pièces qu'une cellule cite, le nom d'une ligne, les colonnes qui sont des pièces jointes, les noms et poids que la table interne de Grist donne aux pièces.
// Partagé par l'atelier PDF (js/atelier/atelier-attachments.js) et par le dossier « Pièces jointes de Grist » de l'explorateur
// (js/explorer/pj-folder.js) : un seul endroit sait lire ces cellules.
//
// Ce que Grist montre fait foi, jamais ce que GFS devine : la liste vient des CELLULES que la personne peut lire, et les noms de `_grist_Attachments` quand
// elle peut les lire (dès que le document a une règle d'accès, Grist rend cette table VIDE à qui n'est pas propriétaire : les pièces se listent alors sans
// nom, faits vérifiés 265).

// Une table de Grist ou de GFS n'est jamais un lieu de pièces à montrer.
export const skipTable = id => /^(_grist_|GFS_)/i.test(id);

// Les numéros de pièces qu'une cellule cite : `['L', 3, 5]` (ou `[3, 5]`), rien pour une cellule vide ou qui n'en est pas une.
export function idsOf(cell) {
  if (!Array.isArray(cell)) return [];
  return cell.filter(item => Number.isInteger(item) && item > 0);
}

// Un nom lisible pour la ligne d'une table : la première colonne de texte (non calculée) qui dit quelque chose, sinon son numéro.
export function rowName(columns, data, index, id) {
  for (const column of columns) {
    if (column.genre !== 'text' || column.formula) continue;
    const value = data[column.id] && data[column.id][index];
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 60);
  }
  return String(id);
}

// Les tables qui ont une colonne « Pièces jointes » : [{ table, columns: [id] }], dans l'ordre du schéma (js/annuaire/annuaire-schema.js).
export function fileColumns(schema) {
  return Object.entries(schema || {}).filter(([table]) => !skipTable(table)).map(([table, definition]) => ({ table,
    columns: definition.columns.filter(column => column.genre === 'file').map(column => column.id) })).filter(item => item.columns.length);
}

// La date d'envoi d'une pièce en secondes (Grist l'écrit en secondes ; une valeur de la taille d'un instant en millisecondes est ramenée), ou null.
function secondsOf(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return number > 1e11 ? Math.round(number / 1000) : number;
}

// Ce que la table des pièces (`_grist_Attachments`, telle que `fetchTable` la rend, ou null) dit de chacune : Map numéro -> { name, size, ts, gone }.
export function namesOf(meta) {
  const named = new Map();
  if (meta && Array.isArray(meta.id)) {
    meta.id.forEach((id, i) => named.set(id, { name: String((meta.fileName && meta.fileName[i]) ?? ''), size: Number(meta.fileSize ? meta.fileSize[i] : 0) || 0,
      ts: secondsOf(meta.timeUploaded ? meta.timeUploaded[i] : null), gone: Boolean(meta.timeDeleted && meta.timeDeleted[i]) }));
  }
  return named;
}

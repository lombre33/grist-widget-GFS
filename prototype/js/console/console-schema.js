// Les tables et les colonnes que la console SQL montre à gauche (contrats 6.4 point 45) : lues dans les tables internes de Grist (`_grist_Tables`,
// `_grist_Tables_column`), comme le fait le reste de GFS, sans requête SQL. Les colonnes d'aide de Grist (`manualSort`, `gristHelper_*`) ne se montrent pas :
// la personne ne les voit pas dans son tableau. Une colonne à formule se lit en SQL comme une autre (mesuré le 23/12), elle est seulement marquée.

import { normalize, words, matchesWords } from '../ui/search.js';

const HIDDEN = /^(?:manualSort|gristHelper_)/;

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });

// `doc` : le document de la page (`fetchTable(nom)` rend des colonnes). Rend [{ name, columns: [{ name, type, formula }] }], les tables par nom.
export async function readSchema(doc) {
  const tables = await doc.fetchTable('_grist_Tables');
  const columns = await doc.fetchTable('_grist_Tables_column');
  const byTable = new Map(tables.id.map((id, at) => [id, { name: tables.tableId[at], columns: [] }]));
  const order = columns.id.map((id, at) => at).sort((a, b) => (columns.parentPos[a] || 0) - (columns.parentPos[b] || 0));
  for (const at of order) {
    const table = byTable.get(columns.parentId[at]);
    const name = columns.colId[at];
    if (!table || typeof name !== 'string' || HIDDEN.test(name)) continue;
    table.columns.push({ name, type: String(columns.type[at] || 'Any'), formula: Boolean(columns.isFormula[at]) });
  }
  return [...byTable.values()].filter(table => typeof table.name === 'string' && table.name !== '').sort(byName);
}

// Les tables dont le nom ou une colonne porte tous les mots tapés (mots dans n'importe quel ordre, accents et casse ignorés : la recherche des listes de GFS,
// js/ui/search.js). Une recherche vide rend tout. Rend [{ table, shown: [colonnes], open }] : une table dont le nom correspond montre toutes ses colonnes,
// sinon seulement celles qui correspondent (et la liste les montre ouvertes).
export function filterSchema(schema, query) {
  const needles = words(query);
  if (!needles.length) return schema.map(table => ({ table, shown: table.columns, open: false }));
  const found = [];
  for (const table of schema) {
    if (matchesWords(needles, normalize(table.name))) { found.push({ table, shown: table.columns, open: false }); continue; }
    const shown = table.columns.filter(column => matchesWords(needles, normalize(`${table.name} ${column.name}`)));
    if (shown.length) found.push({ table, shown, open: true });
  }
  return found;
}

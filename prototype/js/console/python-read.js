// Ce que GFS rend à un script Python qui lit une table (`gfs.read`, contrats 6.4 point 52). Le cadre du moteur ne parle pas à Grist : il demande une table par
// son nom, GFS la lit (`GET /sql`, la même voie, la même garde et le même jeton que la console SQL : js/console/console-sql.js) et rend le texte JSON { ids,
// cols } que le module `gfs` du cadre met en tableau pandas. Les valeurs sont celles de Grist, pas celles de SQLite : un booléen est `true` ou `false`, une
// liste un tableau (`['a', 'b']`), une date des secondes ; le module `gfs` fait des dates de vrais `datetime`.

import { check } from './console-guard.js';
import { readRecords, describe } from './console-sql.js';
import { quote } from './console-write-plan.js';
import { toCell } from './console-write-values.js';
import { problemText } from './console-result.js';

// Au-delà, une table ne se lit pas d'un geste dans le cadre (sa mémoire est celle d'un onglet) : la phrase le dit au script.
export const READ_MAX = 200000;

// Une valeur de SQLite, comme Grist la garde : `toCell`, avec les listes sans le `'L'` de tête (un tableau pour le script).
export function cellOf(type, raw) {
  const cell = toCell(type, raw);
  return Array.isArray(cell) && cell[0] === 'L' ? cell.slice(1) : cell;
}

// La table `table` (de `schema`), en texte JSON : { ids: [numéros], cols: { colonne: [valeurs] } }. Lève l'erreur dite en mots de la console.
// opts : { schema() -> [{ name, columns: [{ name, type }] }], sql, denied, t }.
export async function readTable(table, opts) {
  const found = (await opts.schema()).find(one => one.name === table);
  if (!found) throw new Error(opts.t('cs.py.err.table', { name: table }));
  const query = `SELECT * FROM ${quote(found.name)}`;
  const verdict = check(query);
  if (verdict.problem) throw new Error(problemText({ problem: verdict.problem, detail: verdict.table || '' }, opts.t));
  let records;
  try {
    records = await readRecords(query, opts);
  } catch (error) {
    throw new Error(problemText({ ok: false, ...describe(error) }, opts.t));
  }
  if (records.length > READ_MAX) throw new Error(opts.t('cs.py.err.big', { name: found.name, max: READ_MAX }));
  const cols = {};
  for (const column of found.columns) cols[column.name] = records.map(record => cellOf(column.type,
    record[column.name] === undefined ? null : record[column.name]));
  return JSON.stringify({ ids: records.map(record => record.id), cols });
}

// Ce que le cadre sait des tables : { name, columns: [{ name, type }] }, en texte JSON (les colonnes à formule y sont : le script les lit, il ne peut pas
// les écrire).
export function schemaText(schema) {
  return JSON.stringify(schema.map(table => ({ name: table.name, columns: table.columns.map(({ name, type }) => ({ name, type })) })));
}

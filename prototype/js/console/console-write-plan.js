// Du texte tapé aux actions de Grist (contrats 6.4 point 46). Une modification SQL ne part jamais en SQL : `GET /sql` ne lit que. La console fait donc de
// chaque `INSERT`, `UPDATE` et `DELETE` une LECTURE que SQLite sait faire (les expressions `SET`, les `VALUES` et la condition `WHERE` restent le texte de la
// personne, SQLite les calcule côté Grist), puis des actions que Grist applique, avec leurs inverses pour revenir en arrière. Ce module fait les trois temps :
// trouver la table et les colonnes dans ce que Grist en dit (`target`), bâtir la lecture (`readQuery`), et lire ses lignes comme un plan (`buildPlan`).
//
// Ce que la console n'écrit jamais : une table de Grist (`_grist_*`, `_gristsys_*`) ou de GFS (`GFS_*`), une colonne à formule (Grist la calcule, il
// refuserait), le numéro de ligne (`id`, Grist le donne) et l'ordre des lignes (`manualSort`, hors de l'inverse d'un `DELETE`). Une table ou une colonne est
// trouvée sans tenir compte de la casse, comme SQLite, et écrite ensuite comme Grist la nomme.

import { toCell, sameCell } from './console-write-values.js';

// Au-delà, la console ne modifie pas d'un geste : la lecture se coupe à une seconde, un `BulkUpdateRecord` de vingt mille lignes prend déjà une seconde (mesuré
// le 23/12), et une erreur d'une telle taille n'est pas de celles qu'un aperçu fait relire.
export const WRITE_MAX = 5000;

export const PROTECTED = /^(?:_grist|GFS_)/i;
export const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export const quote = name => `"${String(name).replace(/"/g, '""')}"`;

// Les colonnes d'un `INSERT` ou d'un `SET` : chacune doit exister, ne pas être à formule, ni `id`, ni deux fois.
function targetColumns(table, names) {
  const found = [];
  for (const name of names) {
    if (same(name, 'id') || same(name, 'manualSort')) return { problem: 'idcolumn', detail: name };
    const column = table.columns.find(one => same(one.name, name));
    if (!column) return { problem: 'column', detail: name };
    if (column.formula) return { problem: 'formula', detail: column.name };
    if (found.includes(column)) return { problem: 'duplicate', detail: column.name };
    found.push(column);
  }
  return { columns: found };
}

// La table et les colonnes visées : { table (celle de `schema`), columns (celles de Grist, dans l'ordre où la requête les nomme) }, ou un refus : `protected`,
// `notable` (aucune table de ce nom), `nocolumns` (un `INSERT` sans liste de colonnes), `idcolumn`, `column`, `formula`, `duplicate`.
export function target(parsed, schema) {
  if (PROTECTED.test(parsed.table)) return { problem: 'protected', detail: parsed.table };
  const table = schema.find(one => same(one.name, parsed.table));
  if (!table) return { problem: 'notable', detail: parsed.table };
  if (parsed.kind === 'delete') return { table, columns: table.columns.filter(column => !column.formula) };
  if (parsed.kind === 'insert' && !parsed.columns) return { problem: 'nocolumns', detail: table.name };
  const names = parsed.kind === 'insert' ? parsed.columns : parsed.sets.map(set => set.column);
  const found = targetColumns(table, names);
  return found.problem ? found : { table, columns: found.columns };
}

// La lecture d'où viennent les lignes. `update` : le numéro, la valeur d'avant et celle d'après de chaque colonne ; `delete` : le numéro, l'ordre et toutes les
// colonnes qui ne sont pas à formule (de quoi remettre la ligne) ; `insert` : les valeurs, calculées par SQLite. Chaque expression de la personne est fermée
// par un retour à la ligne avant sa parenthèse : un commentaire `--` tapé à la fin ne mange pas la suite.
export function readQuery(parsed, found) {
  const { table, columns } = found;
  const from = `FROM ${quote(table.name)}${parsed.where ? `\nWHERE ${parsed.where}` : ''}`;
  if (parsed.kind === 'update') {
    const picks = parsed.sets.flatMap((set, at) => [`${quote(columns[at].name)} AS ${quote(`__o${at}`)}`, `(${set.expr}\n) AS ${quote(`__n${at}`)}`]);
    return `SELECT id AS "__id", ${picks.join(', ')}\n${from}`;
  }
  if (parsed.kind === 'delete') {
    return `SELECT id AS "__id", manualSort AS "__m"${columns.map((column, at) => `, ${quote(column.name)} AS ${quote(`__c${at}`)}`).join('')}\n${from}`;
  }
  if (parsed.values) return `SELECT * FROM (VALUES ${parsed.values.map(row => `(${row.map(expr => `${expr}\n`).join(', ')})`).join(', ')})`;
  return `SELECT * FROM (\n${parsed.select}\n)`;
}

// Une valeur telle que la personne la lit : une liste de Grist (`['L', …]`) s'écrit comme son JSON.
const shown = value => (Array.isArray(value) && value[0] === 'L' ? JSON.stringify(value.slice(1)) : value);

export function updatePlan(found, records) {
  const { table, columns } = found;
  const rows = records.map(record => ({ id: record.__id,
    before: columns.map((column, at) => toCell(column.type, record[`__o${at}`])),
      after: columns.map((column, at) => toCell(column.type, record[`__n${at}`])) }));
  const changed = rows.filter(row => row.after.some((value, at) => !sameCell(value, row.before[at])));
  const cells = (list, side) => Object.fromEntries(columns.map((column, at) => [column.name, list.map(row => row[side][at])]));
  const names = columns.map(({ name, type }) => ({ name, type }));
  return { kind: 'update', table: table.name, count: changed.length, matched: rows.length,
    head: [{ id: true }, ...columns.flatMap(column => [{ column: column.name, side: 'before' }, { column: column.name, side: 'after' }])],
    rows: changed.map(row => [row.id, ...columns.flatMap((column, at) => [shown(row.before[at]), shown(row.after[at])])]),
    actions: changed.length ? [['BulkUpdateRecord', table.name, changed.map(row => row.id), cells(changed, 'after')]] : [],
    undo: { kind: 'update', table: table.name, ids: changed.map(row => row.id), columns: names, before: cells(changed, 'before'),
      after: cells(changed, 'after') } };
}

export function deletePlan(found, records) {
  const { table, columns } = found;
  const ids = records.map(record => record.__id);
  const values = Object.fromEntries(columns.map((column, at) => [column.name, records.map(record => toCell(column.type, record[`__c${at}`]))]));
  return { kind: 'delete', table: table.name, count: ids.length, matched: ids.length,
    head: [{ id: true }, ...columns.map(column => ({ column: column.name, side: 'row' }))],
    rows: records.map((record, at) => [record.__id, ...columns.map(column => shown(values[column.name][at]))]),
    actions: ids.length ? [['BulkRemoveRecord', table.name, ids]] : [],
    undo: { kind: 'delete', table: table.name, ids, columns: columns.map(({ name, type }) => ({ name, type })), values,
      order: records.map(record => record.__m) } };
}

export function insertPlan(found, records) {
  const { table, columns } = found;
  const lines = records.map(record => Object.values(record));
  if (lines.some(line => line.length !== columns.length)) return { problem: 'arity', detail: String(columns.length) };
  const values = Object.fromEntries(columns.map((column, at) => [column.name, lines.map(line => toCell(column.type, line[at]))]));
  return { kind: 'insert', table: table.name, count: lines.length, matched: lines.length,
    head: columns.map(column => ({ column: column.name, side: 'row' })),
    rows: lines.map((line, row) => columns.map(column => shown(values[column.name][row]))),
    actions: lines.length ? [['BulkAddRecord', table.name, lines.map(() => null), values]] : [],
    undo: { kind: 'insert', table: table.name, ids: [], columns: columns.map(({ name, type }) => ({ name, type })), values } };
}

// Les lignes que la lecture a rendues, comme un plan : { kind, table, count (les lignes qui changent), matched (les lignes que la requête atteint), head, rows
// (ce que l'aperçu montre), actions (ce que Grist applique), undo (de quoi revenir) }, ou un refus : `ceiling` (trop de lignes ; `detail` : le plafond),
// `arity` (une ligne n'a pas autant de valeurs que de colonnes).
export function buildPlan(parsed, found, records) {
  if (records.length > WRITE_MAX) return { problem: 'ceiling', detail: String(WRITE_MAX) };
  let plan;
  if (parsed.kind === 'update') plan = updatePlan(found, records);
  else if (parsed.kind === 'delete') plan = deletePlan(found, records);
  else plan = insertPlan(found, records);
  // L'empreinte : ce qui s'écrirait ET ce que les lignes valaient (l'aperçu montre l'avant) ; `applyWrite` la compare à celle d'une relecture juste avant
  //   d'écrire.
  return plan.problem ? plan : { ...plan, fingerprint: JSON.stringify([plan.actions, plan.undo]) };
}

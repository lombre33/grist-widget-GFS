// Ce qu'un script Python propose de modifier, de l'aperçu à l'écriture (contrats 6.4 point 52). Le cadre du moteur ne rend qu'un texte JSON : des changements
// `{ kind: 'update' | 'insert' | 'delete', table, rows | ids }`. GFS ne le croit pas : il le contrôle (`parseChanges`), le fond (`mergeChanges` : une ligne
// n'est changée qu'une fois, une ligne supprimée n'est pas aussi modifiée), le compare au document tel qu'il est maintenant (`previewPython` : les lignes sont
// relues, c'est ce que Grist contient qui fait l'aperçu, pas ce que le script a lu avant) et en fait les mêmes plans que le SQL qui modifie
// (js/console/console-write-
// plan.js) : chaque pas a ses actions de Grist et son inverse. Rien ne s'écrit avant « Appliquer » : `applyPython` relit, refuse si les lignes ne sont plus
//   celles de l'aperçu, puis envoie UNE `applyUserActions` (tout ou rien : Grist annule le lot entier s'il en refuse une partie). Le retour en arrière est
//   celui du SQL (`undoWrite`, js/console/console-write.js) avec un inverse en plusieurs pas.
//
// Ce que la console n'écrit jamais, même d'un script : une table de Grist (`_grist_*`) ou de GFS (`GFS_*`), une colonne à formule, le numéro de ligne (`id`) et
// l'ordre des lignes (`manualSort`) ; jamais plus de `WRITE_MAX` lignes d'un geste.

import { check } from './console-guard.js';
import { readRecords, describe } from './console-sql.js';
import { readQuery, updatePlan, deletePlan, insertPlan, quote, same, PROTECTED, WRITE_MAX } from './console-write-plan.js';

const CHUNK = 600;
const CHANGES_MAX = 500; // les entrées d'un texte de changements : au-delà, le moteur est tenu pour fautif
const KINDS = new Set(['update', 'insert', 'delete']);
const isId = value => Number.isInteger(value) && value > 0;
const isCell = value => value === null || ['string', 'number', 'boolean'].includes(typeof value) ||
  (Array.isArray(value) && value.every(item => item === null ||
  ['string', 'number', 'boolean'].includes(typeof item)));
const isValues = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0 &&
  Object.values(value).every(isCell);
const messageOf = error => String((error && error.message) || error || '');

function changeOk(one) {
  if (!one || typeof one !== 'object' || !KINDS.has(one.kind) || typeof one.table !== 'string' || one.table === '') return false;
  if (one.kind === 'delete') return Array.isArray(one.ids) && one.ids.every(isId);
  if (!Array.isArray(one.rows)) return false;
  return one.kind === 'insert' ? one.rows.every(isValues) : one.rows.every(row => row && isId(row.id) && isValues(row.values));
}

// Le texte JSON que le cadre rend : { ok: true, changes } ou { ok: false, problem } : `bad` (ce n'est pas ce que le module `gfs` écrit) ou `ceiling` (plus de
// `WRITE_MAX` lignes ; `detail` en dit le plafond).
export function parseChanges(text) {
  let changes;
  try { changes = JSON.parse(text); } catch (error) { return { ok: false, problem: 'bad' }; }
  if (!Array.isArray(changes) || changes.length > CHANGES_MAX || !changes.every(changeOk)) return { ok: false, problem: 'bad' };
  const rows = changes.reduce((sum, one) => sum + (one.kind === 'delete' ? one.ids.length : one.rows.length), 0);
  return rows > WRITE_MAX ? { ok: false, problem: 'ceiling', detail: String(WRITE_MAX) } : { ok: true, changes };
}

// Les changements, table par table : { table, deletes: [numéros], updates: Map(numéro → { colonne: valeur }), inserts: [{ colonne: valeur }] }. Une même ligne
// modifiée deux fois garde la dernière valeur de chaque colonne ; une ligne supprimée n'est plus modifiée (aucun pas ne touche la même ligne : l'inverse de
// chacun se contrôle seul).
export function mergeChanges(changes) {
  const tables = new Map();
  for (const one of changes) {
    const key = one.table.toLowerCase();
    if (!tables.has(key)) tables.set(key, { table: one.table, deletes: new Set(), updates: new Map(), inserts: [] });
    const into = tables.get(key);
    if (one.kind === 'delete') one.ids.forEach(id => into.deletes.add(id));
    else if (one.kind === 'insert') into.inserts.push(...one.rows);
    else for (const row of one.rows) into.updates.set(row.id, { ...(into.updates.get(row.id) || {}), ...row.values });
  }
  return [...tables.values()].map(into => {
    for (const id of into.deletes) into.updates.delete(id);
    return { table: into.table, deletes: [...into.deletes].sort((a, b) => a - b), updates: into.updates, inserts: into.inserts };
  });
}

// Les colonnes que `names` désigne dans `table` (de Grist), dans l'ordre de la table : { columns } ou un refus (`idcolumn`, `column`, `formula`).
function columnsOf(table, names) {
  const found = [];
  for (const name of names) {
    if (same(name, 'id') || same(name, 'manualSort')) return { problem: 'idcolumn', detail: name };
    const column = table.columns.find(one => same(one.name, name));
    if (!column) return { problem: 'column', detail: name };
    if (column.formula) return { problem: 'formula', detail: column.name };
    if (!found.includes(column)) found.push(column);
  }
  return { columns: table.columns.filter(column => found.includes(column)) };
}

// La valeur de la colonne `column` (de Grist) dans `values` (les noms du script, sans tenir compte de la casse).
const pick = (values, column) => values[Object.keys(values).find(key => same(key, column.name))];

// Les lignes de `ids` par morceaux : `make(morceau)` rend la requête ; les lignes rendues, toutes.
async function readChunks(ids, make, opts) {
  const records = [];
  for (let at = 0; at < ids.length; at += CHUNK) {
    const text = make(`id IN (${ids.slice(at, at + CHUNK).join(', ')})`);
    const verdict = check(text);
    if (verdict.problem) throw new Error(verdict.problem);
    records.push(...await readRecords(text, opts));
  }
  return records;
}

// Les groupes de lignes qui touchent les mêmes colonnes : [{ columns, rows }] (une ligne n'est que dans un groupe : ses colonnes sont une signature).
function groupBy(items, names, table) {
  const groups = new Map();
  for (const item of items) {
    const found = columnsOf(table, names(item));
    if (found.problem) return found;
    const key = found.columns.map(column => column.name).join('\u0000');
    if (!groups.has(key)) groups.set(key, { columns: found.columns, rows: [] });
    groups.get(key).rows.push(item);
  }
  return { groups: [...groups.values()] };
}

async function updateSteps(into, table, opts) {
  const grouped = groupBy([...into.updates], ([, values]) => Object.keys(values), table);
  if (grouped.problem) return grouped;
  const steps = [];
  let missing = 0;
  for (const group of grouped.groups) {
    const found = { table, columns: group.columns };
    const sets = group.columns.map(column => ({ column: column.name, expr: quote(column.name) }));
    const wanted = new Map(group.rows.map(([id, values]) => [id, values]));
    const records = (await readChunks([...wanted.keys()], where => readQuery({ kind: 'update', sets, where }, found), opts)).filter(record =>
      wanted.has(record.__id));
    missing += wanted.size - records.length;
    for (const record of records) {
      const values = wanted.get(record.__id);
      group.columns.forEach((column, at) => { record[`__n${at}`] = pick(values, column); });
    }
    steps.push(updatePlan(found, records));
  }
  return { steps, missing };
}

async function deleteSteps(into, table, opts) {
  if (!into.deletes.length) return { steps: [], missing: 0 };
  const found = { table, columns: table.columns.filter(column => !column.formula) };
  const records = await readChunks(into.deletes, where => readQuery({ kind: 'delete', where }, found), opts);
  return { steps: [deletePlan(found, records)], missing: into.deletes.length - records.length };
}

function insertSteps(into, table) {
  const grouped = groupBy(into.inserts, row => Object.keys(row), table);
  if (grouped.problem) return grouped;
  const steps = grouped.groups.map(group => {
    const records = group.rows.map(row => Object.fromEntries(group.columns.map((column, at) => [`c${at}`, pick(row, column)])));
    return insertPlan({ table, columns: group.columns }, records);
  });
  return { steps, missing: 0 };
}

// Les pas d'une table : { steps, missing } ou un refus (`protected`, `notable`, `idcolumn`, `column`, `formula`).
async function tableSteps(into, schema, opts) {
  if (PROTECTED.test(into.table)) return { problem: 'protected', detail: into.table };
  const table = schema.find(one => same(one.name, into.table));
  if (!table) return { problem: 'notable', detail: into.table };
  const parts = [await updateSteps(into, table, opts), await deleteSteps(into, table, opts), insertSteps(into, table)];
  const refused = parts.find(part => part.problem);
  if (refused) return refused;
  return { steps: parts.flatMap(part => part.steps), missing: parts.reduce((sum, part) => sum + part.missing, 0) };
}

// Les changements d'un script comme un plan : { kind: 'python', table (les tables touchées, au nom), count (les lignes qui changent), missing (les lignes que
// le script a lues et qui n'existent plus : écartées), steps (un plan du SQL par groupe : kind, table, count, head, rows), actions, undo: { kind: 'multi',
// steps }, fingerprint }, ou un refus : ceux de `parseChanges`, ceux des noms (`protected`, `notable`, `idcolumn`, `column`, `formula`), `ceiling` ou ceux de
// la lecture (`describe`).
// opts : { schema() -> les tables de Grist, sql, denied }.
export async function planPython(text, opts) {
  const parsed = parseChanges(text);
  if (!parsed.ok) return parsed;
  const all = [];
  let missing = 0;
  try {
    const schema = await opts.schema();
    for (const into of mergeChanges(parsed.changes)) {
      const made = await tableSteps(into, schema, opts);
      if (made.problem) return { ok: false, problem: made.problem, detail: made.detail };
      all.push(...made.steps);
      missing += made.missing;
    }
  } catch (error) {
    return { ok: false, ...describe(error) };
  }
  const steps = all.filter(step => step.count > 0);
  const count = steps.reduce((sum, step) => sum + step.count, 0);
  if (count > WRITE_MAX) return { ok: false, problem: 'ceiling', detail: String(WRITE_MAX) };
  const actions = steps.flatMap(step => step.actions);
  const undo = { kind: 'multi', steps: steps.map(step => step.undo) };
  const names = [...new Set(steps.map(step => step.table))];
  return { ok: true, plan: { kind: 'python', table: names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', '), count, missing, matched: count,
    steps,
    actions, undo, fingerprint: JSON.stringify([actions, undo]) } };
}

// Le plan que la personne regarde, sans écrire. Rend { ok: true, plan } ou un refus (voir `planPython`).
export const previewPython = planPython;

// opts : ceux de `planPython`, plus { apply(actions) -> la réponse de Grist, now()? }. `preview` : le plan que la personne a vu ; `code` : le script (gardé au
// journal). Rend { ok: true, entry } (l'entrée du journal) ou { ok: false, problem, detail } : ceux de l'aperçu, `stale` (les lignes ne sont plus celles de
// l'aperçu : rien n'est écrit), `nothing`, `rejected` (Grist refuse : `detail` porte sa phrase ; rien n'est écrit non plus).
export async function applyPython(text, code, preview, opts) {
  const again = await planPython(text, opts);
  if (!again.ok) return again;
  const { plan } = again;
  if (plan.fingerprint !== preview.fingerprint) return { ok: false, problem: 'stale', detail: '' };
  if (!plan.actions.length) return { ok: false, problem: 'nothing', detail: '' };
  let result;
  try {
    result = await opts.apply(plan.actions);
  } catch (error) {
    return { ok: false, problem: 'rejected', detail: messageOf(error) };
  }
  const values = result && Array.isArray(result.retValues) ? result.retValues : [];
  let known = true;
  const steps = plan.undo.steps.map((undo, at) => {
    if (undo.kind !== 'insert') return undo;
    const ids = Array.isArray(values[at]) ? values[at] : [];
    if (ids.length !== plan.steps[at].count) known = false; // Grist n'a pas dit les numéros : on ne sait pas retirer ces lignes
    return { ...undo, ids };
  });
  return { ok: true, entry: { kind: 'python', table: plan.table, count: plan.count, statement: code, at: opts.now ? opts.now() : Date.now(),
    undo: known ? { kind: 'multi', steps } : null, state: 'done' } };
}

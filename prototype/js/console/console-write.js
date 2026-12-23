// Modifier le document depuis la console SQL (contrats 6.4 point 46) : l'aperçu, l'application, et le retour en arrière. Trois gestes, jamais un seul :
//   1. `previewWrite` lit les lignes que la requête atteindrait (js/console/console-write-plan.js) et n'écrit RIEN : c'est ce que « Exécuter » fait d'un
//      `INSERT`, d'un `UPDATE` ou d'un `DELETE` ;
//   2. `applyWrite` ne part que sur le clic « Appliquer » : elle relit les lignes, refuse si elles ne sont plus celles de l'aperçu (quelqu'un a modifié le
//      document entre-temps), puis envoie UNE `applyUserActions` (tout ou rien : Grist annule le lot entier s'il en refuse une partie) et rend l'entrée du
//      journal ;
//   3. `undoWrite` rend les lignes comme avant, seulement si elles sont encore comme la console les a laissées (une ligne que la personne a retouchée depuis
//      n'est jamais écrasée : le retour en arrière se refuse et le dit).
// Les droits sont ceux de Grist : une règle d'accès qui interdit l'écriture refuse l'action, et la phrase de Grist est dite telle quelle.

import { check } from './console-guard.js';
import { readRecords, describe } from './console-sql.js';
import { parseWrite } from './console-write-parse.js';
import { target, readQuery, buildPlan, quote } from './console-write-plan.js';
import { toCell, sameCell } from './console-write-values.js';

// Assez court pour que la requête tienne dans une adresse (`STATEMENT_MAX`), assez long pour qu'un retour en arrière de cinq mille lignes ne fasse que neuf
// lectures.
const CHUNK = 600;

const messageOf = error => String((error && error.message) || error || '');

// opts : { sql(statement, writable), denied(), schema() -> les tables et colonnes de Grist }. Rend { ok: true, plan } ou { ok: false, problem, detail } :
// ceux de l'analyse (`syntax`, `unsupported`, `unterminated`, `several`), ceux des noms (`protected`, `notable`, `nocolumns`, `idcolumn`, `column`, `formula`,
// `duplicate`), `ceiling`, `arity`, `long`, `table` (une table que la console ne lit pas), puis ceux de la lecture (`describe`).
export async function previewWrite(text, opts) {
  const parsed = parseWrite(text);
  if (parsed.problem) return { ok: false, problem: parsed.problem, detail: parsed.detail };
  let found;
  try {
    found = target(parsed, await opts.schema());
  } catch (error) {
    return { ok: false, problem: 'failed', detail: messageOf(error) };
  }
  if (found.problem) return { ok: false, problem: found.problem, detail: found.detail };
  const query = readQuery(parsed, found);
  const verdict = check(query);
  if (verdict.problem) return { ok: false, problem: verdict.problem, detail: verdict.table || '' };
  try {
    const plan = buildPlan(parsed, found, await readRecords(query, opts));
    return plan.problem ? { ok: false, problem: plan.problem, detail: plan.detail } : { ok: true, plan };
  } catch (error) {
    return { ok: false, ...describe(error) };
  }
}

// opts : ceux de `previewWrite`, plus { apply(actions) -> la réponse de Grist (`applyUserActions`), now() }. `preview` : le plan que la personne a vu. Rend {
//   ok: true, entry } (l'entrée du journal, js/console/console-journal.js) ou { ok: false, problem, detail } : ceux de l'aperçu, `stale` (les lignes ne sont
//   plus celles de l'aperçu : rien n'est écrit) ou `rejected` (Grist refuse : `detail` porte sa phrase ; rien n'est écrit non plus).
export async function applyWrite(text, preview, opts) {
  const again = await previewWrite(text, opts);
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
  let { undo } = plan;
  if (undo.kind === 'insert') {
    const ids = result && Array.isArray(result.retValues) && Array.isArray(result.retValues[0]) ? result.retValues[0] : [];
    undo = ids.length === plan.count ? { ...undo, ids } : null; // Grist n'a pas dit les numéros : on ne sait pas retirer ces lignes
  }
  return { ok: true, entry: { kind: plan.kind, table: plan.table, count: plan.count, statement: text, at: opts.now ? opts.now() : Date.now(), undo,
    state: 'done' } };
}

// Les lignes de `table` dont le numéro est dans `ids`, lues par morceaux : Map(numéro → valeurs des colonnes `columns` ([{ name, type }]), traduites).
export async function readById(opts, table, ids, columns) {
  const found = new Map();
  for (let at = 0; at < ids.length; at += CHUNK) {
    const picks = columns.map((column, i) => `, ${quote(column.name)} AS ${quote(`__c${i}`)}`).join('');
    const query = `SELECT id AS "__id"${picks}\nFROM ${quote(table)}\nWHERE id IN (${ids.slice(at, at + CHUNK).join(', ')})`;
    const verdict = check(query);
    if (verdict.problem) throw new Error(verdict.problem);
    for (const record of await readRecords(query, opts)) found.set(record.__id, columns.map((column, i) => toCell(column.type, record[`__c${i}`])));
  }
  return found;
}

// Les numéros de `undo.ids` dont une cellule n'est plus ce que la console a laissé (`expected` : { colonne: [valeurs, dans l'ordre des numéros] }) ; une ligne
// absente compte comme changée quand `missing` le dit.
function drifted(undo, current, expected, missing) {
  return undo.ids.filter((id, at) => {
    const row = current.get(id);
    if (!row) return missing;
    return undo.columns.some((column, i) => !sameCell(row[i], expected[column.name][at]));
  });
}

// Ce qu'il faut écrire pour défaire UNE modification, sans l'écrire : { ok: true, actions, count } ou { ok: false, problem, detail } (ceux de `undoWrite`).
// `gone` : les numéros de lignes que les pas défaits avant celui-ci retirent déjà (table → Set) : un script qui supprime des lignes puis en ajoute reprend
//   leurs numéros (mesuré le 23/12, vrai Grist) ; celles qui les portent aujourd'hui s'en vont avant que les lignes supprimées reviennent, ce n'est pas « des
//   lignes recréées ».
async function undoSteps(undo, opts, gone = new Map()) {
  if (undo.kind === 'delete') {
    const back = await readById(opts, undo.table, undo.ids, []);
    const leaving = gone.get(undo.table) || new Set();
    const stay = [...back.keys()].filter(id => !leaving.has(id));
    if (stay.length) return { ok: false, problem: 'exists', detail: String(stay.length) };
    return { ok: true, actions: [['BulkAddRecord', undo.table, undo.ids, { ...undo.values, manualSort: undo.order }]], count: undo.ids.length };
  }
  const current = await readById(opts, undo.table, undo.ids, undo.columns);
  const bad = drifted(undo, current, undo.kind === 'update' ? undo.after : undo.values, undo.kind === 'update');
  if (bad.length) return { ok: false, problem: 'changed', detail: String(bad.length) };
  if (undo.kind === 'update') return { ok: true, actions: [['BulkUpdateRecord', undo.table, undo.ids, undo.before]], count: undo.ids.length };
  const left = undo.ids.filter(id => current.has(id));
  gone.set(undo.table, new Set([...(gone.get(undo.table) || []), ...left]));
  return { ok: true, actions: left.length ? [['BulkRemoveRecord', undo.table, left]] : [], count: undo.ids.length };
}

// opts : ceux de `applyWrite`. `entry` : une entrée du journal. Rend { ok: true, count } ou { ok: false, problem, detail } : `nodata` (la console n'a pas gardé
//   de quoi revenir : page rechargée, ou numéros que Grist n'a pas dits), `changed` (des lignes ont été retouchées depuis : `detail` en dit le nombre),
//   `exists` (des lignes supprimées ont été recréées sous leur numéro), `rejected` (Grist refuse) ou ceux de la lecture. Un script Python (`undo.kind`
//   'multi') a plusieurs pas : ils se défont dans l'ordre inverse, tous contrôlés AVANT qu'un seul soit écrit, puis écrits d'un seul envoi.
export async function undoWrite(entry, opts) {
  const { undo } = entry;
  if (!undo) return { ok: false, problem: 'nodata', detail: '' };
  try {
    const actions = [];
    const gone = new Map();
    let count = 0;
    for (const step of undo.kind === 'multi' ? [...undo.steps].reverse() : [undo]) {
      const made = await undoSteps(step, opts, gone);
      if (!made.ok) return made;
      actions.push(...made.actions);
      count += made.count;
    }
    if (actions.length) await opts.apply(actions);
    return { ok: true, count };
  } catch (error) {
    const reason = describe(error);
    return { ok: false, problem: reason.problem === 'failed' ? 'rejected' : reason.problem,
      detail: reason.problem === 'failed' ? messageOf(error) : reason.detail };
  }
}

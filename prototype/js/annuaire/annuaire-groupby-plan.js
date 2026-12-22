// La colonne d'aide du regroupement (module Annuaire, 22/12, « regrouper les établissements », js/annuaire/annuaire-group-layer.js) : `GFS_GroupBy`, dans la
// table des personnes, calculée par Grist. Elle liste, pour chaque personne, ses groupes parmi ceux que les niveaux de l'annuaire choisissent : tout le monde
// la lit, alors que les adresses d'un groupe ne se lisent que des propriétaires (`GROUP_PUBLIC`, js/sharing/sharing-model.js). Elle suit l'exemple de
// `GFS_Node` et `GFS_Editors` (js/annuaire/annuaire-lock.js) : une colonne de formule, posée ou corrigée seulement à l'accord de la personne, qui ne touche ni
// aux règles d'accès ni aux groupes. Du code sans effet de bord, essayé sous Node (test/annuaire-regroupement-colonne.test.mjs) ; la lecture des groupes et
// l'écriture sont à js/annuaire/annuaire-groupby-control.js, la fenêtre d'accord à js/annuaire/annuaire-groupby-window.js.

import { GROUPS_TABLE } from '../sharing/sharing-model.js';
import { GROUP_COLUMN, chosenOf } from './annuaire-group-layer.js';
import { helperActions } from './annuaire-lock.js';
import { keyPath } from './annuaire-config.js';
import { columnOf } from './annuaire-schema.js';

// La ligne qui porte les groupes de la formule : elle sert aussi à les relire (la colonne est celle de GFS tant qu'elle la porte).
const CHOSEN_LINE = /^chosen = (\[.*\])$/m;

// La colonne de la table des personnes qui porte l'adresse e-mail (le regroupement repère chacun par elle), ou '' quand l'adresse n'est pas une colonne de la
// table (un chemin dans une autre table : une formule la lirait autrement, ce qu'on ne fait pas ici).
export function emailColumn(config, table, schema) {
  const route = keyPath(config.email);
  return route.length === 1 && columnOf(schema, table, route[0]) ? route[0] : '';
}

// La formule de `GFS_GroupBy` : pour chaque groupe choisi, la ligne du groupe est relue par son nom (comme `GFS_Editors` : js/annuaire/annuaire-lock.js,
// `groupLines`) ; un groupe supprimé n'y compte plus ; sans la table des groupes (partage retiré), la liste est vide : le calcul ne casse pas.
export function groupByFormula(email, names) {
  return [`chosen = ${JSON.stringify(names)}`, `mail = str($${email} or "").strip().lower()`, 'out = []', 'if mail:', '  for name in chosen:', '    try:',
    `      g = ${GROUPS_TABLE}.lookupOne(NameL=str(name).strip().lower())`, '      if mail in (g.Members or ()):', '        out.append(name)',
    '    except NameError:', '      pass', 'return out'].join('\n');
}

// Les groupes que porte la formule d'une colonne, ou null quand ce n'est pas la formule de GFS (une colonne de la personne qui s'appelle pareil : on n'y touche
// pas).
export function chosenIn(formula) {
  const hit = CHOSEN_LINE.exec(String(formula ?? ''));
  if (!hit) return null;
  try {
    const list = JSON.parse(hit[1]);
    return Array.isArray(list) && list.every(each => typeof each === 'string') ? list : null;
  } catch (error) {
    return null;
  }
}

// Le plan du regroupement d'un annuaire : { ok: true, names (ses groupes), all (ceux de la colonne : les siens et ceux des autres annuaires de la table),
// formula, actions (AddColumn ou ModifyColumn, [] quand la colonne est déjà bonne), adds (la colonne est nouvelle) }, ou { ok: false, reason } : 'no-email'
// (l'adresse n'est pas une colonne de la table), 'no-table' (la table n'est plus dans le document), 'taken' (une colonne qui n'est pas celle de GFS porte ce
// nom : elle ne s'écrase jamais). `existing` : { tables, columns } tels que `reader.raw()` les rend ; `others` : les groupes que les autres annuaires de la
// même table choisissent (la colonne les garde : elle sert à tous).
export function planGroupBy({ existing, table, config, schema, others = [] }) {
  const names = chosenOf(config.levels);
  if (!names.length) return { ok: true, names, all: [], formula: '', actions: [], adds: false };
  const email = emailColumn(config, table, schema);
  if (!email) return { ok: false, reason: 'no-email' };
  const row = existing.tables.find(each => each.tableId === table);
  if (!row) return { ok: false, reason: 'no-table' };
  const found = existing.columns.find(column => column.parentId === row.id && column.colId === GROUP_COLUMN);
  if (found && (found.isFormula === false || chosenIn(found.formula) === null)) return { ok: false, reason: 'taken' };
  const all = [...new Set([...names, ...others])];
  const formula = groupByFormula(email, all);
  const actions = found && String(found.formula) === formula ? [] : helperActions(existing,
    { table, helpers: [{ id: GROUP_COLUMN, type: 'ChoiceList', formula }] });
  return { ok: true, names, all, formula, actions, adds: !found };
}

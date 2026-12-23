// Le plan d'un groupe de l'organigramme (module Annuaire ; 03/12, « Groupes de l'organigramme ») : un groupe du partage dont les membres sont ceux d'un nœud de
// l'annuaire, avec ou sans ce qui est dessous. Du code pur : il reçoit les lignes des tables internes de Grist (lues par un propriétaire prouvé), celles des
// groupes et leurs colonnes, et rend ce qu'il faut écrire, dans l'ordre où Grist le veut ; la lecture, l'aperçu et l'écriture sont à
// js/annuaire/annuaire-groups-control.js. La ligne et la formule des membres sont à js/sharing/sharing-model.js, la protection à js/annuaire/annuaire-lock.js.
//
// Ce que le groupe demande à l'annuaire : la colonne d'aide `GFS_Node` (le chemin des niveaux de chaque personne) et, parce qu'une personne qui change sa place
// change de groupe, la colonne de l'adresse et celles des niveaux aux propriétaires seuls. Si le verrou réel est déjà posé, la protection s'y ajoute ; sinon,
// elle seule se pose (aucune règle sur la table entière : les autres champs se modifient comme avant).
// Dans l'ordre : 1. les colonnes d'aide et la ligne du groupe (des formules et une ligne : rien ne recharge) ; 2. les règles, s'il y en a à poser (Grist
// recharge
// alors la page de tout le monde, une seule fois).

import { lockSpec, planLock, fullLockPosed, NODE_COLUMN } from './annuaire-lock.js';
import { groupRecord, planGroupOrg, orgGroupsOn, posteColumnsOn } from '../sharing/sharing-model.js';

// Le verrou que des groupes de l'organigramme veulent sur `table` : le verrou réel s'il est posé (avec la protection en plus), sinon la protection seule.
// `groups` : des groupes de l'organigramme lisent la table (leur protection reste) ; `posts` : les colonnes de poste que des groupes d'un poste lisent (la leur
//   aussi).
export const groupLockSpec = ({ raw, table, config, schema, groups = true, posts = [] }) => lockSpec({ table, config, schema, groups, posts,
  partial: !fullLockPosed(raw, table) });

// Ce que des groupes déjà là demandent au verrou d'une table : { groups (vrai quand l'organigramme est lu), posts (les colonnes de poste lues) }.
export const groupsAskOf = (groupRows, table) => ({ groups: orgGroupsOn(groupRows, table).length > 0, posts: posteColumnsOn(groupRows, table) });

// Ce qu'il faut écrire pour un groupe `{ name, node, scope }` de l'annuaire `{ table, config }` : { ok: true, spec, record, helpers (les colonnes d'aide de
// l'annuaire à poser avant : AddColumn, ModifyColumn), group (les colonnes, la formule et la ligne du groupe), rules (des règles sont à poser), firstRule,
// node (la colonne du nœud est à créer), protect (les colonnes qui passent aux propriétaires seuls) }, ou { ok: false, reason } : 'no-table', 'no-email',
// 'level', 'no-column' (voir `lockSpec`), 'no-level' (l'annuaire n'a aucun niveau : pas d'organigramme), 'foreign' (une règle d'un autre auteur est sur la
// table : GFS n'y touche pas), 'exists' (le nom est pris), 'invalid'.
// `groupRows` et `groupColumns` : les lignes de la table des groupes et les identifiants de ses colonnes ; `say(clé)` : la note de chaque règle.
export function planOrgGroup({ raw, groupRows, groupColumns, table, config, schema, name, node, scope, say }) {
  const spec = groupLockSpec({ raw, table, config, schema, posts: posteColumnsOn(groupRows, table) });
  if (!spec.ok) return { ok: false, reason: spec.reason };
  if (!spec.nodes) return { ok: false, reason: 'no-level' };
  const record = groupRecord({ name, org: { table, email: spec.email, node, scope } });
  const added = planGroupOrg(groupRows, record, groupColumns);
  if (!added.ok) return { ok: false, reason: added.reason };
  const lock = planLock(raw, spec, say);
  if (!lock.ok && lock.reason !== 'already' && lock.reason !== 'no-helper') return { ok: false, reason: lock.reason };
  const helpers = lock.columns || [];
  const rules = lock.reason === 'no-helper' || (lock.ok && lock.actions.length > 0);
  return { ok: true, spec, record, helpers, group: added.actions, rules, firstRule: Boolean(lock.firstRule),
    node: helpers.some(action => action[0] === 'AddColumn' && action[2] === NODE_COLUMN), protect: spec.protect, guard: spec.guard };
}

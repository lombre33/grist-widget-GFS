// Le plan d'un groupe d'un poste (module Annuaire ; 22/12, « Groupe par poste », choix du porteur « Poste et garde ») : un groupe du partage dont les membres
// sont les personnes d'un annuaire qui tiennent un poste, c'est-à-dire dont la colonne du poste (une référence vers la table des postes) vaut la ligne du
// poste. Quand le titulaire change, on change la case « Poste » de sa fiche : le groupe, les partages et les espaces ne bougent pas. Du code pur : il reçoit
// les lignes des tables internes de Grist (lues par un propriétaire prouvé), celles des groupes et leurs colonnes, et rend ce qu'il faut écrire, dans l'ordre
// où Grist le veut ; la lecture, l'aperçu et l'écriture sont à js/annuaire/annuaire-groups-control.js. La ligne et la formule des membres sont à
// js/sharing/sharing-model.js.
//
// Ce que le groupe demande à l'annuaire : aucune colonne d'aide (le poste se lit dans la colonne elle-même) ; la colonne de l'adresse et celle du poste aux
// propriétaires seuls, et la création d'une fiche dont le poste est rempli refusée aux autres (contrats 11.35 : sans cela, une personne qui ajoute une fiche à
// son adresse entre dans le groupe). Même protection que les groupes de l'organigramme, dans la même liasse de règles : un seul rechargement, la première fois.

import { columnOf } from './annuaire-schema.js';
import { keyPath } from './annuaire-config.js';
import { planLock } from './annuaire-lock.js';
import { groupLockSpec, groupsAskOf } from './annuaire-group-plan.js';
import { groupRecord, planGroupPoste, planGroupPosteUpdate, posteColumnsOn } from '../sharing/sharing-model.js';

// La colonne qui porte le poste dans la table des personnes, d'après le réglage de l'annuaire (« Poste » : sa première colonne, ou la seule), et ce qu'elle
// désigne : { column (l'identifiant), table (la table des postes), label (la colonne qui nomme un poste, ou '') } ou { why } : 'no-title' (aucune colonne de
// poste réglée), 'no-column' (la colonne n'existe plus), 'text' (ce n'est pas une référence : un texte ne désigne pas une ligne), 'list' (une liste de
// références : pas encore), 'formula' (une colonne calculée ne se protège pas).
export function posteColumn({ config, table, schema }) {
  const path = keyPath(config.title);
  if (!path.length) return { why: 'no-title' };
  const col = columnOf(schema, table, path[0]);
  if (!col) return { why: 'no-column' };
  if (col.genre === 'reflist') return { why: 'list' };
  if (col.genre !== 'ref' || !col.ref || !schema[col.ref]) return { why: 'text' };
  if (col.formula) return { why: 'formula' };
  // « Poste › Intitulé » : le poste est nommé par la colonne qui suit ; « Poste » seul : par la colonne visible de la référence.
  const named = path.length === 2 ? columnOf(schema, col.ref, path[1]) : null;
  const plain = named && !['ref', 'reflist', 'file'].includes(named.genre);
  return { column: col.id, table: col.ref, label: plain ? named.id : col.visible || '' };
}

// Ce qu'il faut écrire pour un groupe `{ name, ids, follow }` (les numéros de ligne des postes, les nœuds de l'organigramme qu'il suit tout entiers ;
// `people` : ses adresses, gardées avec les postes ; `id` : la ligne
// d'un
// groupe qu'on modifie au lieu d'en créer un) de l'annuaire `{ table, config }` : { ok: true, spec, record, helpers
// (les colonnes d'aide à poser avant : aucune quand tout est là), group (la colonne, la formule et la ligne du groupe), rules (des règles sont à poser),
// firstRule, protect, guard, column }, ou { ok: false, reason } : 'no-table', 'no-email', 'level' (voir `lockSpec`), 'no-title', 'no-column', 'text', 'list',
// 'formula' (voir `posteColumn`), 'foreign' (une règle d'un autre auteur est sur la table), 'exists' (le nom est pris), 'invalid'.
export function planPosteGroup({ raw, groupRows, groupColumns, table, config, schema, name, ids, follow = [], people = '', id = null, say }) {
  if (!table || !schema || !schema[table]) return { ok: false, reason: 'no-table' };
  const found = posteColumn({ config, table, schema });
  if (found.why) return { ok: false, reason: found.why };
  const spec = specOf({ raw, groupRows, table, config, schema, column: found.column, follow });
  if (!spec.ok) return { ok: false, reason: spec.reason };
  const poste = { table, email: spec.email, column: found.column, ids, follow };
  const record = groupRecord({ name, people, poste });
  const added = id === null ? planGroupPoste(groupRows, record, groupColumns) : planGroupPosteUpdate(groupRows, id, { people, poste }, groupColumns);
  if (!added.ok) return { ok: false, reason: added.reason };
  const lock = planLock(raw, spec, say);
  if (!lock.ok && lock.reason !== 'already' && lock.reason !== 'no-helper') return { ok: false, reason: lock.reason };
  const rules = lock.reason === 'no-helper' || (lock.ok && lock.actions.length > 0);
  return { ok: true, kind: 'poste', spec, record, helpers: lock.columns || [], group: added.actions, rules, firstRule: Boolean(lock.firstRule),
    protect: spec.protect, guard: spec.guard, column: found.column };
}

// Les règles à poser pour ce groupe : la colonne de poste de chaque groupe de la table, l'adresse, et — dès qu'un groupe suit un service — le chemin
// `GFS_Node` et les colonnes des niveaux ; { ok: false, reason: 'no-level' } quand l'annuaire n'a pas de niveaux (rien à suivre).
function specOf({ raw, groupRows, table, config, schema, column, follow }) {
  const asks = groupsAskOf(groupRows, table);
  const spec = groupLockSpec({ raw, table, config, schema, groups: asks.groups || follow.length > 0,
    posts: [...new Set([...posteColumnsOn(groupRows, table), column])] });
  return spec.ok && follow.length && !spec.nodes ? { ok: false, reason: 'no-level' } : spec;
}

// Le verrou réel de « qui modifie les fiches » (module Annuaire ; choix du porteur, 26/11 : « Oui, sur demande, avec aperçu »). La règle de GFS (js/annuaire/
// annuaire-edit-rights.js) grise « Modifier » ; elle n'arrête personne. Ici, les règles d'accès de Grist qui la font tenir sur la table des personnes : le
// propriétaire les voit d'abord (l'aperçu), GFS ne les écrit qu'à son accord, et elles se retirent. Du code pur : il reçoit les lignes des tables internes de
// Grist (lues par un propriétaire prouvé, js/rights/rights-reader.js) et rend les actions ; la lecture et l'écriture sont à
// js/annuaire/annuaire-lock-control.js.
//
// Ce que Grist ne sait pas faire seul, GFS le fait faire par deux colonnes d'aide de la table des personnes (comme les colonnes `GFS_Resp` de contrats 11.4,
// point 4 : jamais un « attribut de personne », qui recharge la page) : `GFS_Node` (la structure où la personne se range : le même identifiant que
// `nodeId`, js/annuaire/annuaire-model.js) et `GFS_Editors` (les adresses, en minuscules, de ceux qui peuvent modifier cette fiche). Une règle de Grist ne
// compare que ces copies : `user.Email.lower() in rec.GFS_Editors`.
//   - les propriétaires gardent toute la main, en premier (contrats 11.1, point 6) ;
//   - une fiche se modifie par ceux de `GFS_Editors` ; personne d'autre (`-U`) ; ajouter et supprimer une fiche reste à Grist ;
//   - l'adresse, le rôle désigné et la colonne de chaque niveau ne se changent que par un propriétaire : sans cela, la personne qui modifie sa propre fiche se
//     donnerait la structure ou le rôle d'une autre (les colonnes passent avant la table, 11.4 point 3) ;
//   - « Ma présence » : chacun garde la main sur la case de sa propre fiche ;
//   - **la création** (22/12, « Poste et garde ») : Grist ne protège une colonne qu'en MODIFICATION ; un éditeur qui crée une fiche à son adresse, avec le
//   poste
//     ou le niveau qu'il veut, entrerait dans un groupe ou dans les personnes qui modifient les fiches (mesuré dans un vrai Grist, faits vérifiés 344). Une
//     règle de
//     table refuse donc aux non-propriétaires la création d'une fiche dont l'une de ces colonnes est remplie ; le propriétaire l'affecte ensuite.
// Ne tient que si la structure est fermée (13/11 : un éditeur réécrit sinon la formule des colonnes d'aide) : le plan sait la fermer dans la même écriture.

import { columnOf } from './annuaire-schema.js';
import { effectiveConfig, keyPath } from './annuaire-config.js';
import { withStructureClosed } from '../rights/rights-plan.js';
import { NODE_COLUMN, GROUPS_TABLE } from '../sharing/sharing-model.js';
import { editGroup } from './annuaire-edit-rights.js';

export { NODE_COLUMN };
export const EDITORS_COLUMN = 'GFS_Editors';
const HELPERS = Object.freeze([NODE_COLUMN, EDITORS_COLUMN]);
const NOTE_ANY = /^\s*GFS\s*:\s*Annuaire\b/i;
const OWNERS = 'user.Access in [OWNER]';
const NOT_OWNER = 'user.Access not in [OWNER]';
const SEP = '\\x1f'; // ce que la formule écrit : le caractère que `nodeId` met entre deux niveaux

// La note de nos règles : « GFS : Annuaire · … » (js/rights/rights.js ne la prend pour aucun niveau : « Retirer les règles de GFS » ne les touche pas).
export const isLockNote = memo => NOTE_ANY.test(String(memo ?? ''));
const maxId = rows => rows.reduce((top, row) => Math.max(top, Number(row.id) || 0), 0);

// ---------- ce que le verrou demande ----------

// L'expression de Grist d'un chemin de colonnes depuis la ligne `row` (`$` : la ligne de la formule ; `r.` : une autre) ; null quand le chemin n'est pas
// lisible d'une formule (une liste, des pièces jointes, une référence qui ne montre rien). Les maillons sont des références simples ; la dernière colonne dit
// sa valeur (celle que l'annuaire montre : la colonne visible d'une référence).
function pathExpr(schema, table, path, row) {
  let at = table;
  let tail = '';
  for (let i = 0; i < path.length; i++) {
    const col = columnOf(schema, at, path[i]);
    if (!col) return null;
    if (i < path.length - 1) {
      if (col.genre !== 'ref') return null;
      at = col.ref;
    } else if (['reflist', 'choicelist', 'file'].includes(col.genre)) return null;
    else if (col.genre === 'ref') {
      if (!col.visible) return null;
      tail = `.${col.visible}`;
    }
  }
  return path.length ? `${row}${path.join('.')}${tail}` : null;
}

// Ce que la configuration d'un annuaire demande au verrou : { ok: true, table, self, level ('' | 'own' | 'below'), role (colonne ou ''), group (le nom d'un
// groupe de
// l'organigramme, ou ''), email (la colonne),
// levels: [expression des niveaux], protect: [colonnes que seul un propriétaire change], presence (la colonne de « Ma présence », ou ''), helpers (les colonnes
// d'aide voulues : { id, type, formula }) }, ou { ok: false, reason } : 'no-table' (la table n'existe pas), 'no-email' (pas de colonne d'adresse, ou lue dans
// une table liée : une règle de Grist la lit dans la ligne), 'level' (un niveau qu'une formule ne sait pas lire), 'no-column' (la colonne du rôle ou de la
// présence n'existe plus).
//   `groups` (03/12, groupes de l'organigramme) : des groupes du partage lisent les niveaux de l'annuaire (`GFS_Node`) ; qui change sa place change de groupe,
//     donc les colonnes de l'adresse et des niveaux ne se changent plus que par un propriétaire, quel que soit « qui modifie les fiches », et `GFS_Node` est
//     posée ;
//   `partial` (avec `groups` ou `posts`) : seule cette protection est voulue, sans « qui modifie les fiches » (la table ne se ferme pas aux autres champs :
//     aucun verrou réel n'a été demandé) ;
//   `posts` (22/12, groupes d'un poste) : les colonnes de cette table qui portent le poste (une référence) et que des groupes lisent : mêmes protections que
//     les niveaux (modification aux propriétaires, création refusée aux autres quand la colonne est remplie), aucune colonne d'aide.
export function lockSpec({ table, config, schema, groups = false, partial = false, posts = [] }) {
  if (!table || !schema || !schema[table]) return { ok: false, reason: 'no-table' };
  const named = namedColumns({ table, config, schema });
  if (named.reason) return { ok: false, reason: named.reason };
  const levels = effectiveConfig(config).levels;
  const postCols = [...new Set((posts || []).filter(id => id && columnOf(schema, table, id)))];
  const only = partial && (groups || postCols.length > 0);
  const { edit, role, presence } = editPart(named, config, only);
  const read = nodePart({ schema, table, levels, edit, groups });
  if (!read) return { ok: false, reason: 'level' };
  const { level, nodes, exprs } = read;
  const self = edit.self === true;
  const group = editGroup({ edit });
  const editors = self || Boolean(level) || Boolean(role) || Boolean(group);
  const email = named.emailCol.id;
  const { protect, guard } = protection({ schema, table, email, role, levels, nodes, postCols, sensitive: editors || (groups && nodes) ||
    postCols.length > 0 });
  const spec = { ok: true, table, self, level, role, group, email, presence, levels: exprs, editors, nodes, groups, partial: only, protect, guard,
    posts: postCols };
  return { ...spec, helpers: helperColumns(spec) };
}

// Les colonnes que seul un propriétaire change (`protect`) et celles qu'un autre ne remplit pas en créant une fiche (`guard`) : l'adresse, le rôle, la première
// colonne de chaque niveau et les colonnes d'un poste. Une colonne calculée ne se remplit pas à la création : seules celles qu'on saisit se gardent.
function protection({ schema, table, email, role, levels, nodes, postCols, sensitive }) {
  if (!sensitive) return { protect: [], guard: [] };
  const bearing = protectedColumns([role, ...(nodes ? levels.map(each => each.path[0]) : []), ...postCols]);
  const typed = id => { const col = columnOf(schema, table, id); return Boolean(col) && !col.formula; };
  return { protect: protectedColumns([email, ...bearing]), guard: bearing.filter(typed) };
}

// Les niveaux que le verrou lit : { level, nodes, exprs } (l'expression de chaque niveau), ou null quand l'un d'eux n'en a pas.
function nodePart({ schema, table, levels, edit, groups }) {
  const level = edit.level && levels.length ? edit.level : '';
  const nodes = Boolean(level) || (groups && levels.length > 0);
  const exprs = nodes ? levels.map(each => pathExpr(schema, table, each.path, '$')) : [];
  return exprs.some(each => !each) ? null : { level, nodes, exprs };
}

// Ce que le verrou garde du réglage « qui modifie les fiches » : tout, ou rien en mode partiel (seule la protection des groupes est voulue).
function editPart(named, config, onlyGroups) {
  return onlyGroups ? { edit: {}, role: '', presence: '' } : { edit: config.edit || {}, role: named.role, presence: named.presence };
}

// Les colonnes que seul un propriétaire change : l'adresse, le rôle désigné et la première colonne de chaque niveau (une fois chacune).
const protectedColumns = ids => [...new Set(ids.filter(Boolean))];

// Les colonnes que le réglage nomme et que les règles lisent : l'adresse (une colonne de la table, pas un chemin), le rôle désigné, la case de la présence ;
// { reason } quand l'une manque.
function namedColumns({ table, config, schema }) {
  const email = keyPath(config.email);
  const emailCol = email.length === 1 ? columnOf(schema, table, email[0]) : null;
  const role = (config.edit && config.edit.role) || '';
  const presence = config.presence && config.presence.on ? config.presence.col : '';
  if (!emailCol) return { reason: 'no-email' };
  return [role, presence].some(id => id && !columnOf(schema, table, id)) ? { reason: 'no-column' } : { emailCol, role, presence };
}

// L'adresse de la ligne `row` (`$` ou `r.`), nettoyée comme GFS la compare : sans espaces autour, en minuscules.
const mailOf = (spec, row) => `str(${row}${spec.email} or "").strip().lower()`;

// La formule de `GFS_Node` : « \x1f0:Pôle\x1f1:Direction », les niveaux vides sautés (`nodeId`).
const nodeFormula = spec => `nodes = [str(x) if x not in (None, "") else "" for x in (${spec.levels.join(', ')},)]\n` +
  `return "".join("${SEP}%d:%s" % (i, v) for i, v in enumerate(nodes) if v)`;

// La formule de `GFS_Editors` : les adresses de ceux qui modifient cette fiche. Sa structure : ceux du même nœud (`own`) et, avec `below`, ceux de tous les
// nœuds au-dessus (le nœud d'une personne est le préfixe du nôtre, au séparateur près : `editRight`) ; le nœud racine n'ouvre aucun droit.
function editorsFormula(spec) {
  const lines = ['out = set()', `table = ${spec.table}`];
  if (spec.self) lines.push(`mail = ${mailOf(spec, '$')}`, 'if mail: out.add(mail)');
  if (spec.level) {
    const owner = spec.level === 'below' ? 'range(2, len(parts) + 1)' : '[len(parts)]';
    lines.push(`node = $${NODE_COLUMN}`, 'parts = node.split("' + SEP + '") if node else []',
      `for k in (${owner} if node else []):`, `  for r in table.lookupRecords(${NODE_COLUMN}="${SEP}".join(parts[:k])):`,
      `    mail = ${mailOf(spec, 'r.')}`, '    if mail: out.add(mail)');
  }
  if (spec.role) lines.push(`for r in table.lookupRecords(${spec.role}=True):`, `  mail = ${mailOf(spec, 'r.')}`, '  if mail: out.add(mail)');
  if (spec.group) lines.push(...groupLines(spec.group));
  lines.push('return tuple(sorted(out))');
  return lines.join('\n');
}

// Les adresses du groupe désigné (03/12, « Les personnes d'un groupe ») : la ligne du groupe est relue à chaque calcul, par son nom (comme les partages de
// fichiers : js/sharing/sharing-model.js, `adminsOf`) ; un groupe supprimé n'ouvre plus rien. Sans la table des groupes (partage retiré), rien : le calcul ne
// casse pas.
const groupLines = name => ['try:', `  g = ${GROUPS_TABLE}.lookupOne(NameL=str(${JSON.stringify(name)}).strip().lower())`, '  out.update(g.Members or ())',
  'except NameError:',
  '  pass'];

function helperColumns(spec) {
  return [...(spec.nodes ? [{ id: NODE_COLUMN, type: 'Text', formula: nodeFormula(spec) }] : []),
    ...(spec.editors ? [{ id: EDITORS_COLUMN, type: 'Any', formula: editorsFormula(spec) }] : [])];
}

// ---------- les règles voulues ----------

// Les règles que le verrou veut, dans l'ordre où Grist les évalue : [{ colIds, rules: [{ key, formula, rights, memo }] }]. `say(clé)` : le texte de la note
// de chaque règle (la langue de la personne qui pose ; elle sert au refus que Grist montre).
export function lockResources(spec, say) {
  const rule = (key, formula, rights) => ({ key, formula, rights, memo: `GFS : Annuaire · ${say(key)}` });
  const guard = spec.guard.length ? [rule('create.guard', `${NOT_OWNER} and (${spec.guard.map(id => `newRec.${id}`).join(' or ')})`, '-C')] : [];
  const resources = [];
  if (spec.protect.length) resources.push({ colIds: spec.protect.join(','), rules: [rule('cols.owners', OWNERS, '+U'), rule('cols.others', '', '-U')] });
  if (spec.presence) {
    const own = `user.Email and rec.${spec.email} and rec.${spec.email}.lower() == user.Email.lower()`;
    resources.push({ colIds: spec.presence, rules: [rule('presence.owners', OWNERS, '+U'), rule('presence.self', own, '+U'),
      rule('presence.others', '', '-U')] });
  }
  if (!spec.partial) {
    resources.push({ colIds: '*', rules: [rule('owners', OWNERS, '+CRUD'), ...guard,
      ...(spec.editors ? [rule('editors', `user.Email and user.Email.lower() in rec.${EDITORS_COLUMN}`, '+U')] : []), rule('others', '', '-U')] });
  } else if (guard.length) resources.push({ colIds: '*', rules: guard });
  return resources;
}

// ---------- ce qui existe ----------

const sameSet = (a, b) => a.length === b.length && [...new Set(a.split(','))].sort().join(',') === [...new Set(b.split(','))].sort().join(',');

// Les règles qui sont sur la table `tableId`, avec la ressource qui les porte, dans l'ordre : { rule, colIds }.
function onTable(existing, tableId) {
  const byId = new Map(existing.resources.map(resource => [resource.id, resource]));
  return existing.rules.filter(rule => (byId.get(rule.resource) || {}).tableId === tableId).sort((a, b) => (Number(a.rulePos) || 0) - (Number(b.rulePos) || 0))
    .map(rule => ({ rule, colIds: String((byId.get(rule.resource) || {}).colIds || '*') }));
}

// Les règles de GFS sont-elles celles que le verrou veut (mêmes ressources, mêmes conditions, mêmes droits : la note, dans la langue de qui a posé, ne compte
// pas) ?
function sameRules(mine, wanted) {
  const flat = wanted.flatMap(resource => resource.rules.map(each => ({ colIds: resource.colIds, formula: each.formula, rights: each.rights })));
  return mine.length === flat.length && flat.every(each => mine.some(({ rule, colIds }) => sameSet(colIds, each.colIds) &&
    String(rule.aclFormula || '').trim() === each.formula && String(rule.permissionsText || '').trim() === each.rights));
}

// Les colonnes d'aide à poser ou à corriger : AddColumn pour celle qui manque, ModifyColumn pour celle dont la formule n'est plus la bonne.
export function helperActions(existing, spec) {
  const table = existing.tables.find(row => row.tableId === spec.table);
  const here = table ? existing.columns.filter(column => column.parentId === table.id) : [];
  return spec.helpers.flatMap(wanted => {
    const found = here.find(column => column.colId === wanted.id);
    if (!found) return [['AddColumn', spec.table, wanted.id, { type: wanted.type, isFormula: true, formula: wanted.formula, label: wanted.id }]];
    return String(found.formula || '') === wanted.formula && found.isFormula !== false ? [] :
      [['ModifyColumn', spec.table, wanted.id, { isFormula: true, formula: wanted.formula }]];
  });
}

// Les actions qui posent `wanted` : une ressource par groupe de colonnes, les règles aux identifiants choisis (l'une après l'autre : contrats 11.5, point 2).
function writeActions(existing, table, wanted) {
  let resource = maxId(existing.resources);
  let id = maxId(existing.rules);
  return wanted.flatMap(group => {
    resource += 1;
    const resourceId = resource;
    return [['AddRecord', '_grist_ACLResources', resourceId, { tableId: table, colIds: group.colIds }],
      ...group.rules.map((each, at) => ['AddRecord', '_grist_ACLRules', (id += 1),
        { resource: resourceId, aclFormula: each.formula, permissionsText: each.rights,
        rulePos: at + 1, memo: each.memo }])];
  });
}

// Retirer les règles de GFS de ces lignes : les règles, puis les ressources qui n'en gardent plus aucune.
function removeActions(existing, mine) {
  if (!mine.length) return [];
  const gone = new Set(mine.map(({ rule }) => rule.id));
  const emptied = [...new Set(mine.map(({ rule }) => rule.resource))].filter(id => !existing.rules.some(rule => rule.resource === id && !gone.has(rule.id)));
  return [['BulkRemoveRecord', '_grist_ACLRules', [...gone]], ...(emptied.length ? [['BulkRemoveRecord', '_grist_ACLResources', emptied]] : [])];
}

// Le verrou réel est-il posé sur cette table (une règle de GFS sur la table entière) ? Sans lui, des groupes de l'organigramme ne demandent que la protection
// des colonnes de niveau (`lockSpec` avec `partial`).
// La règle de création (« -C ») n'est pas le verrou : seule, sur la table entière, elle ne le pose pas.
const isGuardRule = rule => String(rule.permissionsText || '').trim() === '-C';
export const fullLockPosed = (existing, tableId) => onTable(existing, tableId).some(({ rule, colIds }) => isLockNote(rule.memo) && colIds === '*' &&
  !isGuardRule(rule));

// La règle par défaut que Grist crée avec tout document (« tout le monde peut tout », sans condition) : ce n'est pas une règle de la personne.
const isDefault = (rule, byId) => {
  const resource = byId.get(rule.resource);
  return (!resource || ((!resource.tableId || resource.tableId === '*') && (!resource.colIds || resource.colIds === '*'))) &&
    !String(rule.aclFormula || '').trim() &&
    (rule.permissionsText ? !String(rule.permissionsText).includes('-') : Number(rule.permissions) === 63);
};

// ---------- les plans ----------

// Poser le verrou, ou le mettre à jour : { ok: true, columns (les colonnes d'aide à poser avant : AddColumn, ModifyColumn), actions (la liasse des règles ;
// elle retire d'abord les règles de GFS d'avant quand elles diffèrent), resources (celles que l'aperçu montre), firstRule, replaces (des règles de GFS sont
// déjà là), closes (la structure se ferme avec : `structure: true` et pas déjà fermée) } ou { ok: false, reason } : 'already' (tout est posé), 'foreign' (une
// règle d'un autre auteur est sur cette table : GFS n'y touche pas), 'no-table', 'no-email', 'level', 'no-column' (voir `lockSpec`), 'no-helper' (les colonnes
// d'aide ne sont pas encore là : l'appelant les pose, relit, puis refait le plan ; `columns` dit lesquelles).
// `say(clé)` : la note de chaque règle.
export function planLock(existing, spec, say, { structure = false } = {}) {
  if (!spec.ok) return { ok: false, reason: spec.reason };
  if (!existing.tables.some(row => row.tableId === spec.table)) return { ok: false, reason: 'no-table' };
  const here = onTable(existing, spec.table);
  const mine = here.filter(({ rule }) => isLockNote(rule.memo));
  if (mine.length < here.length) return { ok: false, reason: 'foreign' };
  const wanted = lockResources(spec, say);
  const columns = helperActions(existing, spec);
  const same = sameRules(mine, wanted);
  if (same && !columns.length) return { ok: false, reason: 'already' };
  const byId = new Map(existing.resources.map(resource => [resource.id, resource]));
  const firstRule = existing.rules.every(rule => isDefault(rule, byId) || isLockNote(rule.memo));
  // Une colonne d'aide qui manque : les règles qui la nomment se posent après elle (Grist refuse une règle sur une colonne absente).
  if (columns.some(([kind]) => kind === 'AddColumn')) return { ok: false, reason: 'no-helper', columns, resources: wanted, firstRule };
  const base = { ok: true, columns, resources: wanted, replaces: mine.length > 0, firstRule };
  if (same) return { ...base, actions: [] };
  const removed = removeActions(existing, mine);
  const gone = new Set(mine.map(({ rule }) => rule.id));
  const left = { ...existing, rules: existing.rules.filter(rule => !gone.has(rule.id)) };
  const plan = { ...base, actions: [...removed, ...writeActions(left, spec.table, wanted)] };
  return structure ? withStructureClosed(existing, plan) : plan;
}

// Retirer le verrou : les règles de GFS de cette table, et les colonnes d'aide que GFS a posées. { ok: true, actions } ou { ok: false, reason: 'none' } (rien à
// retirer) ou 'foreign' (une règle d'un autre auteur : GFS ne la touche pas, il retire seulement les siennes quand il y en a).
// `keep` (03/12) : la protection que des groupes de l'organigramme demandent (`lockSpec` avec `groups` et `partial`, et `say`) : « qui modifie les fiches » se
// retire, la protection des colonnes de niveau et leur colonne d'aide `GFS_Node` restent. Même réponse que `planLock` quand une colonne d'aide manque
// (`no-helper`, `columns` : l'appelant les pose et refait le plan).
export function planUnlock(existing, tableId, { keep = null, say = null } = {}) {
  const mine = onTable(existing, tableId).filter(({ rule }) => isLockNote(rule.memo));
  if (!mine.length) return { ok: false, reason: 'none' };
  const table = existing.tables.find(row => row.tableId === tableId);
  const here = table ? existing.columns.filter(column => column.parentId === table.id) : [];
  const has = id => here.some(column => column.colId === id);
  if (keep && keep.ok) {
    const plan = planLock(existing, keep, say);
    if (!plan.ok) return plan.reason === 'already' ? { ok: false, reason: 'none' } : plan;
    const editors = has(EDITORS_COLUMN) ? [['RemoveColumn', tableId, EDITORS_COLUMN]] : [];
    return { ok: true, actions: [...plan.actions, ...editors], rules: mine.length, columns: editors.length, kept: true };
  }
  const columns = [EDITORS_COLUMN, NODE_COLUMN].filter(has).map(id => ['RemoveColumn', tableId, id]);
  return { ok: true, actions: [...removeActions(existing, mine), ...columns], rules: mine.length, columns: columns.length };
}

// L'état du verrou d'un annuaire pour la fenêtre : 'none' (aucune règle de GFS), 'current' (posées, et ce que le réglage veut), 'stale' (posées, mais le
// réglage a changé depuis), 'foreign' (une règle d'un autre auteur sur la table), ou '' quand le verrou ne se sait pas lire (la raison est celle du plan).
export function lockState(existing, spec, say) {
  if (!spec.ok) return spec.reason;
  const here = onTable(existing, spec.table);
  const mine = here.filter(({ rule }) => isLockNote(rule.memo));
  if (mine.length < here.length) return 'foreign';
  if (!mine.length) return 'none';
  const plan = planLock(existing, spec, say);
  return !plan.ok && plan.reason === 'already' ? 'current' : 'stale';
}

// Ce que le verrou lit du réglage enregistré (la table, l'adresse, les niveaux, qui modifie, la présence) : le verrou suit le réglage enregistré, jamais celui
// d'une fenêtre ouverte. Deux réglages qui donnent le même texte donnent les mêmes règles.
export function lockKey(config, table) {
  const edit = config.edit || {};
  return JSON.stringify([table, config.email, config.hierarchy, effectiveConfig(config).levels.map(level => level.path), edit.self === true, edit.level || '',
    edit.role || '', editGroup(config),
    config.presence && config.presence.on ? config.presence.col : '']);
}

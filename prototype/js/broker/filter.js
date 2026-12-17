// Le filtre du courtier : ce qu'une app peut lire et écrire, d'après la politique tirée de son manifeste (contrats 3.2 à 3.4).
// Du code sans effet de bord : il rend « permis » ou la raison du refus ; c'est le courtier qui répond à l'app et qui appelle Grist.

import { knownProviders } from './player-sites.js';
import { sharingRefusal } from './sharing-rules.js';

export const ERR = Object.freeze({
  REFUSE: 'GFS_REFUSE',
  ACCES: 'GFS_ACCES',
  LECTURE_SEULE: 'GFS_LECTURE_SEULE',
  CLE: 'GFS_CLE_NON_DECLAREE',
  INCONNU: 'GFS_INCONNU',
  INACTIF: 'GFS_INACTIF',
  ANNULE: 'GFS_ANNULE',
  QUOTA: 'GFS_QUOTA',
  INTROUVABLE: 'GFS_INTROUVABLE',
  ECHEC: 'GFS_ECHEC',
});

export class Refus extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export const ROW_VERBS = new Set(['AddRecord', 'BulkAddRecord', 'UpdateRecord', 'BulkUpdateRecord', 'RemoveRecord',
  'BulkRemoveRecord', 'AddOrUpdateRecord', 'BulkAddOrUpdateRecord']);
const REMOVE_VERBS = new Set(['RemoveRecord', 'BulkRemoveRecord']);
const COLUMN_VERBS = new Set(['AddColumn', 'AddVisibleColumn', 'AddHiddenColumn', 'RemoveColumn', 'SetDisplayFormula']);
const TABLE_VERBS = new Set(['AddTable', 'RemoveTable', 'RenameTable']);
// Renommer une colonne et changer son libellé (le seul changement de `ModifyColumn` permis) : ils demandent la capacité `renommage`, comme `RenameTable`.
const RENAME_COLUMN_VERBS = new Set(['RenameColumn', 'ModifyColumn']);
const STRUCTURE_VERBS = new Set(['CreateViewSection']);

// Tables internes qu'aucune app ne lit (3.2, point 4) ni n'écrit (3.3, point 6), quoi que le manifeste déclare.
const NEVER_READ = new Set(['_grist_shares', '_grist_triggers']);
const NEVER_WRITE = new Set(['_grist_aclrules', '_grist_aclresources', '_grist_aclprincipals', '_grist_aclmemberships',
  '_grist_shares', '_grist_triggers', '_grist_docinfo']);
// `shareRef` rattache une page à un partage déjà là : l'écrire ouvrirait les formulaires de cette page à un autre lien (3.3, point 6) ; seule la capacité
// `partage` le permet, dans la forme étroite de js/broker/sharing-rules.js.
const NEVER_WRITE_COLUMNS = { _grist_views_section: new Set(['options']), _grist_pages: new Set(['shareRef']) };
// Les tables internes dont une écriture peut changer ce que le lien d'un formulaire ouvre : le courtier en juge le lot (js/broker/publication.js, 3.3 point 9),
// ce qui exclut les verbes « ajouter ou mettre à jour » (le lot se joue sur des lignes qu'on ne peut pas nommer d'avance).
export const PUBLISHING_TABLES = new Set(['_grist_tables_column', '_grist_views_section', '_grist_views_section_field']);
const UPSERT_VERBS = new Set(['AddOrUpdateRecord', 'BulkAddOrUpdateRecord']);

const LEVELS = ['none', 'read table', 'full'];
export const levelOf = access => Math.max(0, LEVELS.indexOf(access));
export const lowestAccess = (a, b) => LEVELS[Math.min(levelOf(a), levelOf(b))];

// Grist nettoie le nom qu'on lui donne : accents enlevés, tout caractère autre qu'une lettre, un chiffre ou « _ » remplacé par « _ », « _ » de tête
// retirés ; il ne distingue pas les capitales. On juge un nom de la même façon, avant l'appel (le contrôle de l'identifiant réel vient après).
export const norm = name => String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+/, '').toLowerCase();
const isInternal = tableId => /^_grist_/i.test(String(tableId));

export function makePolicy(manifest, catalogue = []) {
  const perm = manifest.permissions || {};
  return {
    id: manifest.id,
    prefix: manifest.tables.prefixe,
    otherPrefixes: catalogue.filter(m => m.id !== manifest.id).map(m => m.tables.prefixe),
    acces: perm.acces || 'none',
    lit: perm.lit || [],
    ecrit: perm.ecrit || [],
    interne: indexInternal(perm.gristInterne || []),
    jeton: perm.jeton || null,
    formules: Boolean(perm.formules),
    structure: Boolean(perm.structure),
    // l'app renomme sur place ses propres tables et colonnes, en un lot (contrats 3.3, point 10 ; guide des apps 1.1, point 15)
    renommage: Boolean(perm.renommage),
    // l'app pose le partage de la page de son formulaire : une ligne de `_grist_Shares` et `shareRef` (contrats 3.3 point 6 : l'exception ; 3.4, point 8)
    partage: Boolean(perm.partage),
    identite: Boolean(perm.identite), // l'app reçoit l'adresse e-mail de la personne dans son contexte (contrats 3.4, point 6 ; 5.2, point 9)
    // l'app pose une colonne Référence vers l'annuaire : la colonne d'aide `$colonne.colonne` passe sans `formules` (contrats 3.4, point 9 ; 5.4, point 17)
    personneReference: Boolean(manifest.actions && manifest.actions.personnes && manifest.actions.personnes.reference === true),
    // l'app pose une colonne Référence vers les lieux : la même colonne d'aide (contrats 3.4, point 9 ; 5.4, point 21)
    lieuReference: Boolean(manifest.actions && manifest.actions.lieux && manifest.actions.lieux.reference === true),
    lienPublic: perm.lienPublic && Array.isArray(perm.lienPublic.lit) ? perm.lienPublic.lit : [],
    // les sites de vidéos dont l'app demande à GFS de poser le lecteur (contrats 3.4, point 7 ; 5.2, point 11)
    lecteurs: knownProviders(perm.lecteurs && perm.lecteurs.fournisseurs),
    reglages: new Set(manifest.reglages || []),
  };
}

function indexInternal(entries) {
  const index = new Map();
  for (const entry of entries) {
    for (const table of entry.tables || []) {
      index.set(norm(table), {
        lit: entry.lit === true,
        ecrit: Array.isArray(entry.ecrit) ? new Set(entry.ecrit) : null,
        retire: entry.retire === true,
      });
    }
  }
  return index;
}

// 'interne', 'gfs', 'propre' (préfixe de l'app), 'autre-app' (préfixe d'une autre app du catalogue) ou 'personne'.
export function classify(policy, tableId) {
  if (isInternal(tableId)) return 'interne';
  const n = norm(tableId);
  if (n.startsWith('gfs_')) return 'gfs';
  if (n.startsWith(norm(policy.prefix))) return 'propre';
  if (policy.otherPrefixes.some(prefix => n.startsWith(norm(prefix)))) return 'autre-app';
  return 'personne';
}

// Un motif est un nom, un préfixe suivi de « * » ou « * » seul ; « * » ne désigne que les tables de la personne (3.2, point 2).
export function covers(patterns, tableId, cls) {
  const n = norm(tableId);
  return patterns.some(pattern => {
    if (pattern === '*') return cls === 'personne';
    if (pattern.endsWith('*')) return n.startsWith(norm(pattern.slice(0, -1)));
    return norm(pattern) === n;
  });
}

// Une table de l'app que son manifeste déclare lisible par un lien public (`permissions.lienPublic.lit`, contrats 3.3 point 9 et 11.9 point 4c) : la seule que
// GFS propose encore à la personne, pour un lien public, parmi les tables de l'app qui publie.
export const publiclyReadable = (policy, tableId) => classify(policy, tableId) === 'propre' && covers(policy.lienPublic, tableId, 'propre');

export function readRefusal(policy, tableId) {
  const cls = classify(policy, tableId);
  if (cls === 'interne') return internalReadRefusal(policy, tableId);
  if (cls === 'gfs') return `La table ${tableId} est réservée à GFS.`;
  if (cls === 'propre') return null;
  return covers(policy.lit, tableId, cls) ? null : `Lecture de ${tableId} non déclarée dans le manifeste (permissions.lit).`;
}

function internalReadRefusal(policy, tableId) {
  const key = norm(tableId);
  if (NEVER_READ.has('_' + key)) return `${tableId} ne se lit jamais.`;
  const entry = policy.interne.get(key);
  return entry && entry.lit ? null : `Lecture de ${tableId} non déclarée (permissions.gristInterne).`;
}

export function writeRefusal(policy, tableId) {
  const cls = classify(policy, tableId);
  if (cls === 'interne') return `${tableId} ne s'écrit que par ses colonnes déclarées (permissions.gristInterne).`;
  if (cls === 'gfs') return `La table ${tableId} est réservée à GFS.`;
  if (cls === 'autre-app') return `La table ${tableId} appartient à une autre app.`;
  if (cls === 'propre') return null;
  return covers(policy.ecrit, tableId, cls) ? null : `Écriture de ${tableId} non déclarée dans le manifeste (permissions.ecrit).`;
}

// Les tables que l'app peut lire, triées (3.2, point 5) : celles de la personne, les siennes, celles qu'un motif nomme.
export function visibleTables(policy, tableIds) {
  return tableIds.filter(id => id && !isInternal(id) && readRefusal(policy, id) === null).sort((a, b) => a.localeCompare(b));
}

const hasFormula = info => Boolean(info) && typeof info.formula === 'string' && info.formula.trim() !== '';

// Les clés des objets de valeurs d'un verbe de lignes (3.3, point 5).
function valueKeys(verb, args) {
  switch (verb) {
    case 'AddRecord': case 'BulkAddRecord': case 'UpdateRecord': case 'BulkUpdateRecord': return Object.keys(args[2] || {});
    case 'AddOrUpdateRecord': case 'BulkAddOrUpdateRecord': return [...Object.keys(args[1] || {}), ...Object.keys(args[2] || {})];
    default: return [];
  }
}

function internalWriteRefusal(policy, verb, tableId, args) {
  const key = norm(tableId);
  const sharing = policy.partage ? sharingRefusal(verb, '_' + key, args) : undefined;
  if (sharing !== undefined) return sharing;
  if (NEVER_WRITE.has('_' + key)) return `${tableId} n'est jamais écrite par une app.`;
  const entry = policy.interne.get(key);
  if (!entry || !entry.ecrit) return `Écriture de ${tableId} non déclarée (permissions.gristInterne).`;
  if (UPSERT_VERBS.has(verb) &&
    PUBLISHING_TABLES.has('_' + key)) return `${verb} ne vise pas ${tableId} : ce que ce lot ouvrirait au public ne se juge pas (AddRecord ou UpdateRecord).`;
  if (REMOVE_VERBS.has(verb)) return entry.retire ? null : `Retirer des lignes de ${tableId} n'est pas déclaré (retire).`;
  const blocked = NEVER_WRITE_COLUMNS['_' + key];
  for (const column of valueKeys(verb, args)) {
    if (blocked && blocked.has(column)) return `La colonne ${column} de ${tableId} n'est jamais écrite par une app.`;
    if (!entry.ecrit.has(column)) return `La colonne ${column} de ${tableId} n'est pas déclarée.`;
  }
  return null;
}

function rowsRefusal(policy, verb, args) {
  const tableId = args[0];
  return isInternal(tableId) ? internalWriteRefusal(policy, verb, tableId, args) : writeRefusal(policy, tableId);
}

// La colonne d'aide d'une Référence vers l'annuaire (contrats 3.4, point 9) : sans `formules`, l'app qui déclare `actions.personnes.reference` pose seulement
// `$colonne.colonne` sur une colonne Référence de la table visée, qui vise une table qu'elle lit déjà. `ctx.columnRefs` : numéro de colonne -> { id, table,
// type }.
const DISPLAY_FORMULA = /^\$([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)$/;
const REFERENCE_TYPE = /^Ref(?:List)?:(.+)$/;
function displayFormulaRefusal(policy, args, ctx) {
  const need = 'Une formule demande la capacité « formules ».';
  if (policy.formules) return null;
  if (!policy.personneReference && !policy.lieuReference) return need;
  const [tableId, , colRef, formula] = args;
  const shape = typeof formula === 'string' ? DISPLAY_FORMULA.exec(formula) : null;
  if (!shape) return `${need} Avec actions.personnes.reference ou actions.lieux.reference, seule la forme $colonne.colonne passe.`;
  const column = (ctx.columnRefs || new Map()).get(colRef);
  if (!column || norm(column.table) !== norm(tableId) ||
    column.id !== shape[1]) return 'La colonne d\'aide doit viser une colonne de la table nommée (numéro de colonne introuvable ou autre).';
  const target = REFERENCE_TYPE.exec(String(column.type));
  if (!target) return `La colonne ${column.id} n'est pas une Référence : la colonne d'aide n'y a pas lieu.`;
  return readRefusal(policy, target[1]) ? `La Référence ${column.id} vise ${target[1]}, que l'app ne lit pas.` : null;
}

function columnsRefusal(policy, verb, args, ctx) {
  const tableId = args[0];
  if (isInternal(tableId)) return `${verb} ne vise jamais une table interne.`;
  const refusal = writeRefusal(policy, tableId);
  if (refusal) return refusal;
  if (verb === 'SetDisplayFormula') return displayFormulaRefusal(policy, args, ctx);
  const info = args[2];
  return !policy.formules && hasFormula(info) ? 'Une colonne à formule demande la capacité « formules ».' : null;
}

// Renommer (3.3, point 10) : la capacité `renommage`, et seulement les tables de l'app (son préfixe), avant comme après ; jamais une table de la personne, même
// si un motif de `ecrit` la couvre. Pour une colonne : `RenameColumn` (table, ancien, nouveau) ou `ModifyColumn` qui ne change que `label`.
function renamingRefusal(policy, verb, args) {
  if (!policy.renommage) return `${verb} demande la capacité « renommage ».`;
  const names = verb === 'RenameTable' ? [args[0], args[1]] : [args[0]];
  if (names.some(name => classify(policy, name) !== 'propre')) return `${verb} ne vise que les tables de l'app (son préfixe).`;
  if (verb === 'RenameTable') return null;
  if (!namesTable(args[1]) || (verb === 'RenameColumn' && !namesTable(args[2]))) return `${verb} : le nom de la colonne manque.`;
  if (verb === 'RenameColumn') return null;
  const keys = args[2] && typeof args[2] === 'object' ? Object.keys(args[2]) : [];
  return keys.length && keys.every(key => key === 'label') ? null : 'ModifyColumn ne change que le libellé de la colonne (« label »).';
}

function tablesRefusal(policy, verb, args) {
  const names = verb === 'RenameTable' ? [args[0], args[1]] : [args[0]];
  for (const name of names) {
    if (/^_+grist_/i.test(String(name))) return `${verb} ne vise jamais une table interne.`;
    const refusal = writeRefusal(policy, name);
    if (refusal) return refusal;
  }
  if (verb === 'RenameTable') return renamingRefusal(policy, verb, args);
  if (verb === 'AddTable' && !policy.formules && (args[1] || []).some(hasFormula)) {
    return 'Une colonne à formule demande la capacité « formules ».';
  }
  return null;
}

function structureRefusal(policy, args, ctx) {
  if (!policy.structure) return 'Créer une section demande la capacité « structure ».';
  const [tableRef, , , groupBy, newName] = args;
  if (Array.isArray(groupBy) ? groupBy.length : groupBy) return 'Une section de synthèse est refusée en v0.';
  const tableId = tableRef === 0 ? newName : (ctx.tableRefs || new Map()).get(tableRef);
  if (!tableId) return 'La table de la section est introuvable.';
  return isInternal(tableId) ? 'Une section ne vise jamais une table interne.' : writeRefusal(policy, tableId);
}

const namesTable = value => typeof value === 'string' && value !== '';

function actionRefusal(policy, action, ctx) {
  if (!Array.isArray(action) || typeof action[0] !== 'string') return 'Action mal formée.';
  const [verb, ...args] = action;
  if (STRUCTURE_VERBS.has(verb)) return structureRefusal(policy, args, ctx);
  const known = ROW_VERBS.has(verb) || COLUMN_VERBS.has(verb) || TABLE_VERBS.has(verb) || RENAME_COLUMN_VERBS.has(verb);
  if (!known) return `Le verbe ${verb} n'est pas dans la liste fermée de GFS.`;
  if (!namesTable(args[0]) || (verb === 'RenameTable' && !namesTable(args[1]))) return `${verb} : le nom de la table manque.`;
  if (ROW_VERBS.has(verb)) return rowsRefusal(policy, verb, args);
  if (RENAME_COLUMN_VERBS.has(verb)) return isInternal(args[0]) ? `${verb} ne vise jamais une table interne.` : renamingRefusal(policy, verb, args);
  return COLUMN_VERBS.has(verb) ? columnsRefusal(policy, verb, args, ctx) : tablesRefusal(policy, verb, args);
}

// Un lot est permis en entier ou refusé en entier, avec le rang de l'action fautive (3.3, point 1).
export function checkBatch(policy, actions, ctx = {}) {
  if (!Array.isArray(actions)) return { ok: false, rank: 0, reason: 'Un lot d\'actions est une liste.' };
  for (let rank = 0; rank < actions.length; rank++) {
    const reason = actionRefusal(policy, actions[rank], ctx);
    if (reason) return { ok: false, rank, reason };
  }
  return { ok: true };
}

// Un lot qui crée ou renomme une table : `AddTable`, `RenameTable`, et `CreateViewSection` avec la table 0 (Grist crée alors la table). Son nom réel est
// contrôlé après coup.
export const batchTouchesTables = actions => actions.some(a => Array.isArray(a) &&
  ((TABLE_VERBS.has(a[0]) && a[0] !== 'RemoveTable') || (STRUCTURE_VERBS.has(a[0]) && a[1] === 0)));
export const batchCreatesSection = actions => actions.some(a => Array.isArray(a) && STRUCTURE_VERBS.has(a[0]));
export const batchSetsDisplay = actions => actions.some(a => Array.isArray(a) && a[0] === 'SetDisplayFormula');

// Du deuxième argument de applyUserActions, seuls desc et parseStrings passent (3.3, point 7).
export function cleanApplyOptions(options) {
  const out = {};
  if (options && typeof options === 'object') {
    if (typeof options.desc === 'string') out.desc = options.desc;
    if (typeof options.parseStrings === 'boolean') out.parseStrings = options.parseStrings;
  }
  return out;
}

// Le contrôle après coup d'un nom que Grist a normalisé (3.3, point 4) : un identifiant réel qui n'est pas permis à l'app.
export function realNameRefusal(policy, tableId) {
  const cls = classify(policy, tableId);
  if (cls === 'gfs' || cls === 'autre-app' || cls === 'interne') return `Grist a créé ${tableId}, qui n'est pas permis à cette app.`;
  return null;
}

// L'accès d'un jeton (3.4, point 1) : lecture seule sauf si l'app a déclaré le contraire.
export function tokenOptions(policy, options) {
  const readOnly = policy.jeton && policy.jeton.lectureSeule === false ? Boolean(options && options.readOnly) : true;
  return { readOnly, route: options && options.route };
}

// Un identifiant de fichier porté par deux lignes (défauts 4b et 8 de l'audit du 25/11 ; contrats 11.7, point 17) : un éditeur qui lit un fichier pouvait créer
// une ligne au même identifiant, qui prenait en apparence son rangement et ses partages, et que l'envoi de Sync+ faisait partir chez un autre document comme un
// fichier de l'envoyeur. Une règle de Grist ne lit pas les autres lignes ; une colonne à formule, si : `GFS_Dup` dit qu'une autre ligne porte le même
// identifiant, et une règle de refus de la création la lit sur la ligne qu'on ajoute (`newRec`, mesuré dans un vrai Grist : une colonne à formule se lit sur
// `newRec`, et un lot qui contient un doublon est refusé en entier). Mesuré aussi : la règle doit être la PREMIÈRE de la table (placée après les règles des
// administrateurs, elle ne refuse rien : Grist relit la ligne une fois ses colonnes calculées, et l'auteur de la ligne y est déjà administrateur), et une
// clause `and not newRec.GFS_Dup` ajoutée à la règle qui accorde la création ne refuse rien non plus. Seules les tables dont les fichiers portent leur
// identifiant dans une colonne (`target.id` : les PDF de GFS, un jeton d'app) peuvent avoir un doublon ; un numéro de ligne est unique par construction. Un
// propriétaire n'est jamais bridé. Du code sans effet de bord.

import { rule, isSharingNote, onTable, onColumns } from './rules-notes.js';

export const DUP = 'GFS_Dup';

// La cible a-t-elle une colonne d'identifiant (donc un doublon possible) ?
export const dupCapable = target => Boolean(target && target.id);

// La colonne de contrôle : vraie quand une autre ligne de la table porte le même identifiant (un identifiant vide n'est jamais un doublon).
export const dupColumn = target => Object.freeze({ id: DUP, type: 'Bool', isFormula: true,
  formula: `bool($${target.id}) and len(${target.table}.lookupRecords(${target.id}=$${target.id})) > 1` });

// La règle de refus, première de la table : un non-propriétaire n'ajoute pas une ligne dont l'identifiant est déjà pris.
export const dupRule = () => rule(`user.Access not in [OWNER] and newRec.${DUP}`, '-C', 'un fichier ne prend pas le numéro d’un autre');
const isDupRule = item => isSharingNote(item.memo) && String(item.aclFormula || '').includes(`newRec.${DUP}`) &&
  /^-[A-Z]*C/.test(String(item.permissionsText || ''));

// Une table d'app tient ses jetons (l'app peut les réécrire) : un non-propriétaire n'écrit pas un identifiant qui en fait un doublon. (Celui des PDF de GFS ne
// change jamais : `frozenIdRules`, js/sharing/hardening.js.)
export const dupIdRules = () => [rule(`user.Access not in [OWNER] and newRec.${DUP}`, '-U', 'un identifiant déjà porté par un autre fichier ne s’écrit pas')];

// La règle de refus à ajouter à une table déjà partagée : un groupe de règles qui s'ajoute à sa ressource « table entière », devant toutes les règles qu'elle
// porte (`before` : le numéro de la première, comme pour la fermeture de la structure), ou null (déjà là, ou aucune ressource).
function dupRuleGroup(existing, table) {
  const resource = existing.resources.find(each => each.tableId === table && String(each.colIds) === '*');
  if (!resource) return null;
  const rules = existing.rules.filter(item => item.resource === resource.id);
  if (rules.some(isDupRule)) return null;
  return { tableId: table, colIds: '*', rules: [dupRule()], into: resource.id, before: rules.length ?
    Math.min(...rules.map(item => Number(item.rulePos) || 0)) : 2 };
}

// Ce que le document n'a pas encore pour les doublons : { kinds, actions, groups }. `kinds` : 'duplicates' (ce que la question dit) ; `actions` : la colonne de
// contrôle d'une table déjà partagée ; `groups` : sa règle de refus (ajoutée à sa ressource) et la règle d'identifiant des tables d'app. Une table que le plan
// du partage crée, ou dont il pose ou repose les règles (`reposed`), les reçoit avec ses colonnes et ses règles : rien d'autre à écrire, la question le dit
// quand même.
// `isFiles(target)` : la table des PDF de GFS.
export function duplicatesStep(existing, view, { targets = [], isFiles = () => false, reposed = new Set() } = {}) {
  const out = { kinds: [], actions: [], groups: [] };
  for (const target of targets.filter(dupCapable)) {
    const mine = onTable(existing, target.table).filter(item => isSharingNote(item.memo));
    const laid = !view.hasTable(target.table) || !mine.length || reposed.has(target.table);
    const idGroup = !isFiles(target) && (laid || !onColumns(existing, target.table, target.id).some(item => isSharingNote(item.memo)));
    const missing = !laid && !view.columnsOf(target.table).has(DUP);
    const add = laid ? null : dupRuleGroup(existing, target.table);
    if (idGroup) out.groups.push({ tableId: target.table, colIds: target.id, rules: dupIdRules() });
    if (missing) out.actions.push(['AddColumn', target.table, DUP, { ...dupColumn(target), id: undefined }]);
    if (add) out.groups.push(add);
    if (laid || idGroup || missing || add) out.kinds.push('duplicates');
  }
  return out;
}

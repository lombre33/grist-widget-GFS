// Les protections que l'audit du 25/11 a trouvées manquantes autour des fichiers (contrats 11.7, points 14 et 16) : ce que « Activer le partage » pose en plus
// des règles des tables de fichiers, et ce que « Mettre à jour le partage » rattrape dans un document déjà partagé. Cinq protections, des règles (une colonne
// d'aide de plus sur les tables reçues d'un autre document seulement ; rien ne change à l'écran de ceux qui n'ont rien à cacher) :
//   - la corbeille des fichiers d'app (`GFS_Trash`) : chacun lit, restaure et vide la sienne, les propriétaires toutes, personne n'y met un fichier au nom d'un
//     autre (sans règle, tout membre lisait l'instantané complet d'un modèle privé supprimé : défaut 1) ;
//   - l'identifiant d'un fichier de GFS ne change pas, sauf pour un propriétaire (un éditeur qui peut écrire le fichier le déplaçait dans un espace ou le
//   faisait
//     disparaître pour les autres : défaut 4) ;
//   - une ligne de partage qui n'est pas valable est refusée dès sa création (sinon elle se réveillait quand un propriétaire nommait son auteur
//   administrateur :
//     défaut 5) ;
//   - les fichiers reçus d'un autre document (`GFS_Received*`) : les propriétaires seuls les lisent tant qu'ils ne sont pas acceptés et les modifient
//   toujours ;
//   accepté, un fichier se lit de tout le document, sauf de qui n'a aucun accès (défaut 7) ;
//   - les listes d'adresses des colonnes d'aide (les lecteurs, les refusés, le dossier privé de l'auteur dans « Moi ») ne sont lues que des propriétaires ; qui
//   peut
//   modifier ou administrer un fichier reste lisible, l'explorateur en a besoin pour griser les gestes (défaut 3, choix du porteur du 04/12).
// Du code sans effet de bord : `view` (`hasTable`, `columnsOf`) est celui du plan du partage ; rien ne lit Grist ici.

import { BIN_TABLE, BIN_COLUMNS } from '../files/trash-table.js';
import { filesNamesOfColumns } from '../files/gfs-files.js';
import { rule, isSharingNote, onTable, onColumns } from './rules-notes.js';
import { inSet } from './helper-names.js';
import { isReceivedTable, markColumns } from './received-table.js';
import { duplicatesStep } from './duplicates.js';
import { appFolderStep } from './app-folder.js';
import { adminsStep } from './admins-step.js';

// La corbeille : les propriétaires font tout ; chacun lit et retire les entrées qu'il a mises (`DeletedBy`) ; un éditeur n'y met une entrée qu'à son nom ; le
// reste est refusé. Mesuré dans un vrai Grist (7 cas sur 7, audit du 25/11), puis dans GFS.
export const trashRules = () => [
  rule('user.Access in [OWNER]', '+CRUD', 'les propriétaires tiennent la corbeille'),
  rule('user.Email and rec.DeletedBy and rec.DeletedBy.lower() == user.Email.lower()', '+RD', 'chacun lit et vide sa corbeille'),
  rule('user.Access in [EDITOR] and user.Email and newRec.DeletedBy and newRec.DeletedBy.lower() == user.Email.lower()', '+C',
    'chacun met à la corbeille à son nom'),
  rule('', '-CRUD', 'la corbeille d’une autre personne n’est pas à vous'),
];

// L'identifiant d'un fichier de GFS : jamais modifié par qui n'est pas propriétaire (la création reste permise : le fichier neuf a son identifiant).
export const frozenIdRules = () => [rule('user.Access not in [OWNER]', '-U', 'l’identifiant d’un fichier ne change pas')];

// La cible d'une ligne de partage que des propriétaires ont écrite (`AuthorOwner`) ne change que par un propriétaire (23/12, mesuré, fait 354) :
// l'administrateur d'une cible peut changer la personne et le droit de ses lignes (c'est son rôle), mais déplacer une ligne sur `*` la faisait valoir pour le
// document entier, et la ligne restait valable parce que son auteur est un propriétaire ; avec la personne et le droit dans la même action, il se donnait
// l'administration du document. La ligne d'un auteur qui n'est pas propriétaire garde sa liberté : déplacée hors de ce que son auteur administre, elle ne vaut
// plus (`Valid`), et GFS change lui-même la cible de ses lignes (`js/sharing/folder-identity.js` : un dossier de « Moi » passe à son numéro de ligne).
export const frozenTargetRules = () => [
  rule('user.Access not in [OWNER] and rec.AuthorOwner', '-U', 'la cible d’un partage posé par un propriétaire ne change que par un propriétaire')];

// Les listes d'adresses des colonnes d'aide d'une table de fichiers : qui lit (`GFS_Readers`), qui est refusé (`GFS_Denied`), le dossier de l'auteur dans
// « Moi » (`GFS_Folder`, `GFS_Ids`), le calcul qui les contient toutes (`GFS_Calc`) et les catégories qui lisent (`GFS_Cats`). Un lecteur lisait les adresses
// des autres lecteurs et des personnes refusées. Restent lisibles : qui écrit et qui administre (`GFS_Writers`, `GFS_Admins`, `GFS_CatsWrite`, `GFS_Author`,
// que l'explorateur lit pour griser les gestes d'avance) et « qui t'a partagé quoi » (`GFS_Direct`, `GFS_Seen`).
export const HIDDEN_LISTS = Object.freeze(['GFS_Readers', 'GFS_Denied', 'GFS_Folder', 'GFS_Ids', 'GFS_Calc', 'GFS_Cats']);
export const hiddenListsRules = () =>
  [rule('user.Access not in [OWNER]', '-R', 'les adresses des autres lecteurs et des refusés ne sont lues que des propriétaires')];
// Les colonnes de la règle, sous les noms que la table porte (js/sharing/helper-names.js : une table que Sync+ tient garde ses noms d'avant).
export const hiddenListsColumns = set => HIDDEN_LISTS.map(name => inSet(name, set)).join(',');

// Qui n'a aucun accès sur tout le document (une ligne de partage « * » en « aucun », nommant une adresse ou un groupe) : la colonne d'aide `GFS_Denied` d'une
// table reçue le calcule (les catégories ne sont pas des personnes). Du texte de formule, lu et rendu par Grist.
export const RECEIVED_DENIED = 'GFS_Denied';
export const deniedFormula = (shares = 'GFS_Shares', groups = 'GFS_Groups') => [
  'out = set()', `for p in ${shares}.lookupRecords(Target="*"):`, '  if not (p.Valid and p.Active) or p.Right != "aucun":', '    continue',
  '  if p.PersonL.startswith("#"):', `    g = ${groups}.lookupOne(NameL=p.PersonL[1:])`, '    if g:',
    '      out.update(str(m).strip().lower() for m in (g.Members or ()))',
  '  elif p.PersonL and not p.PersonL.startswith("@"):', '    out.add(p.PersonL)',
  'return sorted(out)'].join('\n');

// Les fichiers reçus d'un autre document : les propriétaires font tout (le moteur de réception écrit sous leur nom) ; un fichier accepté se lit de tout le
// document, sauf de qui n'a aucun accès ; le reste est refusé (une arrivée à accepter n'est lue que des propriétaires, personne d'autre ne modifie une ligne
// reçue). `accepted` : la colonne de marque « accepté » de la table (celle de l'envoyeur : `Accepted` ou `Accepte`).
export const receivedRules = accepted => [
  rule('user.Access in [OWNER]', '+CRUD', 'les propriétaires tiennent les fichiers reçus d’un autre document'),
  rule(`user.Email and rec.${accepted} and user.Email.lower() not in rec.${RECEIVED_DENIED}`, '+R',
    'un fichier reçu et accepté se lit, sauf de qui n’a aucun accès'),
  rule('', '-CRUD', 'un fichier reçu ne se lit pas avant d’être accepté et ne se modifie pas'),
];

// La règle de création des lignes de partage, d'après celle qui est écrite : la même, qui exige en plus que la ligne soit valable (`Valid`, ou `Valide` dans un
// document d'avant le passage à l'anglais). Rend le texte complété, ou null quand ce n'est pas la règle qu'on cherche ou qu'elle l'est déjà.
const CREATE_RULE = /newRec\.(?:AuthorAccess|AuteurAcces) == user\.Access/;
export function validCreateFormula(formulaText, validColumn) {
  const text = String(formulaText || '');
  return CREATE_RULE.test(text) && !new RegExp(`newRec\\.${validColumn}\\b`).test(text) ? `${text} and newRec.${validColumn}` : null;
}

// Ce que le document n'a pas encore : { kinds, actions, groups, creates }. `kinds` : 'valid', 'identifier', 'trash', 'appfolder', 'admins', 'target' (ce que la
// question dit à la personne) ;
// `actions` : les écritures hors règles (la table de la corbeille, la règle de création complétée) ; `groups` : les groupes de règles à ajouter ; `creates` :
//   les tables créées. `names` : { shares, trash } les noms de table du document ; `targets` : les tables de fichiers à traiter (celles que le plan retient) ;
// `isFiles(target)` : la table des PDF de GFS (seule dont l'identifiant se fige : une app tient ses jetons). `shared` : la table des partages est déjà là.
// `folderOf(target)` : la formule d'arrivée de `GFS_Folder` d'une cible (un fichier que son app range elle-même, js/sharing/app-folder.js : 'appfolder').
// `reposed` : les tables dont le plan retire les règles pour les reposer (ses règles de colonne partent avec les autres : elles sont à reposer).
export function hardeningPlan(existing, view, { targets = [], isFiles = () => false, shares = 'GFS_Shares', shared = false, reposed = new Set(),
  folderOf = () => '', adminsOf = () => ({}), adminsBase = true } = {}) {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  const create = validCreateUpdate(existing, view, shares, shared);
  if (create) { out.kinds.push('valid'); out.actions.push(create); }
  for (const target of targets) {
    if (!target.id || !isFiles(target) || (!reposed.has(target.table) && onColumns(existing, target.table,
      target.id).some(item => isSharingNote(item.memo)))) continue;
    out.kinds.push('identifier');
    out.groups.push({ tableId: target.table, colIds: target.id, rules: frozenIdRules() });
  }
  for (const step of [trashStep(existing, view), receivedStep(existing, view, shares), listsStep(existing, targets, reposed),
    duplicatesStep(existing, view, { targets, isFiles, reposed }), appFolderStep(existing, targets, reposed, folderOf),
    adminsStep(existing, view, shares, adminsOf, adminsBase), targetStep(existing, view, shares, reposed)]) {
    out.kinds.push(...step.kinds);
    out.actions.push(...step.actions);
    out.groups.push(...step.groups);
    out.creates.push(...(step.creates || []));
  }
  out.kinds = [...new Set(out.kinds)];
  return out;
}

// La règle de la cible d'une ligne de partage, dans un document déjà partagé qui ne l'a pas : sa ressource (la colonne `Target`) et sa règle. Un document dont
// la table des partages garde d'anciens noms n'est pas touché (la règle lit `AuthorOwner`) ; une table dont le plan repose déjà les règles non plus.
function targetStep(existing, view, shares, reposed) {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  if (!view.hasTable(shares) || reposed.has(shares) || !['Target', 'AuthorOwner'].every(colId => view.columnsOf(shares).has(colId))) return out;
  if (onColumns(existing, shares, 'Target').some(item => isSharingNote(item.memo))) return out;
  out.kinds.push('target');
  out.groups.push({ tableId: shares, colIds: 'Target', rules: frozenTargetRules() });
  return out;
}

// Les listes d'adresses cachées aux non-propriétaires, une règle de colonnes par table de fichiers (celles de GFS et des apps que le plan retient).
function listsStep(existing, targets, reposed) {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  for (const target of targets) {
    const colIds = hiddenListsColumns(target.set);
    if (!target.table || (!reposed.has(target.table) && onColumns(existing, target.table, colIds).some(item => isSharingNote(item.memo)))) continue;
    out.kinds.push('lists');
    out.groups.push({ tableId: target.table, colIds, rules: hiddenListsRules() });
  }
  return out;
}

// Les tables reçues d'un autre document que le document ne protège pas encore : leurs deux marques (si l'une manque), la colonne des refus et les règles.
// Une table qui porte déjà une règle (de GFS ou d'un autre auteur) est laissée. Un document dont la table des partages est d'avant l'anglais n'est pas touché :
// la formule des refus lit `PersonL`, `Valid` et `Active`, que la mise à jour des noms pose d'abord.
export function receivedStep(existing, view, shares = 'GFS_Shares') {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  const english = !view.hasTable(shares) || ['PersonL', 'Valid', 'Active'].every(column => view.columnsOf(shares).has(column));
  if (!english) return out;
  for (const table of existing.tables.map(row => String(row.tableId)).filter(isReceivedTable)) {
    if (onTable(existing, table).length) continue;
    const have = [...view.columnsOf(table)];
    const lower = new Set(have.map(id => id.toLowerCase()));
    const names = filesNamesOfColumns(have);
    out.kinds.push('received');
    for (const mark of markColumns(names)) if (!lower.has(mark.id.toLowerCase())) out.actions.push(
      ['AddColumn', table, mark.id, { type: mark.type, isFormula: false }]);
    if (!lower.has(RECEIVED_DENIED.toLowerCase())) {
      out.actions.push(['AddColumn', table, RECEIVED_DENIED, { type: 'Any', isFormula: true, formula: deniedFormula(shares) }]);
    }
    out.groups.push({ tableId: table, colIds: '*', rules: receivedRules(have.find(id => id.toLowerCase() === names.accepted.toLowerCase()) ||
      names.accepted) });
  }
  return out;
}

// La règle de création des partages à compléter : l'action `UpdateRecord` de sa ligne, ou null (rien de posé, ou déjà complète).
function validCreateUpdate(existing, view, shares, shared) {
  if (!shared) return null;
  const validColumn = ['Valid', 'Valide'].find(name => view.columnsOf(shares).has(name));
  if (!validColumn) return null;
  for (const item of onColumns(existing, shares, '*')) {
    if (!isSharingNote(item.memo) || !/\+C/.test(String(item.permissionsText || ''))) continue;
    const next = validCreateFormula(item.aclFormula, validColumn);
    if (next) return ['UpdateRecord', '_grist_ACLRules', item.id, { aclFormula: next }];
  }
  return null;
}

// La corbeille : sa table s'ajoute quand elle manque (la personne a accepté la table des fichiers d'app avec le partage ; une table d'un document d'avant
// l'anglais, `GFS_Corbeille`, n'en reçoit pas une seconde : ses noms passent d'abord), ses règles quand elles manquent ; une table qui porte les règles d'un
// autre auteur est laissée.
function trashStep(existing, view) {
  const none = { kinds: [], actions: [], groups: [], creates: [] };
  const rules = onTable(existing, BIN_TABLE);
  if (view.hasTable('GFS_Corbeille') && !view.hasTable(BIN_TABLE)) return none;
  if (rules.length) return none;
  const exists = view.hasTable(BIN_TABLE);
  return { kinds: ['trash'], creates: exists ? [] : [BIN_TABLE], groups: [{ tableId: BIN_TABLE, colIds: '*', rules: trashRules() }],
    actions: exists ? [] : [['AddTable', BIN_TABLE, BIN_COLUMNS.map(column => ({ ...column }))]] };
}

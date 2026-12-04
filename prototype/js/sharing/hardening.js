// Les protections que l'audit du 25/11 a trouvées manquantes autour des fichiers (contrats 11.7, point 14) : ce que « Activer le partage » pose en plus des
// règles des tables de fichiers, et ce que « Mettre à jour le partage » rattrape dans un document déjà partagé. Trois protections, des règles seules (aucune
// colonne d'aide de plus, rien ne change à l'écran de ceux qui n'ont rien à cacher) :
//   - la corbeille des fichiers d'app (`GFS_Trash`) : chacun lit, restaure et vide la sienne, les propriétaires toutes, personne n'y met un fichier au nom d'un
//     autre (sans règle, tout membre lisait l'instantané complet d'un modèle privé supprimé : défaut 1) ;
//   - l'identifiant d'un fichier de GFS ne change pas, sauf pour un propriétaire (un éditeur qui peut écrire le fichier le déplaçait dans un espace ou le
//   faisait
//     disparaître pour les autres : défaut 4) ;
//   - une ligne de partage qui n'est pas valable est refusée dès sa création (sinon elle se réveillait quand un propriétaire nommait son auteur
//   administrateur :
//     défaut 5).
// Du code sans effet de bord : `view` (`hasTable`, `columnsOf`) est celui du plan du partage ; rien ne lit Grist ici.

import { BIN_TABLE, BIN_COLUMNS } from '../files/trash-table.js';
import { rule, isSharingNote, onTable, onColumns } from './rules-notes.js';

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

// La règle de création des lignes de partage, d'après celle qui est écrite : la même, qui exige en plus que la ligne soit valable (`Valid`, ou `Valide` dans un
// document d'avant le passage à l'anglais). Rend le texte complété, ou null quand ce n'est pas la règle qu'on cherche ou qu'elle l'est déjà.
const CREATE_RULE = /newRec\.(?:AuthorAccess|AuteurAcces) == user\.Access/;
export function validCreateFormula(formulaText, validColumn) {
  const text = String(formulaText || '');
  return CREATE_RULE.test(text) && !new RegExp(`newRec\\.${validColumn}\\b`).test(text) ? `${text} and newRec.${validColumn}` : null;
}

// Ce que le document n'a pas encore : { kinds, actions, groups, creates }. `kinds` : 'valid', 'identifier', 'trash' (ce que la question dit à la personne) ;
// `actions` : les écritures hors règles (la table de la corbeille, la règle de création complétée) ; `groups` : les groupes de règles à ajouter ; `creates` :
//   les tables créées. `names` : { shares, trash } les noms de table du document ; `targets` : les tables de fichiers à traiter (celles que le plan retient) ;
// `isFiles(target)` : la table des PDF de GFS (seule dont l'identifiant se fige : une app tient ses jetons). `shared` : la table des partages est déjà là.
// `reposed` : les tables dont le plan retire les règles pour les reposer (ses règles de colonne partent avec les autres : elles sont à reposer).
export function hardeningPlan(existing, view, { targets = [], isFiles = () => false, shares = 'GFS_Shares', shared = false, reposed = new Set() } = {}) {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  const create = validCreateUpdate(existing, view, shares, shared);
  if (create) { out.kinds.push('valid'); out.actions.push(create); }
  for (const target of targets) {
    if (!target.id || !isFiles(target) || (!reposed.has(target.table) && onColumns(existing, target.table,
      target.id).some(item => isSharingNote(item.memo)))) continue;
    out.kinds.push('identifier');
    out.groups.push({ tableId: target.table, colIds: target.id, rules: frozenIdRules() });
  }
  const trash = trashStep(existing, view);
  out.kinds.push(...trash.kinds);
  out.actions.push(...trash.actions);
  out.groups.push(...trash.groups);
  out.creates.push(...trash.creates);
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

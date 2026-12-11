// Le dossier d'un fichier d'app que l'app range elle-même (contrats 2.4, `rangement.ecriture` ; 6.4, point 8 ; 11.7, point 13.n.b). Pour ces fichiers, la table
// de l'app fait foi (js/files/app-filing.js : c'est elle que GFS écrit quand la personne range un fichier), et `GFS_Filing` ne garde que ce qui a précédé. La
// colonne d'aide `GFS_Folder` d'un fichier doit donc lire la table de l'app d'abord, puis `GFS_Filing` : sans cela, un fichier rangé chez l'app ne suivait
// jamais le partage ou le lien du dossier de « Moi » qui le contient (« un fichier = un fichier, quel que soit son type », 11/12).
//
// Une formule qui nomme une table absente ne se recalcule pas quand la table arrive plus tard (mesuré, 04/12) : la table de l'app n'entre dans la formule que
// si elle est là avec ses quatre colonnes (la règle de `usable`, js/files/app-filing.js). Une table d'app qui apparaît après coup est rattrapée par
// « Renforcer le partage… » (`appFolderStep`, ci-dessous). Du code sans effet de bord.

import { isIdent } from './group-sources.js';
import { inSet } from './helper-names.js';

const COLUMNS = ['user', 'file', 'folder', 'pinned'];

// Le rangement qu'un manifeste laisse GFS écrire, sous la forme que la formule lit : { table, user, file, folder, pinned } (les noms du document), ou null
// (l'app n'a pas de rangement à elle, ou ne le laisse pas écrire, ou un nom n'est pas un identifiant : aucun texte libre n'entre dans une formule).
export function filingOfSpec(spec) {
  const filing = spec && spec.rangement;
  if (!filing || !filing.ecriture || !isIdent(filing.table)) return null;
  const out = { table: filing.table, user: filing.utilisateur, file: filing.fichier, folder: filing.dossier, pinned: filing.epingle };
  return COLUMNS.every(key => isIdent(out[key])) ? Object.freeze(out) : null;
}

// Le rangement de l'app, s'il est utilisable dans ce document : sa table est là avec ses quatre colonnes ; sinon null (le fichier se range comme avant).
export const liveFiling = (filing, view) => {
  if (!filing || !view.hasTable(filing.table)) return null;
  const have = view.columnsOf(filing.table);
  return COLUMNS.every(key => have.has(filing[key])) ? filing : null;
};

// Les lignes de la formule de `GFS_Folder` qui lisent la table de l'app : le fichier est rangé chez l'app (la ligne de l'auteur pour ce fichier, la première :
// GFS lit la première, comme l'explorateur) ; sinon `miss` dit où chercher ensuite (`GFS_Filing`). `id` : l'expression de l'identifiant du fichier. Un
// identifiant entier est cherché en nombre (la colonne du fichier de l'app en est un) puis en texte. La variable de boucle de la table de l'app n'est JAMAIS
// `r`, `p` ni `l` : la mise à jour des noms de GFS (js/files/gfs-names.js, `rewriteFormula`) réécrit `r.<ancien nom>` en nom d'arrivée pour la table du
// rangement de GFS, et casserait la colonne de l'app (`r.Utilisateur` devenait `r.User` : la formule tombait en erreur, mesuré dans un vrai Grist,
// labo/run-remise-en-ordre.mjs).
export function appFolderLines(filing, id, miss) {
  return [
    '  found = None', `  fid = str(${id})`, '  for k in ([int(fid)] if fid.isdigit() else []) + [fid]:',
    `    for own in ${filing.table}.lookupRecords(${filing.file}=k):`,
    `      if str(own.${filing.user} or "").strip().lower() == author:`, '        found = own', '        break',
    '    if found is not None:', '      break', '  if found is not None:',
    `    out = "/".join(x for x in str(found.${filing.folder} or "").split("/") if x)`,
    '  else:', ...miss.map(line => `    ${line}`)];
}

// La formule de `GFS_Folder` d'un fichier qui a un rangement chez son app est-elle à jour ? Elle l'est quand elle est celle que GFS écrirait aujourd'hui (au
// blanc près) : une formule d'avant (sans la table de l'app), ou abîmée depuis (une colonne de l'app réécrite à tort), est reprise.
const same = (a, b) => String(a || '').replace(/\r\n/g, '\n').trim() === String(b || '').replace(/\r\n/g, '\n').trim();

// Les formules de `GFS_Folder` à reprendre dans un document déjà partagé : celles des tables dont l'app range elle-même et dont la table est là (avec ses
// quatre colonnes) alors que la formule ne la lit pas. { kinds, actions, groups, creates } comme les autres étapes de `hardeningPlan`. `build(target)` : la
// formule d'arrivée de la cible. Une table que le plan reprend en entier (`reposed`) a déjà toutes ses formules rejouées.
export function appFolderStep(existing, targets, reposed, build) {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  for (const target of targets) {
    if (!target.filing || reposed.has(target.table)) continue;
    const table = existing.tables.find(row => row.tableId === target.table);
    const folder = inSet('GFS_Folder', target.set);
    const column = table && existing.columns.find(col => col.parentId === table.id && col.colId === folder);
    if (!column || same(column.formula, build(target))) continue;
    out.kinds.push('appfolder');
    out.actions.push(['ModifyColumn', target.table, folder, { formula: build(target) }]);
  }
  return out;
}

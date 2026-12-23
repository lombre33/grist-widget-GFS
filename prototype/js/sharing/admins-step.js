// Qui administre un dossier d'espace (contrats 11.7, point 13.t, 23/12) : l'administrateur d'un espace gère aussi les lignes de partage des dossiers de son
// espace (`dossier:<clé>/…`), comme il gère déjà les fichiers qui y sont rangés (la chaîne des droits des fichiers, `GFS_Calc`, compte l'espace avant ses
// dossiers). Avant, les formules `AdminsBase` et `AdminsTarget` de la table des partages ne comparaient la cible d'une ligne qu'à elle-même et à `*` :
// l'administrateur d'un espace ne lisait ni n'écrivait aucune ligne de dossier de son espace (mesuré, vrai Grist, faits 348 et 351). Du code sans effet de
// bord.
//
// Un document déjà partagé reprend les deux formules à « Renforcer le partage… » (comme `GFS_Folder`, js/sharing/app-folder.js) : deux colonnes d'aide de GFS,
// que la question dit à la personne (`rights.ask.sharing.harden.admins`) ; rien d'autre n'est touché. Un document d'avant le passage à l'anglais n'est pas
// touché : ses formules lisent d'anciens noms, que la mise à jour des noms réécrit d'abord.

export const ADMIN_COLUMNS = Object.freeze(['AdminsBase', 'AdminsTarget']);
// Ce que la nouvelle formule écrit et que l'ancienne n'avait pas : la marque d'une formule à jour.
export const SPACE_ADMIN_MARK = 'keys.append("espace:"';

// Les lignes Python communes aux deux formules : `keys`, les cibles dont une ligne `admin` administre `cible` (elle-même, le document entier, et, pour un
// dossier d'espace, l'espace : jamais un dossier de « Moi », qui n'a pas d'espace ; jamais un dossier d'un autre espace). `personal` : le préfixe d'un dossier
// de « Moi ».
export const adminKeysLines = personal => [
  'keys = [cible, "*"]',
  `if cible.startswith("dossier:") and not cible.startswith("${personal}"):`,
  `  ${SPACE_ADMIN_MARK} + cible[len("dossier:"):].split("/")[0])`];

const english = (view, shares) => ['Target', 'Valid', 'Active', 'AuthorOwner', ...ADMIN_COLUMNS].every(colId => view.columnsOf(shares).has(colId));

// Les formules des administrateurs à reprendre : { kinds, actions, groups, creates } comme les autres étapes de `hardeningPlan`. `build()` : { AdminsBase,
// AdminsTarget }, les formules d'arrivée. `base` : faux quand le plan reprend déjà `AdminsBase` (une table de fichiers ajoutée la réécrit). Une formule qu'on
// ne lit pas (`formula` absente) n'est pas jugée : GFS ne réécrit pas ce qu'il n'a pas vu.
export function adminsStep(existing, view, shares, build, base = true) {
  const out = { kinds: [], actions: [], groups: [], creates: [] };
  if (!view.hasTable(shares) || !english(view, shares)) return out;
  const table = existing.tables.find(row => row.tableId === shares);
  const stale = ADMIN_COLUMNS.filter(colId => {
    const column = existing.columns.find(col => col.parentId === table.id && col.colId === colId);
    return column && typeof column.formula === 'string' && column.formula.trim() !== '' && !column.formula.includes(SPACE_ADMIN_MARK);
  });
  if (!stale.length) return out;
  const formulas = build();
  out.kinds.push('admins');
  for (const colId of stale.filter(colId => base || colId !== 'AdminsBase')) out.actions.push(['ModifyColumn', shares, colId, { formula: formulas[colId] }]);
  return out;
}

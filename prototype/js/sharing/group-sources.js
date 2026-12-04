// Les sources que lisent les groupes (contrats 11.7, point 13) : une table du document (`Source`, `SourceEmail`, `SourceGroup`) ou l'organigramme d'un annuaire
// (`org:<table>`, `Node`, `Scope`). Ce que `GFS_Groups.Members` lit pour savoir qui est dans un groupe ; les identifiants sont vérifiés avant d'entrer dans une
// formule. Du code sans effet de bord.

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const isIdent = text => IDENT.test(String(text ?? ''));

// Les sources distinctes (table, colonne des adresses, colonne des groupes) que portent les lignes de groupes.
export function sourcesOf(rows) {
  const seen = new Map();
  for (const row of rows || []) {
    if (!row.Source || !isIdent(row.Source) || !isIdent(row.SourceEmail) || !isIdent(row.SourceGroup)) continue;
    seen.set(`${row.Source}/${row.SourceEmail}/${row.SourceGroup}`, { table: row.Source, email: row.SourceEmail, group: row.SourceGroup });
  }
  return [...seen.values()];
}

// Un groupe de l'organigramme d'un annuaire (03/12, « Groupes de l'organigramme ») : `Source` vaut `org:<table des personnes>`, `SourceEmail` dit la colonne
// des adresses, `Node` le nœud (le chemin des niveaux : la colonne d'aide `GFS_Node` de l'annuaire, js/annuaire/annuaire-lock.js, ce que `nodeId` donne,
// js/annuaire/annuaire-model.js) et `Scope` `only` pour « ce niveau seulement » (sinon : le nœud et tout ce qui est dessous). Un éditeur lit `Source` : il sait
// qu'un groupe vient de l'organigramme, sans lire ni le nœud ni les adresses.
export const NODE_COLUMN = 'GFS_Node';
export const ORG_PREFIX = 'org:';
export const isOrgSource = source => String(source ?? '').startsWith(ORG_PREFIX);

// Les annuaires que des groupes de l'organigramme lisent : { table, email } distincts, les identifiants vérifiés.
export function orgSourcesOf(rows) {
  const seen = new Map();
  for (const row of rows || []) {
    const table = isOrgSource(row.Source) ? String(row.Source).slice(ORG_PREFIX.length) : '';
    if (!row.Node || !isIdent(table) || !isIdent(row.SourceEmail)) continue;
    seen.set(`${table}/${row.SourceEmail}`, { table, email: row.SourceEmail });
  }
  return [...seen.values()];
}

// Les groupes de l'organigramme qui lisent la table `table` : de quoi savoir si ses colonnes de niveau doivent rester aux propriétaires.
export const orgGroupsOn = (rows, table) => (rows || []).filter(row => row.Node && row.Source === `${ORG_PREFIX}${table}`);

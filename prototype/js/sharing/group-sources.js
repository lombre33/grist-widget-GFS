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

// Les groupes de l'organigramme qui lisent la table `table` : de quoi savoir si ses colonnes de niveau doivent rester aux propriétaires. Un groupe qui suit des
// services (`Follow`, plus bas) les lit aussi : ses niveaux ne se changent pas non plus de n'importe quelle main.
export const orgGroupsOn = (rows, table) => (rows || []).filter(row => (row.Node && row.Source === `${ORG_PREFIX}${table}`) ||
  followGroupsOn([row], table).length);

// Un groupe d'un poste (22/12, « Groupe par poste ») : `Source` vaut `poste:<table des personnes>`, `SourceEmail` dit la colonne des adresses, `SourceGroup` la
// colonne de ces personnes qui porte le poste (une référence vers la table des postes) et `Node` les numéros de ligne des postes, séparés par une virgule (la
// colonne que les groupes de l'organigramme emploient pour leur niveau : un éditeur ne la lit pas). Le poste se reconnaît à sa ligne, jamais à son nom :
// renommer un poste ne casse rien. Les membres sont les personnes dont la colonne vaut l'un de ces postes ; un poste vacant ne désigne personne.
export const POSTE_PREFIX = 'poste:';
export const isPosteSource = source => String(source ?? '').startsWith(POSTE_PREFIX);
const ROW_IDS = /^\d+(,\d+)*$/;

// Les numéros de ligne que porte un groupe d'un poste ([] quand `Node` n'en est pas une liste).
export const posteIdsOf = node => (ROW_IDS.test(String(node ?? '').trim()) ? String(node).trim().split(',').map(Number) : []);

// Les sources que des groupes d'un poste lisent : { table, email, column } distinctes, les identifiants vérifiés avant d'entrer dans une formule.
export function posteSourcesOf(rows) {
  const seen = new Map();
  for (const row of rows || []) {
    const table = isPosteSource(row.Source) ? String(row.Source).slice(POSTE_PREFIX.length) : '';
    if (!posteIdsOf(row.Node).length || ![table, row.SourceEmail, row.SourceGroup].every(isIdent)) continue;
    seen.set(`${table}/${row.SourceEmail}/${row.SourceGroup}`, { table, email: row.SourceEmail, column: row.SourceGroup });
  }
  return [...seen.values()];
}

// Les groupes d'un poste qui lisent la table `table`, et les colonnes de poste qu'ils lisent : de quoi savoir ce que le verrou garde aux propriétaires.
export const posteGroupsOn = (rows, table) => (rows || []).filter(row => row.Source === `${POSTE_PREFIX}${table}` && posteIdsOf(row.Node).length);
export const posteColumnsOn = (rows, table) => [...new Set(posteGroupsOn(rows, table).map(row => row.SourceGroup).filter(isIdent))];

// Un groupe qui suit des services (23/12, « Service entier » du choix par l'organigramme) : la colonne `Follow` (additive : une table d'avant la reçoit) porte
// les nœuds de l'organigramme que le groupe suit, séparés par un caractère de contrôle qu'aucun nom de service ne contient ; le groupe prend **toutes les
// personnes rangées à ce nœud ou dessous** (la colonne d'aide `GFS_Node`, comme un groupe de l'organigramme) : un poste créé ou supprimé plus tard entre ou
// sort tout seul. La ligne garde son origine `poste:<table>` (ses postes et ses adresses tapées restent : une ligne n'a qu'une `Source`), ou `org:<table>` ;
// `SourceEmail` dit la colonne des adresses. Un éditeur ne lit pas `Follow`.
export const FOLLOW_COLUMN = 'Follow';
export const FOLLOW_SEP = '\x1e';
export const followIdsOf = text => [...new Set(String(text ?? '').split(FOLLOW_SEP).filter(Boolean))];
export const followText = ids => [...new Set((ids || []).map(String).filter(id => id && !id.includes(FOLLOW_SEP)))].join(FOLLOW_SEP);
const followTable = row => (isPosteSource(row.Source) ? String(row.Source).slice(POSTE_PREFIX.length) : isOrgSource(row.Source) ?
  String(row.Source).slice(ORG_PREFIX.length) : '');

// Les annuaires que des groupes à services suivis lisent : { table, email } distincts, les identifiants vérifiés avant d'entrer dans une formule.
export function followSourcesOf(rows) {
  const seen = new Map();
  for (const row of rows || []) {
    const table = followTable(row);
    if (!followIdsOf(row.Follow).length || !isIdent(table) || !isIdent(row.SourceEmail)) continue;
    seen.set(`${table}/${row.SourceEmail}`, { table, email: row.SourceEmail });
  }
  return [...seen.values()];
}

// Les groupes qui suivent des services de la table `table`.
export const followGroupsOn = (rows, table) => (rows || []).filter(row => followIdsOf(row.Follow).length && followTable(row) === table);

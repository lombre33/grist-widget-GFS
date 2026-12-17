// Partager un fichier (contrats 11.7, point 13 ; maquettes du 06/11) : le modèle de données et les règles, en code pur. Une table `GFS_Shares` dit qui a quel
// droit sur quelle cible (un fichier : sa clé d'explorateur, `app:identifiant` ; `*` : tout le document) ; des colonnes-formules d'aide, sur chaque table de
// fichiers, en tirent les listes que lisent les règles (une règle ne lit que `rec` et `newRec` : faits vérifiés, 46 et 55). Ce module ne touche pas à Grist :
// il rend les actions à envoyer en UNE `applyUserActions` et les lignes à écrire.
//
// Le premier lot couvre les fichiers que GFS garde (`GFS_Files`, les PDF : une table de GFS, sans app) : « lecture » et « écriture » et « administration ».
// « Commentaires » (ceux des apps) et « dépôt seul » attendent leurs tables ; « peut télécharger » est un confort de GFS (le bouton), jamais une protection :
// qui lit la pièce jointe peut la copier (contrats 11.1, point 8).

import { FILES_APP, filesNames } from '../files/gfs-files.js';
import { ANNUAIRES_APP, ANNUAIRES_TABLE } from '../files/annuaire-files.js';
import { helperSetOf, inSet } from './helper-names.js';
import { linkedColumns, linkedRules, linkedOf, linkedCovered } from './sharing-linked.js';
import { TABLE as FILING_TABLE, COLUMNS as FILING_COLUMNS } from '../files/rangement.js';
import { NOTICES_TABLE, noticeColumns, noticeRules, noticeFixedRules, noticeReadRules, NOTICE_FIXED, NOTICE_READ } from './notice-model.js';
import { rule, isSharingNote, isGfsNote, onTable, byResource } from './rules-notes.js';
import { hardeningPlan, receivedStep } from './hardening.js';
import { DUP, dupCapable, dupColumn, dupRule } from './duplicates.js';
import { filingOfSpec, liveFiling, appFolderLines, appFolderStep } from './app-folder.js';
import { isIdent, sourcesOf, NODE_COLUMN, ORG_PREFIX, isOrgSource, orgSourcesOf, orgGroupsOn } from './group-sources.js';

export { isIdent, sourcesOf, NODE_COLUMN, ORG_PREFIX, isOrgSource, orgSourcesOf, orgGroupsOn };

export const SHARES_TABLE = 'GFS_Shares';
// Le dossier d'une personne dans « Moi » se partage par la cible `dossier:moi:<adresse en minuscules>/<chemin>` : le droit vaut pour les fichiers de cette
// personne rangés dans ce dossier (ou dessous), et pour ceux qu'elle y rangera.
export const PERSONAL_PREFIX = 'dossier:moi:';
export const ROOT = '*';
export const RIGHTS = Object.freeze(['aucun', 'lecture', 'ecriture', 'admin']);
export const CATEGORIES = Object.freeze({ editeurs: '@editeurs', tous: '@tous' });
export { isSharingNote, isGfsNote, onTable };

// Les tables de fichiers que le partage couvre : la clé d'une ligne est `<préfixe><identifiant>` (le même que `fileKey` de l'explorateur). `id` : la colonne de
// l'identifiant (null : le numéro de ligne de Grist, `colonnes.id: "id"` du manifeste) ; `author` : la colonne de l'auteur ; `stamped` : GFS pose lui-même
// cette colonne (une formule déclenchée sur `user`, écrite par Grist à la création, que l'app n'a pas à tenir) ;
// `open` : une condition sur la ligne (`rec`) des lignes qui ne sont pas des fichiers (`exclure` du manifeste, les réglages de l'app) et restent ouvertes comme
//   avant. L'auteur d'un PDF est `GFS_Author`, que Grist écrit à la création et que seuls les propriétaires changent, comme pour les fichiers des apps. Pas
//   `Auteur` : l'explorateur le réécrit à chaque remplacement du contenu (c'est le dernier qui a modifié), et un porteur du droit « écriture » s'y serait nommé
//   auteur, donc administrateur (mesuré le 09/11, labo/run-partager-auteur.mjs).
export const STAMP = 'GFS_Author';
// La table des PDF de GFS, sous les noms que le document utilise (js/files/gfs-files.js, `filesNames`).
export const filesTarget = (names = filesNames()) => Object.freeze({ table: names.table, prefix: `${FILES_APP}:`, id: names.id, author: STAMP, stamped: true,
  open: '' });
export const defaultTargets = () => [filesTarget()];
// Les annuaires (js/files/annuaire-files.js) : un annuaire principal reste ouvert comme avant (`Parent` vide) ; un sous-annuaire (`Parent` dit son annuaire
// d'origine) n'est lu que de ceux à qui il est partagé : sa ligne porte la copie des personnes (`Copy`), donc le verrou de Grist est celui de la ligne.
export const ANNUAIRES_TARGET = Object.freeze({ table: ANNUAIRES_TABLE, prefix: `${ANNUAIRES_APP}:`, id: null, author: STAMP, stamped: true,
  open: 'not rec.Parent' });

// Les tables de fichiers que les manifestes des apps déclarent (`fichiers[]`) : une cible par table, d'après la forme de l'explorateur
// (js/explorer/explorer-model.js).
export function appTargets(manifests) {
  const out = [];
  for (const manifest of manifests || []) {
    for (const spec of (manifest && manifest.fichiers) || []) if (spec && spec.table && manifest.id) out.push(appTarget(manifest, spec));
  }
  return out;
}

// La cible d'une table de fichiers d'une app. `open` : la condition des lignes qui ne sont pas des fichiers (`exclure`, les réglages de l'app) ; `exclude` :
// les mêmes, pour qui lit la table côté navigateur ([colonne, valeurs]) ; `linked` : `partage.liees`, les tables de l'app qui renvoient à la ligne du fichier
// par une Référence (contrats 2.4, 11.19) et suivent son partage ; `filing` : le rangement que l'app tient elle-même et que GFS écrit
// (js/sharing/app-folder.js).
function appTarget(manifest, spec) {
  const idColumn = spec.colonnes && spec.colonnes.id;
  const excluded = Object.entries(spec.exclure || {}).filter(([, values]) => Array.isArray(values) && values.length);
  const open = excluded.map(([col, values]) => `rec.${col} in (${values.map(value => JSON.stringify(String(value))).join(', ')},)`).join(' or ');
  const linked = ((spec.partage && spec.partage.liees) || []).filter(link => link && link.table && link.colonne).map(link => Object.freeze({ table: link.table,
    colonne: link.colonne }));
  return Object.freeze({ table: spec.table, prefix: `${manifest.id}:`, id: !idColumn || idColumn === 'id' ? null : idColumn, author: STAMP, stamped: true,
    open, linked, exclude: excluded.map(([col, values]) => [col, values.map(String)]), filing: filingOfSpec(spec) });
}
export const targetsOf = manifests => [filesTarget(), ANNUAIRES_TARGET, ...appTargets(manifests)];
const idOf = target => (target.id ? `$${target.id}` : '$id');
// La ligne d'un fichier d'après sa clé, dans une formule de la table de partages (le numéro de ligne se lit par `id`).
const findFile = target => (target.id
  ? `  found = ${target.table}.lookupOne(${target.id}=cible[${target.prefix.length}:])`
  : `  raw = cible[${target.prefix.length}:]\n  found = ${target.table}.lookupOne(id=int(raw)) if raw.isdigit() else None`);

const column = (id, type, extra = {}) => Object.freeze({ id, type, ...extra });
// `Author` et `AuthorAccess` : écrits par Grist à la création (formule déclenchée sur `user`), jamais choisis par la personne.
const stamped = (id, formula) => column(id, 'Text', { isFormula: false, formula, recalcWhen: 0, recalcDeps: null });
const formula = (id, type, body) => column(id, type, { isFormula: true, formula: body });

// La table de partages. `AuthorOwner` : l'auteur est propriétaire. `AdminsBase` : l'auteur du fichier visé et les administrateurs que des propriétaires ont
// nommés, pour la cible. `Valid` : le partage vient d'un propriétaire ou d'un administrateur de la cible (deux niveaux : une formule ne peut pas dépendre
// d'elle-même). `AdminsTarget` : ceux qui administrent la cible (les règles s'y fient).
export function shareColumns(targets = defaultTargets()) {
  const author = targets.map(target =>
    `if cible.startswith("${target.prefix}"):\n${findFile(target)}\n  if found:\n    out.add(str(found.${inSet(target.author, target.set)}).strip().lower())`).join(
      '\n');
  return [
    column('Target', 'Text'), column('Person', 'Text'), column('Right', 'Text'), column('Download', 'Bool'), column('End', 'Date'),
    stamped('Author', 'user.Email'), stamped('AuthorAccess', 'str(user.Access)'),
    formula('PersonL', 'Text', 'str($Person or "").strip().lower()'),
    formula('Active', 'Bool', 'not $End or $End >= TODAY()'),
    formula('AuthorOwner', 'Bool', 'str($AuthorAccess).lower() in ("owners", "owner")'),
    formula('AdminsBase', 'Any', [
      'cible = str($Target)', 'out = set()',
      author,
      // Le dossier d'une personne dans « Moi » (`dossier:moi:<adresse>/<chemin>`) : la personne en est l'administratrice, sans propriétaire.
      `if cible.startswith("${PERSONAL_PREFIX}"):`,
      `  out.add(cible[${PERSONAL_PREFIX.length}:].split("/")[0].strip().lower())`,
      'for p in Partages.lookupRecords(Right="admin"):',
      '  if p.AuthorOwner and p.Active and p.Target in (cible, "*"):',
      adminsOf('    '),
      'return tuple(sorted(out))'].filter(Boolean).join('\n').replace(/Partages\./g, `${SHARES_TABLE}.`)),
    formula('Valid', 'Bool', '$AuthorOwner or str($Author).strip().lower() in $AdminsBase'),
    formula('AdminsTarget', 'Any', [
      'out = set($AdminsBase)',
      `for p in ${SHARES_TABLE}.lookupRecords(Right="admin"):`,
      '  if p.Valid and p.Active and p.Target in (str($Target), "*"):',
      adminsOf('    '),
      'return tuple(sorted(out))'].join('\n')),
  ];
}

// Ajoute à `out` ceux qu'une ligne `admin` désigne : une personne, ou les membres d'un groupe (« Administrer » comme une personne, choix du porteur, 13/11).
// Une catégorie (« @ ») n'administre jamais : « tous les éditeurs » ne change pas les partages d'un fichier.
const adminsOf = indent => [
  'if p.PersonL.startswith("#"):',
  `  g = ${GROUPS_TABLE}.lookupOne(NameL=p.PersonL[1:])`,
  '  out.update(list(g.Members or ()) if g else [])',
  'elif p.PersonL and not p.PersonL.startswith("@"):',
  '  out.add(p.PersonL)'].map(line => indent + line).join('\n');

// Les groupes (contrats 11.7, point 13, lot 3) : `GFS_Groups`, une ligne par groupe. Un groupe créé dans GFS garde ses adresses dans `People` (une par
// ligne) ; un groupe lu dans une table du document porte la table et les deux colonnes (`Source`, `SourceEmail`, `SourceGroup`) et `Members` les relit
// (formule : une règle de Grist ne lit pas une autre table, les colonnes d'aide de chaque fichier lisent `Members`). Un partage cible un groupe par `#nom`. Les
// noms de table et de colonne sont des identifiants Grist, vérifiés avant d'entrer dans une formule.
export const GROUPS_TABLE = 'GFS_Groups';
export const GROUP_PREFIX = '#';
export const isGroup = who => String(who ?? '').startsWith(GROUP_PREFIX);
const orgBlock = ({ table, email }) => [`if $Source == "${ORG_PREFIX}${table}" and $Node:`, `  for r in ${table}.all:`, `    n = str(r.${NODE_COLUMN} or "")`,
  '    if n == $Node or ($Scope != "only" and n.startswith($Node + "\\x1f")):', `      out.add(str(r.${email} or "").strip().lower())`].join('\n');

const membersFormula = (sources, orgs = []) => [
  'out = set(m.strip().lower() for m in str($People or "").replace(",", "\\n").split("\\n") if m.strip())',
  ...sources.filter(source => isIdent(source.table) && isIdent(source.email) && isIdent(source.group)).map(source =>
    `if $Source == "${source.table}":\n  for r in ${source.table}.lookupRecords(${source.group}=$Name):\n    out.add(str(r.${source.email} or "").strip().lower())`),
  ...orgs.filter(org => isIdent(org.table) && isIdent(org.email)).map(orgBlock),
  'out.discard("")', 'return tuple(sorted(out))'].join('\n');

export const groupColumns = (sources = [], orgs = []) => [
  column('Name', 'Text'), formula('NameL', 'Text', 'str($Name or "").strip().lower()'), column('People', 'Text'),
  column('Source', 'Text'), column('SourceEmail', 'Text'), column('SourceGroup', 'Text'), column('Node', 'Text'), column('Scope', 'Text'),
  formula('Members', 'Any', membersFormula(sources, orgs)), formula('Count', 'Int', 'len($Members or ())'),
];

// Les colonnes que la table des groupes porte depuis les groupes de l'organigramme : une table d'avant les reçoit (additif, rien ne se recharge).
export const GROUP_ORG_COLUMNS = Object.freeze(['Node', 'Scope']);

// Les règles de la table des groupes : les propriétaires font tout ; les éditeurs lisent le nom, la source et le nombre (pour proposer un groupe), jamais les
// adresses ; le reste est refusé.
export const GROUP_PUBLIC = 'Name,NameL,Count,Source';
export const groupRules = () => [rule('user.Access in [OWNER]', '+CRUD', 'les propriétaires tiennent les groupes'),
  rule('', '-CRUD', 'les adresses d’un groupe ne se lisent que des propriétaires')];
export const groupPublicRules = () => [rule('user.Access in [EDITOR]', '+R', 'un éditeur voit le nom d’un groupe et combien de personnes il compte')];

// Le plan d'un changement de sources : la formule de `Members` relue avec `sources` (les tables lues par colonne) et `orgs` (les annuaires lus par nœud).
export const planGroupSources = (sources, orgs = []) => ({ ok: true,
  actions: [['ModifyColumn', GROUPS_TABLE, 'Members', { formula: membersFormula(sources, orgs) }]] });

// Les espaces (contrats 11.7, point 13, lot 4 ; décision du porteur du 09/11, comme Google Drive) : `GFS_Spaces` (une ligne par espace partagé ; l'accès à
// l'espace passe par des groupes, des lignes de partage dont la cible est `espace:<clé>`) et `GFS_Placement` (quel fichier est dans quel espace, et dans quel
// dossier de l'espace). Un dossier se partage par la cible `dossier:<clé>/<chemin>`. Le droit qui s'applique est **le plus précis** : le fichier avant son
// dossier, le dossier avant l'espace, l'espace avant le document entier (`*`) ; à précision égale, la personne avant le groupe, le groupe avant la catégorie ;
// à égalité, le droit le plus large. « Aucun accès » retire tout droit à cette personne (ou à ce groupe) à ce niveau et en dessous : c'est ainsi qu'on cache un
// fichier à un membre de l'espace.
export const SPACES_TABLE = 'GFS_Spaces';
export const PLACE_TABLE = 'GFS_Placement';
export const spaceTarget = key => `espace:${key}`;
// La cible d'un dossier de « Moi » : l'adresse de la personne en minuscules, puis le chemin nettoyé (`dossier:moi:<adresse>/<chemin>`).
export const personalTarget = (identity, path) => folderTarget(`${PERSONAL_PREFIX.slice('dossier:'.length)}${String(identity ?? '').trim().toLowerCase()}`,
  path);
export const folderTarget = (key, path) => `dossier:${key}/${String(path || '').split('/').filter(Boolean).join('/')}`;
const POSITIVE = '("lecture", "ecriture", "admin")';

export const spaceColumns = () => [column('Key', 'Text'), column('Name', 'Text'), formula('Sees', 'Any', [
  'out = set()',
  `for p in ${SHARES_TABLE}.lookupRecords(Target="espace:" + str($Key)):`,
  `  if p.Valid and p.Active and p.Right in ${POSITIVE}:`,
  '    if p.PersonL.startswith("#"):',
  `      g = ${GROUPS_TABLE}.lookupOne(NameL=p.PersonL[1:])`,
  '      out.update(list(g.Members or ()) if g else [])',
  '    elif p.PersonL and not p.PersonL.startswith("@"):',
  '      out.add(p.PersonL)',
  'return tuple(sorted(out))'].join('\n'))];
// Un lien (contrats 11.7, point 13.o) est une ligne de placement sans `Target` (comme un dossier vide d'espace) qui porte en plus `Link` (la cible vue d'un
// autre
// espace : un fichier ou `dossier:<clé>/<chemin>`) et `Shares` (les groupes à qui le lien a donné un droit, `#nom` séparés par une virgule).
export const PLACE_LINK_COLUMNS = Object.freeze(['Link', 'Shares']);
export const placeColumns = () => [column('Target', 'Text'), column('Space', 'Text'), column('Folder', 'Text'),
  formula('Sees', 'Any', `${SPACES_TABLE}.lookupOne(Key=$Space).Sees or ()`), ...PLACE_LINK_COLUMNS.map(id => column(id, 'Text'))];

// Le dossier que l'auteur du fichier lui a donné dans « Moi » (une ligne de `GFS_Filing` à son adresse, pour ce fichier ; rien si le fichier n'y est pas
// rangé) : le calcul des droits le lit, et c'est aussi ce qui dit à GFS qu'un document partagé avant ce lot est à mettre à jour.
function folderFormula(target) {
  const app = target.prefix.slice(0, -1);
  // La ligne de rangement de `GFS_Filing` : celle qui sert quand l'app ne tient pas de rangement, ou n'a pas rangé ce fichier.
  const miss = [
    `for r in ${FILING_TABLE}.lookupRecords(App="${app}", File=str(${idOf(target)})):`,
    '  if str(r.User or "").strip().lower() == author:',
    '    out = "/".join(x for x in str(r.Folder or "").split("/") if x)',
    '    break'];
  return [
    `author = str($${target.author}).strip().lower()`, 'out = ""', 'if author:',
    ...(target.filing ? appFolderLines(target.filing, idOf(target), miss) : miss.map(line => `  ${line}`)),
    'return out'].join('\n');
}

// Les lignes d'état des dossiers que l'auteur du fichier lui a donnés dans « Moi » : [numéro de ligne, rang du dossier dans le chemin], du plus haut au plus
// bas. Un partage de dossier de « Moi » porte ce numéro (`dossier:moi:<adresse>//<numéro>`, js/sharing/folder-identity.js) : renommer le dossier ne le change
// pas. Seules les lignes de l'auteur comptent (un numéro réutilisé par la ligne d'une autre personne n'ouvre rien).
function idsFormula(target) {
  return [
    `author = str($${target.author}).strip().lower()`, 'out = []', 'if author:',
    '  mine = [x for x in str($GFS_Folder or "").split("/") if x]',
    '  for i in range(len(mine)):',
    `    for r in ${FILING_TABLE}.lookupRecords(App="", File="", Folder="/".join(mine[:i + 1])):`,
    '      if str(r.User or "").strip().lower() == author:',
    '        out.append([r.id, i])',
    'return out'].join('\n');
}

// Les cibles qui valent pour un fichier, de la plus large (`*`, 0) à la plus précise (le fichier, 99) : l'espace où il est placé et ses dossiers, ou, hors d'un
// espace, le dossier que son auteur lui a donné dans « Moi » (`GFS_Folder`) : les droits de ce dossier et de ceux au-dessus valent pour lui, et pour tout
// fichier que l'auteur y rangera. Le dossier d'une autre personne ne compte jamais : sa clé porte l'adresse de l'auteur. `full` : les noms de ces dossiers
// (`GFS_Seen` en tire le chemin sous le dossier d'un lien).
const chainLines = target => [
  `key = "${target.prefix}" + str(${idOf(target)})`,
  `author = str($${target.author}).strip().lower()`,
  'chain = {"*": 0}',
  'full = []',
  `pl = ${PLACE_TABLE}.lookupOne(Target=key)`,
  'if pl and pl.Space:',
  '  chain["espace:" + str(pl.Space)] = 1',
  '  parts = [x for x in str(pl.Folder or "").split("/") if x]',
  '  full = parts',
  '  for i in range(len(parts)):',
  '    chain["dossier:" + str(pl.Space) + "/" + "/".join(parts[:i + 1])] = 2 + i',
  'elif author:',
  '  mine = [x for x in str($GFS_Folder or "").split("/") if x]',
  '  full = mine',
  '  for i in range(len(mine)):',
  `    chain["${PERSONAL_PREFIX}" + author + "/" + "/".join(mine[:i + 1])] = 2 + i`,
  '  for rid, i in ($GFS_Ids or []):',
  `    chain["${PERSONAL_PREFIX}" + author + "//" + str(rid)] = 2 + i`,
  'chain[key] = 99'];

// Où le fichier se montre en plus, par les liens d'autres espaces (contrats 11.7, point 13.o) : « <clé de l'espace>/<chemin> », un par lien dont la source est
// le fichier ou un dossier au-dessus de lui (le chemin sous ce dossier suit celui du lien). Une personne ne lit que les fichiers où elle a un droit : Grist
// décide donc seul qui voit quoi, comme pour les listes de lecteurs.
function vusFormula(target) {
  return [...chainLines(target),
    'out = set()',
    'for cible, lvl in chain.items():',
    `  for l in ${PLACE_TABLE}.lookupRecords(Link=cible):`,
    '    if not l.Space:',
    '      continue',
    '    base = [x for x in str(l.Folder or "").split("/") if x]',
    '    rest = [] if cible == key else full[lvl - 1:]',
    '    out.add(str(l.Space) + "/" + "/".join(base + rest))',
    'return tuple(sorted(out))'].join('\n');
}

// Le calcul du droit de chaque personne sur un fichier (une seule colonne cachée, `GFS_Calc`, que les autres lisent) : la liste des lecteurs, des écrivains,
// des administrateurs, des refus, des catégories qui lisent et qui écrivent.
function calcFormula(target) {
  return [
    ...chainLines(target),
    'RANK ={"aucun": 0, "lecture": 1, "ecriture": 2, "admin": 3}',
    'best = {}',
    'cats = {}',
    'def put(table, who, lvl, kind, rank, src=""):',
    '  cur = table.get(who)',
    '  if cur is None or (lvl, kind) > (cur[0], cur[1]) or ((lvl, kind) == (cur[0], cur[1]) and rank > cur[2]):',
    '    table[who] = (lvl, kind, rank, src)',
    'for cible, lvl in chain.items():',
    `  for p in ${SHARES_TABLE}.lookupRecords(Target=cible):`,
    '    if not (p.Valid and p.Active) or p.Right not in RANK:',
    '      continue',
    '    rank = RANK[p.Right]',
    '    if p.PersonL.startswith("@"):',
    // une catégorie lit ou écrit, jamais n'administre
    '      if rank:',
    '        put(cats, p.PersonL[1:], lvl, 0, min(rank, 2))',
    '    elif p.PersonL.startswith("#"):',
    `      g = ${GROUPS_TABLE}.lookupOne(NameL=p.PersonL[1:])`,
    // les membres d'un groupe à qui un dossier de « Moi » est donné ont le fichier « donné » (« Partagés avec moi »), comme ceux dont l'adresse est nommée
    `      gave = str(p.Author or "").strip().lower() if cible.startswith("${PERSONAL_PREFIX}") else ""`,
    '      for m in (list(g.Members or ()) if g else []):',
    '        put(best, m, lvl, 1, rank, gave)',
    '    elif p.PersonL:',
    '      put(best, p.PersonL, lvl, 2, rank, str(p.Author or "").strip().lower() if lvl >= 2 else "")',
    'if author:',
    '  best[author] = (999, 9, 3, "")',
    'def has(table, least):',
    '  return sorted(who for who, v in table.items() if v[2] >= least)',
    // Ceux à qui le fichier a été donné par leur adresse, sur le fichier ou sur un dossier d'espace, par quelqu'un d'autre : « adresse>auteur du partage »
    // (« Partagés avec moi », lot 4c) ; et les membres d'un groupe à qui un dossier de « Moi » est donné.
    'directs = sorted(who + ">" + v[3] for who, v in best.items() if v[1] in (1, 2) and v[2] >= 1 and v[3] and v[3] != who)',
    'return [has(best, 1), has(best, 2), has(best, 3), sorted(who for who, v in best.items() if v[2] == 0), has(cats, 1), has(cats, 2), directs]'].join('\n');
}

// Les colonnes d'aide d'une table de fichiers : `GFS_Calc` (le calcul), puis les adresses qui lisent, écrivent, administrent, celles à qui l'accès est retiré
// (`GFS_Denied`), et les catégories entières (`editeurs`, `tous`) qui lisent ou écrivent.
export const HELPERS = Object.freeze(['GFS_Folder', 'GFS_Ids', 'GFS_Calc', 'GFS_Readers', 'GFS_Writers', 'GFS_Admins', 'GFS_Denied', 'GFS_Cats',
  'GFS_CatsWrite',
  'GFS_Direct', 'GFS_Seen']);
export function helperColumns(target = filesTarget()) {
  const part = at => `tuple(($GFS_Calc or [[], [], [], [], [], [], []])[${at}])`;
  return setOf(target, [
    ...(target.stamped ? [stamped(STAMP, 'user.Email')] : []),
    formula('GFS_Folder', 'Text', folderFormula(target)),
    formula('GFS_Ids', 'Any', idsFormula(target)),
    formula('GFS_Calc', 'Any', calcFormula(target)),
    formula('GFS_Readers', 'Any', part(0)),
    formula('GFS_Writers', 'Any', part(1)),
    formula('GFS_Admins', 'Any', part(2)),
    formula('GFS_Denied', 'Any', part(3)),
    formula('GFS_Cats', 'Any', part(4)),
    formula('GFS_CatsWrite', 'Any', part(5)),
    formula('GFS_Direct', 'Any', part(6)),
    formula('GFS_Seen', 'Any', vusFormula(target)),
    ...(dupCapable(target) ? [dupColumn(target)] : []),
  ]);
}

// Les noms d'une cible : ceux d'arrivée, ou ceux d'avant quand sa table les porte encore (`target.set`, posé par `planSharing` d'après les colonnes du
// document ; js/sharing/helper-names.js). Les colonnes, les formules et les règles s'écrivent d'abord en anglais, puis se disent dans ce jeu.
const setOf = (target, columns) => (target.set === 'fr' ? columns.map(item => ({ ...item, id: inSet(item.id, 'fr'),
  ...(item.formula ? { formula: inSet(item.formula, 'fr') } : {}) })) : columns);

const me = 'user.Email and user.Email.lower()';
const inList = name => `user.Email and rec.${name} and user.Email.lower() in rec.${name}`;
// Les règles des deux tables d'espaces : les propriétaires font tout ; ceux qui voient l'espace le lisent (son nom, ses membres) ; le reste est refusé.
export const spaceRules = () => [rule('user.Access in [OWNER]', '+CRUD', 'les propriétaires tiennent les espaces'),
  rule(inList('Sees'), '+R', 'ceux qui ont accès à un espace le voient'), rule('', '-CRUD', 'un espace est caché à qui n’y a pas accès')];
// Les notifications (js/sharing/notice-model.js) : chacun écrit et lit les siennes ; deux ressources de colonnes passent avant celle de la table (« Lu » seule
// change, pour ses lignes ; le reste ne change jamais).
const noted = rules => rules.map(item => rule(item.formula, item.rights, item.memo));
export const noticeTableRules = () => noted(noticeRules());
export const noticeColumnGroups = () => [{ colIds: NOTICE_FIXED, rules: noted(noticeFixedRules()) }, { colIds: NOTICE_READ, rules: noted(noticeReadRules()) }];
const ownShare = 'user.Email and rec.Author and rec.Author.lower() == user.Email.lower()';

// Les règles d'une table de fichiers, une par une (`fileRuleParts`) : les propriétaires, les administrateurs, qui écrit, qui lit (par adresse ou par
// catégorie), la création à son nom, le reste refusé. Leur texte est déjà dans le jeu de noms de la table (`inSet`) ; les tables liées en reprennent les
// parties (js/sharing/sharing-linked.js).
export function fileRuleParts(target = filesTarget()) {
  const set = target.set;
  const part = (formulaText, rights, memo) => { const one = rule(formulaText, rights, memo); return { ...one, formula: inSet(one.formula, set) }; };
  return {
    dup: dupCapable(target) ? [dupRule()] : [],
    owner: part('user.Access in [OWNER]', '+CRUD', 'les propriétaires gardent la main'),
    open: target.open ? [
      part(target.open, '+R', 'les lignes de réglages de l’app restent lisibles'),
      part(`user.Access in [EDITOR] and (${target.open})`, '+UD', 'et modifiables par les éditeurs, comme avant'),
    ] : [],
    denied: part(inList('GFS_Denied'), '-CRUD', 'un accès retiré à cette personne pour ce fichier'),
    admins: part(inList('GFS_Admins'), '+CRUD', 'l’auteur et les administrateurs du fichier gèrent son partage'),
    writers: part(`${inList('GFS_Writers')} or (user.Access in [EDITOR] and rec.GFS_CatsWrite and "editeurs" in rec.GFS_CatsWrite)`, '+RU',
      'ceux qui ont l’écriture modifient le fichier'),
    readers: part(
      `${inList('GFS_Readers')} or (rec.GFS_Cats and (("editeurs" in rec.GFS_Cats and user.Access in [EDITOR]) or ("tous" in rec.GFS_Cats and user.Access in [EDITOR, VIEWER])))`,
      '+R', 'ceux à qui le fichier est partagé le lisent'),
    create: part(`user.Access in [EDITOR] and user.Email and newRec.${target.author} and newRec.${target.author}.lower() == user.Email.lower()`, '+C',
      'chacun ajoute des fichiers à son nom'),
    rest: part('', '-CRUD', 'le fichier d’une autre personne n’est pas à vous'),
  };
}

// Les règles d'une table de fichiers, de la première à la dernière.
export function fileRules(target = filesTarget()) {
  const parts = fileRuleParts(target);
  return [...parts.dup, parts.owner, ...parts.open, parts.denied, parts.admins, parts.writers, parts.readers, parts.create, parts.rest];
}

// Les règles d'une table liée à un fichier de cette cible (`fichiers[].partage.liees`) : celles du fichier, adaptées (js/sharing/sharing-linked.js).
export const linkedTableRules = target => linkedRules(fileRuleParts(target), rule);

// Les règles de la table de partages (sur la table entière), et celles qui gardent l'auteur écrit par Grist (sur ses deux colonnes seules : passent avant).
export function shareRules() {
  return [
    rule('user.Access in [OWNER]', '+CRUD', 'les propriétaires gardent la main'),
    rule(inList('AdminsTarget'), '+RUD', 'les administrateurs d’un fichier gèrent ses partages'),
    rule(ownShare, '+RUD', 'chacun gère les partages qu’il a ajoutés'),
    rule('(user.Email and rec.PersonL == user.Email.lower()) or (rec.PersonL == "@tous" and user.Access in [EDITOR, VIEWER]) or (rec.PersonL == "@editeurs" and user.Access in [EDITOR])',
      '+R', 'chacun lit les partages qui le concernent, catégories comprises'),
    // Mesuré (faits 55) : une colonne à formule déclenchée garde la valeur qu'on lui donne à la création, et `newRec` porte, à la création, celle que Grist
    // écrit ou celle qu'on a donnée : la règle exige que l'auteur et son rôle soient ceux de la personne.
    rule('user.Access in [EDITOR] and user.Email and newRec.Author and newRec.Author.lower() == user.Email.lower() and newRec.AuthorAccess == user.Access ' +
      'and newRec.Valid', '+C', 'tout éditeur peut ajouter une ligne, à son nom, à condition qu’elle soit valide : une ligne qui ne vaut rien est refusée'),
    rule('', '-CRUD', 'le reste est refusé'),
  ];
}
export const stampRules = (memo = 'l’auteur d’un partage est écrit par Grist, personne ne le change') => [rule('user.Access not in [OWNER]', '-U', memo)];

// Les six règles de « Partagé » pour une table de lignes par personne (contrats 11.4, point 2), de la première à la dernière ; chacune porte sa note, que Grist
// joint à son refus. Le partage les pose sur `GFS_Filing` : le dossier qu'une personne donne à un fichier dans « Moi » ouvre des droits (`GFS_Folder`), et
// n'importe quel éditeur pourrait sinon écrire la ligne de rangement d'une autre personne pour y ranger son fichier dans un dossier partagé.
export function sharedRules() {
  const own = 'user.Email and rec.User and rec.User.lower() == user.Email.lower()';
  return [
    { formula: 'user.Access in [OWNER]', rights: '+CRUD', memo: 'GFS : Partagé · les propriétaires gardent la main' },
    { formula: 'rec.User == "@document"', rights: '+R', memo: 'GFS : Partagé · la liste des apps du document se lit par tous' },
    { formula: own, rights: '+R', memo: 'GFS : Partagé · chacun lit son propre rangement' },
    { formula: `${own} and newRec.User.lower() == user.Email.lower()`, rights: '+CUD',
      memo: 'GFS : Partagé · chacun écrit son propre rangement, jamais celui d’un autre' },
    { formula: 'rec.User == "@sonde" and user.Email and rec.Address and rec.Address.lower() == user.Email.lower()', rights: '+CRD',
      memo: 'GFS : Partagé · la ligne-sonde de l’adresse' },
    { formula: '', rights: '-CRUD', memo: 'GFS : Partagé · le rangement d’une autre personne n’est pas à vous' },
  ];
}
// Les colonnes sans lesquelles ces règles ne s'écrivent pas (Grist refuse une formule qui nomme une colonne absente).
export const RANGEMENT_NEEDED = Object.freeze(['User', 'Address']);

const maxId = rows => rows.reduce((top, row) => Math.max(top, Number(row.id) || 0), 0);

// Les ressources et règles à écrire : une ressource par table (et une pour les colonnes écrites par Grist), les règles aux identifiants choisis, dans l'ordre
// (rulePos). Un groupe qui dit `into` (l'identifiant d'une ressource qui existe) ajoute ses règles à celle-ci, devant la première (`before` : son rulePos).
export function rulesActions(existing, groups) {
  let resource = maxId(existing.resources);
  let id = maxId(existing.rules);
  const actions = [];
  for (const { tableId, colIds, rules, into, before = 1 } of groups) {
    if (into === undefined) { resource += 1; actions.push(['AddRecord', '_grist_ACLResources', resource, { tableId, colIds }]); }
    rules.forEach((one, at) => actions.push(['AddRecord', '_grist_ACLRules', (id += 1), { resource: into === undefined ? resource : into,
      aclFormula: one.formula, permissionsText: one.rights, rulePos: into === undefined ? at + 1 : before - rules.length + at, memo: one.memo }]));
  }
  return actions;
}

const isBuiltIn = (item, map) => {
  const res = map.get(item.resource); return (!res || ((!res.tableId || res.tableId === '*') && (!res.colIds || res.colIds === '*'))) &&
  !String(item.aclFormula || '').trim() && (item.permissionsText ? !String(item.permissionsText).includes('-') : Number(item.permissions) === 63); };

// Retirer des règles précises (une table déjà partagée dont on repose les règles) : les règles, et les ressources qu'elles laissent vides.
function dropRules(existing, items) {
  const dropped = new Set(items.map(item => item.id));
  const emptied = [...new Set(items.map(item => item.resource))].filter(id => !existing.rules.some(item => item.resource === id && !dropped.has(item.id)));
  return [['BulkRemoveRecord', '_grist_ACLRules', [...dropped]], ...(emptied.length ? [['BulkRemoveRecord', '_grist_ACLResources', emptied]] : [])];
}

// Activer le partage : crée `GFS_Shares` (et `GFS_Files`, `GFS_Filing` s'ils manquent), ajoute les colonnes d'aide aux tables de fichiers (celles que
// GFS garde et celles des apps : `GFS_Author`, que Grist écrit à la création, en plus pour les apps), pose les règles. Rejoué quand une app a été ajoutée
// depuis (ou après un retrait), il ne complète que ce qui manque. `existing` : { resources, rules, tables, columns, targets, files: { table: [identifiants] }
// } ; `targets` : les tables de fichiers (`targetsOf`, js/sharing/sharing-model.js), celles des apps seulement si elles sont dans le document. Rend { ok: true,
// actions, firstRule, creates: [tables créées], adds: [colonnes ajoutées], legacy: nombre de fichiers déjà là, laissés lisibles de tous, appTables, skipped,
// extends } ou { ok: false, reason } : 'already' (tout est posé), 'foreign' (une règle d'un autre auteur sur une table de GFS). Une table d'app qui porte déjà
// une règle d'un autre auteur est laissée (`skipped`) : ce qu'elle protège est à elle.
// Les tables reçues d'un autre document, seules (js/sharing/received-protect.js) : une réception qui vient d'arriver dans un document déjà partagé n'attend pas
// la
// prochaine mise à jour du partage pour être protégée. { ok: true, actions }, ou { ok: false, reason } : 'inactive' (le partage n'est pas activé), 'already'.
export function planReceived(existing) {
  const view = sharingView(existing);
  if (!view.hasTable(SHARES_TABLE)) return { ok: false, reason: 'inactive' };
  const step = receivedStep(existing, view, SHARES_TABLE);
  if (!step.kinds.length) return { ok: false, reason: 'already' };
  return { ok: true, actions: [...step.actions, ...rulesActions(existing, step.groups)], tables: step.groups.map(group => group.tableId) };
}

export function planSharing(existing, filesColumns, targets = existing.targets || defaultTargets()) {
  const view = sharingView(existing);
  const shared = view.hasTable(SHARES_TABLE);
  if (!shared && [SHARES_TABLE, filesNames().table].some(view.foreign)) return { ok: false, reason: 'foreign' };
  const filing = view.filing();
  if (filing.foreign) return { ok: false, reason: 'foreign' };
  const picked = pickTargets(view, targets, shared);
  const { skipped, hadRules, todo, linked } = picked;
  const core = coreTables(view);
  const sharesRules = shared && view.mine(SHARES_TABLE).length > 0;
  // Les protections de l'audit du 25/11 (js/sharing/hardening.js) : celles qui manquent à un document déjà partagé se rattrapent avec le reste.
  const reposed = new Set(todo.filter(hadRules).map(target => target.table));
  const harden = hardeningPlan(existing, view, { targets: picked.here, isFiles: isFilesTarget, shares: SHARES_TABLE, shared, reposed, folderOf });
  const rest = upToDate({ shared, todo, linked, sharesRules, core, filing });
  if (rest && !harden.kinds.length) return { ok: false, reason: 'already' };
  const { actions, creates, adds } = structureActions(existing, view, filesColumns, { shared, core, filing, ...picked });
  // Les fichiers déjà rangés restent lisibles de tous ceux qui ont accès au document, comme avant l'activation (contrats 11.7, point 12) : un partage « tout le
  // document » par fichier ; les nouveaux fichiers ne sont lus que de leur auteur.
  const legacy = legacyKeys(existing, todo.filter(target => !hadRules(target)));
  if (legacy.length) actions.push(legacyAction(legacy));
  const map = byResource(existing);
  const appTables = todo.filter(target => !isFilesTarget(target)).map(target => target.table);
  return { ok: true, actions: [...actions, ...harden.actions, ...rulesActions(existing,
    [...ruleGroups({ sharesRules, core, todo, linked, filing }), ...harden.groups])],
    firstRule: existing.rules.every(item => isBuiltIn(item, map)), creates: [...creates, ...harden.creates], adds, hardening: harden.kinds, onlyHardening: rest,
      legacy: legacy.length, appTables,
      ...(linked.length ? { linkedTables: linked.map(({ link }) => link.table) } : {}),
    skipped, extends: shared, filing: !filing.covered };
}

// La reprise des formules de `GFS_Folder` d'un document déjà partagé, seule (js/sharing/upkeep-control.js, 11/12 : « bien plus fluide ») : celles des fichiers
// que leur app range elle-même, dont la table de rangement est là alors que la formule ne la lit pas. Rien d'autre n'est touché (ni règle, ni table, ni autre
// colonne) : ce sont des colonnes d'aide de GFS, et la personne a déjà accepté le partage. { ok: true, actions } ou { ok: false, reason } : 'inactive' (le
// partage n'est pas activé), 'already' (rien à reprendre).
export function appFolderPlan(existing, targets = existing.targets || defaultTargets()) {
  const view = sharingView(existing);
  if (!view.hasTable(SHARES_TABLE)) return { ok: false, reason: 'inactive' };
  const step = appFolderStep(existing, pickTargets(view, targets, true).here, new Set(), folderOf);
  return step.actions.length ? { ok: true, actions: step.actions } : { ok: false, reason: 'already' };
}

const isFilesTarget = target => target.prefix === `${FILES_APP}:`;
// La formule de `GFS_Folder` d'une cible, dans le jeu de noms de sa table (la reprise d'un document déjà partagé, js/sharing/app-folder.js).
const folderOf = target => helperColumns(target).find(item => item.id === inSet('GFS_Folder', target.set)).formula;

// Ce que le plan lit du document : ses tables et leurs colonnes, les règles de GFS (`mine`) et celles d'un autre auteur (`foreign`) sur une table.
function sharingView(existing) {
  const hasTable = name => existing.tables.some(row => row.tableId === name);
  const columnsOf = table => new Set(existing.columns.filter(col => col.parentId === (existing.tables.find(row => row.tableId === table) || {}).id).map(col =>
    col.colId));
  const mine = table => onTable(existing, table).filter(item => isSharingNote(item.memo));
  const foreign = table => onTable(existing, table).some(item => !isSharingNote(item.memo));
  // Le rangement : posé (une règle de GFS, celles de « Partagé » comprises), d'un autre auteur (GFS n'y touche pas), colonnes qui manquent aux règles.
  const filing = () => {
    const rules = onTable(existing, FILING_TABLE);
    const have = columnsOf(FILING_TABLE);
    return { covered: rules.some(item => isGfsNote(item.memo)), foreign: rules.length > 0 && !rules.some(item => isGfsNote(item.memo)),
      missing: hasTable(FILING_TABLE) ? RANGEMENT_NEEDED.filter(colId => !have.has(colId)) : [] };
  };
  // Une colonne est-elle une Référence vers `to` ? (les tables liées d'un fichier : leur colonne d'agenda)
  const refersTo = (table, colId, to) => existing.columns.some(col => col.parentId === (existing.tables.find(row => row.tableId === table) || {}).id &&
    col.colId === colId && String(col.type || '').toLowerCase() === `ref:${String(to).toLowerCase()}`);
  return { hasTable, columnsOf, mine, foreign, filing, refersTo };
}

// Les tables de fichiers à traiter : celles de GFS et des apps qui sont dans le document, sans celles qui portent une règle d'un autre auteur (`skipped`,
// laissées). `todo` : celles qui ne sont pas à jour. Une table de fichiers est à jour quand elle porte toutes les colonnes d'aide et la règle des refus (celle
// du lot 4) ; une table partagée avant, ou avant les groupes, est relue : formules d'aide reprises, règles reposées.
function pickTargets(view, plain, shared) {
  const { hasTable, columnsOf, mine, foreign } = view;
  // Chaque cible dans le jeu de noms que sa table porte (js/sharing/helper-names.js) : une table que Sync+ tient garde ses colonnes d'aide d'avant.
  // `filing` : le rangement de l'app, seulement si sa table est là avec ses colonnes (js/sharing/app-folder.js).
  const targets = plain.map(target => ({ ...target, set: helperSetOf([...columnsOf(target.table)]), filing: liveFiling(target.filing, view) }));
  const skipped = targets.filter(target => !isFilesTarget(target) && hasTable(target.table) && foreign(target.table)).map(target => target.table);
  const here = targets.filter(target => (isFilesTarget(target) ? (!shared || hasTable(target.table)) : hasTable(target.table)) &&
    !skipped.includes(target.table));
  const hadRules = target => hasTable(target.table) && mine(target.table).length > 0;
  const covered = target => hadRules(target) && helperColumns(target).every(helper => helper.id === DUP || columnsOf(target.table).has(helper.id)) &&
    mine(target.table).some(item => String(item.aclFormula || '').includes(inSet('GFS_Denied', target.set)));
  const linked = linkedOf(view, here, skipped);
  return { skipped, here, hadRules, todo: here.filter(target => !covered(target)), linked: linked.filter(item => !linkedCovered(view, item)) };
}

// Les tables communes : les groupes (un partage cible `#nom`), les espaces et leur placement, les notifications. `missing` : celles à créer ; `unruled` :
// celles qui sont là sans leurs règles.
function coreTables(view) {
  const core = [[GROUPS_TABLE, groupColumns, GROUP_PUBLIC, groupPublicRules, groupRules], [SPACES_TABLE, spaceColumns, 'Key,Name,Sees', null, spaceRules],
    [PLACE_TABLE, placeColumns, 'Target,Space,Folder,Sees', null, spaceRules], [NOTICES_TABLE, noticeColumns, null, null, noticeTableRules,
      noticeColumnGroups]];
  // Un placement d'avant les liens : ses deux colonnes de lien s'ajoutent (additif, rien ne se recharge).
  const have = view.columnsOf(PLACE_TABLE);
  return { missing: core.filter(([name]) => !view.hasTable(name)), unruled: core.filter(([name]) => view.hasTable(name) && view.mine(name).length === 0),
    placeMissing: view.hasTable(PLACE_TABLE) ? PLACE_LINK_COLUMNS.filter(colId => !have.has(colId)) : [] };
}

// Rien à faire : le partage est là, avec ses règles, toutes les tables de fichiers sont à jour et les tables communes sont posées.
const upToDate = ({ shared, todo, linked, sharesRules, core, filing }) => shared && !todo.length && !linked.length && sharesRules && !core.missing.length &&
  !core.unruled.length &&
  !core.placeMissing.length && filing.covered;

// Les tables et les colonnes à poser, dans l'ordre où Grist les veut : les tables communes en tête (les groupes d'abord : les colonnes d'aide qui les lisent
// viennent après), les tables de fichiers à créer (la dernière en tête), la table de rangement, puis la table de partages (ou la formule de ses
// administrateurs) et les colonnes d'aide ajoutées. `creates` : les tables créées ; `adds` : les colonnes ajoutées.
function structureActions(existing, view, filesColumns, { shared, here, hadRules, todo, linked, core, filing }) {
  const actions = []; const creates = []; const adds = [];
  // Les colonnes que les règles du rangement nomment, ajoutées d'abord si elles manquent.
  for (const colId of filing.missing) {
    actions.push(['AddColumn', FILING_TABLE, colId, { ...FILING_COLUMNS.find(column => column.id === colId), id: undefined }]);
    adds.push(`${FILING_TABLE}.${colId}`);
  }
  // Les colonnes de lien du placement, avant les formules d'aide des fichiers qui les lisent (`GFS_Seen`).
  for (const colId of core.placeMissing) { actions.push(['AddColumn', PLACE_TABLE, colId, { type: 'Text' }]); adds.push(`${PLACE_TABLE}.${colId}`); }
  if (!shared) { actions.push(['AddTable', SHARES_TABLE, shareColumns(here)]); creates.push(SHARES_TABLE); }
  else if (todo.length) actions.push(['ModifyColumn', SHARES_TABLE, 'AdminsBase',
    { formula: shareColumns(here).find(item => item.id === 'AdminsBase').formula }]);
  // Une fois le partage actif, un éditeur n'ajoute un fichier qu'à son nom : GFS doit connaître son adresse, qu'il ne lit que par la sonde de `GFS_Filing`
  // (js/files/rangement.js). Sans cette table, son PDF serait refusé (mesuré, labo/run-partager-fenetre.mjs) : le partage la crée avec le reste, et la question
  // le dit.
  if (!view.hasTable(FILING_TABLE)) { actions.unshift(['AddTable', FILING_TABLE, FILING_COLUMNS.map(column => ({ ...column }))]); creates.push(FILING_TABLE); }
  for (const target of todo) {
    if (!view.hasTable(target.table)) {
      actions.unshift(['AddTable', target.table, [...filesColumns, ...helperColumns(target)]]); creates.push(target.table); continue; }
    const step = helperActions(existing, view, target, hadRules(target));
    actions.push(...step.actions);
    adds.push(...step.adds);
  }
  // Les tables liées : les listes du fichier recopiées (après les colonnes d'aide du fichier, que leurs formules lisent), sous les mêmes noms.
  for (const { target, link } of linked) {
    const have = view.columnsOf(link.table);
    for (const column of linkedColumns(link, text => inSet(text, target.set)).filter(item => !have.has(item.id))) {
      actions.push(['AddColumn', link.table, column.id, { type: column.type, isFormula: true, formula: column.formula }]);
      adds.push(`${link.table}.${column.id}`);
    }
  }
  for (const [name, columns] of [...core.missing].reverse()) actions.unshift(['AddTable', name, columns()]);
  creates.push(...core.missing.map(([name]) => name));
  return { actions, creates, adds };
}

// Une table de fichiers déjà là : ses colonnes d'aide manquantes ; si elle était déjà partagée (`hadRules`), ses formules d'aide d'avant sont reprises (après
// les colonnes ajoutées) et ses règles d'avant retirées pour être reposées.
function helperActions(existing, view, target, hadRules) {
  const have = view.columnsOf(target.table);
  const missing = helperColumns(target).filter(helper => !have.has(helper.id));
  const actions = missing.flatMap(helper => addColumnActions(target, helper, have));
  const adds = missing.map(helper => `${target.table}.${helper.id}`);
  if (!hadRules) return { actions, adds };
  const formulas = helperColumns(target).filter(helper => helper.isFormula && have.has(helper.id)).map(helper =>
    ['ModifyColumn', target.table, helper.id, { formula: helper.formula }]);
  return { actions: [...actions, ...formulas, ...dropRules(existing, view.mine(target.table))], adds };
}

// Une colonne d'aide à ajouter. Les PDF d'avant : l'auteur est repris de la colonne d'auteur (`Author`, `Auteur` dans un document d'avant ; une colonne à
// formule qu'on rend ordinaire garde ses valeurs, mesuré le 09/11), puis la formule de création reprend (`user.Email`, pour les nouvelles lignes seulement).
function addColumnActions(target, helper, have) {
  const authorColumn = filesNames().author;
  const stamp = inSet(STAMP, target.set);
  if (isFilesTarget(target) && helper.id === stamp && have.has(authorColumn)) {
    return [['AddColumn', target.table, stamp, { type: 'Text', isFormula: true, formula: `$${authorColumn}` }],
      ['ModifyColumn', target.table, stamp, { isFormula: false, formula: helper.formula, recalcWhen: 0, recalcDeps: null }]];
  }
  return [['AddColumn', target.table, helper.id, { ...helper, id: undefined }]];
}

// Les clés des fichiers déjà rangés des tables qui n'étaient pas encore partagées (`existing.files` par table, ou `fileIds` pour les fichiers de GFS).
function legacyKeys(existing, targets) {
  const keysOf = target => ((existing.files && existing.files[target.table]) || (isFilesTarget(target) ? existing.fileIds : null) ||
    []).map(String).map(one => `${target.prefix}${one}`);
  return targets.flatMap(keysOf);
}

const legacyAction = keys => ['BulkAddRecord', SHARES_TABLE, keys.map(() => null),
  { Target: keys, Person: keys.map(() => CATEGORIES.tous), Right: keys.map(() => 'lecture'), Download: keys.map(() => true) }];

// Les règles à poser, par ressource : celles de la table de partages (si elles manquent), des tables communes qui n'en ont pas, puis de chaque table de
// fichiers à faire.
function ruleGroups({ sharesRules, core, todo, linked, filing }) {
  return [
    ...(sharesRules ? [] : [{ tableId: SHARES_TABLE, colIds: 'Author,AuthorAccess', rules: stampRules() },
      { tableId: SHARES_TABLE, colIds: '*', rules: shareRules() }]),
    ...[...core.missing, ...core.unruled].flatMap(([name, , publicColumns, publicRules, tableRules, groups]) =>
      [...(publicRules ? [{ tableId: name, colIds: publicColumns, rules: publicRules() }] : []),
        ...(groups ? groups().map(group => ({ tableId: name, ...group })) : []),
        { tableId: name, colIds: '*', rules: tableRules() }]),
    ...todo.flatMap(target => [...(target.stamped ? [{ tableId: target.table, colIds: inSet(STAMP, target.set),
      rules: stampRules('l’auteur d’un fichier est écrit par Grist, personne ne le change') }] : []),
      { tableId: target.table, colIds: '*', rules: fileRules(target) }]),
    ...linked.map(({ target, link }) => ({ tableId: link.table, colIds: '*', rules: linkedTableRules(target) })),
    ...(filing.covered ? [] : [{ tableId: FILING_TABLE, colIds: '*', rules: sharedRules() }]),
  ];
}

// Retirer le partage : les règles de GFS (note « GFS : Partages ») et leurs ressources. Les tables et les colonnes d'aide restent (rien d'une donnée ne
// s'efface) ; plus aucune règle ne les lit.
export function planUnsharing(existing) {
  const mine = existing.rules.filter(item => isSharingNote(item.memo));
  if (!mine.length) return { ok: false, reason: 'none' };
  const dropped = new Set(mine.map(item => item.id));
  const emptied = [...new Set(mine.map(item => item.resource))].filter(id => !existing.rules.some(item => item.resource === id && !dropped.has(item.id)));
  return { ok: true, actions: [['BulkRemoveRecord', '_grist_ACLRules', [...dropped]],
    ...(emptied.length ? [['BulkRemoveRecord', '_grist_ACLResources', emptied]] : [])] };
}

export const sharingActive = tables => tables.some(row => row.tableId === SHARES_TABLE);

// La ligne d'un partage à écrire : le droit, la personne (adresse ou catégorie), la fin d'accès éventuelle (secondes, 'Date' de Grist). L'auteur est écrit par
// Grist.
export function shareRecord({ target, who, right, download = false, end = null }) {
  const cleaned = String(who ?? '').trim();
  if (!target || !cleaned || !RIGHTS.includes(right)) return null;
  if (right === 'admin' && cleaned.startsWith('@')) return null; // l'administration est celle d'une personne ou d'un groupe, jamais d'une catégorie
  if (right === 'aucun' && cleaned.startsWith('@')) return null; // « Aucun accès » vise une personne ou un groupe, jamais une catégorie
  return { Target: target, Person: cleaned, Right: right, Download: Boolean(download), End: end ?? null };
}

// Ce que dit la table de partages d'une cible, pour la fenêtre : les lignes qui la visent (la racine `*` et, pour un fichier placé dans un espace, l'espace et
// ses dossiers : `extras` = [{ kind, name, target }], marquées héritées), triées, avec leur validité.
export function sharesOf(rows, target, extras = []) {
  // `target` : la cible, ou les cibles qui désignent le même dossier (un dossier de « Moi » : par son numéro de ligne et, pour un partage ancien, par son
  //   chemin) ; `extra.target` de même.
  const own = [].concat(target);
  const origin = row => (row.Target === ROOT ? { kind: 'root' } : extras.find(item => [].concat(item.target).includes(row.Target)) || null);
  return rows.filter(row => own.includes(row.Target) || origin(row)).map(row => ({
    id: row.id, who: String(row.Person || ''), right: row.Right, download: Boolean(row.Download), end: row.End || null,
      inherited: !own.includes(row.Target),
      from: own.includes(row.Target) ? null : origin(row), valid: row.Valid !== false, active: row.Active !== false, author: String(row.Author || ''),
  })).sort((a, b) => Number(a.inherited) - Number(b.inherited) || a.who.localeCompare(b.who));
}

// Un nom de groupe se tape dans la fenêtre : sans `@` ni `#` au début, ni retour à la ligne, 60 signes au plus. Rend le nom propre ou null.
export function groupName(text) {
  const name = String(text ?? '').replace(/\s+/g, ' ').trim();
  return name && name.length <= 60 && !/^[@#]/.test(name) ? name : null;
}

// Les groupes pour la fenêtre : { id, name, count, source (la table lue, ou ''), here (les adresses tapées dans GFS), org (le niveau de l'organigramme, ou
// null), members (les adresses : un propriétaire seul les lit) }, triés par nom. Un éditeur ne lit que le nom, le nombre et la source.
export const groupsOf = rows => (rows || []).map(row => ({ id: row.id, name: String(row.Name || ''), count: Number(row.Count) || 0,
  source: isOrgSource(row.Source) ? '' : String(row.Source || ''), here: String(row.People || ''), org: orgOf(row),
  members: membersOf(row.Members) }))
  .filter(group => group.name).sort((a, b) => a.name.localeCompare(b.name));

// Les adresses d'un groupe : Grist rend une liste avec sa lettre « L » en tête (`['L', 'a@x', 'b@y']`) ; seul un propriétaire les lit, un éditeur n'a rien.
const membersOf = cell => (Array.isArray(cell) ? cell.slice(cell[0] === 'L' ? 1 : 0).filter(item => typeof item === 'string') : []);

// Le nœud qu'un groupe de l'organigramme lit : { table, email, node, scope ('below' | 'only') }, ou null (un groupe tapé ou lu d'une table). Un éditeur ne lit
// pas `Node` : le groupe est dit de l'organigramme sans son nœud.
function orgOf(row) {
  if (!isOrgSource(row.Source)) return null;
  return { table: String(row.Source).slice(ORG_PREFIX.length), email: String(row.SourceEmail || ''), node: String(row.Node || ''),
    scope: row.Scope === 'only' ? 'only' : 'below' };
}

// La ligne d'un groupe : tapé dans GFS (`people` : les adresses) ou lu d'une table (`source` : { table, email, group }, identifiants Grist vérifiés). Null si
// le nom ou un identifiant ne vaut rien.
export function groupRecord({ name, people = '', source = null, org = null }) {
  const clean = groupName(name);
  if (!clean) return null;
  if (org) {
    if (![org.table, org.email].every(isIdent) || !org.node) return null;
    return { Name: clean, People: '', Source: `${ORG_PREFIX}${org.table}`, SourceEmail: org.email, SourceGroup: '', Node: org.node,
      Scope: org.scope === 'only' ? 'only' : '' };
  }
  if (!source) return { Name: clean, People: String(people || '').trim(), Source: '', SourceEmail: '', SourceGroup: '' };
  if (![source.table, source.email, source.group].every(isIdent)) return null;
  return { Name: clean, People: '', Source: source.table, SourceEmail: source.email, SourceGroup: source.group };
}

// L'ajout d'un groupe lu d'une table : la formule de `Members` relue avec toutes les sources (celles d'avant et la nouvelle), puis la ligne.
export function planGroupAdd(rows, record) {
  if (!record) return { ok: false, reason: 'invalid' };
  if ((rows || []).some(row => String(row.Name || '').trim().toLowerCase() === record.Name.toLowerCase())) return { ok: false, reason: 'exists' };
  const actions = [];
  const all = [...(rows || []), record];
  if (record.Source) actions.push(...planGroupSources(sourcesOf(all), orgSourcesOf(all)).actions);
  actions.push(['AddRecord', GROUPS_TABLE, null, record]);
  return { ok: true, actions };
}

// L'ajout d'un groupe de l'organigramme : les colonnes `Node` et `Scope` d'abord quand la table des groupes les ignore (`have` : les colonnes qu'elle porte ;
// ne jamais écrire une colonne absente), la formule des membres relue avec cet annuaire, puis la ligne. { ok, actions, adds } ou { ok: false, reason }.
export function planGroupOrg(rows, record, have = new Set()) {
  if (!record || !record.Node) return { ok: false, reason: 'invalid' };
  const adds = GROUP_ORG_COLUMNS.filter(colId => !have.has(colId));
  const plan = planGroupAdd(rows, record);
  if (!plan.ok) return plan;
  return { ok: true, adds, actions: [...adds.map(colId => ['AddColumn', GROUPS_TABLE, colId, { type: 'Text' }]), ...plan.actions] };
}

// Lire les groupes d'une table du document : un groupe par valeur distincte de la colonne des groupes (`names`), les noms pris ou douteux laissés. Rend { ok,
// actions, added, skipped } ou { ok: false, reason }.
export function planGroupsRead(rows, source, names) {
  if (!source || ![source.table, source.email, source.group].every(isIdent)) return { ok: false, reason: 'invalid' };
  const taken = new Set((rows || []).map(row => String(row.Name || '').trim().toLowerCase()));
  const fresh = [];
  for (const name of [...new Set((names || []).map(groupName).filter(Boolean))]) {
    if (taken.has(name.toLowerCase())) continue;
    taken.add(name.toLowerCase());
    fresh.push(groupRecord({ name, source }));
  }
  const skipped = new Set((names || []).map(item => String(item ?? '').trim()).filter(Boolean)).size - fresh.length;
  if (!fresh.length) return { ok: false, reason: 'none', skipped };
  return { ok: true, added: fresh.length, skipped, actions: [...planGroupSources(sourcesOf([...(rows || []), ...fresh]), orgSourcesOf(rows)).actions,
    ['BulkAddRecord', GROUPS_TABLE, fresh.map(() => null), Object.fromEntries(Object.keys(fresh[0]).map(key => [key, fresh.map(record => record[key])]))]] };
}

// ---------- les espaces, vus par les écrans (lot 4b) ----------

// La clé d'un espace d'après son nom : minuscules, sans accent, tirets ; unique parmi `taken`. Rend '' si le nom ne donne rien.
export function spaceKey(name, taken = []) {
  const base = String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!base) return '';
  const used = new Set(taken);
  let key = base;
  for (let at = 2; used.has(key); at += 1) key = `${base}-${at}`;
  return key;
}

// Les espaces pour la fenêtre : { id, key, name, people (qui y a accès), groups: [{ id (la ligne de partage), group, right }] }, triés par nom. `shares` : les
// lignes de GFS_Shares.
export function spacesOf(spaceRows, shareRows) {
  return (spaceRows || []).filter(row => row.Key && row.Name).map(row => ({
    id: row.id, key: String(row.Key), name: String(row.Name), people: Array.isArray(row.Sees) ? row.Sees.filter(item => typeof item === 'string').length : 0,
    groups: (shareRows || []).filter(share => share.Target === spaceTarget(row.Key) &&
      isGroup(share.Person)).map(share => ({ id: share.id, group: String(share.Person).slice(1), right: share.Right })),
  })).sort((a, b) => a.name.localeCompare(b.name));
}

// Les lignes de partage qui visent un espace (`espace:<clé>`) ou un de ses dossiers (`dossier:<clé>/…`) et les lignes de placement rangées dans sa clé : ce qui
// n'a de sens que tant que l'espace existe. `Valid` ne dépend pas de l'existence de la cible, et la clé d'un espace recréé sous le même nom est la même : ces
// lignes restées sans espace vaudraient pour lui (labo/run-espace-supprime.mjs).
export function aimedAtSpace(key, shareRows, placeRows) {
  const mine = target => target === spaceTarget(key) || String(target).startsWith(`dossier:${key}/`);
  return { shares: (shareRows || []).filter(share => mine(share.Target)).map(share => share.id),
    places: (placeRows || []).filter(place => place.Space === key).map(place => place.id) };
}
const removals = ({ shares, places }) => [...(shares.length ? [['BulkRemoveRecord', SHARES_TABLE, shares]] : []),
  ...(places.length ? [['BulkRemoveRecord', PLACE_TABLE, places]] : [])];

// Créer un espace : la ligne, et la personne qui le crée y entre (écriture : elle le voit, y range des fichiers ; sans cela un espace neuf est « vide de
// monde » et on ne l'y retrouve pas) ; aucun groupe n'y entre tant qu'on ne l'a pas dit. `creator` : l'adresse de la personne, ou rien. Refuse un nom vide ou
// déjà pris. `rest` : les lignes de partage et de placement, lues juste avant d'écrire ({ shareRows, placeRows }) ; celles qui visent déjà la clé (les restes
// d'un espace supprimé avant la correction, ou posés pendant qu'une fenêtre était ouverte) partent dans la même écriture : un espace neuf ne reprend aucun
// droit.
export function planSpaceAdd(spaceRows, name, creator = '', rest = {}) {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 60) return { ok: false, reason: 'invalid' };
  if ((spaceRows || []).some(row => String(row.Name || '').trim().toLowerCase() === clean.toLowerCase())) return { ok: false, reason: 'exists' };
  const key = spaceKey(clean, (spaceRows || []).map(row => row.Key));
  if (!key) return { ok: false, reason: 'invalid' };
  const member = shareRecord({ target: spaceTarget(key), who: String(creator ?? '').trim().toLowerCase(), right: 'ecriture' });
  return { ok: true, key, actions: [...removals(aimedAtSpace(key, rest.shareRows, rest.placeRows)),
    ['AddRecord', SPACES_TABLE, null, { Key: key, Name: clean }],
    ...(member ? [['AddRecord', SHARES_TABLE, null, member]] : [])] };
}

// Supprimer un espace : sa ligne, les partages de l'espace et de ses dossiers, et les placements (les fichiers restent, simplement hors de l'espace). Les
// lignes de partage et de placement sont celles que l'appelant vient de lire (jamais l'état d'une fenêtre ouverte depuis un moment : un partage posé
// entre-temps resterait sans espace) ; `spaceIds` : les lignes de `GFS_Spaces` qui portent la clé, lues en même temps (aucune quand l'espace a déjà été
// supprimé ailleurs : les restes partent quand même).
export function planSpaceRemove(space, shareRows, placeRows, spaceIds = [space && space.id]) {
  if (!space) return { ok: false, reason: 'none' };
  const rows = spaceIds.filter(id => id !== undefined && id !== null);
  return { ok: true, actions: [...removals(aimedAtSpace(space.key, shareRows, placeRows)),
    ...(rows.length === 1 ? [['RemoveRecord', SPACES_TABLE, rows[0]]] : []), ...(rows.length > 1 ? [['BulkRemoveRecord', SPACES_TABLE, rows]] : [])] };
}

// Donner à un groupe un rôle dans l'espace (lecture ou écriture), le changer ou le retirer (`right` null). L'administration d'un espace n'est pas encore donnée
// à un groupe.
export function planSpaceGroup(space, shareRows, group, right) {
  const name = String(group ?? '').replace(/^#/, '');
  if (!space || !name) return { ok: false, reason: 'invalid' };
  const current = (shareRows || []).find(share => share.Target === spaceTarget(space.key) && String(share.Person) === `${GROUP_PREFIX}${name}`);
  if (!right) return current ? { ok: true, actions: [['RemoveRecord', SHARES_TABLE, current.id]] } : { ok: true, actions: [] };
  if (!['lecture', 'ecriture'].includes(right)) return { ok: false, reason: 'invalid' };
  if (current) return { ok: true, actions: [['UpdateRecord', SHARES_TABLE, current.id, { Right: right }]] };
  return { ok: true, actions: [['AddRecord', SHARES_TABLE, null, shareRecord({ target: spaceTarget(space.key), who: `${GROUP_PREFIX}${name}`, right })]] };
}

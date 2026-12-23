// « Accès d'une personne » (22/12, demande du porteur : « un endroit où, en tant qu'admin, je choisis une personne et je vois tous les groupes, espaces et
// "Partagés avec moi" qui pointent sur elle ») : ce que GFS sait des accès d'UNE adresse, d'après les lignes qu'il a lues. Du code pur : rien ne se lit ni ne
// s'écrit ici (js/sharing/people-control.js lit, js/sharing/people-window.js dessine, js/sharing/people-plan.js écrit). Rien ne se calcule non plus qui serait
// à Grist : le droit qui s'applique à un fichier reste celui que ses colonnes d'aide disent ; cet écran liste les LIGNES qui visent la personne, et dit d'où
// chacune vient.
//
// Six sortes d'accès : un groupe tapé dans GFS, un groupe lu d'une table ou de l'organigramme (GFS n'y écrit pas), un espace (par l'adresse ou par un groupe),
// un partage reçu (« Partagés avec moi », un dossier de « Moi » donné), les fichiers et dossiers de « Moi » que la personne a créés, et ce qu'elle a donné
// elle-même. Ce que chaque personne qui ouvre l'écran lit est celui de Grist (mesuré, labo/run-acces-personne-lecture.mjs) : GFS ne l'élargit jamais.

import { ROOT, PERSONAL_PREFIX } from './sharing-model.js';
import { isGfsNote } from './rules-notes.js';

const lower = value => String(value ?? '').trim().toLowerCase();
const RANK = Object.freeze({ lecture: 1, ecriture: 2, admin: 3 });
export const rankOf = right => RANK[right] || 0;
// Le droit le plus fort de deux (le plus large gagne : c'est la règle de Grist à précision égale).
export const stronger = (a, b) => (rankOf(b) > rankOf(a) ? b : a);
const bestOf = lines => lines.reduce((top, line) => stronger(top, line.right), '');
const positive = line => rankOf(line.right) > 0;

// Ce que vise une cible de `GFS_Shares` : la racine, un espace, un dossier d'espace, un dossier de « Moi » (par son chemin ou par le numéro de sa ligne d'état,
// js/sharing/folder-identity.js) ou un fichier (`app:numéro`).
export function parseTarget(target) {
  const text = String(target ?? '');
  if (text === ROOT) return { kind: 'root' };
  if (text.startsWith(PERSONAL_PREFIX)) {
    const rest = text.slice(PERSONAL_PREFIX.length);
    const at = rest.indexOf('/');
    const tail = at < 0 ? '' : rest.slice(at + 1);
    const owner = lower(at < 0 ? rest : rest.slice(0, at));
    return tail.startsWith('/') ? { kind: 'moi', owner, id: tail.slice(1), path: '' } : { kind: 'moi', owner, id: '', path: tail };
  }
  if (text.startsWith('espace:')) return { kind: 'space', space: text.slice('espace:'.length) };
  if (text.startsWith('dossier:')) {
    const rest = text.slice('dossier:'.length);
    const at = rest.indexOf('/');
    return { kind: 'folder', space: at < 0 ? rest : rest.slice(0, at), path: at < 0 ? '' : rest.slice(at + 1) };
  }
  return { kind: 'file' };
}

// Une ligne de `GFS_Shares` pour l'écran : ses colonnes sous leurs noms de code, et ce que sa cible vise.
export function lineOf(row) {
  return { id: row.id, target: String(row.Target ?? ''), who: String(row.Person ?? '').trim(), whoL: lower(row.PersonL || row.Person),
    right: String(row.Right ?? ''),
    download: Boolean(row.Download), end: row.End || null, author: lower(row.Author), authorOwner: row.AuthorOwner === true, valid: row.Valid !== false,
    active: row.Active !== false, ...parseTarget(row.Target) };
}

// Ce que la personne qui ouvre l'écran y administre : `{ kind: 'document' }` (une ligne `*` en administration), `{ kind: 'spaces', keys }` (une ligne par
// espace) ou null. Un propriétaire n'en a pas besoin (il fait tout). Seules les lignes valides et en cours comptent ; une administration reçue par un groupe ne
// se voit pas (Grist ne dit pas à un éditeur qui est dans un groupe).
export function adminScope(rows, me) {
  const who = lower(me);
  if (!who) return null;
  const keys = new Set();
  let document = false;
  for (const row of rows || []) {
    if (lower(row.PersonL || row.Person) !== who || row.Right !== 'admin' || row.Valid === false || row.Active === false) continue;
    const target = parseTarget(row.Target);
    if (target.kind === 'root') document = true;
    else if (target.kind === 'space') keys.add(target.space);
  }
  if (document) return { kind: 'document' };
  return keys.size ? { kind: 'spaces', keys: [...keys].sort() } : null;
}

// Les lignes que la personne qui ouvre l'écran a le droit de voir : toutes pour un propriétaire ou un administrateur du document, celles de ses espaces
// (l'espace lui-même et ses dossiers, `dossier:<clé>/…` : js/sharing/admins-step.js, 23/12) pour un administrateur d'espace.
export function inScope(scope, line) {
  if (!scope || scope.kind !== 'spaces') return true;
  return (line.kind === 'space' || line.kind === 'folder') && scope.keys.includes(line.space);
}

// Les règles d'accès écrites à la main qui citent l'adresse de la personne : les tables qu'elles visent (« * » : toutes). Lues, jamais modifiées ni retirées
// par
// GFS : une règle d'un autre auteur n'est pas la sienne. `raw` : { resources, rules } tels que `RightsReader.raw` les rend (un propriétaire seul les lit).
export function handRulesOf(raw, person) {
  const me = lower(person);
  if (!me || !raw) return [];
  const resources = new Map((raw.resources || []).map(row => [row.id, row]));
  const tables = new Set();
  for (const rule of raw.rules || []) {
    if (isGfsNote(rule.memo) || !String(rule.aclFormula || '').toLowerCase().includes(me)) continue;
    const resource = resources.get(rule.resource);
    tables.add(resource && resource.tableId ? String(resource.tableId) : '*');
  }
  return [...tables].sort();
}

const seesOf = row => (Array.isArray(row && row.Sees) ? row.Sees.filter(item => typeof item === 'string' && item !== 'L').map(lower) : []);

// Les groupes de la personne : { id, name, origin ('typed' | 'table' | 'org' | 'poste'), source, org, count, opens (les lignes de partage que ce groupe porte)
// }.
function groupViews(memberOf, lines) {
  return memberOf.map(group => {
    const own = lines.filter(line => line.whoL === `#${lower(group.name)}` && positive(line));
    const origin = group.org ? 'org' : (group.poste ? 'poste' : (group.source ? 'table' : 'typed'));
    const source = group.org ? group.org.table : (group.poste ? group.poste.table : group.source);
    return { id: group.id, name: group.name, origin, source, org: group.org, count: group.count, opens: own.length };
  });
}

// Un espace de la personne : la ligne à son adresse, les groupes qui l'y font entrer (des lignes), l'exception « Aucun accès » s'il y en a une, les dossiers
// de l'espace qui lui sont donnés. `unknownVia` : elle y entre (l'espace la voit) sans ligne à son adresse ni groupe connu : un groupe, que cet écran ne lit
// pas (les adresses d'un groupe ne se lisent que des propriétaires) ; `candidates` : les groupes qui ouvrent l'espace.
function spaceView(key, ctx) {
  const { lines, me, via, rows, membersKnown } = ctx;
  const mine = line => line.whoL === me || via.has(line.whoL);
  const here = lines.filter(line => (line.kind === 'space' || line.kind === 'folder') && line.space === key);
  const onSpace = here.filter(line => line.kind === 'space');
  const direct = onSpace.find(line => line.whoL === me && positive(line)) || null;
  const through = onSpace.filter(line => via.has(line.whoL) && positive(line));
  const row = rows.get(key);
  const seen = row ? seesOf(row).includes(me) : null;
  const candidates = membersKnown ? [] : onSpace.filter(line => line.whoL.startsWith('#') && positive(line)).map(line => line.who.slice(1));
  return { key, name: row && row.Name ? String(row.Name) : key, right: bestOf([...(direct ? [direct] : []), ...through]), direct, through,
    exception: onSpace.find(line => line.whoL === me && line.right === 'aucun') || null,
    folders: here.filter(line => line.kind === 'folder' && mine(line) && positive(line)), seen, candidates,
    unknownVia: !membersKnown && seen === true && !direct && !through.length && candidates.length > 0 };
}

const spaceKeys = ({ lines, me, via, rows }) => {
  const keys = new Set(lines.filter(line => (line.kind === 'space' || line.kind === 'folder') &&
    (line.whoL === me || via.has(line.whoL))).map(line => line.space));
  for (const [key, row] of rows) if (seesOf(row).includes(me)) keys.add(key);
  return [...keys];
};

// Ce que la personne a créé (les fichiers que `created` liste) : combien, combien sont donnés à d'autres, dans quels dossiers de « Moi » ou espaces, et les
// dossiers de « Moi » qu'elle a donnés.
function createdView(created, lines, me) {
  const keys = new Set(created.map(file => file.key));
  const shared = new Set(lines.filter(line => line.kind === 'file' && keys.has(line.target) && line.whoL !== me && positive(line)).map(line => line.target));
  const inSpaces = {};
  for (const file of created.filter(item => item.space)) inSpaces[file.space] = (inSpaces[file.space] || 0) + 1;
  const loose = created.filter(file => !file.space);
  const moiShared = new Set(lines.filter(line => line.kind === 'moi' && line.owner === me && positive(line)).map(line => line.target));
  return { count: created.length, shared: shared.size, folders: new Set(loose.map(file => file.folder).filter(Boolean)).size, inSpaces,
    sharedFolders: moiShared.size, inMoi: loose.length };
}

// Un partage reçu : la ligne, le nom de ce qu'elle ouvre (celui que GFS connaît du fichier ou du dossier, sinon sa clé), de qui il vient.
function receivedView(line, names) {
  const name = line.kind === 'root' ? '' : (line.kind === 'moi' ? names.folder(line.owner, line) : names.file(line.target)) || line.path || line.target;
  return { id: line.id, target: line.target, kind: line.kind, name, owner: line.owner || '', right: line.right, by: line.author, end: line.end,
    download: line.download,
    line };
}

// Le nom d'une cible pour une ligne de l'écran : l'espace (son nom, ou sa clé), le dossier d'un espace, le dossier de « Moi », le fichier (le nom que GFS lui
// connaît, ou sa clé).
export function labelOf(line, names, rows) {
  const space = key => (rows.get(key) && rows.get(key).Name ? String(rows.get(key).Name) : key);
  if (line.kind === 'root') return '*';
  if (line.kind === 'space') return space(line.space);
  if (line.kind === 'folder') return `${space(line.space)}/${line.path}`;
  return (line.kind === 'moi' ? names.folder(line.owner, line) : names.file(line.target)) || line.target;
}

const noNames = Object.freeze({ file: () => '', folder: () => '' });

// Les accès de `person`. Entrée : `shares` (les lignes lues de `GFS_Shares`), `groups` (`groupsOf`, js/sharing/sharing-model.js), `membersKnown` (vrai pour
// un propriétaire : lui seul lit les adresses d'un groupe), `spaces` (les lignes de `GFS_Spaces`), `scope` (null : propriétaire ; `adminScope` sinon),
// `created` (les fichiers dont elle est l'auteur : { key, space, folder }), `names` ({ file(clé), folder(propriétaire, ligne) } : les noms que GFS connaît),
// `raw` (les règles d'accès d'un propriétaire : celles que la personne cite à la main).
export function accessOf({ person, shares = [], groups = [], membersKnown = false, spaces = [], scope = null, created = [], names = noNames, raw = null }) {
  const me = lower(person);
  const lines = (shares || []).map(lineOf).filter(line => inScope(scope, line));
  const memberOf = membersKnown ? groups.filter(group => group.members.includes(me)) : [];
  const via = new Set(memberOf.map(group => `#${lower(group.name)}`));
  const rows = new Map((spaces || []).filter(row => row.Key).map(row => [String(row.Key), row]));
  const ctx = { lines, me, via, rows, membersKnown };
  const own = lines.filter(line => line.whoL === me);
  return { person: me, scope, membersKnown,
    groups: groupViews(memberOf, lines),
    spaces: spaceKeys(ctx).map(key => spaceView(key, ctx)).filter(view => !scope || scope.kind !== 'spaces' || scope.keys.includes(view.key))
      .sort((a, b) => a.name.localeCompare(b.name)),
    received: own.filter(line => ['file', 'moi', 'root'].includes(line.kind) && positive(line) && line.author !== me && line.owner !== me)
      .map(line => receivedView(line, names)),
    exceptions: own.filter(line => line.right === 'aucun'),
    given: lines.filter(line => line.author === me && line.whoL !== me && !(line.kind === 'moi' && line.owner === me))
      .map(line => ({ ...line, label: labelOf(line, names, rows) })),
    created: createdView(created, lines, me), handRules: handRulesOf(raw, me) };
}

// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : « Tout transférer à… » et « Retirer tous ses accès… ». Du code pur : le plan dit TOUT
// ce qui s'écrit (une seule `applyUserActions`, tout passe ou rien ne passe) et de quoi l'aperçu parle ; rien ne se lit ni ne s'écrit ici
// (js/sharing/transfer-control.js lit et écrit). Règles tenues :
//   - l'auteur d'un partage ne se réécrit pas : transférer, c'est changer `Person` (ou `Target` pour un dossier de « Moi ») ; ce que la personne a donné se
//   garde
//     tel quel ou se retire, au choix. Seule exception : un partage de dossier de « Moi » qu'un éditeur avait écrit passe au nom de qui fait la reprise (sans
//     cela
//     il ne vaudrait plus, le dossier étant à un autre) ;
//   - une ligne « Aucun accès » n'est pas un accès : elle reste ; une ligne en conflit (une exception d'un seul côté) reste et se liste ;
//   - un groupe lu d'une table, de l'organigramme ou d'un poste ne s'écrit pas ici : il se liste « à faire ailleurs » ;
//   - les fichiers passent par leur auteur (`GFS_Author`, et l'auteur affiché des PDF de GFS quand c'était le sien) et par leur rangement dans « Moi »
//   (`GFS_Filing`) ;
//     les dossiers de « Moi » gardent leur numéro de ligne, donc leurs partages par numéro ; ceux par chemin changent d'adresse.

import { Ops } from './transfer-ops.js';
import { GROUPS_TABLE, PERSONAL_PREFIX, SHARES_TABLE, STAMP, groupsOf } from './sharing-model.js';
import { aliased, helperSetOf, inSet } from './helper-names.js';
import { FILES_APP, filesNamesOfColumns } from '../files/gfs-files.js';
import { authorTargets } from './authorless.js';
import { lineOf, rankOf, stronger } from './people-model.js';
import { covers, memberList } from './people-plan.js';

export const FILING = 'GFS_Filing';
// Les colonnes de données qu'on garde d'une ligne retirée pour la remettre (l'auteur d'un partage compris : un propriétaire le redonne à la création).
export const SHARE_COLUMNS = Object.freeze(['Target', 'Person', 'Right', 'Download', 'End', 'Author', 'AuthorAccess']);
export const FILING_COLUMNS = Object.freeze(['User', 'App', 'File', 'Favorite', 'Folder', 'Collapsed', 'Value']);
const lower = value => String(value ?? '').trim().toLowerCase();
const blank = value => String(value ?? '').trim() === '';
const latest = (a, b) => (a && b ? Math.max(a, b) : null);
const folderPath = value => String(value ?? '').split('/').filter(Boolean).join('/');

// Fond deux lignes de la même cible et de la même personne : le droit le plus fort, la fin la plus lointaine, le téléchargement si l'une l'a ; la ligne `row`
// part. Rend { ok: false } quand une exception est d'un seul côté (rien n'est écrit pour cette ligne).
function foldInto(ops, row, twin) {
  const a = lineOf(row);
  const b = lineOf(twin);
  if ((a.right === 'aucun') !== (b.right === 'aucun')) return { ok: false };
  const right = stronger(b.right, a.right);
  const patch = { Right: right, End: latest(b.end, a.end), Download: b.download || a.download };
  if (rankOf(right) > 0) ops.set(SHARES_TABLE, twin, patch);
  ops.del(SHARES_TABLE, row, SHARE_COLUMNS);
  return { ok: true };
}

// Les lignes de la personne : passent à `to` (se fondent avec celles qu'il a déjà), ou se retirent. `rows` : les lignes lues, tenues à jour pour que deux
// lignes qui visent la même cible ne se croisent pas.
function planLines({ ops, rows, me, dest, to, remove }) {
  const out = { moved: [], merged: [], removed: [], conflicts: [], exceptions: 0 };
  for (const row of rows.filter(item => lower(item.PersonL || item.Person) === me)) {
    const line = lineOf(row);
    if (line.right === 'aucun') { out.exceptions += 1; continue; }
    if (remove) { ops.del(SHARES_TABLE, row, SHARE_COLUMNS); out.removed.push(line); continue; }
    const twin = rows.find(item => item.id !== row.id && item.Target === row.Target && lower(item.PersonL || item.Person) === dest);
    if (!twin) {
      ops.set(SHARES_TABLE, row, { Person: to });
      Object.assign(row, { Person: to, PersonL: dest });
      out.moved.push(line);
    } else if (foldInto(ops, row, twin).ok) out.merged.push(line);
    else out.conflicts.push(line);
  }
  return out;
}

// Les groupes tapés dans GFS où la personne figure : elle est remplacée (ou retirée) dans la liste ; les autres groupes (table, organigramme, poste) se
// listent.
function planGroups({ ops, groupRows, me, to, remove }) {
  const out = { moved: [], elsewhere: [] };
  const rowOf = id => groupRows.find(row => row.id === id);
  for (const group of groupsOf(groupRows).filter(item => item.members.includes(me))) {
    const typed = !group.org && !group.poste && !group.source;
    if (!typed) { out.elsewhere.push({ name: group.name, origin: group.org ? 'org' : (group.poste ? 'poste' : 'table'), source: group.org ? group.org.table :
      (group.poste ? group.poste.table : group.source) }); continue; }
    const list = memberList(group.here);
    if (!list.some(item => lower(item) === me)) continue;
    const kept = list.filter(item => lower(item) !== me);
    const already = !remove && kept.some(item => lower(item) === lower(to));
    const people = remove || already ? kept : list.map(item => (lower(item) === me ? String(to).trim() : item));
    ops.set(GROUPS_TABLE, rowOf(group.id), { People: people.join('\n') });
    out.moved.push({ name: group.name, already });
  }
  return out;
}

// Les fichiers de la personne dans les tables lues : l'auteur que Grist écrit passe à `to`, et l'auteur affiché d'un PDF de GFS quand c'était le sien.
// Rend { count, tables: [{ table, count }], keys: l'ensemble des clés « app:numéro » des fichiers }.
function planFiles({ ops, targets, tables, me, to }) {
  const out = { count: 0, tables: [], keys: new Set() };
  for (const target of authorTargets(targets)) {
    const data = tables[target.table];
    const view = data && aliased(data);
    const stamp = data ? inSet(STAMP, helperSetOf(Object.keys(data))) : null;
    if (!view || !Array.isArray(view.id) || !Array.isArray(view[STAMP])) continue;
    const skipped = (target.exclude || []).filter(([column]) => Array.isArray(view[column]));
    const shown = target.prefix === `${FILES_APP}:` ? filesNamesOfColumns(Object.keys(data)).author : null;
    let count = 0;
    view.id.forEach((rowId, i) => {
      if (lower(view[STAMP][i]) !== me || skipped.some(([column, values]) => values.includes(String(view[column][i])))) return;
      const patch = { [stamp]: to };
      if (shown && Array.isArray(data[shown]) && lower(data[shown][i]) === me) patch[shown] = to;
      ops.set(target.table, { id: rowId, [stamp]: view[STAMP][i], ...(shown && Array.isArray(data[shown]) ? { [shown]: data[shown][i] } : {}) }, patch);
      out.keys.add(`${target.prefix}${target.id && Array.isArray(view[target.id]) ? view[target.id][i] : rowId}`);
      count += 1;
    });
    if (count) { out.count += count; out.tables.push({ table: target.table, count }); }
  }
  return out;
}

// Le rangement de « Moi » de la personne dans `GFS_Filing` : les lignes de ses fichiers et ses dossiers passent à `to`. Un dossier qu'il a déjà sous le même
// chemin garde son numéro, celui de la personne s'efface et ses partages par numéro suivent (`ids`) ; un fichier qu'il a déjà rangé garde son rangement. Rend {
// files, folders, merged, other (les lignes qui ne sont ni un fichier de la personne ni un dossier : favoris d'espaces, dossiers suivis… : elles restent), ids
// }.
function planFiling({ ops, filing, keys, me, dest, to }) {
  const out = { files: 0, folders: 0, merged: 0, other: 0, ids: new Map() };
  const filed = new Set(filing.filter(row => lower(row.User) === dest && !blank(row.App) && !blank(row.File)).map(row => `${row.App}|${row.File}`));
  const folderOf = path => filing.find(row => lower(row.User) === dest && blank(row.App) && blank(row.File) && folderPath(row.Folder) === path);
  for (const row of filing.filter(item => lower(item.User) === me && !String(item.User).startsWith('@'))) {
    const isFolder = blank(row.App) && blank(row.File);
    if (isFolder ? blank(folderPath(row.Folder)) : !keys.has(`${row.App}:${row.File}`)) { out.other += 1; continue; }
    const twin = isFolder ? folderOf(folderPath(row.Folder)) : (filed.has(`${row.App}|${row.File}`) ? row : null);
    if (twin) {
      ops.del(FILING, row, FILING_COLUMNS);
      if (isFolder) out.ids.set(row.id, twin.id);
      out.merged += 1;
      continue;
    }
    ops.set(FILING, row, { User: to });
    if (isFolder) { out.folders += 1; out.ids.set(row.id, row.id); } else out.files += 1;
  }
  return out;
}

// Les partages des dossiers de « Moi » de la personne : l'adresse de la cible passe à `to` ; le numéro de ligne (`//numéro`) suit le dossier fondu s'il y en a
// un. Un partage qu'un éditeur avait écrit ne vaudrait plus (le dossier est à un autre) : il passe à `operator`, qui fait la reprise (`Author`, `AuthorAccess`,
// mesuré : un propriétaire les écrit ; sans `operator`, il est compté parmi ceux qui ne valent plus). Rend { count, adopted }.
function planFolderShares({ ops, rows, me, dest, ids, operator }) {
  const out = { count: 0, adopted: 0 };
  for (const row of rows.filter(item => String(item.Target).startsWith(`${PERSONAL_PREFIX}${me}/`))) {
    const rest = String(row.Target).slice(`${PERSONAL_PREFIX}${me}`.length);
    const numbered = rest.startsWith('//') ? Number(rest.slice(2)) : null;
    const target = `${PERSONAL_PREFIX}${dest}${numbered !== null && ids.has(numbered) ? `//${ids.get(numbered)}` : rest}`;
    const who = lower(row.PersonL || row.Person);
    const twin = rows.find(item => item.id !== row.id && item.Target === target && lower(item.PersonL || item.Person) === who);
    out.count += 1;
    if (who === dest) { ops.del(SHARES_TABLE, row, SHARE_COLUMNS); continue; }
    if (twin) { foldInto(ops, row, twin); continue; }
    const adopt = operator && !lineOf(row).authorOwner;
    ops.set(SHARES_TABLE, row, { Target: target, ...(adopt ? { Author: operator, AuthorAccess: 'owners' } : {}) });
    if (adopt) out.adopted += 1;
  }
  return out;
}

// Ce que la personne a donné (les lignes qu'elle a écrites, hors ses propres dossiers de « Moi ») : les garder, ou les retirer. `ceasing` : celles qu'un
// éditeur avait écrites et que `Valid` ne comptera plus (l'administration passe à un autre, ou le fichier a un autre auteur).
function planGiven({ ops, rows, me, keys, moved, drop }) {
  const given = rows.filter(row => lower(row.Author) === me && lower(row.PersonL || row.Person) !== me &&
    !String(row.Target).startsWith(`${PERSONAL_PREFIX}${me}/`));
  const items = given.map(lineOf);
  const ceasing = new Set();
  for (const item of items.filter(line => !line.authorOwner)) {
    if (keys.has(item.target) || moved.some(line => line.right === 'admin' && covers(line, item))) ceasing.add(item.id);
  }
  if (drop) for (const row of given) ops.del(SHARES_TABLE, row, SHARE_COLUMNS);
  return { count: given.length, ceasing: drop ? 0 : ceasing.size, dropped: drop };
}

// Le plan. Entrée : { mode ('transfer' | 'remove'), from, to, shares, groupRows, filing, targets, tables ({ table: lue }), options: { files (vrai : ses
// fichiers et ses dossiers de « Moi » passent aussi), given ('keep' | 'remove') } }. Rend { ok: true, actions, steps, sections, total } ou { ok: false, reason:
// 'same' | 'missing' | 'none' }.
export function planTransfer({ mode = 'transfer', from, to = '', operator = '', shares = [], groupRows = [], filing = [], targets = [], tables = {},
  options = {} }) {
  const me = lower(from);
  const dest = lower(to);
  const remove = mode === 'remove';
  if (!me || (!remove && !dest)) return { ok: false, reason: 'missing' };
  if (!remove && me === dest) return { ok: false, reason: 'same' };
  const ops = new Ops();
  const rows = shares.map(row => ({ ...row }));
  const lines = planLines({ ops, rows, me, dest, to: String(to).trim(), remove });
  const groups = planGroups({ ops, groupRows, me, to, remove });
  const files = { count: 0, tables: [], keys: new Set(), filing: { files: 0, folders: 0, merged: 0, other: 0, ids: new Map() },
    retargeted: { count: 0, adopted: 0 } };
  if (!remove && options.files !== false) {
    Object.assign(files, planFiles({ ops, targets, tables, me, to: String(to).trim() }));
    files.filing = planFiling({ ops, filing, keys: files.keys, me, dest, to: String(to).trim() });
    files.retargeted = planFolderShares({ ops, rows, me, dest, ids: files.filing.ids, operator: lower(operator) });
  }
  const given = planGiven({ ops, rows, me, keys: files.keys, moved: [...lines.moved, ...lines.merged, ...lines.removed], drop: options.given === 'remove' });
  const sections = { lines, groups, files: { count: files.count, tables: files.tables, filing: files.filing.files, folders: files.filing.folders,
    merged: files.filing.merged,
    otherRows: files.filing.other, retargeted: files.retargeted.count, adopted: files.retargeted.adopted }, given };
  return ops.size ? { ok: true, mode, from: me, to: dest, actions: ops.actions(), steps: ops.steps(), sections, total: ops.size } :
    { ok: false, reason: 'none', sections };
}

// Ce qu'une personne a, pour le compte rendu avant / après (relu de Grist, rien de calculé) : ses lignes de partage (hors exceptions), ses groupes saisis, ses
// fichiers.
export function statsOf({ person, shares = [], groupRows = [], targets = [], tables = {} }) {
  const me = lower(person);
  const lines = shares.filter(row => lower(row.PersonL || row.Person) === me && row.Right !== 'aucun').length;
  const groups = groupsOf(groupRows).filter(group => !group.org && !group.poste && !group.source && group.members.includes(me)).length;
  let files = 0;
  for (const target of authorTargets(targets)) {
    const view = tables[target.table] && aliased(tables[target.table]);
    if (!view || !Array.isArray(view[STAMP])) continue;
    const skipped = (target.exclude || []).filter(([column]) => Array.isArray(view[column]));
    files += view[STAMP].filter((value, i) => lower(value) === me && !skipped.some(([column, values]) => values.includes(String(view[column][i])))).length;
  }
  return { lines, groups, files };
}

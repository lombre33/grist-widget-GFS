// Le modèle de l'explorateur (contrats 2.4, 6.4) : des fonctions sans effet de bord. Elles lisent les tables de fichiers d'après le manifeste
// de chaque app (GFS ne garde que les colonnes déclarées), rangent les fichiers en dossiers, filtrent et trient, et disent ce qu'un rangement change.
//
// Les tables arrivent telles que `fetchTable` les rend : { id: [..], <colonne>: [..] }. Une colonne déclarée mais absente se lit comme vide :
// un document ancien n'a pas toutes les colonnes (2.4, point 2).

import { normalize, words, matchesWords } from '../ui/search.js';
import { keptInFolder } from '../sharing/direct-shares.js';
import { receivedFolders, isReceivedPin, receivedPinId, receivedPinPath, receivedName } from '../sharing/received-folders.js';
import { rowWeigher, piecesOf, linkedOf, newSum, addWeight } from '../weight/weight.js';

// Le champ `couleur` du manifeste -> la famille de couleur de la charte (cahier 6.5) ; tout autre mot : neutre. Le rouge du PDF est la quatrième famille
// (décision du porteur, 04/11), le violet de l'e-mail la cinquième, le turquoise de l'annuaire la sixième (25/11, scène 11 de la maquette), le magenta du guide
// la septième (27/11), le rose framboise du formulaire, l'or du rapport BI et l'indigo de l'agenda les huitième, neuvième et dixième (03/12 : « une couleur
// pour tous les types », Form+, Grist-BI et Calendar+ étaient encore gris) ; le macro-modèle n'a pas de couleur à lui : son icône porte les trois feuilles du
// document, de la grille et de la présentation (décision du porteur, 24/11), et sa pastille reste neutre.
const FAMILIES = Object.freeze({ document: 'doc', grille: 'grid', presentation: 'slides', pdf: 'pdf', email: 'email', macro: 'macro', annuaire: 'annuaire',
  guide: 'guide', formulaire: 'form', rapport: 'bi', agenda: 'agenda' });
// Les familles que l'explorateur colore (attribut `data-fam`, jetons `--t-*` de css/gfs.css) ; `familyOf` : la famille d'un mot du manifeste, ou '' (neutre :
// jamais un mot de la chaîne de prototypes).
export const FAMILY_NAMES = Object.freeze(Object.values(FAMILIES));
export const familyOf = couleur => (Object.hasOwn(FAMILIES, couleur) ? FAMILIES[couleur] : '');
const RECENT_LIMIT = 8;
// La racine des espaces partagés, à côté de « Moi » (js/sharing/spaces-filing.js) : un dossier de plus pour tout ce qui range, mais « Moi » ne la liste pas.
export const SPACES_ROOT = 'Espaces';

const text = value => (typeof value === 'string' ? value : '');
const cell = (data, column, i) => (column && data && Array.isArray(data[column]) ? data[column][i] : undefined);

// Une date de Grist en secondes ; une valeur codée ['D', secondes, fuseau] est lue aussi ; le reste est « pas de date ».
function seconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value) && (value[0] === 'D' || value[0] === 'd') && typeof value[1] === 'number') return value[1];
  return null;
}

// « Factures // 2024/ » -> « Factures/2024 » ; vide -> '' (la racine).
export const normalizePath = path => text(path).split('/').map(part => part.trim()).filter(Boolean).join('/');

const rowCount = data => (data && Array.isArray(data.id) ? data.id.length : 0);

// À la corbeille ? `marker` = `corbeille` du manifeste ({ date, par }) : le fichier y est quand sa colonne de date porte une date. Rend { ts, by } (la date du
// geste, son auteur) ou null.
function trashOf(marker, data, i) {
  if (!marker) return null;
  const ts = seconds(cell(data, marker.date, i));
  return ts !== null && ts > 0 ? { ts, by: text(cell(data, marker.par, i)) } : null;
}

export function isExcluded(spec, data, i) {
  return Object.entries(spec.exclure || {}).some(([column, values]) => Array.isArray(values) && values.includes(text(cell(data, column, i))));
}

// La clé d'un fichier dans l'explorateur et dans le rangement de GFS : « app:identifiant ».
export const fileKey = (app, id) => `${app}:${id}`;

// Les propositions de modification en attente d'un fichier (contrats 11.18, point 6) : un entier que l'app tient dans `colonnes.propositions` ; autre chose, ou
// rien, ne dit rien (pas de clé `proposals`). Jamais lue pour l'index des noms ni par la lecture légère : elles ne sont pas dans `neededColumns`.
const proposalsOf = (cols, data, i) => {
  const value = cols.propositions ? cell(data, cols.propositions, i) : undefined;
  return Number.isInteger(value) && value >= 0 ? { proposals: value } : {};
};

// Les fichiers d'une table : { key, app, id, table, row, name, type, typeInfo, known, family, icon, ts, by, folder, pinned, trashed, weight, pieces, search } ;
// `table` et `row` : la table du manifeste et la ligne de Grist (renommer) ; `trashed` : { ts, by } quand le fichier est à la corbeille (le manifeste déclare
// alors `corbeille`), sinon null. La liste des fichiers vivants et celle de la corbeille se séparent après la lecture (js/explorer/explorer-data.js) : ce
// modèle rend tout, le fichier à la corbeille a gardé son nom, son dossier et son type. `typeInfo` est l'entrée de `types` qui porte le type, ou null : un type
// que le manifeste ne connaît pas est listé grisé (6.5, point 3).
// `weight` : le poids estimé en octets (js/weight/weight.js), les cellules de la ligne (ou `weights[i]` quand l'appelant les a comptées lui-même : une entrée
//   de la
//   corbeille pèse ce qu'elle garde) plus la pièce jointe que le fichier EST (`spec.poids.pieces`) et les lignes des tables liées qui le suivent
//   (`spec.poids.liees`, lues par l'appelant : `linked`, js/weight/weight.js `linkedOf`) ; `pieces` : [[clé, taille]] de ces pièces et de ces lignes liées,
//   pour
//   qu'une somme compte une fois celle que deux fichiers citent.
export function readFiles(manifest, spec, data, weights = null, linked = null) {
  const cols = spec.colonnes || {};
  const weigh = rowWeigher(data);
  const files = [];
  for (let i = 0; i < rowCount(data); i++) {
    if (isExcluded(spec, data, i)) continue;
    const rawId = cell(data, cols.id, i);
    if (rawId === undefined || rawId === null) continue;
    const type = text(cell(data, cols.type, i)) || spec.typeParDefaut || '';
    const typeInfo = (spec.types || []).find(item => item.valeur === type) || null;
    const name = text(cell(data, cols.nom, i));
    const pieces = [...piecesOf(spec.poids, data, i), ...linkedOf(linked, data, i)];
    files.push({
      key: fileKey(manifest.id, rawId), app: manifest.id, id: String(rawId), table: spec.table, row: data.id[i], name, type, typeInfo, known: Boolean(typeInfo),
      family: typeInfo ? familyOf(typeInfo.couleur) : '', icon: (typeInfo && typeInfo.icone) || 'doc',
      ts: seconds(cell(data, cols.date, i)), by: text(cell(data, cols.par, i)), folder: normalizePath(cell(data, cols.dossier, i)), pinned: false,
      trashed: trashOf(spec.corbeille, data, i), weight: (weights ? weights[i] : weigh(i)) + pieces.reduce((sum, [, size]) => sum + size, 0), pieces,
        search: '',
      ...proposalsOf(cols, data, i),
    });
  }
  return files;
}

// Le rangement d'une app pour la personne `identity` ('' quand son identité n'est pas résolue : le rangement est alors partagé, 6.4).
// `rangement` = { table, utilisateur, fichier, dossier, epingle } : les noms de colonnes. Rend une Map : identifiant du fichier -> { folder, pinned }.
// Les lignes d'état de dossier (fichier = 0 ou vide) n'ont rien à dire d'un fichier ; une ligne dont le fichier n'existe plus est ignorée par l'appelant.
export function readFiling(rangement, data, identity = '') {
  const byFile = new Map();
  if (!rangement) return byFile;
  for (let i = 0; i < rowCount(data); i++) {
    if (text(cell(data, rangement.utilisateur, i)) !== identity) continue;
    const file = cell(data, rangement.fichier, i);
    if (file === undefined || file === null || file === '' || file === 0) continue;
    const id = String(file);
    if (byFile.has(id)) continue; // plusieurs lignes pour un même fichier : la première fait foi, comme dans l'app
    byFile.set(id, { folder: normalizePath(cell(data, rangement.dossier, i)), pinned: cell(data, rangement.epingle, i) === true });
  }
  return byFile;
}

// Le rangement de GFS pour la personne `identity` (`GFS_Filing`, 6.4) : Map « app:fichier » -> { folder, pinned }. Les lignes réservées (« @… ») et les
// lignes d'état de dossier (sans app ni fichier) n'ont rien à dire d'un fichier ; plusieurs lignes pour un même fichier : la première fait foi.
export function readGfsFiling(data, identity = '') {
  const byFile = new Map();
  for (let i = 0; i < rowCount(data); i++) {
    const user = text(cell(data, 'User', i));
    const app = text(cell(data, 'App', i));
    const file = text(cell(data, 'File', i));
    if (user !== identity || user.startsWith('@') || !app || !file || byFile.has(fileKey(app, file))) continue;
    byFile.set(fileKey(app, file), { folder: normalizePath(cell(data, 'Folder', i)), pinned: cell(data, 'Favorite', i) === true });
  }
  return byFile;
}

// Les lignes d'état des dossiers de la personne `identity` (`GFS_Filing`, ni app ni fichier, contrats 6.4, point 11) : { i, path, favorite }, une par ligne
// (`i` : sa place dans `data`, `favorite` : la colonne « Favori » est vraie, 6.4, point 11). Les lignes réservées (« @… ») n'en sont pas.
function* stateLines(data, identity) {
  for (let i = 0; i < rowCount(data); i++) {
    const user = text(cell(data, 'User', i));
    if (user !== identity || user.startsWith('@') || text(cell(data, 'App', i)) || text(cell(data, 'File', i))) continue;
    const path = normalizePath(cell(data, 'Folder', i));
    if (path) yield { i, path, favorite: cell(data, 'Favorite', i) === true };
  }
}

// Les dossiers que la personne `identity` garde même sans fichier (`GFS_Filing`, les lignes d'état de dossier) : des chemins normalisés, sans doublon. Ceux
// qu'elle a créés, et ceux qu'un rangement a vidés de leur dernier fichier ; un dossier qui a des fichiers existe de toute façon par eux.
export const readGfsFolders = (data, identity = '') => [...new Set([...stateLines(data, identity)].map(line => line.path))];

// Ceux de ces dossiers que la personne a mis en favori (la colonne « Favori » de leur ligne d'état, 6.4, point 11) : un dossier dont une ligne l'est, l'est.
export const readGfsPinnedFolders = (data, identity = '') => [...new Set([...stateLines(data, identity)].filter(line => line.favorite).map(line => line.path))];

// Les lignes d'état des dossiers de la personne `identity` : [{ id, path }], une par ligne, `id` le numéro de ligne de Grist. C'est ce numéro, jamais le
// chemin, qui désigne un dossier de « Moi » dans les partages et les liens (js/sharing/folder-identity.js) : le dossier garde sa ligne quand on le renomme ou
// le déplace.
export const readGfsFolderRows = (data, identity = '') => [...stateLines(data, identity)].map(({ i, path }) => ({ id: data.id[i], path }));

// Pose dossier et favori sur les fichiers, et le texte de recherche (nom et dossier, normalisés une fois). Le rangement propre de l'app (`filing`, par
// identifiant) sert de point de départ ; celui de GFS (`gfsFiling`, par clé « app:fichier ») passe devant : l'app seule garde le sien (6.4, point 5).
// `appFirst` : l'app tient son rangement et laisse GFS l'écrire (js/files/app-filing.js, 6.4 point 8) : c'est le sien qui passe devant, celui de GFS ne sert
//   que pour un fichier que l'app n'a jamais rangé.
export function applyFiling(files, filing, gfsFiling = null, appFirst = false) {
  for (const file of files) {
    const own = filing && filing.get(file.id);
    const shared = gfsFiling && gfsFiling.get(file.key);
    const entry = appFirst ? own || shared : shared || own;
    if (entry) { file.folder = entry.folder; file.pinned = entry.pinned; }
    file.search = normalize(`${file.name} ${file.folder}`);
  }
  return files;
}

// Tous les dossiers que nomment les fichiers, ou que la personne garde sans fichier (`spare`, `readGfsFolders`), leurs parents compris, triés : la liste où
// choisir où ranger.
export function folderPaths(files, locale, spare = []) {
  const found = new Set();
  for (const folder of [...files.map(file => file.folder), ...spare]) for (const part of pathParts(folder)) found.add(part.path);
  return [...found].sort((a, b) => a.localeCompare(b, locale, { sensitivity: 'base', numeric: true }));
}

// Le nom d'un dossier : sans « / » (il sépare les dossiers), sans espaces autour ; '' s'il ne reste rien.
export const folderName = name => text(name).replace(/\//g, ' ').replace(/\s+/g, ' ').trim();

// Ce que change le dossier `from` qui devient `to` (renommé, ou déplacé : `to` est alors le dossier d'arrivée suivi de son nom) : les fichiers qu'il contient,
// sous-dossiers compris, avec leur nouveau chemin, au format de `setFiling` ({ app, file, pinned, folder }). Rien quand `to` est `from` ou un de ses
// sous-dossiers : un dossier ne va pas en lui-même.
export function folderMoves(files, from, to) {
  if (!from || to === from || inside(to, from)) return [];
  return files.filter(file => inside(file.folder, from))
    .map(file => ({ app: file.app, file: file.id, pinned: file.pinned, folder: normalizePath(`${to}/${file.folder.slice(from.length)}`) }));
}

// Ce que le dossier `from` qui devient `to` change aux dossiers gardés sans fichier (`spare`) : ceux qu'il est ou contient changent de chemin. Rend { drop, add
// } : les chemins à ne plus garder et ceux à garder.
export function spareMoves(spare, from, to) {
  if (!from || to === from || inside(to, from)) return { drop: [], add: [] };
  const moved = spare.filter(path => inside(path, from));
  return { drop: moved, add: moved.map(path => normalizePath(`${to}/${path.slice(from.length)}`)) };
}

// Les dossiers que nomment ces chemins, leurs parents compris, du plus haut au plus bas.
const withParents = folders => {
  const found = new Set();
  for (const folder of folders) for (const part of pathParts(folder)) found.add(part.path);
  return found;
};

// Les dossiers qui n'existeraient plus après ces rangements (`entries` : [{ app, file, folder }] ; `folder: null` : le fichier quitte la liste, il part à la
// corbeille) : ceux que plus aucun fichier ni aucune ligne d'état ne nomme. Un dossier que la personne vide ne disparaît pas, il est gardé (contrats 6.4, point
// 11) : l'appelant écrit une ligne d'état pour chacun. `spare` : les dossiers déjà gardés ;
// `moved` : { drop, add }, ce que le même lot change à ces lignes (`spareMoves`, un dossier qu'on déplace). Un dossier qui part avec tout son contenu n'est pas
//   gardé derrière lui : l'appelant l'ôte du résultat.
export function vacatedFolders(files, entries, spare = [], moved = {}) {
  const target = new Map(entries.map(entry => [fileKey(entry.app, entry.file), entry.folder === null ? null : normalizePath(entry.folder)]));
  const kept = [...spare.filter(path => !(moved.drop || []).includes(path)), ...(moved.add || [])];
  const after = withParents([...files.map(file => (target.has(file.key) ? target.get(file.key) : file.folder)).filter(folder => folder !== null), ...kept]);
  return [...withParents([...files.map(file => file.folder), ...spare])].filter(path => !after.has(path));
}

// Le fichier est-il dans le dossier `path` (ou dans un de ses sous-dossiers) ? La racine '' contient tout.
export const inside = (folder, path) => path === '' || folder === path || folder.startsWith(`${path}/`);

// La recherche ne sort pas du dossier ouvert tant que la personne n'a pas dit « Partout » (demande du porteur du 08/12, « ce dossier d'abord ») : `wide` garde
// l'endroit où elle l'a dit (la vue et le dossier), si bien qu'un autre dossier repart de « ce dossier ». À la racine rien ne change : elle est déjà partout.
// Vrai dans un dossier de « Moi » et dans un dossier des pièces jointes de Grist ; les autres vues (Récents, Favoris, corbeille…) sont déjà des listes à plat.
export const placeKey = state => `${state.view}|${state.path}`;
export const hasScope = state => (state.view === 'folder' || state.view === 'pj') && Boolean(state.path);
export const searchesHere = state => hasScope(state) && state.wide !== placeKey(state);

// Le sous-dossier direct de `path` qui contient `folder` (ou qui l'est), ou null : `folder` n'est pas dans `path`.
function childOf(folder, path) {
  if (folder === path || !inside(folder, path)) return null;
  const name = (path ? folder.slice(path.length + 1) : folder).split('/')[0];
  return { name, path: path ? `${path}/${name}` : name };
}

// Les sous-dossiers directs de `path` : [{ path, name, count, ts, weight }] triés par nom. Un dossier existe tant qu'un fichier le nomme, ou que la personne le
// garde sans fichier (`spare`, compte 0, poids 0). Son poids est celui de tous ses fichiers, sous-dossiers compris, une pièce jointe citée par deux d'entre eux
// comptée une fois.
export function subfolders(files, path, locale, spare = []) {
  const found = new Map();
  const entryOf = child => found.get(child.name) || found.set(child.name, { ...child, count: 0, ts: null, sum: newSum() }).get(child.name);
  for (const file of files) {
    const child = childOf(file.folder, path);
    if (!child) continue;
    const entry = entryOf(child);
    entry.count += 1;
    addWeight(entry.sum, file);
    if (file.ts !== null && (entry.ts === null || file.ts > entry.ts)) entry.ts = file.ts;
  }
  for (const folder of spare) { const child = childOf(folder, path); if (child) entryOf(child); }
  return [...found.values()].map(({ sum, ...folder }) => ({ ...folder, weight: sum.bytes }))
    .sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base', numeric: true }));
}

// Ce dossier existe-t-il encore ? Il garde sa ligne d'état (`spare`) ou des fichiers (un dossier qu'un autre geste a fait disparaître n'est plus montré : il ne
// se rallume pas tout seul, sa ligne en dit plus que la liste, qu'un geste en cours peut devancer).
const existsIn = (files, spare, path) => spare.includes(path) || files.some(file => inside(file.folder, path));

// Un espace ou un de ses dossiers (« Espaces » seul n'en est pas un) : son épingle peut être grisée (6.4, point 11).
const isSpaceFolder = path => path.startsWith(`${SPACES_ROOT}/`);

// Ceux des dossiers en favori (`pinned`) qui existent encore ; `withLost` : et les épingles d'un espace ou d'un dossier d'espace qui n'existent plus (l'espace
// est supprimé ou n'est plus lu, le dossier a disparu) et celles d'un dossier reçu d'un autre document qui n'est plus reçu (`arrivals`, les arrivées
// montrées) : elles restent dans « Favoris », grisées, jamais effacées toutes seules. Un dossier de « Moi » qui n'existe plus n'est pas montré.
export const existingPinned = (files, pinned, spare = [], withLost = false, arrivals = []) => {
  const received = new Set(receivedFolders(arrivals).folders.map(folder => folder.id));
  return pinned.filter(path => (isReceivedPin(path) ? withLost || received.has(receivedPinId(path)) : existsIn(files, spare, path) ||
    (withLost && isSpaceFolder(path))));
};

// Pourquoi une épingle est grisée : 'space' (l'espace n'est plus lu : supprimé, ou l'accès est retiré, Grist ne dit pas lequel), 'folder' (l'espace est là, le
// dossier n'existe plus) ou 'received' (le dossier n'est plus reçu : l'envoyeur l'a renommé ou retiré, ou tous ses fichiers sont refusés), ou null quand elle
// existe.
export function lostReason(files, spare, path, arrivals = []) {
  if (isReceivedPin(path)) return receivedFolders(arrivals).folders.some(folder => folder.id === receivedPinId(path)) ? null : 'received';
  if (!isSpaceFolder(path) || existsIn(files, spare, path)) return null;
  return existsIn(files, spare, path.split('/').slice(0, 2).join('/')) ? 'folder' : 'space';
}

// Le chemin que la liste des dossiers en favori garde pour une ligne de dossier : celui du dossier, ou « grp:<id> » pour un dossier reçu d'un autre document.
export const pinPathOf = row => (row.shared ? receivedPinPath(row.path) : row.path);

// Le chemin d'après la clé d'une ligne (« dir:<chemin> », « grp:<id> », ou « lost:<chemin> » : l'épingle grisée d'un espace, ou d'un dossier reçu qui n'est
// plus reçu).
export function pinPathOfKey(key) {
  const body = key.slice(key.indexOf(':') + 1);
  return key.startsWith('grp:') || (key.startsWith('lost:') && !isSpaceFolder(body)) ? receivedPinPath(body) : body;
}

// La ligne d'un dossier reçu en favori : celle de « Partagés avec moi » (`shared`), avec l'épingle ; `found` : le dossier reçu d'aujourd'hui, ou rien (grisée).
function receivedRow(id, found) {
  const name = found ? found.name : receivedName(id);
  return { kind: 'folder', shared: true, path: id, name, parent: '', count: found ? found.count : 0, pending: found ? found.pending : 0,
    weight: found ? found.weight : 0,
    ts: found ? found.ts : null, by: found ? found.by : '', table: found ? found.table : '', files: [], pinned: true, lost: found ? null : 'received',
      search: normalize(name) };
}

// Les dossiers en favori que « Favoris » montre : [{ kind: 'folder', path, name, parent, count, ts, weight, pinned: true, files, search, lost }], rangés comme
// les dossiers d'une vue à plat (`files` : ceux du dossier, sous-dossiers compris, pour le total du pied de fenêtre). `parent` : le dossier du dessus, que la
// ligne dit à côté du nom ('' à la racine). `lost` : null, ou la raison d'une épingle grisée (`lostReason`) : sans fichier, sans poids, sans date. Un dossier
// reçu d'un autre document (`arrivals`) est une ligne de « Partagés avec moi » (`shared`), qui s'ouvre dans cette vue.
export function favoriteFolders(files, pinned, spare = [], withLost = false, arrivals = []) {
  const received = receivedFolders(arrivals).folders;
  return existingPinned(files, pinned, spare, withLost, arrivals).map(path => {
    if (isReceivedPin(path)) return receivedRow(receivedPinId(path), received.find(folder => folder.id === receivedPinId(path)));
    const own = files.filter(file => inside(file.folder, path));
    const sum = newSum();
    for (const file of own) addWeight(sum, file);
    const name = path.split('/').pop();
    return { kind: 'folder', path, name, parent: path.split('/').slice(0, -1).join('/'), count: own.length, weight: sum.bytes, pinned: true, files: own,
      lost: lostReason(files, spare, path),
      ts: own.reduce((latest, file) => (file.ts !== null && (latest === null || file.ts > latest) ? file.ts : latest), null),
        search: normalize(`${name} ${path}`) };
  });
}

// L'arbre des dossiers pour le volet : [{ path, name, depth, count, hasChildren }] dans l'ordre d'affichage, selon les dossiers ouverts.
export function treeRows(files, openPaths, locale, spare = []) {
  const rows = [];
  const walk = (path, depth) => {
    for (const folder of subfolders(files, path, locale, spare)) {
      const children = subfolders(files, folder.path, locale, spare).length > 0;
      rows.push({ path: folder.path, name: folder.name, depth, count: folder.count, hasChildren: children, open: openPaths.has(folder.path) });
      if (children && openPaths.has(folder.path)) walk(folder.path, depth + 1);
    }
  };
  walk('', 0);
  return rows;
}

// Le chemin d'un dossier en segments utilisables pour le fil d'Ariane : [{ path, name }].
export function pathParts(path) {
  const parts = [];
  let acc = '';
  for (const name of path ? path.split('/') : []) {
    acc = acc ? `${acc}/${name}` : name;
    parts.push({ path: acc, name });
  }
  return parts;
}

// Ce que les colonnes « Modifié » et « Par » disent d'un fichier : sa dernière modification et son auteur, ou, à la corbeille, la date du geste qui l'y a mis
// et son auteur.
export const stampOf = file => (file.trashed ? file.trashed.ts : file.ts);
export const authorOf = file => (file.trashed ? file.trashed.by : file.by);

const SORTERS = {
  name: (a, b, c) => c.name(a, b),
  type: (a, b, c) => (a.typeInfo ? c.label(a) : a.type).localeCompare(b.typeInfo ? c.label(b) : b.type, c.locale, { sensitivity: 'base' }),
  poids: (a, b) => a.weight - b.weight,
  mod: (a, b) => (stampOf(a) ?? -Infinity) - (stampOf(b) ?? -Infinity),
  by: (a, b, c) => authorOf(a).localeCompare(authorOf(b), c.locale, { sensitivity: 'base' }),
};

// « Partagés avec moi » sans recherche : à la racine, les dossiers reçus (des lignes de dossier, `shared: true`, leur clé « grp:<id> ») et les fichiers sans
// dossier ; dans un dossier reçu (`group`, son identifiant), ses fichiers.
function sharedLevel(files, group, locale) {
  const { folders, loose } = receivedFolders(files);
  if (group) return { pool: (folders.find(folder => folder.id === group) || { files: [] }).files, groups: [] };
  const byName = (a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base', numeric: true });
  return { pool: loose, groups: folders.sort(byName).map(folder => ({ kind: 'folder', shared: true, path: folder.id, ...folder })) };
}

// La clé d'une ligne : celle du fichier, « dir:<chemin> » pour un dossier, « grp:<id> » pour un dossier reçu d'un autre document (qui ne se renomme, ne se
// déplace ni ne se supprime).
// « lost:<chemin> » pour l'épingle grisée d'un espace qu'on ne lit plus (6.4, point 11) : ni renommée, ni déplacée, ni supprimée, ni glissée, elle se retire
// seulement.
export const rowKey = row => (row.kind === 'file' ? row.file.key : `${row.lost ? 'lost' : row.shared ? 'grp' : 'dir'}:${row.path}`);

// Les fichiers du niveau que la vue montre : { pool, flat (une liste à plat, sans les dossiers du rangement), groups (les dossiers reçus d'un autre document à
// montrer en tête) }.
function levelOf(files, state, filtering, locale, { pinned, spare, lost, arrivals }) {
  if (state.view === 'shared' && !filtering) return { flat: true, ...sharedLevel(files, state.group, locale) };
  // Un raccourci (js/files/shortcuts.js) ne se montre que dans son dossier de « Moi » : ni dans les listes à plat, ni dans une recherche (le fichier visé y
  // est).
  const real = files.filter(file => !file.shortcut);
  if (state.view === 'recent') return { pool: [...real].sort((a, b) => (b.ts ?? -Infinity) - (a.ts ?? -Infinity)).slice(0, RECENT_LIMIT), flat: true,
    groups: [] };
  if (state.view === 'fav') return { pool: real.filter(file => file.pinned), flat: true, groups: favoriteFolders(files, pinned, spare, lost, arrivals) };
  if (filtering) return { pool: searchesHere(state) ? real.filter(file => inside(file.folder, state.path)) : real, flat: true, groups: [] };
  if (['trash', 'shared', 'opened'].includes(state.view)) return { pool: real, flat: true, groups: [] };
  return { pool: files.filter(file => file.folder === state.path && keptInFolder(file)), flat: false, groups: [] };
}

// Les lignes affichées : { rows: [{ kind: 'folder', ... } | { kind: 'file', file }], flat, covered }. `covered` : les fichiers que la liste couvre, ceux des
// dossiers montrés compris (le total du pied de fenêtre en fait la somme : une pièce jointe que deux d'entre eux citent n'y est comptée qu'une fois).
// `state` : { view: 'folder'|'recent'|'fav'|'trash'|'shared'|'opened', path, q, type, sort: { key, dir } } ; `locale` : pour le tri ; `typeLabel(file)` : le
//   nom du type dans la langue ; `spare` : les dossiers gardés sans fichier ; `pinned` : les dossiers en favori (leur ligne porte `pinned`, et « Favoris » les
//   montre en tête, avant les fichiers). Récents garde d'abord les huit plus récents, puis les trie comme demandé (l'explorateur y commence par « modifié, le
//   plus récent d'abord »). La corbeille, « Partagés avec moi » et « Ouverts » sont des listes à plat : `files` est alors celle des fichiers qui y sont, tous
//   montrés, sans dossier.
export function listItems(files, state, { locale, typeLabel, spare = [], pinned = [], lost = false, arrivals = [] }) {
  const needles = words(state.q);
  const filtering = needles.length > 0 || state.type !== 'all';
  const ctx = { locale, label: typeLabel, name: (a, b) => (a.name || '').localeCompare(b.name || '', locale, { sensitivity: 'base', numeric: true }) };
  let { pool, flat, groups } = levelOf(files, state, filtering, locale, { pinned, spare, lost, arrivals });
  pool = pool.filter(file => (state.type === 'all' || file.type === state.type) && matchesWords(needles, file.search));
  // Un dossier en favori n'a pas de type : un filtre de type l'écarte ; la recherche le trouve par son nom et son chemin
  if (state.view === 'fav') {
    groups = state.type === 'all' ? groups.filter(group => matchesWords(needles, group.search)) : [];
    groups.sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base', numeric: true }) ||
      a.path.localeCompare(b.path, locale, { numeric: true }));
  }
  const sorter = SORTERS[state.sort.key] || SORTERS.name;
  const compare = (a, b) => (sorter(a, b, ctx) * state.sort.dir) || ctx.name(a, b);
  pool.sort(compare);
  const rows = pool.map(file => ({ kind: 'file', file }));
  if (!flat || groups.length) {
    // « Espaces » est une racine à côté de « Moi » (js/sharing/spaces-filing.js) : « Moi » ne la liste pas parmi ses dossiers.
    const marked = new Set(pinned);
    const folders = flat ? groups.map(folder => ({ ...folder, pinned: folder.pinned || marked.has(pinPathOf(folder)) })) :
      subfolders(files, state.path, locale, spare).filter(folder => folder.path !== SPACES_ROOT).map(folder =>
      ({ kind: 'folder', ...folder, pinned: marked.has(folder.path) }));
    // Les dossiers vont par nom (renversés quand le tri par nom l'est), sauf quand la liste est triée par poids : ils suivent alors le même ordre que les
    // fichiers (le tri est stable : à poids égal, l'ordre des noms).
    if (state.sort.key === 'poids') folders.sort((a, b) => (a.weight - b.weight) * state.sort.dir);
    else if (state.sort.key === 'name' && state.sort.dir < 0) folders.reverse();
    rows.unshift(...folders);
  }
  return { rows, flat, covered: flat ? [...new Set([...pool, ...groups.flatMap(group => group.files)])] :
    files.filter(file => inside(file.folder, state.path)) };
}

// Les types présents dans les fichiers, pour le filtre : [{ value, label, icon, family, count }] (types connus d'abord, puis inconnus).
export function typeChoices(files, typeLabel) {
  const found = new Map();
  for (const file of files) {
    const entry = found.get(file.type) || { value: file.type, label: typeLabel(file), icon: file.icon, family: file.family, known: file.known, count: 0 };
    entry.count += 1;
    found.set(file.type, entry);
  }
  return [...found.values()].filter(item => item.value !== '').sort((a, b) => a.label.localeCompare(b.label));
}

// « Nom <adresse> » ou « adresse » -> { name, initials } (jamais d'identité inventée : sans texte, rien).
export function person(by) {
  const raw = text(by).trim();
  if (!raw) return { name: '', initials: '' };
  const angle = /^(.*?)\s*<([^>]*)>\s*$/.exec(raw);
  const name = angle ? (angle[1].trim() || angle[2].trim()) : raw;
  const source = name.includes('@') ? name.split('@')[0] : name;
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const initials = (parts.length > 1 ? parts[0][0] + parts[1][0] : source.slice(0, 2)).toUpperCase();
  return { name, initials };
}

// La date d'une ligne : « Auj. 10:15 », « Hier », « 02/10 », ou avec l'année quand ce n'est pas l'année en cours. `i18n.t` donne les mots.
export function formatDate(timestamp, now, locale, t) {
  if (timestamp === null || timestamp === undefined) return '—';
  const date = new Date(timestamp * 1000);
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(now) - day(date)) / 86400000);
  if (diff === 0) return t('ex.today', { time: date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) });
  if (diff === 1) return t('ex.yesterday');
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(locale, sameYear ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
}

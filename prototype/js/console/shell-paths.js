// Les chemins de la console de fichiers (lot 4). Le « système de fichiers » est celui de l'explorateur : la racine `/` est « Moi » (le chemin vide de
// l'explorateur), les dossiers sont ses dossiers (`Factures/2024`), « Espaces » est un dossier comme les autres. Un chemin se lit comme dans un terminal : `/`
// au début part de la racine, `~` aussi, `.` et `..` se lisent, `..` à la racine reste à la racine. Un nom se retrouve tel qu'il est écrit, sinon sans tenir
// compte de la casse ni des accents (comme la recherche de l'explorateur). Pur : l'arbre est donné (`makeTree`), rien n'est lu ni écrit ici.

const DIACRITICS = /\p{M}/gu;

// Le nom comparé sans la casse ni les accents (la ponctuation reste : « *.pdf » doit garder son point).
export const fold = name => String(name).normalize('NFD').replace(DIACRITICS, '').toLowerCase();

const parentOf = path => path.split('/').slice(0, -1).join('/');
const lastPart = path => path.split('/').pop();

// Le dossier `folder` est-il `path` ou dans `path` ? La racine contient tout.
export const inside = (folder, path) => path === '' || folder === path || folder.startsWith(`${path}/`);

// Le chemin que la personne lit : la racine s'écrit `/`.
export const showPath = path => `/${path}`;

// L'arbre : { files (les fichiers vivants de l'explorateur : { key, name, folder, app… }), folders (Set de tous les chemins, parents compris), locale }.
export function makeTree(files, folderPaths, locale) {
  return { files, folders: new Set(folderPaths), locale };
}

const byName = locale => (a, b) => a.localeCompare(b, locale, { sensitivity: 'base', numeric: true });

// Les chemins des dossiers directs de `path`, triés par nom.
export function foldersIn(tree, path) {
  return [...tree.folders].filter(folder => folder !== '' && parentOf(folder) === path).sort((a, b) => byName(tree.locale)(lastPart(a), lastPart(b)));
}

// Les fichiers qui sont dans `path` (pas dans ses sous-dossiers), triés par nom.
export function filesIn(tree, path) {
  return tree.files.filter(file => file.folder === path).sort((a, b) => byName(tree.locale)(a.name || '', b.name || ''));
}

// Combien de fichiers un dossier contient, sous-dossiers compris.
export function countIn(tree, path) {
  return tree.files.filter(file => file.folder === path || file.folder.startsWith(`${path}/`)).length;
}

// Ce que contient le dossier `path`, pour `ls` et les jokers : d'abord les dossiers, puis les fichiers.
export function entriesIn(tree, path) {
  return [...foldersIn(tree, path).map(folder => ({ kind: 'dir', name: lastPart(folder), path: folder })),
    ...filesIn(tree, path).map(file => ({ kind: 'file', name: file.name || '', file }))];
}

// Le dossier direct de `path` qui porte ce nom : tel quel, sinon sans casse ni accents (deux dossiers voisins ne portent jamais le même nom ainsi : il n'y en a
// qu'un). Rend son chemin ou null.
function childFolder(tree, path, name) {
  const all = foldersIn(tree, path);
  return all.find(folder => lastPart(folder) === name) || all.find(folder => fold(lastPart(folder)) === fold(name)) || null;
}

// Les fichiers de `path` qui portent ce nom : tel quel ; s'il n'y en a aucun, sans casse ni accents.
function namedFiles(tree, path, name) {
  const all = filesIn(tree, path);
  const exact = all.filter(file => file.name === name);
  return exact.length ? exact : all.filter(file => fold(file.name || '') === fold(name));
}

// Lit un chemin depuis `cwd` : { dir, rest, named } où `dir` est le dossier le plus profond qui existe, `rest` les noms qui suivent et `named` le dernier nom
// lu quand il est celui d'un dossier (pour savoir s'il y a aussi un fichier de ce nom à côté). `..` et `.` ne sont jamais des noms.
export function walk(tree, cwd, text) {
  const absolute = text.startsWith('/') || text === '~' || text.startsWith('~/');
  const parts = absolute ? [] : cwd.split('/').filter(Boolean);
  const names = (text.startsWith('~') ? text.slice(1) : text).split('/').filter(Boolean);
  let named = null;
  for (let at = 0; at < names.length; at++) {
    const name = names[at];
    if (name === '.') continue;
    if (name === '..') { parts.pop(); named = null; continue; }
    const found = childFolder(tree, parts.join('/'), name);
    if (!found) return { dir: parts.join('/'), rest: names.slice(at).filter(each => each !== '.'), named: null };
    parts.push(lastPart(found));
    named = name;
  }
  return { dir: parts.join('/'), rest: [], named };
}

// Ce que désigne un chemin, d'après l'arbre :
//   { kind: 'dir', path }, { kind: 'file', file }, { kind: 'files', files, name } (plusieurs fichiers portent ce nom), { kind: 'both', path, file } (un dossier
//   et un
//   fichier portent ce nom : un « / » à la fin dit le dossier), { kind: 'none', dir, name, deep } (rien : `dir` est le dossier qui existe, `name` le nom qui
//   manque, `deep` vrai quand il manque plus d'un niveau).
export function lookup(tree, cwd, text) {
  const trailing = text.endsWith('/');
  const { dir, rest, named } = walk(tree, cwd, text);
  if (rest.length === 0) {
    if (!trailing && named && dir) {
      const beside = namedFiles(tree, parentOf(dir), named);
      if (beside.length) return { kind: 'both', path: dir, file: beside[0] };
    }
    return { kind: 'dir', path: dir };
  }
  if (rest.length > 1) return { kind: 'none', dir, name: rest[0], deep: true };
  const files = trailing ? [] : namedFiles(tree, dir, rest[0]);
  if (files.length === 1) return { kind: 'file', file: files[0] };
  if (files.length > 1) return { kind: 'files', files, name: rest[0] };
  return { kind: 'none', dir, name: rest[0], deep: false };
}

// Le mot contient-il un joker (`*` ou `?`) ? Un mot entre guillemets n'en a pas.
export const hasWildcard = word => !word.quoted && /[*?]/.test(word.text);

const WILDCARDS = /[.+^${}()|[\]\\]/g;

// Les éléments que désigne un mot à joker : le dossier de sa dernière barre oblique se lit comme un chemin, le dernier nom est un motif (`*` : tout, `?` : un
// caractère), comparé sans casse ni accents. Rend { dir, matches: [entrée de `entriesIn`] }, ou null quand le dossier n'existe pas.
export function expand(tree, cwd, text) {
  const at = text.lastIndexOf('/');
  const place = at < 0 ? '' : text.slice(0, at + 1);
  const pattern = at < 0 ? text : text.slice(at + 1);
  const found = place ? lookup(tree, cwd, place) : { kind: 'dir', path: cwd };
  if (found.kind !== 'dir') return null;
  const expression = new RegExp(`^${fold(pattern).replace(WILDCARDS, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'u');
  return { dir: found.path, matches: entriesIn(tree, found.path).filter(entry => expression.test(fold(entry.name))) };
}

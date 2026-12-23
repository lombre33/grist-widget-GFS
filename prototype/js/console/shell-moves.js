// Les commandes de fichiers de la console qui ÉCRIVENT (lot 4) : `mkdir`, `mv`, `cp`, `rm`, `rmdir`. Chacune fait le geste de l'explorateur par sa porte
// (js/explorer/explorer-door.js) : même écriture, même corbeille, même Ctrl+Z, et un seul `undo` défait toute la ligne (`door.group`). Elles ne suppriment rien
// pour de bon (`rm` met à la corbeille) et n'écrasent rien : un nom pris est refusé, jamais remplacé. Les mêmes refus que l'explorateur, dits avec ses phrases.
// Les mots sont lus par js/console/shell-paths.js ; un mot à joker (`*.pdf`) donne tous les éléments qui lui correspondent, comme dans un terminal.

import { lookup, walk, expand, hasWildcard, inside, showPath } from './shell-paths.js';

const lastPart = path => path.split('/').pop();
const parentOf = path => path.split('/').slice(0, -1).join('/');

// Les noms d'app des fichiers : « Publipostage+, Calendar+ ».
const appsOf = (env, files) => [...new Set(files.map(file => env.door.appName(file.app)))].join(', ');

// Un mot, lu : l'élément qu'il désigne ({ kind: 'dir', path, name } ou { kind: 'file', file, name }), ou rien (la phrase est dite).
function single(env, command, text, add) {
  const found = lookup(env.tree, env.cwd, text);
  if (found.kind === 'dir' && found.path === '') { env.say('err', 'cs.sh.root', { command }); return; }
  if (found.kind === 'dir') add({ kind: 'dir', path: found.path, name: lastPart(found.path) });
  else if (found.kind === 'file') add({ kind: 'file', file: found.file, name: found.file.name || '' });
  else if (found.kind === 'files') env.say('err', 'cs.sh.ambiguous', { command, name: found.name, apps: appsOf(env, found.files) });
  else if (found.kind === 'both') env.say('err', 'cs.sh.both', { command, name: text });
  else env.say('err', 'cs.sh.notFound', { command, name: text });
}

// Les éléments que désignent ces mots, sans doublon : un joker en donne plusieurs (dossiers d'abord) ; ce qui ne se lit pas est dit.
function targets(env, command, words) {
  const items = [];
  const seen = new Set();
  const add = item => {
    const key = item.kind === 'dir' ? `d:${item.path}` : `f:${item.file.key}`;
    if (!seen.has(key)) { seen.add(key); items.push(item); }
  };
  for (const word of words) {
    if (!hasWildcard(word)) { single(env, command, word.text, add); continue; }
    const found = expand(env.tree, env.cwd, word.text);
    if (!found || !found.matches.length) { env.say('err', 'cs.sh.noMatch', { command, word: word.text }); continue; }
    for (const entry of found.matches) add(entry.kind === 'dir' ? { kind: 'dir', path: entry.path, name: entry.name } :
      { kind: 'file', file: entry.file, name: entry.name });
  }
  return items;
}

// ---------- mkdir ----------

async function makeOne(env, text, parents) {
  const found = walk(env.tree, env.cwd, text);
  if (!found.rest.length) { if (!parents) env.say('err', 'cs.sh.mkdirExists', { name: text }); return; }
  if ((found.rest.length > 1 && !parents) || found.rest.includes('..')) { env.say('err', 'cs.sh.mkdirParent', { name: text }); return; }
  let dir = found.dir;
  for (const name of found.rest) {
    const made = await env.door.makeFolder(dir, name);
    if (made === undefined) return; // la phrase est dite (nom pris, espace partagé, écriture refusée)
    env.tree.folders.add(made);
    dir = made;
  }
  env.say('ok', 'cs.sh.mkdirDone', { path: showPath(dir) });
}

async function mkdir(env, { flags, args }) {
  if (!args.length) { env.say('err', 'cs.sh.missing', { command: 'mkdir' }); return; }
  await env.door.group(async () => { for (const word of args) await makeOne(env, word.text, flags.has('p')); });
}

// ---------- mv ----------

// Dit ce que le rangement a rendu pour un élément qui n'est pas parti (`same`, `inside`, `gone`, ou rien : l'explorateur a dit pourquoi).
function stayed(env, item, result) {
  const key = { same: 'cs.sh.already', inside: 'cs.sh.inside', gone: 'cs.sh.gone' }[result] || 'cs.sh.refused';
  env.say('err', key, { name: item.name });
}

// Les éléments vont dans le dossier `folder`, l'un après l'autre, en UN geste pour `undo`. Un dossier qui part emporte ses fichiers : ils ne sont pas déplacés
// une seconde fois.
async function moveInto(env, all, folder) {
  const leaving = all.filter(item => item.kind === 'dir').map(item => item.path);
  const items = all.filter(item => item.kind === 'dir' || !leaving.some(from => inside(item.file.folder, from))); // jugé avant le premier geste
  let moved = 0;
  await env.door.group(async () => {
    for (const item of items) {
      const result = await (item.kind === 'dir' ? env.door.moveFolder(item.path, folder) : env.door.moveFile(item.file, folder));
      if (result === 'moved') moved++; else stayed(env, item, result);
    }
  });
  if (moved === 1 && items.length === 1) env.say('ok', 'cs.sh.moved', { name: items[0].name, folder: showPath(folder) });
  else if (moved) env.say('ok', 'multi.moved', { n: moved, folder: showPath(folder) });
}

// `mv ancien nouveau` : le nom change, l'élément reste dans son dossier (déplacer et renommer en même temps se fait en deux gestes).
async function renameTo(env, item, target) {
  const home = item.kind === 'dir' ? parentOf(item.path) : item.file.folder;
  if (target.dir !== home) { env.say('err', 'cs.sh.renameElsewhere', { name: item.name }); return; }
  const result = await (item.kind === 'dir' ? env.door.renameFolder(item.path, target.name) : env.door.renameFile(item.file, target.name));
  const said = { renamed: 'ok', same: 'out' }[result] || 'err';
  const key = { renamed: 'cs.sh.renamed', same: 'cs.sh.sameName', taken: 'cs.sh.nameTaken', empty: 'cs.sh.nameEmpty', gone: 'cs.sh.gone' }[result] ||
    'cs.sh.refused';
  env.say(said, key, result === 'taken' ? { name: target.name } : { name: item.name, to: target.name });
}

async function mv(env, { args }) {
  if (args.length < 2) { env.say('err', 'cs.sh.mvUsage'); return; }
  const dest = args[args.length - 1];
  const items = targets(env, 'mv', args.slice(0, -1));
  if (!items.length) return;
  if (hasWildcard(dest)) { env.say('err', 'cs.sh.mvManyToOne', { name: dest.text }); return; } // la destination ne se devine pas : un joker n'y a pas de sens
  const target = lookup(env.tree, env.cwd, dest.text);
  if (target.kind === 'dir') { await moveInto(env, items, target.path); return; }
  if (target.kind === 'both') { env.say('err', 'cs.sh.both', { command: 'mv', name: dest.text }); return; }
  if (target.kind === 'file' || target.kind === 'files') { env.say('err', 'cs.sh.nameTaken', { name: dest.text }); return; }
  if (target.deep) { env.say('err', 'cs.sh.notFound', { command: 'mv', name: dest.text }); return; }
  if (items.length !== 1 || args.length > 2 || hasWildcard(args[0])) { env.say('err', 'cs.sh.mvManyToOne', { name: dest.text }); return; }
  await renameTo(env, items[0], target);
}

// ---------- cp ----------

async function cp(env, { args }) {
  if (!args.length) { env.say('err', 'cs.sh.missing', { command: 'cp' }); return; }
  let folder = null; // null : chaque copie reste à côté de son fichier (comme Ctrl+D)
  let words = args;
  if (args.length >= 2) {
    const target = lookup(env.tree, env.cwd, args[args.length - 1].text);
    if (target.kind !== 'dir') { env.say('err', 'cs.sh.cpFolder', { name: args[args.length - 1].text }); return; }
    folder = target.path;
    words = args.slice(0, -1);
  }
  const items = targets(env, 'cp', words);
  for (const item of items.filter(each => each.kind === 'dir')) env.say('err', 'cs.sh.cpDir', { name: item.name });
  const files = items.filter(item => item.kind === 'file').map(item => item.file);
  let made = 0;
  await env.door.group(async () => {
    for (const file of files) {
      if (!env.door.canCopy(file)) { env.say('err', 'cs.sh.cpApp', { name: file.name || '', app: env.door.appName(file.app) }); continue; }
      const copy = await env.door.copyFile(file, folder === null ? file.folder : folder);
      if (copy) { made++; env.say('ok', 'cs.sh.copied', { name: file.name || '', copy: copy.name || '' }); } else env.say('err', 'cs.sh.refused');
    }
  });
  if (made > 1) env.say('ok', 'multi.duplicated', { n: made });
}

// ---------- rm et rmdir ----------

async function removeFolders(env, dirs) {
  for (const dir of dirs) {
    if (await env.door.removeFolder(dir.path)) env.say('ok', 'cs.sh.removedDir', { name: dir.name });
    else env.say('err', 'cs.sh.refused');
  }
}

async function rm(env, { flags, args }) {
  if (!args.length) { env.say('err', 'cs.sh.missing', { command: 'rm' }); return; }
  const items = targets(env, 'rm', args);
  const files = items.filter(item => item.kind === 'file').map(item => item.file);
  const dirs = items.filter(item => item.kind === 'dir');
  if (!flags.has('r')) for (const dir of dirs) env.say('err', 'cs.sh.rmDir', { name: dir.name });
  await env.door.group(async () => {
    if (files.length) {
      const { done, refused } = await env.door.trashFiles(files);
      for (const { file, text } of refused) env.say('err', 'cs.sh.notTrashed', { name: file.name || '', reason: text });
      if (done) env.say('ok', 'multi.trashed', { n: done });
    }
    if (flags.has('r')) await removeFolders(env, dirs);
  });
}

async function rmdir(env, { args }) {
  if (!args.length) { env.say('err', 'cs.sh.missing', { command: 'rmdir' }); return; }
  const items = targets(env, 'rmdir', args);
  for (const item of items.filter(each => each.kind === 'file')) env.say('err', 'cs.sh.notDir', { command: 'rmdir', name: item.name });
  await env.door.group(() => removeFolders(env, items.filter(item => item.kind === 'dir')));
}

export const MOVES = {
  mkdir: { run: mkdir, flags: 'p' }, mv: { run: mv, flags: '' }, cp: { run: cp, flags: '' }, rm: { run: rm, flags: 'r' }, rmdir: { run: rmdir, flags: '' },
};

// Les commandes qui écrivent : une porte fermée (lecture seule, accès incomplet) les refuse avant de rien lire, et la liste des fichiers est relue d'abord.
export const WRITES = new Set(Object.keys(MOVES));

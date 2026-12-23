// La porte de la console de fichiers (lot 4, demande du porteur du 23/12) : ce que les commandes de js/console/shell-commands.js peuvent faire de
// l'explorateur. Chaque geste est CELUI de l'explorateur (js/explorer/filing.js pour le rangement, la corbeille et la copie que Ctrl+Z entoure, la pile de
// Ctrl+Z) : une commande n'écrit rien que la souris n'aurait écrit, et un `undo` défait ce qu'elle a fait comme un Ctrl+Z. Rien ne passe par le presse-papiers
// ni ne change la ligne choisie de l'explorateur ; seul `cd` le déplace dans un dossier. Ce module ne dessine rien.
//
// c : le contrôleur (`explorer`, `filing`, `shortcuts`, `refreshFiles`, `tapNotices`, `t`, `locale`, `appName`, `typeLabel`, `fullAccess`, `writeBlock`).

import { folderPaths } from './explorer-model.js';
import { writeLockOf } from './explorer-write-lock.js';

// Une liste lue il y a moins de temps que cela suffit à une commande qui ne fait que lire (`ls`, `cd`) ; une commande qui écrit relit toujours d'abord.
const FRESH_MS = 5000;

// Pourquoi ce fichier ne part pas à la corbeille d'ici (l'app ne dit pas comment le supprimer, ou elle doit être ouverte), ou null.
function whyNot(c, bin, file) {
  if (!bin.handles(file)) return c.t('trash.appOnly', { app: c.appName(file.app) });
  const lock = bin.appLockOf(file);
  return lock ? lock.text : null;
}

// Les écouteurs d'un changement d'endroit de l'explorateur (la console de fichiers suit le dossier de l'explorateur, js/console/shell-follow.js). L'explorateur
// appelle `notifyPlace` à chaque dessin : un écouteur compare, il n'agit que si l'endroit a changé.
export function notifyPlace(c) {
  if (c.placeWatchers) for (const listener of [...c.placeWatchers]) listener();
}

export function buildDoor(c) {
  let readAt = 0;
  const { explorer, filing } = c;
  const gestures = () => explorer.gestures;
  return {
    cwd: () => (explorer.state.view === 'folder' ? explorer.state.path : ''),
    goTo: path => explorer.goTo({ view: 'folder', path }),
    watch: listener => {
      (c.placeWatchers ??= new Set()).add(listener);
      return () => c.placeWatchers.delete(listener);
    },
    files: () => explorer.files,
    folders: () => folderPaths(explorer.files, c.locale, explorer.folders),
    locale: () => c.locale,
    typeLabel: file => (file.shortcut ? c.shortcuts.typeLabel(file, other => c.typeLabel(other)) : c.typeLabel(file)),
    appName: app => c.appName(app),
    writeLock: () => writeLockOf({ t: c.t, fullAccess: c.fullAccess, blocked: c.writeBlock() }),
    // La liste que l'explorateur tient peut être vieille (il ne la relit que lorsqu'il est ouvert) : relue avant une commande, sans « Lecture des fichiers… ».
    async fresh({ always }) {
      if (!always && Date.now() - readAt < FRESH_MS) return;
      await c.refreshFiles({ quiet: true });
      readAt = Date.now();
    },
    // Donne à `onSaid` les phrases que GFS dit pendant `run` (« Un autre dossier porte déjà ce nom », « Annulé… ») : la console les garde dans son journal.
    async collect(run, onSaid) {
      const stop = c.tapNotices(onSaid);
      try { await run(); } finally { stop(); }
    },
    group: run => gestures().undo.grouped(run),
    makeFolder: (parent, name) => filing.makeFolder(parent, name),
    moveFile: (file, folder) => filing.moveFileTo(file, folder),
    moveFolder: (path, folder) => filing.moveFolderTo(path, folder),
    renameFile: (file, name) => filing.renameFileTo(file, name),
    renameFolder: (path, name) => filing.renameFolderTo(path, name),
    canCopy: file => gestures().copying.handles(file),
    copyFile: (file, folder) => gestures().copying.copy(file, folder),
    // À la corbeille : les fichiers que GFS sait supprimer partent en un lot, un raccourci se retire, les autres disent pourquoi. Rend { done, refused: [{
    // file, text }] }.
    async trashFiles(files) {
      const { bin } = gestures();
      const refused = [];
      const movable = [];
      let done = 0;
      for (const file of files) {
        if (file.shortcut) { if (await c.shortcuts.remove(file)) done++; else refused.push({ file, text: '' }); continue; }
        const text = whyNot(c, bin, file);
        if (text) refused.push({ file, text }); else movable.push(file);
      }
      if (movable.length) {
        await bin.moveMany(movable, () => { done++; });
        await filing.settled(); // la corbeille s'affiche d'avance et s'écrit derrière : le compte n'est juste qu'une fois les écritures finies
      }
      return { done, refused };
    },
    // Un dossier se supprime quand plus aucun fichier n'est dedans (rien ne s'efface : il ne reste qu'une ligne d'état) ; les fichiers qui viennent de partir
    // à la corbeille sont attendus.
    async removeFolder(path) {
      await filing.settled();
      return filing.deleteFolder(path);
    },
    undo: () => gestures().undo.undo(),
    redo: () => gestures().undo.redo(),
  };
}

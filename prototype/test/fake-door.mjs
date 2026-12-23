// Une doublure de la porte de la console de fichiers (js/explorer/explorer-door.js) : les mêmes réponses que l'explorateur, sur des fichiers en mémoire. Elle sert aux essais unitaires
// (test/console-shell.test.mjs) et à la page d'essai de Firefox (test/pages/console.js) ; ce que l'explorateur écrit vraiment se mesure dans un vrai Grist (labo/run-console-fichiers.mjs).
import { fold } from '../js/console/shell-paths.js';

const parentOf = path => path.split('/').slice(0, -1).join('/');
const lastPart = path => path.split('/').pop();

// Un fichier de l'explorateur : { key, name, folder, app, id, table }.
export const file = (key, name, folder, app = 'pp', family = undefined) => ({ key, name, folder, app, id: Number(key.replace(/\D/g, '')) || 1, table: 'T', family });

export function makeDoor({ files = [], folders = [], cwd = '', lock = null } = {}) {
  const state = { files: files.map(each => ({ ...each })), folders: new Set(folders), cwd, trashed: [], watchers: [], calls: [], tap: null, reads: [], undone: 0 };
  const say = text => { if (state.tap) state.tap(text); };
  const allFolders = () => {
    const found = new Set();
    for (const path of [...state.files.map(item => item.folder), ...state.folders]) {
      const parts = path.split('/').filter(Boolean);
      parts.forEach((_, at) => found.add(parts.slice(0, at + 1).join('/')));
    }
    return [...found];
  };
  const taken = (parent, name) => allFolders().some(path => parentOf(path) === parent && fold(lastPart(path)) === fold(name));
  const door = {
    state,
    cwd: () => state.cwd,
    goTo: path => { state.cwd = path; state.calls.push(['goTo', path]); },
    watch: listener => { state.watchers.push(listener); return () => { state.watchers = state.watchers.filter(each => each !== listener); }; },
    files: () => state.files,
    folders: allFolders,
    locale: () => 'fr',
    typeLabel: item => `type-${item.app}`,
    appName: app => `App ${app}`,
    writeLock: () => lock,
    fresh: async ({ always }) => { state.reads.push(always); },
    collect: async (run, onSaid) => { state.tap = onSaid; try { await run(); } finally { state.tap = null; } },
    group: async run => { state.calls.push(['group']); return run(); },
    makeFolder: async (parent, name) => {
      if (taken(parent, name)) { say('Un autre dossier porte déjà ce nom à cet endroit.'); return undefined; }
      const path = parent ? `${parent}/${name}` : name;
      state.folders.add(path);
      state.calls.push(['makeFolder', path]);
      return path;
    },
    moveFile: async (item, folder) => {
      if (item.folder === folder) return 'same';
      item.folder = folder;
      state.calls.push(['moveFile', item.key, folder]);
      return 'moved';
    },
    moveFolder: async (path, folder) => {
      const target = folder ? `${folder}/${lastPart(path)}` : lastPart(path);
      if (target === path) return 'same';
      if (target.startsWith(`${path}/`)) return 'inside';
      for (const item of state.files) if (item.folder === path || item.folder.startsWith(`${path}/`)) item.folder = target + item.folder.slice(path.length);
      state.folders = new Set([...state.folders].map(each => (each === path || each.startsWith(`${path}/`) ? target + each.slice(path.length) : each)));
      state.calls.push(['moveFolder', path, folder]);
      return 'moved';
    },
    renameFile: async (item, name) => {
      if (!name.trim()) return 'empty';
      if (item.name === name) return 'same';
      if (state.files.some(other => other !== item && other.app === item.app && other.name === name)) return 'taken';
      item.name = name;
      state.calls.push(['renameFile', item.key, name]);
      return 'renamed';
    },
    renameFolder: async (path, name) => {
      if (taken(parentOf(path), name)) return 'taken';
      state.calls.push(['renameFolder', path, name]);
      return 'renamed';
    },
    canCopy: item => item.app !== 'closed',
    copyFile: async (item, folder) => {
      const copy = { ...item, key: `${item.key}c`, name: `Copie de ${item.name}`, folder };
      state.files.push(copy);
      state.calls.push(['copyFile', item.key, folder]);
      return { key: copy.key, name: copy.name };
    },
    trashFiles: async items => {
      const refused = items.filter(item => item.app === 'closed').map(item => ({ file: item, text: 'L’app doit être ouverte.' }));
      const gone = items.filter(item => item.app !== 'closed');
      state.files = state.files.filter(item => !gone.includes(item));
      state.trashed.push(...gone.map(item => item.key));
      return { done: gone.length, refused };
    },
    removeFolder: async path => {
      if (state.files.some(item => item.folder === path || item.folder.startsWith(`${path}/`))) { say('Ce dossier contient encore des fichiers.'); return false; }
      state.folders = new Set([...state.folders].filter(each => each !== path && !each.startsWith(`${path}/`)));
      state.calls.push(['removeFolder', path]);
      return true;
    },
    undo: async () => { state.undone++; say('Annulé : dernier geste.'); return true; },
    redo: async () => true,
  };
  return door;
}


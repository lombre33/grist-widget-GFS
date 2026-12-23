// Ce qu'un « Télécharger en ZIP » met dans l'archive (demande du porteur du 10/12 : télécharger plusieurs fichiers ou un dossier) : du code sans écran, qui
// range ce que la personne a désigné (des dossiers, des fichiers) en chemins de ZIP. Les noms sont rendus sûrs pour tous les systèmes (jamais un « .. » ni un
// nom que Windows refuse), une même place ne reçoit jamais deux fois le même nom (« Facture (2).pdf »), et le dossier désigné devient le premier dossier du
// ZIP : l'ouvrir ne répand pas ses fichiers dans le dossier où l'on extrait. Ce que GFS ne sait pas télécharger (le document d'une app, un raccourci) reste
// dehors, compté pour que la phrase le dise ; rien ne se perd en silence.

import { freeName, sameName } from './gfs-files.js';
import { inside } from '../explorer/explorer-model.js';

const FORBIDDEN = /[\u0000-\u001f\u007f<>:"/\\|?*]+/g;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const PART_MAX = 150;

// Un nom de fichier ou de dossier que tous les systèmes acceptent : sans « / » ni signe réservé, sans point ni blanc à la fin, jamais « . » ni « .. », jamais
// un nom d'appareil de Windows, et pas plus de 150 signes (l'extension est gardée).
export function safePart(name, fallback = '_') {
  let text = String(name ?? '').replace(FORBIDDEN, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  if (!text || /^\.+$/.test(text)) return fallback;
  if (RESERVED.test(text)) text = `_${text}`;
  if (text.length <= PART_MAX) return text;
  const dot = text.lastIndexOf('.');
  const extension = dot > 0 && text.length - dot <= 12 ? text.slice(dot) : '';
  return `${text.slice(0, PART_MAX - extension.length).trim()}${extension}`;
}

// Des noms qui se retrouvent au même endroit : ceux qui se répètent (casse et blancs ignorés) prennent un numéro, « Facture (1).pdf », comme une copie.
export function uniqueNames(names) {
  const taken = [];
  return names.map(name => {
    const used = taken.some(other => sameName(other, name)) ? freeName(name, taken) : name;
    taken.push(used);
    return used;
  });
}

const partsOf = path => String(path ?? '').split('/').filter(Boolean);

// Les fichiers désignés, rangés en chemins de ZIP.
//   roots : [{ folder: 'Chemin/du/dossier' } | { file }] dans l'ordre de la liste ; un dossier désigné prend tous ses fichiers, sous-dossiers compris
//   files : les fichiers que la liste connaît ({ folder, name, weight, ts, shortcut, … }) ; spare : les dossiers que la personne garde sans fichier
//   can(file) : ce que GFS sait télécharger (un PDF qu'il garde, une pièce jointe)
//   formatsOf(file) : les formats dans lesquels l'app d'un document le rend (`actions.exporter`, contrats 5.4, point 29) ; avec plusieurs (23/12, le `.json` et
//   le PDF
//   d'un tableau de Board+), le document donne un élément par format, `{ …, format }`, sous le même nom : « Rétro.json » et « Rétro.pdf »
// Rend { items: [{ path, file, size, date, format? }], dirs: ['Dossier/Vide'], left: { apps, shortcuts }, leftFiles: { apps: [fichier], shortcuts: [fichier] },
// size }, `size` étant le poids estimé de ce qui part ; `leftFiles` garde ce qui reste dehors, pour dire quel document et quelle app, et offrir de l'ouvrir
// (jamais d'impasse).
export function planDownload({ roots, files, spare = [], can, formatsOf = () => [], topFallback = 'Dossier' }) {
  const leftFiles = { apps: [], shortcuts: [] };
  const picked = [];
  const tops = roots.map(root => (root.folder !== undefined ? safePart(partsOf(root.folder).pop(), topFallback) : safePart(root.file.name, 'fichier')));
  const topNames = uniqueNames(tops);
  roots.forEach((root, at) => {
    if (root.folder === undefined) { picked.push({ top: topNames[at], dir: [], file: root.file }); return; }
    const base = partsOf(root.folder);
    for (const file of files.filter(item => inside(item.folder, root.folder))) {
      picked.push({ top: topNames[at], dir: partsOf(file.folder).slice(base.length).map(part => safePart(part)), file, inFolder: true });
    }
  });
  const kept = [];
  for (const entry of picked) {
    if (entry.file.shortcut) leftFiles.shortcuts.push(entry.file);
    else if (!can(entry.file)) leftFiles.apps.push(entry.file);
    else kept.push(entry);
  }
  return { ...pathsOf(kept, roots, topNames, spare, formatsOf), left: { apps: leftFiles.apps.length, shortcuts: leftFiles.shortcuts.length }, leftFiles };
}

// Les chemins : un dossier désigné porte son nom ; dans chaque dossier, les noms qui se répètent prennent un numéro.
function pathsOf(kept, roots, topNames, spare, formatsOf) {
  const inFolder = new Map();
  for (const entry of kept) {
    const key = entry.inFolder ? [entry.top, ...entry.dir].join('/') : '';
    if (!inFolder.has(key)) inFolder.set(key, []);
    inFolder.get(key).push(entry);
  }
  const items = [];
  // le nom d'un fichier choisi seul est déjà l'un des noms de premier niveau (les doublons y sont réglés avec ceux des dossiers) : il ne reçoit pas de numéro
  // de plus
  for (const [key, group] of inFolder) {
    const names = key === '' ? group.map(entry => entry.top) : uniqueNames(group.map(entry => safePart(entry.file.name, 'fichier')));
    group.forEach((entry, at) => {
      const size = Number.isFinite(entry.file.weight) ? entry.file.weight : 0;
      const item = { path: [...(entry.inFolder ? [entry.top, ...entry.dir] : []), names[at]].join('/'), file: entry.file, size,
        date: Number.isFinite(entry.file.ts) ? new Date(entry.file.ts * 1000) : null };
      const formats = formatsOf(entry.file);
      if (formats.length > 1) for (const format of formats) items.push({ ...item, format });
      else items.push(item);
    });
  }
  const used = new Set(items.map(item => item.path.split('/').slice(0, -1).join('/')));
  const dirs = [];
  roots.forEach((root, at) => {
    if (root.folder === undefined) return;
    const base = partsOf(root.folder);
    const own = [topNames[at]];
    const candidates = [own.join('/'), ...spare.filter(folder => folder !== root.folder && inside(folder, root.folder))
      .map(folder => [topNames[at], ...partsOf(folder).slice(base.length).map(part => safePart(part))].join('/'))];
    for (const candidate of candidates) if (![...used].some(dir => inside(dir, candidate)) && !dirs.includes(candidate)) dirs.push(candidate);
  });
  return { items, dirs, size: items.reduce((sum, item) => sum + item.size, 0) };
}

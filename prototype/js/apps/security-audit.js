// L'onglet « Audit » de la fenêtre « Sécurité » : quelles notes de GW Audit montrer (bibliotheques/notes-audit.json, outils/notes-audit.mjs), pour GFS et pour
// les apps du catalogue : GFS, puis les apps installées, puis les autres. Du code sans effet de bord.

import { label } from './manifest.js';

export const AUDIT_PARTS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']);
const VERDICTS = Object.freeze(['conforme', 'reserve', 'non']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isNotes = value => isObject(value) && isObject(value.apps);

// La mesure d'une app, ou null quand le fichier n'en porte pas une lisible.
function entryOf(notes, id) {
  const entry = isNotes(notes) ? notes.apps[id] : null;
  if (!isObject(entry) || !Number.isFinite(entry.note) || !VERDICTS.includes(entry.verdict) || !isObject(entry.parties)) return null;
  return { ...entry, constats: Array.isArray(entry.constats) ? entry.constats : [] };
}

// `notes` : le fichier des notes, ou null s'il ne s'est pas lu. `modules` : modulesModel. Rend { read, apps: [{ id, name (null pour GFS), installed, entry }]
//   }.
export function auditOf({ notes, modules, lang }) {
  const apps = modules.items.filter(item => item.kind === 'app' && item.ok)
    .map(item => ({ id: item.id, name: label(item.manifest.nom, lang), installed: Boolean(item.installed), entry: entryOf(notes, item.id) }));
  const installed = apps.filter(app => app.installed);
  return { read: isNotes(notes), apps: [{ id: 'gfs', name: null, installed: true, entry: entryOf(notes, 'gfs') }, ...installed,
    ...apps.filter(app => !app.installed)] };
}

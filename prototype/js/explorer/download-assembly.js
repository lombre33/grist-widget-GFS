// Le « Télécharger en ZIP » monté pour le contrôleur (js/controller.js, js/explorer/explorer-assembly.js) : la tâche (js/files/downloads.js), ce que le menu en
// demande (js/explorer/download-control.js) et le panneau de l'explorateur (js/explorer/download-panel.js) en partagent l'état. Il ne touche pas au document :
// les fichiers se lisent par ce que GFS sait déjà lire (`c.kept` pour les PDF qu'il garde, `c.pjFolder` pour les pièces jointes de Grist) ou par l'app du
// document (lot 3 : `c.fabrication.exportFile`), et le ZIP est offert au navigateur comme tout téléchargement de GFS.

import { Downloads } from '../files/downloads.js';
import { DownloadControl } from './download-control.js';
import { downloadReason } from '../files/download-reason.js';
import { saveText } from '../apps/dependencies-export.js';
import { formatBytes } from '../weight/weight.js';
import { exportFormat } from '../apps/manifest-fabrication.js';

// Un document d'app que son app sait rendre dans son format naturel (`actions.exporter`, contrats 5.4, point 29), installée et allumée : ce que rien ne bloque.
function exportable(c, file) {
  const app = file.known ? c.appById(file.app) : null;
  return Boolean(app) && exportFormat(app.manifest, file.type) !== null && !c.lockOf(file);
}

const endsWith = (name, format) => String(name).toLowerCase().endsWith(`.${format}`);

// Le document, fabriqué par son app dans son second cadre caché : un File du format de l'app, et son extension à poser au nom (sauf s'il la porte déjà).
async function exportApp(c, file) {
  const nom = String(file.name || '').trim().slice(0, 120);
  const made = await c.fabrication.exportFile({ app: file.app, type: file.type, id: file.id, ...(nom ? { nom } : {}) });
  return { blob: made.fichier, extension: endsWith(file.name, made.type) ? undefined : made.type };
}

// `offerOpen(fichier, texte)` : la phrase « rien ne peut entrer » avec son bouton « Ouvrir le fichier » (js/explorer/explorer-assembly.js).
export function buildDownloads(c, offerOpen) {
  const jobs = new Downloads({
    read: file => (file.pj ? c.pjFolder.fetch(file) : (c.kept.has(file) ? c.kept.fetch(file) : exportApp(c, file))),
      deliver: (name, blob, type) => saveText(c.doc, name, blob, type || 'application/zip'), t: c.t,
      notice: text => c.notice(text),
    reason: error => downloadReason(error, c.t), size: bytes => formatBytes(bytes, c.locale, c.t), now: () => new Date(),
  });
  const control = new DownloadControl({
    jobs, files: () => (c.explorer ? c.explorer.files : []), folders: () => (c.explorer ? c.explorer.folders : []),
    can: file => !file.shortcut && !file.trashed && (c.kept.has(file) || exportable(c, file)), view: () => (c.explorer ? c.explorer.state.view : 'folder'),
      pj: c.pjFolder, t: c.t, locale: c.locale, appName: c.appName, lockOf: file => c.lockOf(file), offerOpen,
      notice: text => c.notice(text), now: () => new Date(),
  });
  return { jobs, control };
}

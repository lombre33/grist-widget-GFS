// Le « Télécharger en ZIP » monté pour le contrôleur (js/controller.js, js/explorer/explorer-assembly.js) : la tâche (js/files/downloads.js), ce que le menu en
// demande (js/explorer/download-control.js) et le panneau de l'explorateur (js/explorer/download-panel.js) en partagent l'état. Il ne touche pas au document :
// les fichiers se lisent par ce que GFS sait déjà lire (`c.kept` pour les PDF qu'il garde, `c.pjFolder` pour les pièces jointes de Grist) ou par l'app du
// document (lot 3 : `c.fabrication.exportFile`), et le ZIP est offert au navigateur comme tout téléchargement de GFS.

import { Downloads } from '../files/downloads.js';
import { DownloadControl } from './download-control.js';
import { downloadReason } from '../files/download-reason.js';
import { saveText } from '../apps/dependencies-export.js';
import { formatBytes } from '../weight/weight.js';
import { exportFormat, exportFormats } from '../apps/manifest-fabrication.js';
import { SCRIPTS_APP } from '../files/script-files.js';
import { scriptTable, scriptFile } from '../files/script-table.js';

// Un document d'app que son app sait rendre dans son format naturel (`actions.exporter`, contrats 5.4, point 29), installée et allumée : ce que rien ne bloque.
function exportable(c, file) {
  const app = file.known ? c.appById(file.app) : null;
  return Boolean(app) && exportFormat(app.manifest, file.type) !== null && !c.lockOf(file);
}

// Les formats dans lesquels l'app d'un document le rend (`actions.exporter`) : [] pour un fichier que GFS garde ou une pièce jointe, et pour une app inconnue.
function formatsOf(c, file) {
  const app = file.known && !file.pj && !c.kept.has(file) ? c.appById(file.app) : null;
  return app ? exportFormats(app.manifest, file.type) : [];
}

const endsWith = (name, format) => String(name).toLowerCase().endsWith(`.${format}`);

// Le document, fabriqué par son app dans son second cadre caché : un File du format de l'app, et son extension à poser au nom (sauf s'il la porte déjà).
// `format` : celui de l'élément du plan quand l'app en rend plusieurs (23/12) ; l'extension est alors toujours posée, deux formats d'un même nom ne se
// confondent jamais.
async function exportApp(c, file, format) {
  const nom = String(file.name || '').trim().slice(0, 120);
  const made = await c.fabrication.exportFile({ app: file.app, type: file.type, id: file.id, ...(nom ? { nom } : {}), ...(format ? { format } : {}) });
  return { blob: made.fichier, extension: !format && endsWith(file.name, made.type) ? undefined : made.type };
}

// Un script Python que GFS garde (js/files/script-table.js) part comme un `.py` ; le document d'une app, par son app.
const readOther = (c, file, item) => (file.app === SCRIPTS_APP ? scriptFile(scriptTable({ port: c.port }), file) : exportApp(c, file, item && item.format));

// `offerOpen(fichier, texte)` : la phrase « rien ne peut entrer » avec son bouton « Ouvrir le fichier » (js/explorer/explorer-assembly.js).
export function buildDownloads(c, offerOpen) {
  const jobs = new Downloads({
    read: (file, item) => (file.pj ? c.pjFolder.fetch(file) : (c.kept.has(file) ? c.kept.fetch(file) : readOther(c, file, item))),
      deliver: (name, blob, type) => saveText(c.doc, name, blob, type || 'application/zip'), t: c.t,
      notice: text => c.notice(text),
    reason: error => downloadReason(error, c.t), size: bytes => formatBytes(bytes, c.locale, c.t), now: () => new Date(),
  });
  const control = new DownloadControl({
    jobs, files: () => (c.explorer ? c.explorer.files : []), folders: () => (c.explorer ? c.explorer.folders : []),
    can: file => !file.shortcut && !file.trashed && (c.kept.has(file) || file.app === SCRIPTS_APP || exportable(c, file)),
      formatsOf: file => formatsOf(c, file),
      view: () => (c.explorer ? c.explorer.state.view : 'folder'),
      pj: c.pjFolder, t: c.t, locale: c.locale, appName: c.appName, lockOf: file => c.lockOf(file), offerOpen,
      notice: text => c.notice(text), now: () => new Date(),
  });
  return { jobs, control };
}

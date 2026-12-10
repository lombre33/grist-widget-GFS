// Le « Télécharger en ZIP » monté pour le contrôleur (js/controller.js, js/explorer/explorer-assembly.js) : la tâche (js/files/downloads.js), ce que le menu en
// demande (js/explorer/download-control.js) et le panneau de l'explorateur (js/explorer/download-panel.js) en partagent l'état. Il ne touche pas au document :
// les fichiers se lisent par ce que GFS sait déjà lire (`c.kept` pour les PDF qu'il garde, `c.pjFolder` pour les pièces jointes de Grist), et le ZIP est offert
// au navigateur comme tout téléchargement de GFS.

import { Downloads } from '../files/downloads.js';
import { DownloadControl } from './download-control.js';
import { downloadReason } from '../files/download-reason.js';
import { saveText } from '../apps/dependencies-export.js';
import { formatBytes } from '../weight/weight.js';

export function buildDownloads(c) {
  const jobs = new Downloads({
    read: file => (file.pj ? c.pjFolder.fetch(file) : c.kept.fetch(file)), deliver: (name, blob) => saveText(c.doc, name, blob, 'application/zip'), t: c.t,
      notice: text => c.notice(text),
    reason: error => downloadReason(error, c.t), size: bytes => formatBytes(bytes, c.locale, c.t), now: () => new Date(),
  });
  const control = new DownloadControl({
    jobs, files: () => (c.explorer ? c.explorer.files : []), folders: () => (c.explorer ? c.explorer.folders : []),
    can: file => !file.shortcut && !file.trashed && c.kept.has(file), view: () => (c.explorer ? c.explorer.state.view : 'folder'), pj: c.pjFolder, t: c.t,
      notice: text => c.notice(text), now: () => new Date(),
  });
  return { jobs, control };
}

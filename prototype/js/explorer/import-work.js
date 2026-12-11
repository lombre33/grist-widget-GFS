// Le travail de chaque fichier de la liste d'import (js/files/import-queue.js) : un PDF, GFS le garde lui-même (js/files/kept-files.js, `receive`) ; un fichier
// d'app (Word, Excel, PowerPoint, Markdown), l'app en fait un modèle en coulisse (js/broker/quiet-import.js). Chacun dit à la liste où il en est (`report`,
// demande du porteur du 11/12 : « savoir si c'est bloqué ou en progression ») : les phrases d'étape `ex.imp.step.*`, et pour un PDF le pourcentage envoyé.
// Sorti de js/explorer/explorer-assembly.js, qui approche des limites de l'outil d'audit.

import { FILES_APP } from '../files/gfs-files.js';
import { legacyRefusal } from '../files/legacy-formats.js';

// Ce que `KeptFiles.receive` dit d'un PDF, traduit pour la liste : la fenêtre du nom pris (la personne est attendue), l'envoi en pourcentage, puis
// l'enregistrement du fichier quand tout est parti.
export function keptSteps(report) {
  return {
    asking: asking => { if (asking) report({ key: 'ex.imp.step.asking' }); },
    progress: part => {
      const percent = Math.round(part * 100);
      report(part >= 1 ? { key: 'ex.imp.step.savingFile' } : { key: 'ex.imp.step.uploading', vars: { percent }, percent });
    },
  };
}

// `c` : le contrôleur (`kept`, `openings`, `refreshFiles`, `t`). Rend le `run(item, batch, report)` de la liste d'import.
export function importWork(c) {
  return async (item, batch, report) => {
    // un nom d'ancien format d'Office (`.doc`) : ses premiers octets disent s'il se lit ; sinon la phrase et le bouton, sans rien envoyer à l'app
    const refused = item.legacy ? await legacyRefusal(item, c.t) : null;
    if (refused) return refused;
    const kept = item.entry.app === FILES_APP;
    const done = kept ? await c.kept.receive(item.entry, item.file, item.folder, batch,
      () => report({ key: 'ex.imp.step.uploading', vars: { percent: 0 }, percent: 0 }),
      keptSteps(report)) : await c.openings.quiet.run(item.entry, item.file, item.folder, report);
    if (done.state !== 'failed' || done.sent) await c.refreshFiles();
    return done;
  };
}

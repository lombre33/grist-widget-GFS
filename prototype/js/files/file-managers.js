// Les gardiens des fichiers que l'explorateur retire, remet, copie et importe, construits pour le contrôleur (js/controller.js) : les PDF que GFS garde
// lui-même (js/files/kept-files.js) et les fichiers des apps (js/files/app-files.js). Sortis du contrôleur pour qu'il reste sous les 600 lignes de code de
// l'outil d'audit ; ce sont des assemblages, sans logique : chaque fonction lit ce que le contrôleur montre (`c`) et reçoit de lui, par `ask` et `hideNotice`,
// ce qu'il garde privé.

import { FilesStore } from './files-store.js';
import { KeptFiles } from './kept-files.js';
import { filesNames } from './gfs-files.js';
import { AppFiles } from './app-files.js';
import { SCRIPTS_ENTRY } from './script-files.js';
import { BIN_TABLE } from './trash-table.js';
import { activeAppCalls } from '../broker/app-calls.js';
import { tablesAsk } from '../ui/ask-tables.js';

// Les fichiers que GFS garde lui-même, les PDF : le cadre d'envoi, la table `GFS_Files` (créée avec l'accord de la personne), et ce qu'il faut pour
// importer, télécharger et supprimer. Le cadre d'envoi ne s'ouvre qu'au premier transfert.
export function buildKept(c, { ask, hideNotice }) {
  const consent = () => ask(tablesAsk(c.t, { title: c.t('files.table.title'), tables: [filesNames().table], note: c.t('files.table.note'),
    details: c.t('files.table.details') }));
  return new KeptFiles({
    store: new FilesStore({ port: c.port, transfer: c.transfer, consent, identity: () => c.identity }), doc: c.doc, container: c.$('stage'),
    inertTargets: c.inertTargets, t: c.t, lang: () => c.lang, locale: () => c.locale, now: () => Date.now(),
    fullAccess: () => c.fullAccess, readonly: () => c.readonly, notice: text => c.notice(text), refresh: () => c.refreshFiles(),
    hideNotice: said => { if (c.$('toast').textContent === said) hideNotice(); },
      folder: () => (c.explorer.state.view === 'folder' ? c.explorer.state.path : ''), rangement: { setFiling: entries => c.filing.rangeNew(entries) },
    reader: file => c.readerOf(file), session: () => c.session,
  });
}

// Les fichiers des apps à la corbeille et à la copie : le gardien des tables que les manifestes disent savoir retirer, remettre et copier (`suppression`,
// `copie`) ; `GFS_Trash` naît avec l'accord de la personne. Un fichier qui tient à plus qu'une ligne (contrats 2.4 `appel`) : l'app ouverte seule sait le
// fermer ou le copier.
export function buildAppFiles(c, { ask }) {
  const consent = () => ask(tablesAsk(c.t, { title: c.t('trash.table.title'), tables: [BIN_TABLE], note: c.t('trash.table.note'),
    details: c.t('trash.table.details') }));
  return new AppFiles({
    port: c.port, apps: () => [...c.validApps(), SCRIPTS_ENTRY], consent, identity: () => c.identity, now: () => Date.now(), readonly: () => c.readonly,
      fullAccess: () => c.fullAccess, t: c.t, appName: c.appName,
    // les colonnes qu'« Supprimer définitivement » relit (les clés des lignes liées), sans les images ni les textes lourds : la lecture légère, à l'instant
    read: async (table, columns) => ((c.fileReader && (await c.fileReader.read(table, columns, { fresh: true }))) || { data: null }).data,
    ...activeAppCalls(() => c.session),
  });
}

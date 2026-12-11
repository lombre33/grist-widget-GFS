// « Ouvrir comme document dans <l'app> » du menu d'un PDF (demande du porteur du 11/12 ; js/shell/document-entry.js, js/atelier/atelier-document.js) :
// l'article qui donne le PDF à l'Atelier PDF pour qu'il en fasse un fichier Word, que l'app qui reçoit le Word (Publipostage+) ouvre comme un document non
// enregistré. Grisé jamais masqué : sans app qui reçoive le Word, ou tant que son accès ou son extension manque, l'article reste là et son clic dit ce qui le
// débloque (le geste `onDocument` le dit, js/shell/document-entry.js). Ni pendant un choix de fichier pour une app, ni sans la porte du geste (les essais de
// l'explorateur seul).

import { wordEntryOf } from '../files/import-file.js';

// x : le même objet que js/explorer/explorer-menus.js (`t`, `opts` (importTypes, appName, onDocument), `choice`). Rend [] ou l'article, sous forme de liste.
export function documentItem(x, file) {
  const { t, opts } = x;
  if (!opts.onDocument || x.choice) return [];
  const entry = wordEntryOf(opts.importTypes());
  const label = entry ? t('pdoc.menu', { app: opts.appName(entry.app) }) : t('pdoc.menuNone');
  return [{ label, icon: 'doc', greyed: !entry || Boolean(entry.greyed), run: () => opts.onDocument(file) }];
}

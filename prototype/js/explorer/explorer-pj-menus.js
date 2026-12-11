// Le menu d'une ligne du dossier « Pièces jointes de Grist » (js/explorer/pj-folder.js) : lire un PDF (ou télécharger), télécharger, envoyer un PDF à
// l'atelier,
// ouvrir un dossier. Renommer,
// déplacer et supprimer restent là, grisés (jamais masqués) : ces fichiers sont dans les cellules de Grist, le clic dit où ils se changent. Rien ne s'y garde.
//
// x : le même objet que js/explorer/explorer-menus.js (`t`, `opts` (notice, onAtelier), `shown`, `openAs`, `pjReader`, `act.activate`, `act.pjDownload`).

import { documentItem } from './explorer-document.js';

const item = (label, glyph, run, hint) => ({ label, icon: glyph, run, hint });

export function pjItems(x, key) {
  const { t, opts, act } = x;
  const fixed = (label, glyph, hint, text) => ({ label, icon: glyph, hint, greyed: true, run: () => opts.notice(text) });
  if (key.startsWith('dir:')) {
    const why = t('pj.folderReadOnly');
    const zip = opts.downloads ? [opts.downloads.folderItem(key.slice(4), false)] : [];
    return [item(t('ex.openFolder'), 'open', () => act.activate(key), t('key.enter')), ...zip, fixed(t('ex.rename'), 'edit', 'F2', why),
      fixed(t('ex.move'), 'move', undefined, why), '-',
      fixed(t('ex.deleteFolder'), 'trash', t('key.delete'), why)];
  }
  const file = x.shown.find(entry => entry.key === key);
  if (!file) return null;
  const why = t('pj.readOnly');
  // « Atelier PDF » : pour un PDF, ou une pièce dont le nom ne dit rien (c'est le contenu qui juge, à l'ouverture)
  const atelier = opts.onAtelier && file.pj.pdf !== false ? [item(t('at.menu'), 'atelier', () => opts.onAtelier(file)), ...documentItem(x, file)] : [];
  // le geste principal : « Lire » dans l'app qui lit les PDF (grisé tant qu'elle n'est pas prête : le clic dit ce qui la débloque), sinon « Télécharger » ;
  // quand le geste est de lire, « Télécharger » reste juste après (demande du porteur du 08/12)
  const open = x.openAs(file);
  const download = x.pjReader(file) ? [item(t('pj.download'), 'download', () => act.pjDownload(file))] : [];
  return [{ ...item(open.label, open.icon, () => act.activate(key), t('key.enter')), greyed: open.greyed }, ...download, ...atelier, '-',
    fixed(t('ex.rename'), 'edit', 'F2', why),
    fixed(t('ex.move'), 'move', undefined, why), fixed(t('trash.move'), 'trash', t('key.delete'), why)];
}

// Le menu d'une ligne du dossier « Pièces jointes de Grist » (js/explorer/pj-folder.js) : télécharger, envoyer un PDF à l'atelier, ouvrir un dossier. Renommer,
// déplacer et supprimer restent là, grisés (jamais masqués) : ces fichiers sont dans les cellules de Grist, le clic dit où ils se changent. Rien ne s'y garde.
//
// x : le même objet que js/explorer/explorer-menus.js (`t`, `opts` (notice, onAtelier), `shown`, `act.activate`).

const item = (label, glyph, run, hint) => ({ label, icon: glyph, run, hint });

export function pjItems(x, key) {
  const { t, opts, act } = x;
  const fixed = (label, glyph, hint, text) => ({ label, icon: glyph, hint, greyed: true, run: () => opts.notice(text) });
  if (key.startsWith('dir:')) {
    const why = t('pj.folderReadOnly');
    return [item(t('ex.openFolder'), 'open', () => act.activate(key), t('key.enter')), fixed(t('ex.rename'), 'edit', 'F2', why),
      fixed(t('ex.move'), 'move', undefined, why), '-',
      fixed(t('ex.deleteFolder'), 'trash', t('key.delete'), why)];
  }
  const file = x.shown.find(entry => entry.key === key);
  if (!file) return null;
  const why = t('pj.readOnly');
  // « Atelier PDF » : pour un PDF, ou une pièce dont le nom ne dit rien (c'est le contenu qui juge, à l'ouverture)
  const atelier = opts.onAtelier && file.pj.pdf !== false ? [item(t('at.menu'), 'atelier', () => opts.onAtelier(file))] : [];
  return [item(t('pj.download'), 'download', () => act.activate(key), t('key.enter')), ...atelier, '-', fixed(t('ex.rename'), 'edit', 'F2', why),
    fixed(t('ex.move'), 'move', undefined, why), fixed(t('trash.move'), 'trash', t('key.delete'), why)];
}

// L'assistant « Nouveau guide » (module Guide, retour du porteur du 30/11 : « la partie démarche a encore des trucs pas fous sur l'interface et l'UX » ;
// choix : « Les deux » chantiers, dont créer le premier guide sans passer par un long formulaire). Une page : le nom du guide, l'annuaire d'où viennent les
// contacts ; tout le reste est posé par défaut (une table de démarches neuve, une colonne « Contact »), et la page dit mot pour mot ce que GFS ajoute au
// document : le bouton « Créer le guide » EST l'accord de la personne. L'annuaire et le répertoire se créent par la même fenêtre depuis le 23/12
// (js/annuaire/create-window.js). Elle ne parle pas à Grist : js/guide/guide-control.js écrit.

import { pickFrom } from '../ui/pick-window.js';
import { tablesPlan } from '../ui/ask-tables.js';
import { GUIDES_TABLE } from './guide-config.js';
import { chooser, formRow } from '../annuaire/annuaire-setup-shared.js';
import { createWindow, freeName } from '../annuaire/create-window.js';

// o : { container, inertTargets(), t, taken: [noms déjà pris], directories: [{ row, name, table }], table (le nom de la table que GFS créerait), guidesExist
//   (vrai : `GFS_Guides` est déjà là), writeBlock() -> texte ou null, directory (la ligne de l'annuaire proposé d'avance, facultatif) }
// Rend { name, directory }, { advanced: true, name, typed } (le réglage complet), ou null quand la personne renonce.
export async function guideWizard(o) {
  const { t, directories, container, inertTargets } = o;
  // L'annuaire proposé d'avance (« Créer un guide… » depuis la fiche d'une personne), sinon le premier.
  const asked = directories.find(each => String(each.row) === String(o.directory)) || directories[0];
  let directory = asked ? String(asked.row) : '';

  const choose = async win => {
    const items = [{ value: '', label: t('gd.set.noDirectory'), glyph: 'x', hint: t('gd.set.noDirectoryHint') },
      ...directories.map(each => ({ value: String(each.row), label: each.name, glyph: 'annuaire', hint: each.table }))];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('gd.wiz.directory'), items, none: t('an.noneFound'), current: directory });
    if (chosen !== null) { directory = chosen; win.repaint(); }
  };
  // Ce que GFS ajoutera : les tables, une par puce ; les colonnes sont sous « Détails ».
  const plan = () => tablesPlan(t, { note: t('gd.wiz.starter'),
    tables: [{ name: o.table, role: t('gd.wiz.role') }, ...(o.guidesExist ? [] : [GUIDES_TABLE])],
    details: [t(directory ? 'gd.wiz.doContactDirectory' : 'gd.wiz.doContactText', { table: o.table }), t('gd.wiz.doTypes')] });

  const out = await createWindow({ container, inertTargets, t, cls: 'gd-wiz', title: t('gd.wiz.title'), create: t('gd.wiz.create'),
    advancedHint: t('gd.wiz.advancedHint'), writeBlock: o.writeBlock,
    name: { label: t('gd.wiz.name'), value: freeName(t('gd.wiz.defaultName'), o.taken), names: o.taken, empty: t('gd.set.errName'),
      taken: t('gd.set.errTaken') },
    rows: () => [formRow(t('gd.wiz.directory'), chooser(t, 'wz-directory', (directories.find(each => String(each.row) === directory) || {}).name || '',
      { act: 'directory' }), t(directories.length ? 'gd.wiz.directoryHint' : 'gd.wiz.directoryNone')), plan()],
    acts: { directory: choose }, mark: () => directory });
  return out && !out.advanced ? { ...out, directory } : out;
}

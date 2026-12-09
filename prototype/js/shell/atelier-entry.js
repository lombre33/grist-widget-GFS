// La porte du module Atelier PDF (demande du porteur du 08/12) : le bouton de l'explorateur et l'article « Atelier PDF » du menu d'un PDF l'ouvrent ici. Le
// module (js/atelier/) ne se charge qu'au premier clic : GFS ne paie ni son code ni son moteur tant que la personne n'ouvre pas l'atelier. Le contrôleur (`c`)
// garde le contrôle monté (`c.atelier`) pour que la langue le suive et pour que le travail qu'on a fermé se reprenne à l'ouverture suivante.

import { reportLoadFailure } from './lazy-failure.js';
import { atelierItems, atelierKind } from '../explorer/explorer-atelier.js';

async function control(c) {
  if (!c.atelier) {
    const { createAtelier } = await import('../atelier/atelier-control.js');
    c.atelier ??= createAtelier(c);
  }
  return c.atelier;
}

// Ouvre l'atelier ; `file` (le fichier choisi dans l'explorateur) y entre comme une ligne quand c'est un PDF que GFS garde et sait lire (un autre fichier, un
// raccourci, un fichier à la corbeille : l'atelier s'ouvre sans lui). Une pièce jointe de Grist (`file.pj`, js/explorer/pj-folder.js) y entre aussi : elle est
// téléchargée, jugée sur son contenu, et reste dans sa cellule. Plusieurs fichiers choisis (`file` est alors une liste, dans l'ordre de la liste de
// l'explorateur) : les PDF s'y assemblent en une ligne, ce qui n'est pas un PDF reste de côté et se dit. Un module qui ne se charge pas (le réseau, un fichier
// absent) se dit à la personne, sans rien casser.
export async function openAtelier(c, file = null) {
  try {
    const atelier = await control(c);
    if (Array.isArray(file)) { const { items, skipped } = atelierItems(c.kept, file); await atelier.assemble(items, skipped); return; }
    const piece = file && file.pj ? file : null;
    const pdf = atelierKind(c.kept, file) === 'pdf' ? file : null;
    await atelier.open(pdf, piece);
  } catch (error) {
    console.error('GFS : l\'atelier PDF ne s\'ouvre pas', error);
    await reportLoadFailure(c, error, 'at.loadFailed');
  }
}

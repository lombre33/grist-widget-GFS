// Le fichier que vise un raccourci de l'explorateur, et « Aller au fichier d'origine » (js/files/shortcuts.js). Sortis de js/explorer/explorer.js pour qu'il
// reste sous les 600 lignes de code de l'outil d'audit. Rien ne s'y garde : l'explorateur donne ce qu'il montre.

import { ACCEPTED } from '../sharing/received-state.js';
import { originOf } from '../files/shortcuts.js';

// Le fichier que vise un raccourci, tel que la liste le montre : un fichier vivant ou une arrivée acceptée ; rien quand la cible n'est plus lue.
export function shortcutTarget(file, files, arrivals) {
  if (file.shortcut.state !== 'ok') return null;
  const { target } = file.shortcut;
  return files.find(item => item.key === target) || arrivals.find(item => item.key === target && item.received.state === ACCEPTED) || null;
}

// « Aller au fichier d'origine » : la liste s'ouvre sur le dossier de la cible (ou sur « Partagés avec moi »), et la ligne prend le clavier.
// x : { target (le fichier visé, ou null), notice(texte), t, goView(vue), goFolder(chemin), reveal(clé) }
export function showOrigin(x) {
  if (!x.target) { x.notice(x.t('sc.missing')); return; }
  const at = originOf(x.target);
  if (at.view === 'shared') x.goView('shared'); else x.goFolder(at.path);
  x.reveal(x.target.key);
}

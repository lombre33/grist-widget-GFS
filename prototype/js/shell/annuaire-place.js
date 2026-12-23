// Où l'annuaire se pose (23/12, changement 3 de l'audit de l'interface du 22/12, décidé par le porteur : « à la place de la liste, dans le cadre de
// l'explorateur » ; contrats 6.4 point 49). Il est un module comme « Fichiers » : il prend la place de la liste, la barre des modules reste à gauche et sert de
// sortie, sans voile ni bouton « Fermer ». Ouvert depuis une app, il amène l'explorateur (même cadre partout) et Échap ou « Retour à l'app » rend l'app. Il ne
// reste une fenêtre posée par-dessus que là où l'explorateur ne peut pas céder sa place : une autre fenêtre est ouverte (« Gérer les partages » mène à un
// niveau : ce qu'on y tapait est gardé dessous), ou une app attend le choix d'un fichier.

import { mountWindow } from '../ui/modal.js';

export const MODULE = 'annuaire';

// La pose de l'annuaire pour le contrôleur `c` : reçoit { container, root (son nœud), inertTargets, onKey, onLeave (la personne repart par la barre) } et rend
// { opener, unmount(), framed (il est dans le cadre de l'explorateur), back() -> { label, run } ou rien (le bouton qui en sort, à côté du nom) }.
export const annuairePlace = c => opts => {
  const { explorer, t } = c;
  if (!explorer || explorer.root.inert || explorer.root.classList.contains('ex--choose')) {
    return { ...mountWindow(opts), framed: false, back: () => ({ label: t('an.back'), run: null }) };
  }
  const { root, onKey, onLeave } = opts;
  const doc = root.ownerDocument;
  const fromApp = !explorer.isOpen;
  const opener = fromApp ? null : doc.activeElement;
  if (fromApp) c.showExplorer();
  let gone = false;
  explorer.module.show({ id: MODULE, node: root, onLeave: () => { gone = true; onLeave(); } });
  doc.addEventListener('keydown', onKey, true);
  return {
    opener, framed: true,
    // « Retour à l'app », comme au pied de l'explorateur : seulement quand une app est ouverte derrière.
    back: () => (c.session ? { label: t('ex.close'), run: () => c.hideExplorer() } : null),
    unmount() {
      doc.removeEventListener('keydown', onKey, true);
      if (gone) return;
      explorer.module.hide(MODULE);
      if (fromApp && c.session && explorer.isOpen) c.hideExplorer(); // on revient d'où l'on vient
    },
  };
};

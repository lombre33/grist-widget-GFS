// Une fenêtre où l'on tape ne se ferme jamais sur ce qui est saisi sans le dire (règle absolue du porteur, 03/12 : « aucun texte tapé ne doit JAMAIS être
// perdu » ; audit du 15/12, défaut n° 1 : Échap fermait « Nouvel annuaire », « Modifier » une fiche et « Nouveau groupe » sans rien demander). La base commune
// des fenêtres (js/ui/modal.js) ne sait pas ce qui est saisi : chaque fenêtre dit si elle a de la saisie (`dirty`), et ce garde pose la question quand la
// personne sort. Il sert à toutes les sorties d'une même fenêtre : Échap (le `keepOpen` d'`openModal`), le bouton « Annuler » ou « Terminé », le changement
// d'onglet qui défait un formulaire. Sans saisie, rien ne change : la fenêtre se ferme comme avant. Avec saisie, la question « Abandonner la saisie ? »
// s'ouvre au-dessus, et le clavier y est sur « Continuer la saisie » (`safeFirst`) : un Entrée distrait, ou un Échap, ne perd rien ; seul un clic sur
// « Abandonner » (ou Tab, puis Entrée) laisse partir ce qui a été tapé. La question ne se pose qu'une fois à la fois.

import { ask } from './ask-window.js';

// opts : { container, inertTargets(), t, dirty() -> vrai quand la fenêtre a de la saisie non enregistrée, busy?() -> vrai pendant une écriture (rien ne se
//   quitte alors : la fenêtre rend la main quand elle a fini), question? (la fenêtre de question : `ask` par défaut, remplaçable dans un essai) }.
// Rend { hold(leave), request(leave), asking }.
export function leaveGuard({ container, inertTargets, t, dirty, busy = () => false, question = ask }) {
  let asking = false;

  const sure = async () => {
    asking = true;
    try {
      return Boolean(await question({ container, inertTargets, title: t('leave.title'), message: t('leave.text'), confirmLabel: t('leave.yes'),
        cancelLabel: t('leave.no'), safeFirst: true }));
    } finally { asking = false; }
  };

  // La personne veut sortir : rend vrai quand la sortie est RETENUE (une écriture est en cours, la question est déjà posée, ou elle va l'être et `leave` sera
  // appelée si la personne abandonne), faux quand elle peut se faire tout de suite (rien de saisi). À brancher sur le `keepOpen` d'`openModal`.
  const hold = leave => {
    if (busy() || asking) return true;
    if (!dirty()) return false;
    void sure().then(yes => { if (yes) leave(); });
    return true;
  };

  // Une sortie par un bouton : `leave` quand elle peut se faire (tout de suite, ou après le « Abandonner » de la personne).
  const request = leave => { if (!hold(leave)) leave(); };

  return { hold, request, get asking() { return asking; } };
}

// « Jamais d'impasse » (décision du porteur du 04/12 ; docs/impasses.md) pour les gestes d'une ligne que seule l'app sait faire (dupliquer, mettre à la
// corbeille) : la phrase « ouvrez le fichier dans son app » devient une question avec son bouton « Ouvrir le fichier » (js/ui/redirect.js). Sans l'option
// `offerOpen` (l'explorateur monté seul, sans le contrôleur de GFS), la phrase reste un avis.

// opts : { offerOpen(file, text) (facultative), notice(text) }
export const offerOpen = (opts, file, text) => (typeof opts.offerOpen === 'function' ? opts.offerOpen(file, text) : opts.notice(text));

// Le geste attend l'app ouverte (`gesture.appLockOf` rend la phrase « Ouvrez {app} pour… ») : vrai quand la phrase a été offerte avec son bouton. Une autre
// raison (document en lecture, accès partiel) n'a rien à voir avec l'app : elle reste dite par le geste lui-même.
export function offerWhenWaiting(opts, file, gesture, text) {
  const lock = typeof gesture.appLockOf === 'function' ? gesture.appLockOf(file) : null;
  if (!lock || lock.text !== text) return false;
  offerOpen(opts, file, text);
  return true;
}

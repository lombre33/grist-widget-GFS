// Les textes des flèches « précédent / suivant » (js/shell/place-steps.js, js/broker/place-moves.js ; demande du porteur, 04/12), en français (vouvoiement) et
// en anglais dans le même lot. Ils rejoignent js/i18n/i18n.js, qui reste sous les 600 lignes de code de l'outil d'audit. Le fichier ou le dossier disparu se
// dit par les phrases de la reprise (`resume.gone`, `resume.locked`).

export const PLACES_STRINGS = Object.freeze({
  fr: {
    'pl.backTip': 'Précédent : revenir à l’endroit d’avant (clic droit : la liste des endroits)',
    'pl.forwardTip': 'Suivant : aller à l’endroit d’après (clic droit : la liste des endroits)',
    'pl.list': 'Endroits visités',
    'pl.here': 'ici',
    'pl.noBack': 'Il n’y a rien avant : c’est le premier endroit retenu dans cet onglet.',
    'pl.noForward': 'Il n’y a rien après : vous êtes à l’endroit le plus récent.',
    'pl.unavailable': 'Impossible de retrouver cet endroit pour le moment.',
  },
  en: {
    'pl.backTip': 'Back: return to the previous place (right-click: the list of places)',
    'pl.forwardTip': 'Forward: go to the next place (right-click: the list of places)',
    'pl.list': 'Places visited',
    'pl.here': 'here',
    'pl.noBack': 'There is nothing before: this is the first place kept in this tab.',
    'pl.noForward': 'There is nothing after: you are at the most recent place.',
    'pl.unavailable': 'This place cannot be found right now.',
  },
});

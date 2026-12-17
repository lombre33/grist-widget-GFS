// La question posée quand on quitte une fenêtre où quelque chose est saisi et pas enregistré (js/ui/leave-guard.js), en français (vouvoiement) et en anglais
// dans le même lot. Elle rejoint les textes de GFS par js/i18n/i18n.js.

export const LEAVE_STRINGS = Object.freeze({
  fr: {
    'leave.title': 'Abandonner la saisie ?',
    'leave.text': 'Ce que vous avez saisi dans cette fenêtre n’est pas enregistré. Si vous quittez, vos changements seront perdus.',
    'leave.yes': 'Abandonner',
    'leave.no': 'Continuer la saisie',
  },
  en: {
    'leave.title': 'Discard what you typed?',
    'leave.text': 'What you typed in this window is not saved. If you leave, your changes will be lost.',
    'leave.yes': 'Discard',
    'leave.no': 'Keep editing',
  },
});

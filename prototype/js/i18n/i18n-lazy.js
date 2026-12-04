// Les textes du module qui ne se charge pas au geste (l'annuaire, le guide : js/shell/lazy-failure.js), en français (vouvoiement) et en anglais dans le même
// lot. Ils rejoignent ceux de GFS par js/i18n/i18n.js.

export const LAZY_STRINGS = Object.freeze({
  fr: {
    'lazy.title': '{nom.gfs} doit se recharger',
    'lazy.text': 'Un fichier de {nom.gfs} n’a pas pu être chargé : GitHub vient sans doute de publier une mise à jour et garde un instant l’ancienne réponse. '
      + '{nom.gfs} peut se recharger sous une adresse neuve ; rouvrez ensuite ce que vous veniez d’ouvrir. Enregistrez d’abord ce que vous faites dans une app ouverte.',
    'lazy.reload': 'Recharger {nom.gfs}',
    'lazy.later': 'Plus tard',
  },
  en: {
    'lazy.title': '{nom.gfs} needs to reload',
    'lazy.text': 'A {nom.gfs} file could not be loaded: GitHub has probably just published an update and keeps the old answer for a moment. '
      + '{nom.gfs} can reload itself at a fresh address; then open again what you were opening. Save what you are doing in an open app first.',
    'lazy.reload': 'Reload {nom.gfs}',
    'lazy.later': 'Later',
  },
});

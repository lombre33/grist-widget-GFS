// Les textes du format du numéro de téléphone (demande du porteur du 15/12 : « un format français par défaut, mais prévoir dans les paramètres du champ
// téléphone de pouvoir changer : l'indicatif par défaut, le format US, etc. »), en français (vouvoiement) et en anglais dans le même lot. Ils rejoignent ceux
// du module par js/i18n/i18n-annuaire.js.

export const ANNUAIRE_PHONE_STRINGS = Object.freeze({
  fr: {
    'an.phone.fmt.FR': 'France',
    'an.phone.fmt.CH': 'Suisse',
    'an.phone.fmt.ES': 'Espagne',
    'an.phone.fmt.US': 'États-Unis et Canada',
    'an.phone.fmt.none': 'Aucun format (tel que saisi)',
    'an.set.phoneFmt': 'Format du numéro',
    'an.set.phoneFmtHint': 'Le pays dit comment les chiffres se groupent, à la frappe dans « Modifier » et à l’affichage. Un numéro qu’on ne sait pas lire reste tel quel.',
    'an.set.phoneIntl': 'Écrire l’indicatif',
    'an.set.phoneIntlHint': 'Le numéro s’écrit avec « +{dial} » devant.',
    'an.set.phoneIntlOff': 'Disponible avec un pays : sans format, le numéro reste tel qu’il est saisi.',
    'an.set.phoneExample': 'Exemple : {sample}',
    'an.set.phoneExampleNone': 'Exemple : le numéro reste tel qu’il est saisi.',
    'an.set.phoneNoneHint': 'Rien n’est regroupé ni réécrit.',
    'an.set.phoneDial': 'Indicatif +{dial}',
    'an.set.phoneNoMatch': 'Aucun pays ne correspond.',
  },
  en: {
    'an.phone.fmt.FR': 'France',
    'an.phone.fmt.CH': 'Switzerland',
    'an.phone.fmt.ES': 'Spain',
    'an.phone.fmt.US': 'United States and Canada',
    'an.phone.fmt.none': 'No format (as typed)',
    'an.set.phoneFmt': 'Number format',
    'an.set.phoneFmtHint': 'The country says how digits are grouped, as you type in the edit window and when the number is shown. A number that cannot be read is left as it is.',
    'an.set.phoneIntl': 'Write the country code',
    'an.set.phoneIntlHint': 'The number is written with “+{dial}” in front.',
    'an.set.phoneIntlOff': 'Available with a country: without a format, the number stays as typed.',
    'an.set.phoneExample': 'Example: {sample}',
    'an.set.phoneExampleNone': 'Example: the number stays as typed.',
    'an.set.phoneNoneHint': 'Nothing is regrouped or rewritten.',
    'an.set.phoneDial': 'Country code +{dial}',
    'an.set.phoneNoMatch': 'No country matches.',
  },
});

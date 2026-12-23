// Les textes de la porte « ouvrir le lien » (js/shell/link-door.js ; contrats 5.4, point 31) : la question que GFS pose quand une app demande à ouvrir une
// adresse. Français (vouvoiement) et anglais dans le même lot. Ils rejoignent ceux de GFS dans js/i18n/i18n.js.

export const WEBLINK_STRINGS = Object.freeze({
  fr: Object.freeze({
    'weblink.title': 'Ouvrir ce lien ?',
    'weblink.lead': '{app} demande à ouvrir cette adresse dans un nouvel onglet :',
    'weblink.plain': 'Cette adresse n’est pas chiffrée (http) : ce que vous y saisirez pourrait être lu.',
    'weblink.idn': 'Le nom du site contient des caractères spéciaux : vérifiez qu’il s’agit bien du site attendu.',
    'weblink.mail': 'Votre messagerie s’ouvrira avec ce message ; rien n’est envoyé sans vous.',
    'weblink.tel': 'Votre application d’appel s’ouvrira avec ce numéro.',
    'weblink.open': 'Ouvrir',
    'weblink.cancel': 'Annuler',
  }),
  en: Object.freeze({
    'weblink.title': 'Open this link?',
    'weblink.lead': '{app} wants to open this address in a new tab:',
    'weblink.plain': 'This address is not encrypted (http): anything you type there could be read.',
    'weblink.idn': 'The site name contains special characters: check that it is the site you expect.',
    'weblink.mail': 'Your mail app will open with this message; nothing is sent without you.',
    'weblink.tel': 'Your calling app will open with this number.',
    'weblink.open': 'Open',
    'weblink.cancel': 'Cancel',
  }),
});

// Les textes de GFS sans la marque (décision du porteur, 04/12 : « tout disparaît, sauf la licence, rien n'est mis à la place »). Avec `marque=0` dans
// l'adresse du widget, `createI18n` (js/i18n/i18n.js) pose ces textes par-dessus ceux de js/i18n/i18n.js et de js/i18n/i18n-explorer.js : les douze qui disent
// « Grist Factory » (« À propos », info-bulles, thème d'origine, app ou extension demandée). Aucun nom n'est mis à la place : des mots qui décrivent seulement
// ce que fait le bouton. Le sigle « GFS » des phrases n'est pas touché ici. Les mêmes clés en français et en anglais ; test/marque-blanche.test.mjs le garde,
// et garde aussi qu'aucun de ces textes ne dit « Grist Factory ».

export const WHITE_LABEL_STRINGS = Object.freeze({
  fr: {
    'gfs.title': 'Barre d’outils',
    'gfs.appsTip': 'Apps et extensions',
    'set.tip': 'Réglages',
    'set.tipRisk': 'Réglages (sécurité : {n} {n|point à régler|points à régler})',
    'about.title': 'À propos',
    'about.text': '',
    'lang.tip': 'Langue de l’explorateur et de ses apps',
    'theme.tip': 'Thème de l’explorateur et de ses apps',
    'theme.amb.defaut': 'Par défaut',
    'theme.reset': 'Revenir au thème par défaut',
    'ex.lockedApp': 'Demande l’app {app}',
    'ex.lockedExtension': 'Demande l’extension {name}',
  },
  en: {
    'gfs.title': 'Toolbar',
    'gfs.appsTip': 'Apps and extensions',
    'set.tip': 'Settings',
    'set.tipRisk': 'Settings (security: {n} {n|item to deal with|items to deal with})',
    'about.title': 'About',
    'about.text': '',
    'lang.tip': 'Language of the explorer and its apps',
    'theme.tip': 'Theme of the explorer and its apps',
    'theme.amb.defaut': 'Default',
    'theme.reset': 'Back to the default theme',
    'ex.lockedApp': 'Needs the {app} app',
    'ex.lockedExtension': 'Needs the {name} extension',
  },
});

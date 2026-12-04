// Les textes du choix « CDN ou copie figée » des bibliothèques natives d'une app (demande du porteur, 10/11 ; contrats 2.6, point 14), en français et en
// anglais dans le même lot. Le fichier est à part pour que i18n.js reste sous les 600 lignes de code de l'outil d'audit.

export const NATIVES_STRINGS = Object.freeze({
  fr: {
    'mod.native.mixed': 'mélange',
    'mod.native.detail': 'Choisir fonction par fonction',
    'mod.native.cdn': 'CDN',
    'mod.native.copy': 'Copie figée',
    'mod.native.copyHint': 'Servies par {nom.gfs}, sans adresse externe : pour les réseaux fermés.',
    'mod.native.missing': 'Copie indisponible : {nom.gfs} n’a pas {lib} {version}.',
    'mod.native.missingSome': 'Indisponible : {nom.gfs} n’a pas toutes les copies (voir le détail).',
    'mod.native.restart': 'La copie est dans l’app : le choix prend effet au prochain démarrage de l’app.',
    'mod.native.noCdn': 'Indisponible : cette fonction n’a pas de CDN. Sa copie figée est dans l’app et sert seule.',
  },
  en: {
    'mod.native.mixed': 'mixed',
    'mod.native.detail': 'Choose function by function',
    'mod.native.cdn': 'CDN',
    'mod.native.copy': 'Frozen copy',
    'mod.native.copyHint': 'Served by {nom.gfs}, no external address: for closed networks.',
    'mod.native.missing': 'Copy unavailable: {nom.gfs} does not have {lib} {version}.',
    'mod.native.missingSome': 'Unavailable: {nom.gfs} does not have every copy (see the detail).',
    'mod.native.restart': 'The copy is in the app: the choice applies the next time the app starts.',
    'mod.native.noCdn': 'Unavailable: this function has no CDN. Its frozen copy is in the app and is the only source.',
  },
});

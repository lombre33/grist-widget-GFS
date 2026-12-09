// Les textes des espaces et de leurs dossiers en favori (lot 2 de l'étude des favoris, demande du porteur le 27/11 ; js/explorer/explorer-lost.js, contrats
// 6.4, point 11), en français (vouvoiement) et en anglais dans le même lot. Ils rejoignent js/i18n/i18n.js, qui reste sous les 600 lignes de code de l'outil
// d'audit.

export const FAVORITE_STRINGS = Object.freeze({
  fr: {
    'ex.favRoot': '« Espaces » ne se met pas en favori : épinglez un espace, ou un de ses dossiers.',
    'ex.lost.pill': 'Indisponible',
    'ex.lost.space': 'L’espace « {name} » n’est plus visible pour vous : il a été supprimé, ou votre accès a été retiré.',
    'ex.lost.folder': 'Le dossier « {name} » n’existe plus dans l’espace « {space} ».',
    'ex.lost.hintSpace': 'Supprimé, ou votre accès a été retiré.',
    'ex.lost.hintFolder': 'N’existe plus dans l’espace « {space} ».',
    'ex.lost.kindSpace': 'Espace',
    'ex.lost.kindFolder': 'Dossier d’un espace',
    'ex.lost.received': 'Le dossier « {name} » n’est plus reçu : l’envoyeur l’a renommé ou retiré, ou tous ses fichiers sont refusés.',
    'ex.lost.hintReceived': 'N’est plus reçu : renommé ou retiré par l’envoyeur, ou refusé.',
    'ex.lost.kindReceived': 'Dossier reçu',
  },
  en: {
    'ex.favRoot': '“Spaces” can’t be added to favorites: pin a space, or one of its folders.',
    'ex.lost.pill': 'Unavailable',
    'ex.lost.space': 'The space “{name}” is no longer visible to you: it was deleted, or your access was removed.',
    'ex.lost.folder': 'The folder “{name}” no longer exists in the space “{space}”.',
    'ex.lost.hintSpace': 'Deleted, or your access was removed.',
    'ex.lost.hintFolder': 'No longer exists in the space “{space}”.',
    'ex.lost.kindSpace': 'Space',
    'ex.lost.kindFolder': 'Space folder',
    'ex.lost.received': 'The folder “{name}” is no longer received: the sender renamed or removed it, or all its files are refused.',
    'ex.lost.hintReceived': 'No longer received: renamed or removed by the sender, or refused.',
    'ex.lost.kindReceived': 'Received folder',
  },
});

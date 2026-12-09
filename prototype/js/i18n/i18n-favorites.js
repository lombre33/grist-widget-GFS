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
  },
});

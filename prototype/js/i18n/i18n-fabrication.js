// Les textes de la fabrication d'un fichier pour une autre app (contrats 5.4, point 20 ; js/broker/fabrication.js), en français et en anglais dans le même lot.
// Ils rejoignent js/i18n/i18n.js. Français : vouvoiement. Le nom de la suite n'y est jamais écrit en dur (`{nom.gfs}`, kit 0.44.0).

export const FABRICATION_STRINGS = Object.freeze({
  fr: {
    'fab.status': 'Fabrication de « {name} » par {app}…',
    'fab.explorer': 'l’explorateur',
    'fab.tables.title': 'Créer des tables pour fabriquer ce fichier ?',
    'fab.tables.text': '{app}, ouverte en arrière-plan pour fabriquer « {name} » à la demande de {caller}, veut créer {n|une table|des tables} dans ce document :',
    'fab.tables.note': 'Cette question n’est posée qu’une fois pour ce fichier : les autres tables que {app} crée pour cette fabrication ne vous sont plus demandées. Si vous refusez, le fichier n’est pas fabriqué.',
    'fab.err.noStart': '{app} ne s’est pas ouverte pour fabriquer ce fichier.',
    'fab.err.silent': '{app} n’a pas répondu à temps.',
    'fab.err.notFile': '{app} n’a pas fabriqué un fichier {format}.',
    'fab.err.declined': 'La création de tables a été refusée : le fichier n’est pas fabriqué.',
  },
  en: {
    'fab.status': 'Making “{name}” with {app}…',
    'fab.explorer': 'the explorer',
    'fab.tables.title': 'Create tables to make this file?',
    'fab.tables.text': '{app}, open in the background to make “{name}” for {caller}, wants to create {n|a table|tables} in this document:',
    'fab.tables.note': 'This question is only asked once for this file: the other tables {app} creates for it are not asked about again. If you refuse, the file is not made.',
    'fab.err.noStart': '{app} did not open to make this file.',
    'fab.err.silent': '{app} did not answer in time.',
    'fab.err.notFile': '{app} did not make a {format} file.',
    'fab.err.declined': 'Creating tables was refused: the file is not made.',
  },
});

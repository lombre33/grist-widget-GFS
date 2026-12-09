// Les textes de « Réserver » sur une salle libre (module Annuaire, décision du porteur du 09/12 : « Oui, avec la salle et le créneau »), en français
// (vouvoiement) et en anglais dans le même lot : le bouton de la fiche, la fenêtre du créneau, les refus et le menu des apps. Ils rejoignent ceux du module par
// js/i18n/i18n-annuaire.js. Le code : js/annuaire/annuaire-reserve.js.

export const ANNUAIRE_RESERVE_STRINGS = Object.freeze({
  fr: {
    'an.pl.reserve': 'Réserver',
    'an.pl.reserve.tip': 'Réserver cette salle : l’app s’ouvre avec la salle et le créneau',
    'an.pl.reserve.menuTitle': 'Réserver {name} dans…',
    'an.pl.reserve.title': 'Réserver {name}',
    'an.pl.reserve.note': 'L’app s’ouvre avec cette salle et ce créneau : vous confirmez l’événement dans l’app. « Libre » vaut d’après les événements que vous pouvez lire.',
    'an.pl.reserve.busy': 'Cette salle est prise sur ce créneau (jusqu’à {time}) : choisissez un autre créneau.',
    'an.pl.reserve.check': 'Une réservation de cette salle se répète d’une façon que l’annuaire ne sait pas lire : vérifiez l’agenda avant de réserver.',
    'an.pl.reserve.past': 'Ce créneau est déjà passé.',
    'an.pl.reserve.notRoom': 'Seule une salle de réunion se réserve.',
    'an.pl.reserve.none': 'Aucune app n’accepte encore de recevoir une réservation de salle.',
    'an.pl.reserve.noneTip': 'Aucune app n’accepte encore de recevoir une réservation de salle. Un clic ouvre « Apps et extensions ».',
    'an.pl.reserve.notYetWhy': '{app} ne sait pas encore recevoir une réservation de salle.',
    'ex.notice.reservation': '{app} s’ouvre, mais ne sait pas encore recevoir une réservation : créez l’événement depuis l’app.',
  },
  en: {
    'an.pl.reserve': 'Book',
    'an.pl.reserve.tip': 'Book this room: the app opens with the room and the time slot',
    'an.pl.reserve.menuTitle': 'Book {name} in…',
    'an.pl.reserve.title': 'Book {name}',
    'an.pl.reserve.note': 'The app opens with this room and this time slot: you confirm the event in the app. “Free” goes by the events you can read.',
    'an.pl.reserve.busy': 'This room is taken during this time slot (until {time}): choose another slot.',
    'an.pl.reserve.check': 'A booking of this room repeats in a way the directory cannot read: check the calendar before booking.',
    'an.pl.reserve.past': 'This time slot is already over.',
    'an.pl.reserve.notRoom': 'Only a meeting room can be booked.',
    'an.pl.reserve.none': 'No app accepts a room booking yet.',
    'an.pl.reserve.noneTip': 'No app accepts a room booking yet. Click to open “Apps and extensions”.',
    'an.pl.reserve.notYetWhy': '{app} cannot receive a room booking yet.',
    'ex.notice.reservation': '{app} opens, but cannot receive a booking yet: create the event from the app.',
  },
});

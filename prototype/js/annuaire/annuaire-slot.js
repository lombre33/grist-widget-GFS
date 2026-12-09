// Le créneau précis du filtre « Libre … » (module Annuaire, décision du porteur du 04/12 : « libres de 14 h à 15 h ») : du code sans effet de bord, essayé
// sous Node (test/annuaire-occupation.test.mjs). La personne dit un jour et deux heures, dans l'heure de sa machine ; le créneau en sort en secondes (comme les
// événements de l'agenda), ou la phrase qui dit ce qui manque. La fenêtre qui les demande : js/annuaire/annuaire-slot-window.js.

const two = number => String(number).padStart(2, '0');
// Le jour (« AAAA-MM-JJ ») et l'heure (« HH:MM ») d'un instant, en secondes, dans l'heure de la machine : ce que les champs de la fenêtre montrent.
export const dayText = seconds => { const date = new Date(seconds * 1000); return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`; };
export const timeText = seconds => { const date = new Date(seconds * 1000); return `${two(date.getHours())}:${two(date.getMinutes())}`; };

// Le créneau proposé d'abord : de la prochaine heure pleine à une heure plus tard, ou celui déjà choisi.
export function defaultSlot(now, current = null) {
  if (current) return current;
  const from = Math.ceil((now + 1) / 3600) * 3600;
  return { from, to: from + 3600 };
}

const instant = (day, time) => {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes).getTime() / 1000;
};

// Le créneau de ce que la personne a écrit : { from, to } en secondes, ou { error } avec la clé du texte qui dit pourquoi pas. Un seul jour : la fin est après
// le début, le même jour.
export function slotFromInputs(day, from, to) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return { error: 'an.pl.slot.errDay' };
  if (!/^\d{2}:\d{2}$/.test(String(from)) || !/^\d{2}:\d{2}$/.test(String(to))) return { error: 'an.pl.slot.errTime' };
  const slot = { from: instant(day, from), to: instant(day, to) };
  return slot.to > slot.from ? slot : { error: 'an.pl.slot.errEnd' };
}

// Ce que le créneau dit à la personne, dans sa langue : le jour (« jeu. 10 déc. »), l'heure de début et celle de fin.
export function slotWords(slot, locale) {
  const at = seconds => new Date(seconds * 1000);
  const hour = { hour: '2-digit', minute: '2-digit' };
  return { day: at(slot.from).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }),
    from: at(slot.from).toLocaleTimeString(locale, hour), to: at(slot.to).toLocaleTimeString(locale, hour) };
}

// L'heure d'un événement dans la langue de la personne : « 15:00 » le jour même (`now`, en secondes), avec le jour sinon.
export const clock = (at, now, locale) => {
  const date = new Date(at * 1000);
  const today = new Date(now * 1000).toDateString() === date.toDateString();
  return date.toLocaleString(locale, today ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });
};

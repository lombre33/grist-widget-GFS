// « Réserver » sur une salle libre (module Annuaire, décision du porteur du 09/12 : « Oui, avec la salle et le créneau » ; contrats 5.4, point 22, et 11.23,
// point
// 12) : la fiche d'une salle de réunion propose de la réserver ; la personne dit le créneau (une fenêtre sur la base commune, qui refuse un créneau où la salle
//   n'est pas sûrement libre), puis l'app qui reçoit les réservations (celle dont le manifeste déclare `actions.lieux.reserver`) s'ouvre avec la salle et le
//   créneau : elle prépare l'événement, la personne le confirme dans l'app. GFS n'écrit rien dans l'agenda : il le lit (js/annuaire/annuaire-occupation.js) et
//   passe la salle et l'heure. « Grisé, jamais masqué » : sans agenda qui désigne les lieux, ou sans app qui sache recevoir une réservation, le bouton reste et
//   dit pourquoi.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openMenu } from '../ui/menu.js';
import { isShared } from './annuaire-plan.js';
import { statusOf } from './annuaire-occupation.js';
import { lineOf } from './annuaire-insert-menu.js';
import { clock } from './annuaire-slot.js';

// L'état du bouton « Réserver » d'une fiche : null pour un lieu qui n'est pas une salle de réunion (rien à réserver), sinon { block } : le texte qui grise le
// bouton ('' quand il est utilisable). Sans agenda, GFS ne peut pas dire si la salle est libre.
export function reserveState(person, places, t) {
  const place = places.plan.byId.get(person.row);
  if (!place || !isShared(place)) return null;
  return { block: places.occupation ? '' : t('an.pl.avail.none') };
}

export function reserveButton(person, t, block) {
  return h('button', { type: 'button', class: 'btn sm an-reserve-b', 'aria-haspopup': 'dialog', 'aria-disabled': block ? 'true' : null,
    title: block || t('an.pl.reserve.tip'), dataset: { act: 'reserve', row: String(person.row), fk: 'reserve' } }, icon('calendar'), t('an.pl.reserve'));
}

// Le texte qui refuse un créneau (la fenêtre le dit, le créneau reste à choisir), ou '' : passé, pris (jusqu'à quand), ou pris par une série que GFS ne lit
// pas.
export function slotProblem(place, places, slot, { t, locale, now }) {
  if (slot.from < now - 60) return t('an.pl.reserve.past');
  const status = statusOf(places.occupation.events, place.id, slot.from, slot.to);
  if (status.state === 'busy') return t('an.pl.reserve.busy', { time: clock(status.until, now, locale) });
  return status.state === 'check' ? t('an.pl.reserve.check') : '';
}

// La réservation que l'app reçoit (contrats 5.4, point 22) : la salle (son nom, la table des lieux et sa ligne, pour poser une Référence) et le créneau.
export const reservationOf = (person, places, slot) => ({ lieu: { nom: person.name, table: places.table || null, ligne: person.row }, debut: slot.from,
  fin: slot.to });

// Le geste : `hooks` { reserveTargets() -> les apps (js/broker/entries.js), onReserve(app, réservation) -> ouvre l'app, onSlot(courant, { labels, check }) ->
// la fenêtre du créneau, onUnlock(app), onApps() } ; `slot` : le créneau déjà choisi dans le filtre « Libre … » (ou null), proposé d'abord ; `now` : l'heure
// de la vérification du créneau (en secondes ; l'heure d'horloge par défaut, les essais donnent la leur). Rend vrai quand l'app s'ouvre.
export async function reserveFlow({ person, places, slot, t, locale, host, anchor, say, hooks, now = Date.now() / 1000 }) {
  const state = reserveState(person, places, t);
  if (!state || state.block) { say(state ? state.block : t('an.pl.reserve.notRoom')); return false; }
  const targets = hooks.reserveTargets();
  const words = { t, say, unlock: app => void hooks.onUnlock(app), why: 'an.pl.reserve.notYetWhy' };
  const menu = (lines, title) => openMenu(anchor, [{ heading: title }, ...lines], { host, align: 'right', label: t('an.pl.reserve') });
  const heading = t('an.pl.reserve.menuTitle', { name: person.name });
  const usable = targets.filter(each => !each.lock && each.ready);
  // jamais une impasse : les apps qui ne peuvent pas encore restent dans le menu, grisées, avec leur raison ; sans app, un clic ouvre « Apps et extensions »
  if (!usable.length) {
    const none = { icon: 'link', label: t('an.link.noneLine'), greyed: true, title: t('an.pl.reserve.noneTip'),
      run: () => (hooks.onApps ? void hooks.onApps() : say(t('an.pl.reserve.none'))) };
    menu(targets.length ? targets.map(target => lineOf(target, { ...words, go: () => {} })) : [none], heading);
    return false;
  }
  const place = places.plan.byId.get(person.row);
  const picked = await hooks.onSlot(slot, { labels: { title: t('an.pl.reserve.title', { name: person.name }), go: t('an.pl.reserve'),
    note: t('an.pl.reserve.note') },
    check: found => slotProblem(place, places, found, { t, locale, now }) });
  if (!picked) return false;
  const reservation = reservationOf(person, places, picked);
  if (usable.length === 1) return hooks.onReserve(usable[0].id, reservation);
  menu(targets.map(target => lineOf(target, { ...words, go: id => void hooks.onReserve(id, reservation) })), heading);
  return false;
}

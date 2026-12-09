// Libre ou occupée (module Annuaire, décision du porteur du 04/12 : « Tout, avec libre / occupée ») : ce que GFS dit d'une salle d'après les événements d'un
// agenda qui la désigne. Du code sans effet de bord, essayé sous Node (test/annuaire-occupation.test.mjs) ; la lecture est à js/annuaire/annuaire-control.js,
// l'écran à js/annuaire/annuaire-window.js (la pastille, le filtre) et à js/annuaire/annuaire-places.js (la fiche).
//
// **Rien n'est réglé ni déclaré** : l'agenda se reconnaît à sa forme, comme l'annuaire des lieux (contrats 11.23) : une table qui a les colonnes `Start` et
// `End` (des dates avec heure : Calendrier+ les nomme ainsi) et une colonne Référence (ou Liste de références) vers la table des lieux. GFS calcule à la
// lecture, comme il le fait pour le décompte des personnes d'un plan : aucune colonne à formule dans le document, aucune écriture.
//
// **Jamais un « libre » faux** : une salle prise par un événement qui se répète (la colonne `Repeat` de Calendrier+ n'est pas vide) n'est dite ni libre ni
// occupée mais « à vérifier » (GFS ne déplie pas les répétitions : la règle serait écrite deux fois) ; un événement qui n'a pas de fin ou de début lisible est
// ignoré (il ne prend aucun temps) ; et « libre » ne veut dire que « libre d'après les événements que la personne lit » (les événements suivent le partage de
// leur agenda, contrats 11.19).

import { normalize } from '../ui/search.js';
import { columnOf } from './annuaire-schema.js';

const START = 'Start';
const END = 'End';
const isDateTime = col => Boolean(col) && String(col.type).startsWith('DateTime');
// Les colonnes de répétition de Calendrier+ (`Repeat`, `RepeatUntil`, ou leurs noms en français), comparées sans accents ni casse.
const REPEAT = Object.freeze(['repeat', 'repetition', 'recurrence', 'rrule']);
const UNTIL = Object.freeze(['repeatuntil', 'repeat until', 'fin de la repetition', 'fin_de_la_repetition', 'repeat_until']);
const named = (col, names) => names.includes(normalize(col.id)) || names.includes(normalize(String(col.id).replace(/_/g, ' ')));

// L'agenda qui désigne les lieux de `placesTable` : { table, lieu (la colonne Référence), multi (une Liste de références), repeat, until } ou null. La première
// table, par ordre alphabétique, qui a `Start`, `End` et une colonne qui vise les lieux.
export function occupationSource(schema, placesTable) {
  if (!schema || !placesTable) return null;
  for (const table of Object.keys(schema).filter(name => name !== placesTable).sort()) {
    const columns = schema[table].columns || [];
    const lieu = columns.find(col => (col.genre === 'ref' || col.genre === 'reflist') && col.ref === placesTable);
    if (!lieu || !isDateTime(columnOf(schema, table, START)) || !isDateTime(columnOf(schema, table, END))) continue;
    const repeat = columns.find(col => named(col, REPEAT)) || null;
    const until = columns.find(col => named(col, UNTIL)) || null;
    return { table, lieu: lieu.id, multi: lieu.genre === 'reflist', repeat: repeat ? repeat.id : '', until: until ? until.id : '' };
  }
  return null;
}

// Les lieux d'une cellule de référence : un numéro, ou une liste ['L', n, n].
const idsOf = (cell, multi) => (multi ? (Array.isArray(cell) ? cell.slice(cell[0] === 'L' ? 1 : 0) : []) : [cell]).filter(id => Number.isInteger(id) && id > 0);
const seconds = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

// Une répétition : la colonne `Repeat` n'est pas vide (ni « jamais » / « never » / « none »).
const NEVER = Object.freeze(['jamais', 'never', 'none']);
const isRule = text => text !== '' && !NEVER.includes(normalize(text));

// Une série qui a pris fin avant `at` (le jour de `RepeatUntil` compte en entier) ; sans `at`, aucune n'a pris fin.
const ended = (event, at) => Boolean(event.repeating && event.until !== null && at && event.until + 86400 <= at);

// Un événement de la ligne `i` de la table lue, ou null : sans lieu, sans début ou sans fin plus tard que son début, il n'est pas dit. `until` : le jour où
// une série prend fin (en secondes), null sans ou pour un événement qui ne se répète pas.
function eventAt(rows, source, i) {
  const from = seconds((rows[START] || [])[i]);
  const to = seconds((rows[END] || [])[i]);
  const places = idsOf((rows[source.lieu] || [])[i], source.multi);
  if (!places.length || from === null || to === null || to <= from) return null;
  const rule = source.repeat ? String((rows[source.repeat] || [])[i] ?? '').trim() : '';
  const repeating = isRule(rule);
  return { places, from, to, repeating, until: repeating && source.until ? seconds((rows[source.until] || [])[i]) : null };
}

// Les événements de la table lue : [{ places: [numéro de lieu], from, to (en secondes), repeating (vrai : la ligne se répète), until }]. Une répétition qui a
// pris fin (`until` : un jour, en secondes, avant `now`) ne compte plus ; sans `now`, toutes comptent.
export function eventsOf(rows, source, now = 0) {
  if (!rows || !Array.isArray(rows.id)) return [];
  return rows.id.map((id, i) => eventAt(rows, source, i)).filter(event => event && !ended(event, now));
}

// Les fenêtres de temps que le filtre propose, à partir de maintenant (en minutes) : « libre maintenant », « libre pendant 1 h », « libre pendant 2 h ».
export const WINDOWS = Object.freeze([{ id: 'now', minutes: 1 }, { id: '1h', minutes: 60 }, { id: '2h', minutes: 120 }]);
export const WINDOW_IDS = Object.freeze(WINDOWS.map(each => each.id));
export const AVAILABLE_KEY = '@A';

// Ce qu'une salle est entre `from` et `to` (secondes) : { state: 'free' | 'busy' | 'check', until, next }. `busy` : un événement la prend, `until` est la fin
// de l'occupation en cours (des événements qui se suivent sans trou ne font qu'une occupation). `free` : `next` est le début du prochain événement, ou null.
// `check` : rien ne la prend de façon certaine mais une répétition a commencé avant la fin de la fenêtre (une série ne commence pas avant son premier
// événement) : jamais « libre » à tort.
export function statusOf(events, place, from, to) {
  const mine = events.filter(event => event.places.includes(place) && !ended(event, from));
  const once = mine.filter(event => !event.repeating).sort((a, b) => a.from - b.from);
  const taken = once.filter(event => event.from < to && event.to > from);
  if (taken.length) {
    let until = taken[0].to;
    for (const event of once) if (event.from <= until && event.to > until) until = event.to;
    return { state: 'busy', until, next: null };
  }
  if (mine.some(event => event.repeating && event.from < to)) return { state: 'check', until: null, next: null };
  const next = mine.filter(event => event.from >= to).sort((a, b) => a.from - b.from)[0];
  return { state: 'free', until: null, next: next ? next.from : null };
}

// Un créneau choisi dans le filtre « Libre … » (« libres jeudi de 14 h à 15 h ») : une valeur de ce filtre comme « now » ou « 1h », qui porte ses deux bornes
// (en secondes) pour que le filtre, le pied et la liste la lisent comme les autres.
export const slotValue = (from, to) => `slot:${from}:${to}`;
export function slotOf(value) {
  const found = /^slot:(\d+):(\d+)$/.exec(String(value));
  return found && Number(found[2]) > Number(found[1]) ? { from: Number(found[1]), to: Number(found[2]) } : null;
}
// Les créneaux d'un ensemble de valeurs du filtre.
export const slotsIn = set => [...(set || [])].map(slotOf).filter(Boolean);
// Les filtres avec ce créneau seul à la place de celui d'avant (un créneau à la fois : les fenêtres « maintenant », « 1 h » et « 2 h » restent).
export function withSlot(filters, slot) {
  const kept = [...(filters[AVAILABLE_KEY] || [])].filter(value => !slotOf(value));
  return { ...filters, [AVAILABLE_KEY]: new Set([...kept, slotValue(slot.from, slot.to)]) };
}

// Pose sur chaque lieu de `people` les fenêtres où il est libre (`person.fields['@A']` : ['now', '1h'] : seulement ce dont GFS est sûr), puis les créneaux
// choisis (`slots`) où il l'est : le filtre « Libre … » les lit comme n'importe quel champ. Seules les salles de réunion ont une disponibilité
// (`shared(personne)`). `now` : en secondes.
export function stamp(people, events, now, shared, slots = []) {
  const freeAt = (person, from, to) => statusOf(events, person.row, from, to).state === 'free';
  for (const person of people) {
    person.fields[AVAILABLE_KEY] = !shared(person) ? [] : [...WINDOWS.filter(each => freeAt(person, now, now + each.minutes * 60)).map(each => each.id),
      ...slots.filter(slot => freeAt(person, slot.from, slot.to)).map(slot => slotValue(slot.from, slot.to))];
  }
}

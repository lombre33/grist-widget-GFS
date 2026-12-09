// « Libre / Occupée » (04/12, lot 3 de l'annuaire des lieux) : ce que GFS dit d'une salle d'après les événements d'un agenda qui la désigne
// (js/annuaire/annuaire-occupation.js, annuaire-places.js, annuaire-model.js). Le temps est donné : aucun essai ne lit l'horloge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { occupationSource, eventsOf, statusOf, stamp, WINDOWS, AVAILABLE_KEY, slotValue, slotOf, slotsIn, withSlot } from '../js/annuaire/annuaire-occupation.js';
import { dayText, timeText, defaultSlot, slotFromInputs, slotWords } from '../js/annuaire/annuaire-slot.js';
import { stampAvailability, availabilityText, whereRows, placesPlan, placesExtra, placeWord } from '../js/annuaire/annuaire-places.js';
import { optionsOf, filterPeople, valuesFor } from '../js/annuaire/annuaire-model.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { shown } from '../js/annuaire/annuaire-panes.js';
import { createI18n } from '../js/i18n/i18n.js';

const col = (id, genre = 'text', type = 'Text', ref = '') => ({ id, genre, type, ref });
const PLACES = [col('Name'), col('Kind', 'choice', 'Choice'), col('Use', 'choice', 'Choice'), col('Capacity', 'number', 'Int'), col('Parent', 'ref', 'Ref:Directory_Places', 'Directory_Places')];
const EVENTS = [col('Start', 'datetime', 'DateTime:Europe/Paris'), col('End', 'datetime', 'DateTime:Europe/Paris'), col('Lieu', 'ref', 'Ref:Directory_Places', 'Directory_Places'),
  col('Repeat'), col('RepeatUntil', 'date', 'Date')];
const SCHEMA = { Directory_Places: { columns: PLACES }, Calendrier_Events: { columns: EVENTS } };
const t = createI18n('fr').t;
const en = createI18n('en').t;

const H = 3600;
const NOW = 1800000000; // un instant précis (secondes)
const hour = (at, minutes = 0) => NOW + at * H + minutes * 60;
const SOURCE = { table: 'Calendrier_Events', lieu: 'Lieu', multi: false, repeat: 'Repeat', until: 'RepeatUntil', zone: 'Europe/Paris' };
// Un événement lu : une série porte le texte de sa colonne `Repeat` (`rule`, « Weekly » par défaut) et le fuseau de l'agenda.
const ev = (places, from, to, repeating = false, until = null, rule = 'Weekly') => ({ places, from, to, repeating, until, rule: repeating ? rule : '', zone: 'Europe/Paris' });
const UNREADABLE = 'quand ça me chante';
const utc = (year, month, day, h, minutes = 0) => Date.UTC(year, month - 1, day, h, minutes) / 1000;

test('l\'agenda se reconnaît à sa forme : Start, End (avec heure) et une colonne qui vise les lieux ; rien d\'autre n\'est déclaré', () => {
  assert.deepEqual(occupationSource(SCHEMA, 'Directory_Places'), { table: 'Calendrier_Events', lieu: 'Lieu', multi: false, repeat: 'Repeat', until: 'RepeatUntil', zone: 'Europe/Paris' });
  assert.equal(occupationSource(SCHEMA, 'Absente'), null);
  assert.equal(occupationSource(null, 'Directory_Places'), null);
  const noEnd = { ...SCHEMA, Calendrier_Events: { columns: EVENTS.filter(each => each.id !== 'End') } };
  assert.equal(occupationSource(noEnd, 'Directory_Places'), null, 'sans fin, un événement ne prend pas de temps');
  const dayOnly = { ...SCHEMA, Calendrier_Events: { columns: EVENTS.map(each => (each.id === 'Start' ? col('Start', 'date', 'Date') : each)) } };
  assert.equal(occupationSource(dayOnly, 'Directory_Places'), null, 'un jour sans heure ne dit pas si la salle est libre');
  const elsewhere = { ...SCHEMA, Calendrier_Events: { columns: EVENTS.map(each => (each.id === 'Lieu' ? col('Lieu', 'ref', 'Ref:Autre', 'Autre') : each)) } };
  assert.equal(occupationSource(elsewhere, 'Directory_Places'), null, 'une référence vers une autre table ne désigne pas les lieux');
  const list = { ...SCHEMA, Calendrier_Events: { columns: EVENTS.map(each => (each.id === 'Lieu' ? col('Lieu', 'reflist', 'RefList:Directory_Places', 'Directory_Places') : each)) } };
  assert.equal(occupationSource(list, 'Directory_Places').multi, true);
  const bare = { ...SCHEMA, Calendrier_Events: { columns: EVENTS.filter(each => !each.id.startsWith('Repeat')) } };
  assert.deepEqual(occupationSource(bare, 'Directory_Places'), { table: 'Calendrier_Events', lieu: 'Lieu', multi: false, repeat: '', until: '', zone: 'Europe/Paris' });
  const utcZone = { ...SCHEMA, Calendrier_Events: { columns: EVENTS.map(each => (each.id === 'Start' ? col('Start', 'datetime', 'DateTime') : each)) } };
  assert.equal(occupationSource(utcZone, 'Directory_Places').zone, 'UTC', 'une colonne sans fuseau est en UTC');
});

test('les événements lus : sans lieu, sans début ou sans fin plus tard que le début, ils ne disent rien ; une répétition terminée ne compte plus', () => {
  const rows = { id: [1, 2, 3, 4, 5, 6, 7], Start: [hour(1), hour(1), null, hour(2), hour(3), hour(4), hour(5)], End: [hour(2), hour(2), hour(2), hour(2), hour(4), hour(5), hour(6)],
    Lieu: [4, 0, 4, 4, 5, 4, 4], Repeat: ['', '', '', '', 'Jamais', 'Weekly', 'Weekly'], RepeatUntil: [null, null, null, null, null, NOW - 3 * 86400, NOW + 86400] };
  assert.deepEqual(eventsOf(rows, SOURCE, NOW), [ev([4], hour(1), hour(2)), ev([5], hour(3), hour(4)), ev([4], hour(5), hour(6), true, NOW + 86400)]);
  assert.equal(eventsOf(rows, SOURCE).length, 4, 'sans heure donnée, les répétitions comptent toutes');
  assert.deepEqual(eventsOf(null, SOURCE, NOW), []);
  const several = { id: [1], Start: [hour(1)], End: [hour(2)], Lieu: [['L', 4, 5]] };
  assert.deepEqual(eventsOf(several, { ...SOURCE, multi: true, repeat: '', until: '' }, NOW), [ev([4, 5], hour(1), hour(2))], 'une liste de lieux');
});

test('libre, occupée, à vérifier : jamais un « libre » faux', () => {
  const events = [ev([4], hour(-1), hour(1)), ev([4], hour(1), hour(2)), ev([4], hour(3), hour(4)), ev([5], hour(0, 30), hour(2)), ev([6], hour(-5), hour(-4)),
    ev([7], hour(2), hour(3), true)];
  const at = (place, minutes = 1) => statusOf(events, place, NOW, NOW + minutes * 60);
  assert.deepEqual(at(4), { state: 'busy', until: hour(2), next: null }, 'deux événements qui se suivent ne font qu\'une occupation');
  assert.deepEqual(at(5), { state: 'free', until: null, next: hour(0, 30) }, 'libre jusqu\'au prochain événement');
  assert.equal(at(5, 60).state, 'busy', 'libre maintenant, pas pour une heure');
  assert.deepEqual(at(6), { state: 'free', until: null, next: null }, 'un événement passé ne compte pas');
  assert.deepEqual(at(99), { state: 'free', until: null, next: null }, 'une salle sans événement');
  assert.deepEqual(at(7), { state: 'free', until: null, next: hour(2) }, 'une série qui commence plus tard ne prend pas le temps d\'avant');
  assert.deepEqual(at(7, 150), { state: 'busy', until: hour(3), next: null }, 'son premier passage prend la salle');
  const odd = [ev([8], hour(-30), hour(-29), true, null, UNREADABLE)];
  assert.equal(statusOf(odd, 8, NOW, NOW + 60).state, 'check', 'une série dont la règle n\'est pas lue : à vérifier, jamais libre');
  assert.equal(statusOf([...odd, ev([8], hour(-1), hour(1))], 8, NOW, NOW + 60).state, 'busy', 'un événement certain l\'emporte sur « à vérifier »');
  assert.equal(statusOf([ev([9], hour(0), hour(1))], 9, hour(1), hour(2)).state, 'free', 'un événement qui finit quand la fenêtre commence ne la prend pas');
  const later = [ev([10], hour(30), hour(31), true, null, UNREADABLE)];
  assert.deepEqual(statusOf(later, 10, NOW, NOW + 60), { state: 'free', until: null, next: hour(30) }, 'une série illisible ne prend pas le temps d\'avant son premier passage');
  assert.equal(statusOf(later, 10, hour(30), hour(31)).state, 'busy', 'son premier passage, lui, est su');
  assert.equal(statusOf(later, 10, hour(31), hour(32)).state, 'check', 'après, GFS ne sait pas : à vérifier');
});

test('une série se déplie avec la règle de Calendrier+ : chaque passage prend la salle, le suivant dit « libre jusqu\'à… »', () => {
  const weekly = [ev([4], hour(-30), hour(-29), true)];
  assert.deepEqual(statusOf(weekly, 4, NOW, NOW + 60), { state: 'free', until: null, next: hour(-30 + 168) }, 'libre maintenant ; la semaine suivante, à la même heure');
  assert.deepEqual(statusOf(weekly, 4, hour(-30 + 168), hour(-29 + 168)), { state: 'busy', until: hour(-29 + 168), next: null }, 'le passage d\'une semaine plus tard');
  const daily = [ev([5], hour(1), hour(2), true, NOW + 2 * 86400, 'Chaque jour')];
  assert.equal(statusOf(daily, 5, hour(25), hour(26)).state, 'busy', 'le lendemain à la même heure');
  assert.equal(statusOf(daily, 5, hour(49), hour(50)).state, 'busy', 'le dernier jour de la série compte en entier');
  assert.deepEqual(statusOf(daily, 5, hour(73), hour(74)), { state: 'free', until: null, next: null }, 'après le dernier jour, la salle est libre');
  assert.deepEqual(statusOf(daily, 5, hour(26), hour(27)), { state: 'free', until: null, next: hour(49) }, 'le passage suivant est dit');
  assert.equal(statusOf([ev([6], hour(1), hour(2), true, null, 'Jours ouvrés')], 6, utc(2027, 1, 16, 9), utc(2027, 1, 16, 10)).state, 'free',
    'le samedi 16 janvier, « jours ouvrés » ne prend pas la salle');
  assert.equal(statusOf([ev([6], hour(1), hour(2), true, null, 'Jours ouvrés')], 6, utc(2027, 1, 18, 9), utc(2027, 1, 18, 10)).state, 'busy', 'le lundi, oui');
});

test('une réunion de 14 h reste à 14 h après le changement d\'heure : la série est dépliée dans le fuseau de l\'agenda', () => {
  // Le mercredi 24/03/2027 de 14 h à 15 h à Paris (13 h à 14 h UTC) ; le dimanche 28/03 l'heure d'été commence : le mercredi 31, 14 h à Paris sont 12 h UTC.
  const wednesday = [ev([4], utc(2027, 3, 24, 13), utc(2027, 3, 24, 14), true)];
  assert.equal(statusOf(wednesday, 4, utc(2027, 3, 31, 12, 10), utc(2027, 3, 31, 12, 40)).state, 'busy', '14 h 10 à Paris, après le changement d\'heure');
  assert.deepEqual(statusOf(wednesday, 4, utc(2027, 3, 31, 13, 10), utc(2027, 3, 31, 13, 40)), { state: 'free', until: null, next: utc(2027, 4, 7, 12) },
    '15 h 10 à Paris : la réunion est finie, la suivante est dite à 14 h');
  assert.equal(statusOf(wednesday, 4, utc(2027, 3, 31, 12, 0), utc(2027, 3, 31, 13, 0)).state, 'busy');
  const utcAgenda = [{ ...wednesday[0], zone: 'UTC' }];
  assert.equal(statusOf(utcAgenda, 4, utc(2027, 3, 31, 13, 10), utc(2027, 3, 31, 13, 40)).state, 'busy', 'un agenda en UTC garde 13 h UTC : le fuseau compte');
});

test('un dépliage qui n\'a pas pu finir n\'est jamais dit « libre » : à vérifier', () => {
  const ancient = [ev([4], utc(1900, 1, 1, 9), utc(1900, 1, 1, 10), true, null, 'Chaque jour')];
  assert.equal(statusOf(ancient, 4, NOW, NOW + 60).state, 'check', 'une série commencée il y a plus d\'un siècle : trop de passages à compter');
});

test('chaque salle porte les fenêtres où elle est sûrement libre ; un lieu qui n\'est pas une salle de réunion n\'en a aucune', () => {
  const people = [{ row: 4, fields: {} }, { row: 5, fields: {} }, { row: 3, fields: {} }, { row: 6, fields: {} }];
  const events = [ev([5], hour(1, 30), hour(3)), ev([6], hour(0), hour(0, 30))];
  stamp(people, events, NOW, person => person.row !== 3);
  assert.deepEqual(WINDOWS.map(each => each.id), ['now', '1h', '2h']);
  assert.deepEqual(people.map(person => person.fields[AVAILABLE_KEY]), [['now', '1h', '2h'], ['now', '1h'], [], []]);
  const slots = [{ from: hour(1), to: hour(2) }, { from: hour(2), to: hour(3) }];
  const [a, b] = slots.map(slot => slotValue(slot.from, slot.to));
  stamp(people, events, NOW, person => person.row !== 3, slots);
  assert.deepEqual(people.map(person => person.fields[AVAILABLE_KEY]), [['now', '1h', '2h', a, b], ['now', '1h'], [], [a, b]],
    'un créneau se pose comme une fenêtre : la salle 6 est prise maintenant mais libre plus tard');
});

const DATA = { Directory_Places: { id: [1, 2, 3, 4, 5, 6], Name: ['Siège', 'Bâtiment A', 'Bureau 101', 'Salle Atlas', 'Salle Cèdre', 'Salle Dune'],
  Kind: ['Site', 'Building', 'Room', 'Room', 'Room', 'Room'], Use: ['', '', 'Office', 'Meeting', 'Meeting', 'Meeting'], Capacity: [0, 0, 2, 12, 4, 6], Parent: [0, 1, 2, 2, 2, 2] } };
const peopleOf = () => [3, 4, 5, 6].map(row => ({ row, name: DATA.Directory_Places.Name[row - 1], levels: [], fields: {} }));
const placesWith = events => ({ plan: placesPlan('Directory_Places', DATA), occupants: new Map(), occupation: events ? { source: SOURCE, events } : null });
const clockOf = (at, locale = 'fr') => new Date(at * 1000).toLocaleString(locale, { hour: '2-digit', minute: '2-digit' });

test('la pastille et la fiche d\'une salle : libre, occupée jusqu\'à, à vérifier ; la liste et le filtre disent la même chose', () => {
  const events = [ev([4], hour(-1), hour(2)), ev([5], hour(3), hour(4)), ev([6], hour(-9), hour(-8), true, null, UNREADABLE)];
  const places = placesWith(events);
  const data = { places, people: peopleOf() };
  stampAvailability(data, NOW);
  assert.equal(places.now, NOW);
  const say = (row, say = t, locale = 'fr') => availabilityText(places.plan.byId.get(row), places, say, locale);
  assert.equal(say(4), `Occupée jusqu’à ${clockOf(hour(2))}`);
  assert.equal(say(5), `Libre jusqu’à ${clockOf(hour(3))}`);
  assert.equal(say(6), 'À vérifier', 'la pastille tient en deux mots');
  assert.equal(availabilityText(places.plan.byId.get(6), places, t, 'fr', true), 'À vérifier : une réservation se répète d’une façon que l’annuaire ne lit pas', 'la fiche dit pourquoi');
  assert.equal(say(5, en, 'en'), `Free until ${clockOf(hour(3), 'en')}`);
  assert.equal(say(3), '', 'un bureau n\'a pas de disponibilité');
  assert.equal(availabilityText(placesWith(null).plan.byId.get(4), placesWith(null), t, 'fr'), '', 'sans agenda, pas de pastille');
  const rows = whereRows({ row: 4 }, places, t, 'fr');
  assert.deepEqual(rows[1], ['Disponibilité', `Occupée jusqu’à ${clockOf(hour(2))} (relevé à ${clockOf(NOW)}, d’après les événements que vous pouvez lire)`]);
  assert.deepEqual(whereRows({ row: 4 }, placesWith(null), t, 'fr')[1], ['Disponibilité', t('an.pl.avail.none')], 'sans agenda, comment en avoir un');
  const extra = placesExtra(data, person => [`Places : ${person.row}`], t, 'fr');
  assert.deepEqual(extra({ row: 5 }), [`Libre jusqu’à ${clockOf(hour(3))}`, 'Places : 5']);
  assert.deepEqual(extra({ row: 3 }), ['Places : 3'], 'un bureau garde ses champs seulement');
  assert.deepEqual(placesExtra({ places: null }, () => ['x'], t, 'fr')({ row: 1 }), ['x'], 'un annuaire de personnes ne change pas');
});

test('l\'heure fait vieillir la réponse : une fenêtre restée ouverte ne garde pas un « libre » périmé', () => {
  const places = placesWith([ev([5], hour(1), hour(2))]);
  const data = { places, people: peopleOf() };
  stampAvailability(data, NOW);
  const free = () => data.people.find(person => person.row === 5).fields[AVAILABLE_KEY];
  assert.deepEqual(free(), ['now', '1h'], 'libre une heure : l\'événement commence quand la fenêtre finit');
  stampAvailability(data, hour(1, 10));
  assert.deepEqual(free(), [], 'à 1 h 10, la salle est prise');
  stampAvailability(data, hour(2, 5));
  assert.deepEqual(free(), ['now', '1h', '2h'], 'elle se libère');
});

test('le filtre « Libre … » : seulement avec un agenda, dans l\'ordre maintenant, 1 h, 2 h ; il garde les salles sûrement libres', () => {
  const config = readConfig({ name: 'Name' });
  const places = placesWith([ev([5], hour(1, 30), hour(3)), ev([6], hour(0), hour(1))]);
  const data = { places, people: peopleOf(), config, schema: SCHEMA };
  stampAvailability(data, NOW);
  const option = optionsOf(data.people, data, 'Directory_Places', t).find(each => each.col === AVAILABLE_KEY);
  assert.equal(option.label, 'Disponibilité');
  assert.deepEqual(option.values.map(each => each.value), ['now', '1h', '2h']);
  assert.deepEqual(option.values.map(each => each.count), [2, 2, 1], 'Atlas (4) et Cèdre (5) maintenant et pour 1 h ; 2 h : Atlas seulement');
  assert.deepEqual(filterPeople(data.people, { filters: { [AVAILABLE_KEY]: new Set(['2h']) } }).map(person => person.row), [4]);
  assert.deepEqual(filterPeople(data.people, { filters: { [AVAILABLE_KEY]: new Set(['now']) } }).map(person => person.row), [4, 5]);
  assert.deepEqual(valuesFor({ fields: {}, levels: [] }, AVAILABLE_KEY), [], 'une personne n\'a pas de disponibilité');
  const bare = { ...data, places: placesWith(null) };
  assert.equal(optionsOf(bare.people, bare, 'Directory_Places', t).some(each => each.col === AVAILABLE_KEY), false, 'sans agenda, pas de filtre qui ne filtre rien');
  assert.equal(optionsOf(bare.people, { ...bare, places: null }, 'Directory_Places', t).some(each => each.col === AVAILABLE_KEY), false);
});

test('les mots de la disponibilité existent dans les deux langues, vouvoiement compris', () => {
  const keys = ['an.pl.avail', 'an.pl.f.avail', 'an.pl.avail.free', 'an.pl.avail.freeUntil', 'an.pl.avail.busy', 'an.pl.avail.check', 'an.pl.avail.checkWhy', 'an.pl.avail.at', 'an.pl.avail.none',
    'an.pl.avail.now', 'an.pl.avail.1h', 'an.pl.avail.2h'];
  for (const key of keys) for (const [name, say] of [['fr', t], ['en', en]]) assert.notEqual(say(key, { time: '15:00' }), key, `${key} (${name}) existe`);
  assert.equal(shown('1h', 'avail', { t, locale: 'fr' }), 'Libre pendant 1 h');
  assert.equal(placeWord('avail', 'now', en), 'Free now');
  assert.equal(t('an.pl.avail.busy', { time: '15:00' }), 'Occupée jusqu’à 15:00');
  assert.doesNotMatch(t('an.pl.avail.none'), /\b(tu|ton|ta|tes)\b/i);
});

test('un créneau est une valeur du filtre qui porte ses deux bornes ; un seul à la fois', () => {
  const value = slotValue(hour(1), hour(2));
  assert.deepEqual(slotOf(value), { from: hour(1), to: hour(2) });
  assert.equal(slotOf('now'), null);
  assert.equal(slotOf(slotValue(hour(2), hour(1))), null, 'la fin doit venir après le début');
  assert.equal(slotOf('slot:abc:def'), null);
  assert.deepEqual(slotsIn(new Set(['now', value, 'slot:x'])), [{ from: hour(1), to: hour(2) }]);
  assert.deepEqual(slotsIn(undefined), []);
  const first = withSlot({ Kind: new Set(['Room']), [AVAILABLE_KEY]: new Set(['now']) }, { from: hour(1), to: hour(2) });
  assert.deepEqual([...first[AVAILABLE_KEY]], ['now', value], 'les fenêtres restent, le créneau s\'ajoute');
  assert.deepEqual([...first.Kind], ['Room'], 'les autres filtres ne bougent pas');
  const second = withSlot(first, { from: hour(5), to: hour(6) });
  assert.deepEqual([...second[AVAILABLE_KEY]], ['now', slotValue(hour(5), hour(6))], 'le nouveau créneau remplace l\'ancien');
  assert.deepEqual([...withSlot({}, { from: 1, to: 2 })[AVAILABLE_KEY]], [slotValue(1, 2)]);
});

test('le jour et les heures écrits par la personne donnent le créneau, ou la phrase qui dit ce qui manque', () => {
  const at = new Date(2026, 11, 10, 14, 0).getTime() / 1000;
  assert.deepEqual(slotFromInputs('2026-12-10', '14:00', '15:30'), { from: at, to: at + 5400 }, 'dans l\'heure de la machine');
  assert.deepEqual(slotFromInputs('', '14:00', '15:00'), { error: 'an.pl.slot.errDay' });
  assert.deepEqual(slotFromInputs('2026-12-10', '', '15:00'), { error: 'an.pl.slot.errTime' });
  assert.deepEqual(slotFromInputs('2026-12-10', '14:00', ''), { error: 'an.pl.slot.errTime' });
  assert.deepEqual(slotFromInputs('2026-12-10', '15:00', '14:00'), { error: 'an.pl.slot.errEnd' });
  assert.deepEqual(slotFromInputs('2026-12-10', '14:00', '14:00'), { error: 'an.pl.slot.errEnd' }, 'un créneau d\'une durée nulle ne dit rien');
  for (const key of ['an.pl.slot.errDay', 'an.pl.slot.errTime', 'an.pl.slot.errEnd']) assert.notEqual(t(key), key, key);
  assert.equal(dayText(at), '2026-12-10');
  assert.equal(timeText(at), '14:00');
  assert.deepEqual(defaultSlot(at + 600), { from: at + 3600, to: at + 7200 }, 'de la prochaine heure pleine à une heure plus tard');
  assert.deepEqual(defaultSlot(at), { from: at + 3600, to: at + 7200 }, 'à 14 h pile, la prochaine heure pleine est 15 h');
  assert.deepEqual(defaultSlot(at, { from: 1, to: 2 }), { from: 1, to: 2 }, 'le créneau déjà choisi se garde');
});

test('le créneau se dit dans la langue de la personne, dans le filtre, le pied et la pastille', () => {
  const slot = { from: new Date(2026, 11, 10, 14, 0).getTime() / 1000, to: new Date(2026, 11, 10, 15, 0).getTime() / 1000 };
  const words = slotWords(slot, 'fr');
  assert.match(words.day, /jeu\.?\s+10\s+déc/);
  assert.match(words.from, /14[:h]00/);
  assert.equal(t('an.pl.avail.slot', words), `Libre le ${words.day}, de ${words.from} à ${words.to}`);
  assert.equal(shown(slotValue(slot.from, slot.to), 'avail', { t, locale: 'fr' }), `Libre le ${words.day}, de ${words.from} à ${words.to}`);
  const wordsEn = slotWords(slot, 'en');
  assert.equal(shown(slotValue(slot.from, slot.to), 'avail', { t: en, locale: 'en' }), `Free on ${wordsEn.day}, ${wordsEn.from} to ${wordsEn.to}`);
  assert.match(wordsEn.day, /Thu/);
  assert.equal(placeWord('avail', slotValue(slot.from, slot.to), t, 'fr'), shown(slotValue(slot.from, slot.to), 'avail', { t, locale: 'fr' }));
  for (const key of ['an.pl.avail.slot', 'an.pl.avail.slotPill', 'an.pl.slot.pick', 'an.pl.slot.title', 'an.pl.slot.day', 'an.pl.slot.from', 'an.pl.slot.to', 'an.pl.slot.go',
    'an.pl.slot.note', 'an.pl.slot.errDay', 'an.pl.slot.errTime', 'an.pl.slot.errEnd']) for (const [name, say] of [['fr', t], ['en', en]]) {
    assert.notEqual(say(key, words), key, `${key} (${name}) existe`);
    if (name === 'fr') assert.doesNotMatch(say(key, words), /\b(tu|ton|ta|tes)\b/i, `${key} : le vouvoiement`);
  }
});

test('le filtre garde les salles sûrement libres au créneau, la liste le redit, et un créneau sans salle libre reste décochable', () => {
  const config = readConfig({ name: 'Name' });
  const places = placesWith([ev([4], hour(1), hour(2)), ev([5], hour(5), hour(6)), ev([6], hour(-9), hour(-8), true, null, UNREADABLE)]);
  const data = { places, people: peopleOf(), config, schema: SCHEMA };
  const slot = { from: hour(1, 30), to: hour(2, 30) };
  const value = slotValue(slot.from, slot.to);
  stampAvailability(data, NOW, [slot]);
  const filters = { [AVAILABLE_KEY]: new Set([value]) };
  assert.deepEqual(filterPeople(data.people, { filters }).map(person => person.row), [5], 'Atlas prise à 1 h 30, Cèdre libre, Dune à vérifier, un bureau n\'a rien');
  const option = optionsOf(data.people, data, 'Directory_Places', t, filters[AVAILABLE_KEY]).find(each => each.col === AVAILABLE_KEY);
  assert.deepEqual(option.values.map(each => each.value), ['now', '1h', '2h', value], 'les trois fenêtres, puis le créneau');
  assert.equal(option.values[3].count, 1);
  const extra = placesExtra(data, () => [], t, 'fr', slot);
  const words = slotWords(slot, 'fr');
  assert.deepEqual(extra({ row: 5, fields: data.people.find(person => person.row === 5).fields }), [`Libre de ${words.from} à ${words.to}`], 'la pastille redit le créneau');
  assert.deepEqual(extra({ row: 4, fields: data.people.find(person => person.row === 4).fields }), [`Libre jusqu’à ${clockOf(hour(1))}`],
    'une salle qui n\'est pas libre au créneau garde sa pastille de maintenant');
  const busy = { from: hour(1), to: hour(2) };
  stampAvailability(data, NOW, [busy]);
  const none = { [AVAILABLE_KEY]: new Set([slotValue(busy.from, busy.to)]) };
  assert.deepEqual(filterPeople(data.people, { filters: none }).map(person => person.row), [5], 'Atlas est prise, Cèdre libre : seule elle reste');
  const taken = [{ from: hour(1), to: hour(2) }];
  const crowded = { places: placesWith([ev([4], hour(1), hour(2)), ev([5], hour(1), hour(2)), ev([6], hour(1), hour(2))]), people: peopleOf(), config, schema: SCHEMA };
  stampAvailability(crowded, NOW, taken);
  const kept = optionsOf(crowded.people, crowded, 'Directory_Places', t, new Set([slotValue(taken[0].from, taken[0].to)])).find(each => each.col === AVAILABLE_KEY);
  assert.deepEqual(kept.values.map(each => each.value), ['now', '1h', '2h', slotValue(taken[0].from, taken[0].to)]);
  assert.equal(kept.values[3].count, 0, 'aucune salle libre à ce créneau : il reste dans le filtre, à 0, pour être décoché');
  assert.deepEqual(filterPeople(crowded.people, { filters: { [AVAILABLE_KEY]: new Set([slotValue(taken[0].from, taken[0].to)]) } }), [], 'et la liste est vide');
});

test('le filtre « Libre … » garde ses trois fenêtres, même quand aucune salle n\'est libre ; sans salle de réunion dans la liste il n\'y en a pas', () => {
  const config = readConfig({ name: 'Name' });
  const places = placesWith([ev([4], hour(-1), hour(1)), ev([5], hour(-1), hour(1)), ev([6], hour(-1), hour(1))]);
  const data = { places, people: peopleOf(), config, schema: SCHEMA };
  stampAvailability(data, NOW);
  const option = optionsOf(data.people, data, 'Directory_Places', t).find(each => each.col === AVAILABLE_KEY);
  assert.deepEqual(option.values, [{ value: 'now', count: 0 }, { value: '1h', count: 0 }, { value: '2h', count: 0 }], 'toutes prises : 0, 0, 0');
  const offices = data.people.filter(person => person.row === 3);
  assert.equal(optionsOf(offices, data, 'Directory_Places', t).some(each => each.col === AVAILABLE_KEY), false, 'un bureau seul : pas de filtre');
});

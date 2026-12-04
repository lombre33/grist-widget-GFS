// « Libre / Occupée » (04/12, lot 3 de l'annuaire des lieux) : ce que GFS dit d'une salle d'après les événements d'un agenda qui la désigne
// (js/annuaire/annuaire-occupation.js, annuaire-places.js, annuaire-model.js). Le temps est donné : aucun essai ne lit l'horloge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { occupationSource, eventsOf, statusOf, stamp, WINDOWS, AVAILABLE_KEY } from '../js/annuaire/annuaire-occupation.js';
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
const SOURCE = { table: 'Calendrier_Events', lieu: 'Lieu', multi: false, repeat: 'Repeat', until: 'RepeatUntil' };
const ev = (places, from, to, repeating = false) => ({ places, from, to, repeating });

test('l\'agenda se reconnaît à sa forme : Start, End (avec heure) et une colonne qui vise les lieux ; rien d\'autre n\'est déclaré', () => {
  assert.deepEqual(occupationSource(SCHEMA, 'Directory_Places'), { table: 'Calendrier_Events', lieu: 'Lieu', multi: false, repeat: 'Repeat', until: 'RepeatUntil' });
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
  assert.deepEqual(occupationSource(bare, 'Directory_Places'), { table: 'Calendrier_Events', lieu: 'Lieu', multi: false, repeat: '', until: '' });
});

test('les événements lus : sans lieu, sans début ou sans fin plus tard que le début, ils ne disent rien ; une répétition terminée ne compte plus', () => {
  const rows = { id: [1, 2, 3, 4, 5, 6, 7], Start: [hour(1), hour(1), null, hour(2), hour(3), hour(4), hour(5)], End: [hour(2), hour(2), hour(2), hour(2), hour(4), hour(5), hour(6)],
    Lieu: [4, 0, 4, 4, 5, 4, 4], Repeat: ['', '', '', '', 'Jamais', 'Weekly', 'Weekly'], RepeatUntil: [null, null, null, null, null, NOW - 3 * 86400, NOW + 86400] };
  assert.deepEqual(eventsOf(rows, SOURCE, NOW), [ev([4], hour(1), hour(2)), ev([5], hour(3), hour(4)), ev([4], hour(5), hour(6), true)]);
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
  assert.equal(at(7, 150).state, 'check', 'une série commencée dans la fenêtre : à vérifier, jamais libre');
  const past = [ev([8], hour(-30), hour(-29), true)];
  assert.equal(statusOf(past, 8, NOW, NOW + 60).state, 'check', 'une série commencée avant : à vérifier');
  assert.equal(statusOf([...past, ev([8], hour(-1), hour(1))], 8, NOW, NOW + 60).state, 'busy', 'un événement certain l\'emporte sur « à vérifier »');
  assert.equal(statusOf([ev([9], hour(0), hour(1))], 9, hour(1), hour(2)).state, 'free', 'un événement qui finit quand la fenêtre commence ne la prend pas');
});

test('chaque salle porte les fenêtres où elle est sûrement libre ; un lieu qui n\'est pas une salle de réunion n\'en a aucune', () => {
  const people = [{ row: 4, fields: {} }, { row: 5, fields: {} }, { row: 3, fields: {} }, { row: 6, fields: {} }];
  const events = [ev([5], hour(1, 30), hour(3)), ev([6], hour(0), hour(0, 30))];
  stamp(people, events, NOW, person => person.row !== 3);
  assert.deepEqual(WINDOWS.map(each => each.id), ['now', '1h', '2h']);
  assert.deepEqual(people.map(person => person.fields[AVAILABLE_KEY]), [['now', '1h', '2h'], ['now', '1h'], [], []]);
});

const DATA = { Directory_Places: { id: [1, 2, 3, 4, 5, 6], Name: ['Siège', 'Bâtiment A', 'Bureau 101', 'Salle Atlas', 'Salle Cèdre', 'Salle Dune'],
  Kind: ['Site', 'Building', 'Room', 'Room', 'Room', 'Room'], Use: ['', '', 'Office', 'Meeting', 'Meeting', 'Meeting'], Capacity: [0, 0, 2, 12, 4, 6], Parent: [0, 1, 2, 2, 2, 2] } };
const peopleOf = () => [3, 4, 5, 6].map(row => ({ row, name: DATA.Directory_Places.Name[row - 1], levels: [], fields: {} }));
const placesWith = events => ({ plan: placesPlan('Directory_Places', DATA), occupants: new Map(), occupation: events ? { source: SOURCE, events } : null });
const clockOf = (at, locale = 'fr') => new Date(at * 1000).toLocaleString(locale, { hour: '2-digit', minute: '2-digit' });

test('la pastille et la fiche d\'une salle : libre, occupée jusqu\'à, à vérifier ; la liste et le filtre disent la même chose', () => {
  const events = [ev([4], hour(-1), hour(2)), ev([5], hour(3), hour(4)), ev([6], hour(-9), hour(-8), true)];
  const places = placesWith(events);
  const data = { places, people: peopleOf() };
  stampAvailability(data, NOW);
  assert.equal(places.now, NOW);
  const say = (row, say = t, locale = 'fr') => availabilityText(places.plan.byId.get(row), places, say, locale);
  assert.equal(say(4), `Occupée jusqu’à ${clockOf(hour(2))}`);
  assert.equal(say(5), `Libre jusqu’à ${clockOf(hour(3))}`);
  assert.equal(say(6), 'À vérifier', 'la pastille tient en deux mots');
  assert.equal(availabilityText(places.plan.byId.get(6), places, t, 'fr', true), 'À vérifier : une réservation se répète', 'la fiche dit pourquoi');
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

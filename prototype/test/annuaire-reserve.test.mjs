// « Réserver » sur une salle libre (09/12) : l'état du bouton, ce qui refuse un créneau, la réservation que l'app reçoit et le geste (js/annuaire/annuaire-reserve.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { reserveState, slotProblem, reservationOf, reserveFlow } from '../js/annuaire/annuaire-reserve.js';
import { placesPlan, placesCtx } from '../js/annuaire/annuaire-places.js';
import { createI18n } from '../js/i18n/i18n.js';

const t = createI18n('fr').t;
const DATA = { Directory_Places: { id: [1, 2, 3, 4], Name: ['Siège', 'Bureau 101', 'Salle Atlas', 'Salle Cèdre'], Kind: ['Site', 'Room', 'Room', 'Room'],
  Use: ['', 'Office', 'Meeting', 'Meeting'], Capacity: [0, 2, 12, 4], Parent: [0, 1, 1, 1] } };
const NOW = Date.UTC(2026, 11, 10, 9, 0) / 1000; // jeudi 10/12/2026, 09 h UTC
const at = (hours, minutes = 0) => Date.UTC(2026, 11, 10, hours, minutes) / 1000;
const person = (row, name) => ({ row, name });
const events = [{ places: [3], from: at(10), to: at(11), repeating: false, until: null, rule: '', zone: 'UTC' },
  { places: [4], from: at(8), to: at(18), repeating: true, until: null, rule: 'quand ça me chante', zone: 'UTC' }];
const placesWith = occupation => ({ table: 'Directory_Places', plan: placesPlan('Directory_Places', DATA), occupants: new Map(), occupation, now: NOW });
const places = placesWith({ source: { table: 'Calendrier_Events' }, events });
const ctx = { t, locale: 'fr', now: NOW };

test('reserveState : « Réserver » n\'existe que sur une salle de réunion ; sans agenda, il est grisé avec la raison (jamais masqué)', () => {
  assert.equal(reserveState(person(2, 'Bureau 101'), places, t), null, 'un bureau ne se réserve pas');
  assert.equal(reserveState(person(1, 'Siège'), places, t), null);
  assert.equal(reserveState(person(99, 'Inconnue'), places, t), null, 'un lieu absent du plan');
  assert.deepEqual(reserveState(person(3, 'Salle Atlas'), places, t), { block: '' });
  assert.equal(reserveState(person(3, 'Salle Atlas'), placesWith(null), t).block, t('an.pl.avail.none'), 'sans agenda qui désigne les lieux : grisé, avec comment en avoir un');
  assert.equal(placesCtx({ places }, t, 'fr').reserve(person(3, 'Salle Atlas')).block, '', 'la fiche d\'un lieu pose le bouton');
  assert.equal(placesCtx({ places }, t, 'fr').insert, false, 'mais toujours pas « Insérer dans… »');
});

test('slotProblem : un créneau passé, pris ou pris par une série illisible est refusé avec sa raison ; un créneau libre passe', () => {
  const atlas = places.plan.byId.get(3);
  const cedre = places.plan.byId.get(4);
  assert.equal(slotProblem(atlas, places, { from: at(12), to: at(13) }, ctx), '', 'libre');
  assert.equal(slotProblem(atlas, places, { from: at(11), to: at(12) }, ctx), '', 'la fin d\'un événement n\'est pas la prise de la salle');
  assert.match(slotProblem(atlas, places, { from: at(9, 30), to: at(10, 30) }, ctx), /prise sur ce créneau \(jusqu’à 11:00\)/);
  assert.match(slotProblem(cedre, places, { from: at(12), to: at(13) }, ctx), /prise sur ce créneau \(jusqu’à 18:00\)/, 'le premier passage d\'une série, même illisible, est su');
  assert.equal(slotProblem(cedre, places, { from: at(12 + 24), to: at(13 + 24) }, ctx), t('an.pl.reserve.check'), 'après lui, une série que GFS ne lit pas : jamais « libre »');
  const daily = placesWith({ source: { table: 'Calendrier_Events' }, events: [{ ...events[1], rule: 'Chaque jour', from: at(8) - 86400, to: at(18) - 86400 }] });
  assert.match(slotProblem(cedre, daily, { from: at(12), to: at(13) }, ctx), /prise sur ce créneau \(jusqu’à 18:00\)/, 'une série que GFS lit prend la salle comme un événement');
  assert.equal(slotProblem(cedre, daily, { from: at(19), to: at(20) }, ctx), '', 'et la libère après sa réunion');
  assert.equal(slotProblem(atlas, places, { from: at(7), to: at(8) }, ctx), t('an.pl.reserve.past'), 'un créneau déjà passé');
  assert.equal(slotProblem(atlas, places, { from: NOW - 30, to: at(9, 30) }, ctx), '', 'une minute de tolérance : « maintenant » reste permis');
});

test('reservationOf : la salle (nom, table des lieux, ligne) et le créneau en secondes ; sans table connue, null', () => {
  assert.deepEqual(reservationOf(person(3, 'Salle Atlas'), places, { from: at(14), to: at(15) }), { lieu: { nom: 'Salle Atlas', table: 'Directory_Places', ligne: 3 }, debut: at(14), fin: at(15) });
  assert.equal(reservationOf(person(3, 'Salle Atlas'), { ...places, table: undefined }, { from: 1, to: 2 }).lieu.table, null);
});

// Le geste avec de faux rappels (les menus se mesurent dans le labo : ce sont des nœuds).
function flow(overrides = {}) {
  const log = { said: [], reserved: [], slots: [] };
  const hooks = { reserveTargets: () => [{ id: 'calendrier', name: 'Calendrier+', where: 'agenda', lock: '', focus: null, ready: true }], onUnlock: () => {}, onApps: () => {},
    onSlot: async (current, extra) => { log.slots.push({ current, extra }); return { from: at(14), to: at(15) }; },
    onReserve: async (app, reservation) => { log.reserved.push([app, reservation]); return true; }, ...overrides.hooks };
  const args = { person: person(3, 'Salle Atlas'), places, slot: null, t, locale: 'fr', host: null, anchor: null, say: text => log.said.push(text), hooks, now: NOW, ...overrides.args };
  return { log, run: () => reserveFlow(args) };
}

test('reserveFlow : une app prête reçoit la salle et le créneau choisi, sans menu ; la fenêtre du créneau refuse un créneau pris', async () => {
  const { log, run } = flow();
  assert.equal(await run(), true);
  assert.deepEqual(log.reserved, [['calendrier', { lieu: { nom: 'Salle Atlas', table: 'Directory_Places', ligne: 3 }, debut: at(14), fin: at(15) }]]);
  assert.equal(log.slots.length, 1);
  assert.equal(log.slots[0].current, null, 'sans créneau choisi dans le filtre, la fenêtre propose le sien');
  assert.deepEqual(Object.keys(log.slots[0].extra.labels), ['title', 'go', 'note']);
  assert.equal(log.slots[0].extra.labels.title, 'Réserver Salle Atlas');
  assert.match(log.slots[0].extra.check({ from: at(10), to: at(10, 30) }), /prise sur ce créneau/, 'le créneau est vérifié dans la fenêtre, avant tout envoi');
  assert.equal(log.slots[0].extra.check({ from: at(14), to: at(15) }), '');
  assert.deepEqual(log.said, []);
});

test('reserveFlow : le créneau du filtre est proposé d\'abord ; renoncer dans la fenêtre n\'envoie rien', async () => {
  const chosen = { from: at(16), to: at(17) };
  const { log, run } = flow({ args: { slot: chosen }, hooks: { onSlot: async current => { log.slots.push(current); return null; } } });
  assert.equal(await run(), false);
  assert.deepEqual(log.slots, [chosen]);
  assert.deepEqual(log.reserved, [], 'renoncer ne réserve rien');
});

test('reserveFlow : un lieu qui n\'est pas une salle, ou sans agenda, le dit au pied de la fenêtre et n\'ouvre rien', async () => {
  const desk = flow({ args: { person: person(2, 'Bureau 101') } });
  assert.equal(await desk.run(), false);
  assert.deepEqual(desk.log.said, [t('an.pl.reserve.notRoom')]);
  const bare = flow({ args: { places: placesWith(null) } });
  assert.equal(await bare.run(), false);
  assert.deepEqual(bare.log.said, [t('an.pl.avail.none')]);
  assert.deepEqual([desk.log.reserved, bare.log.reserved, desk.log.slots, bare.log.slots], [[], [], [], []]);
});

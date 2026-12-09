// L'annuaire des lieux (module Annuaire, demande du porteur du 04/12 : « un annuaire des lieux, relié à Calendar+ ») : ce que change à l'écran un annuaire
// dont la table EST la table des lieux (`Directory_Places`, js/annuaire/annuaire-config.js : `PLAN_TABLE`), au lieu de celle des personnes. Aucune clé de
// réglage de plus : le mode se déduit de la forme de la table (un nom, un genre, un parent : `looksLikePlaces`), comme le réglage du plan la reconnaît déjà.
// Du code sans effet de bord, essayé sous Node (test/annuaire-places.test.mjs) ; les écrans le lisent (js/annuaire/annuaire-window.js, annuaire-panes.js,
// annuaire-model.js) et la lecture des occupants est à js/annuaire/annuaire-control.js.
//
// Ce que ce mode change : les mots (« lieux » et non « personnes »), les champs prêts à l'emploi (genre, usage, places, équipements, adresse), les valeurs
// dites dans la langue de la personne, le filtre « au moins N places » (un nombre ne se filtre pas autrement), et la fiche (son emplacement, qui y est
// installé : jamais les groupes, les démarches ni « Ma présence », qui parlent de personnes).

import { PLAN_TABLE } from './annuaire-config.js';
import { columnOf } from './annuaire-schema.js';
import { NO_SEATS, isShared, pathOf, planOf, useOf, kindOf, wordOf } from './annuaire-plan.js';
import { stamp, statusOf, slotOf, slotValue, AVAILABLE_KEY } from './annuaire-occupation.js';
import { slotWords } from './annuaire-slot.js';

// Les colonnes qui font d'une table une table de lieux : le nom, le genre, le parent (celles que le réglage du plan demande déjà).
const SHAPE = Object.freeze([PLAN_TABLE.name, 'Kind', PLAN_TABLE.parent]);
export const looksLikePlaces = table => SHAPE.every(id => table.columns.some(col => col.id === id));
export const isPlacesTable = (schema, table) => Boolean(table && schema && schema[table]) && looksLikePlaces(schema[table]);

// Les champs prêts à l'emploi : ceux que la table a, quand la personne n'en a réglé aucun (jamais écrits dans Grist ni dans le réglage : une lecture).
const DEFAULTS = Object.freeze([['Kind', { list: true, filter: true }], ['Use', { column: true, filter: true }], ['Capacity', { column: true, filter: true }],
  ['Equipment', { filter: true }], ['Address', {}]]);
export function placesConfig(config, schema, table) {
  if (!isPlacesTable(schema, table) || config.fields.length) return config;
  const fields = DEFAULTS.filter(([col]) => columnOf(schema, table, col)).map(([col, flags]) => ({ col, path: [], label: '', filter: false, list: false,
    column: false, ...flags, auto: true }));
  return { ...config, fields };
}

// Le nom de chaque champ des lieux dans la langue de la personne ; un nom que la personne a écrit elle-même est gardé.
const LABELS = Object.freeze({ Kind: 'an.pl.f.kind', Use: 'an.pl.f.use', Capacity: 'an.pl.f.capacity', Equipment: 'an.pl.f.equipment',
  Address: 'an.pl.f.address' });
export function placesWords(data, t) {
  if (!data || !data.places) return data;
  const fields = data.config.fields.map(field => ((field.label && !field.auto) ||
    !LABELS[field.col] ? field : { ...field, label: t(LABELS[field.col]), auto: true }));
  return { ...data, config: { ...data.config, fields } };
}

// Les mots de la fenêtre qui parlaient de personnes : la clé du texte pour un lieu.
export const PLACES_WORDS = Object.freeze({ 'an.searchLabel': 'an.pl.searchLabel', 'an.count': 'an.pl.count', 'an.foot.all': 'an.pl.foot.all',
  'an.foot.some': 'an.pl.foot.some',
  'an.list.none': 'an.pl.list.none', 'an.list.empty': 'an.pl.list.empty', 'an.fiche.bare': 'an.pl.fiche.bare', 'an.add.tip': 'an.pl.add.tip',
  'an.mail.noAddress': 'an.pl.mail.noAddress', 'an.check.off': 'an.pl.check.off', 'an.grp.noLevels': 'an.pl.grp.noLevels',
  'an.org.noHierarchy': 'an.pl.org.noHierarchy', 'an.add.whyAdmins': 'an.pl.add.whyAdmins', 'an.add.noMerged': 'an.pl.add.noMerged',
    'an.add.noSub': 'an.pl.add.noSub',
  'an.add.title': 'an.pl.add.title', 'an.add.drafts': 'an.pl.add.drafts', 'an.add.draft': 'an.pl.add.draft', 'an.add.draftN': 'an.pl.add.draftN',
  'an.add.another': 'an.pl.add.another', 'an.add.count': 'an.pl.add.count', 'an.add.reviewText': 'an.pl.add.reviewText', 'an.add.go': 'an.pl.add.go',
  'an.add.refused': 'an.pl.add.refused', 'an.add.done': 'an.pl.add.done', 'an.add.dupNameDir': 'an.pl.add.dupNameDir', 'an.edit.tip': 'an.pl.edit.tip',
  'an.edit.errName': 'an.pl.edit.errName' });
export const placesT = t => (key, vars) => t(PLACES_WORDS[key] || key, vars);

// Ce que la fenêtre emploie pour parler à la personne : sa fonction de traduction et ses données, aux mots des lieux quand l'annuaire en est un.
export function placesWording(t, data) {
  return data && data.places ? { t: placesT(t), data: placesWords(data, t) } : { t, data };
}

// Les valeurs d'un lieu dites dans la langue de la personne : le genre, l'usage et les équipements s'écrivent en anglais dans la table (les valeurs que GFS y
// pose), le seuil « 8 places ou plus » d'un filtre. Une valeur que la table a écrite autrement reste telle quelle.
const EQUIPMENT = Object.freeze({ screen: ['screen', 'ecran'], video: ['video', 'visio', 'videoconference', 'visioconference'],
  whiteboard: ['whiteboard', 'tableau', 'tableau blanc'], phone: ['phone', 'telephone', 'audioconference'],
    projector: ['projector', 'projecteur', 'videoprojecteur'] });
export const equipmentOf = value => wordOf(EQUIPMENT, value);
const PLACE_GENRES = Object.freeze({ Kind: 'pl-kind', Use: 'pl-use', Equipment: 'pl-equip' });
// Le genre d'affichage d'une colonne dans un annuaire des lieux (celui de la colonne ailleurs).
export const placeGenre = (places, col, genre) => (places && PLACE_GENRES[col] ? PLACE_GENRES[col] : genre);
export const isPlaceGenre = genre => genre === 'min' || genre === 'avail' || String(genre).startsWith('pl-');
export function placeWord(genre, value, t, locale = 'fr') {
  if (genre === 'min') return t('an.pl.min', { n: value });
  // une fenêtre, ou un créneau précis
  if (genre === 'avail') return slotOf(value) ? t('an.pl.avail.slot', slotWords(slotOf(value), locale)) : t(`an.pl.avail.${value}`);
  const key = genre === 'pl-kind' ? kindOf(value) : (genre === 'pl-use' ? useOf(value) : equipmentOf(value));
  const prefix = genre === 'pl-kind' ? 'an.plan.kind.' : (genre === 'pl-use' ? 'an.plan.use.' : 'an.pl.eq.');
  return key ? t(prefix + key) : value;
}

// Grist écrit 0 dans une colonne d'entiers que personne n'a remplie : une capacité de 0 n'est pas « 0 place » mais pas de capacité (un site, un étage).
export const blankCapacity = (col, cell) => cell === 0 && col.id === 'Capacity';

// Le filtre « au moins N places » : un nombre ne se filtre pas comme un choix. Chaque lieu porte tous les seuils qu'il atteint (12 places : 2, 4, 6, 8, 10,
// 12) ; choisir « 8 » garde donc les lieux d'au moins 8, et le décompte de chaque seuil est celui de ces lieux. La clé « @M:colonne » ne peut pas être celle
// d'une colonne (comme « @L0 », js/annuaire/annuaire-model.js).
const LADDER = Object.freeze([2, 4, 6, 8, 10, 12, 20, 30, 50, 100]);
export const thresholdKey = col => `@M:${col}`;
export const thresholdCol = key => (String(key).startsWith('@M:') ? String(key).slice(3) : '');
export function thresholdsOf(values) {
  const n = Number(values && values[0]);
  return Number.isFinite(n) ? LADDER.filter(step => n >= step).map(String) : [];
}
export const isThreshold = (schema, table, col) => isPlacesTable(schema, table) && (columnOf(schema, table, col) || {}).genre === 'number';

// Le plan que l'annuaire des lieux lit de sa propre table (aucune personne n'y a de bureau : les occupants viennent des autres annuaires) : ce qui donne le
// chemin d'un lieu. La colonne « bureau » est un nom que la table n'a pas, donc rien ne s'y lit.
const NO_OFFICE = '-';
export const placesPlan = (table, data) => planOf({ plan: { table, office: NO_OFFICE } }, table, data);

// Qui est installé où : les lectures des annuaires de personnes dont le plan est cette table, { lieu : [nom, …] } (une personne qui paraît dans deux annuaires
// n'est dite qu'une fois).
export function occupantsOf(reads) {
  const found = new Map();
  for (const read of reads) {
    if (!read || !read.plan) continue;
    for (const person of read.people) {
      const id = read.plan.offices.get(person.row);
      const names = found.get(id) || [];
      if (id && !names.includes(person.name)) found.set(id, [...names, person.name]);
    }
  }
  return found;
}

// La disponibilité des salles : les fenêtres où chacune est libre se posent sur les personnes (`stamp`, js/annuaire/annuaire-occupation.js) à chaque affichage,
// d'après l'heure qu'il est (`places.now`, en secondes) : une fenêtre ouverte longtemps ne garde pas un « libre » périmé.
export const sharedAt = places => person => { const place = places.plan.byId.get(person.row); return Boolean(place) && isShared(place); };
export function stampAvailability(data, now, slots = []) {
  const { places } = data;
  if (!places) return;
  places.now = now;
  if (places.occupation) stamp(data.people, places.occupation.events, now, sharedAt(places), slots);
}

// L'heure d'un événement dans la langue de la personne : « 15:00 » aujourd'hui, avec le jour sinon.
const clock = (at, now, locale) => {
  const date = new Date(at * 1000);
  const today = new Date(now * 1000).toDateString() === date.toDateString();
  return date.toLocaleString(locale, today ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });
};

// Ce que dit la pastille d'une salle (« Libre jusqu'à 14:00 », « Occupée jusqu'à 15:00 », « À vérifier ») ; '' pour un lieu qui n'a pas de disponibilité (pas
// une salle de réunion, ou aucun agenda ne désigne les lieux). `place` : un lieu du plan.
export function availabilityText(place, places, t, locale, long = false, slot = null) {
  if (!places.occupation || !isShared(place)) return '';
  if (slot) return t('an.pl.avail.slotPill', slotWords(slot, locale)); // le filtre garde les salles libres à ce créneau : la pastille le redit
  const { now } = places;
  const status = statusOf(places.occupation.events, place.id, now, now + 60);
  if (status.state === 'busy') return t('an.pl.avail.busy', { time: clock(status.until, now, locale) });
  if (status.state === 'check') return t(long ? 'an.pl.avail.checkWhy' : 'an.pl.avail.check'); // la fiche dit pourquoi ; la pastille tient en deux mots
  return status.next ? t('an.pl.avail.freeUntil', { time: clock(status.next, now, locale) }) : t('an.pl.avail.free');
}

// Ce que la liste écrit sous le nom d'un lieu : la pastille de disponibilité d'une salle, puis ce que `listed` (les champs choisis) dit de la personne.
export const placesExtra = (data, listed, t, locale, slot = null) => (data.places ? person => [availabilityText(data.places.plan.byId.get(person.row) || {},
  data.places, t, locale, false, slot && (person.fields[AVAILABLE_KEY] || []).includes(slotValue(slot.from, slot.to)) ? slot : null),
    ...listed(person)].filter(Boolean) : listed);

// Combien de noms l'occupation d'un lieu écrit avant « +n ».
const NAMES_SHOWN = 6;

// La ligne « Disponibilité » de la fiche d'une salle : ce que dit la pastille, avec l'heure du relevé ; sans agenda qui désigne les lieux, comment en avoir un.
const availabilityRow = (place, places, t, locale) => (places.occupation ? `${availabilityText(place, places, t, locale, true)} (${t('an.pl.avail.at',
  { time: clock(places.now, places.now, locale) })})` : t('an.pl.avail.none'));

// Les lignes que la fiche d'un lieu ajoute (« Emplacement ») : [libellé, texte] ; null quand il n'y a rien à dire. Le lieu où il se trouve (« Siège › Bâtiment
// A › Étage 1 »), et qui y est installé, sauf dans un lieu où personne n'a son bureau (salle de réunion, couloir, local technique).
export function whereRows(person, places, t, locale = 'fr') {
  const place = places.plan.byId.get(person.row);
  if (!place) return null;
  const up = pathOf(places.plan, place.id).slice(0, -1).map(each => each.name);
  const rows = up.length ? [[t('an.pl.in'), up.join(' › ')]] : [];
  if (isShared(place)) rows.push([t('an.pl.avail'), availabilityRow(place, places, t, locale)]);
  if (isShared(place) || NO_SEATS.includes(place.use)) return rows.length ? rows : null;
  const names = places.occupants.get(place.id) || [];
  const more = names.length > NAMES_SHOWN ? ` ${t('an.rel.more', { n: names.length - NAMES_SHOWN })}` : '';
  rows.push([t('an.pl.occupants'), names.length ? `${names.slice(0, NAMES_SHOWN).join(', ')}${more}` : t('an.pl.nobody')]);
  return rows;
}

// Ce que la fiche d'un lieu change de celle d'une personne : ni démarches, ni groupes, ni présence, ni « Insérer dans… », et son emplacement.
export function placesCtx(data, t, locale) {
  if (!data || !data.places) return {};
  return { guide: false, presence: null, insert: false, groups: null, relations: [], where: person => whereRows(person, data.places, t, locale) };
}

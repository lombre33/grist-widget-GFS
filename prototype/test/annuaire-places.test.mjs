// L'annuaire des lieux (04/12) : ce que change à l'écran un annuaire dont la table est la table des lieux (js/annuaire/annuaire-places.js).
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PLACES_WORDS, isPlacesTable, placesConfig, placesT, placesWording, placeWord, placeGenre, thresholdsOf, occupantsOf, whereRows, placesCtx, placesPlan,
  equipmentOf } from '../js/annuaire/annuaire-places.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { fieldGenres, filterOptions, filterPeople, valuesFor, buildPeople } from '../js/annuaire/annuaire-model.js';
import { shown } from '../js/annuaire/annuaire-panes.js';
import { createI18n } from '../js/i18n/i18n.js';

const col = (id, genre = 'text', type = 'Text') => ({ id, genre, type });
const PLACES = { Directory_Places: { columns: [col('Name'), col('Kind', 'choice', 'Choice'), col('Use', 'choice', 'Choice'), col('Capacity', 'number', 'Int'),
  col('Equipment', 'choicelist', 'ChoiceList'), col('Address'), col('Parent', 'ref', 'Ref:Directory_Places')] },
Personnes: { columns: [col('Nom'), col('Bureau', 'ref', 'Ref:Directory_Places')] } };
const DATA = { Directory_Places: { id: [1, 2, 3, 4, 5], Name: ['Siège', 'Bâtiment A', 'Bureau 101', 'Salle Atlas', 'Salle Cèdre'],
  Kind: ['Site', 'Building', 'Room', 'Room', 'Room'], Use: ['', '', 'Office', 'Meeting', 'Meeting'], Capacity: [0, 0, 2, 12, 4], Parent: [0, 1, 2, 2, 2],
  Equipment: [null, null, null, ['L', 'Screen', 'Video'], ['L', 'Whiteboard']], Address: ['', '', '', '', ''] } };

const t = createI18n('fr').t;
const en = createI18n('en').t;

test('un annuaire des lieux se reconnaît à la forme de sa table (un nom, un genre, un parent), jamais à un réglage', () => {
  assert.equal(isPlacesTable(PLACES, 'Directory_Places'), true);
  assert.equal(isPlacesTable(PLACES, 'Personnes'), false);
  assert.equal(isPlacesTable(PLACES, 'Absente'), false);
});

test('sans champ réglé, un annuaire des lieux montre ceux que la table a ; réglés, ils restent ceux de la personne', () => {
  const bare = readConfig({ name: 'Name' });
  const config = placesConfig(bare, PLACES, 'Directory_Places');
  assert.deepEqual(config.fields.map(field => field.col), ['Kind', 'Use', 'Capacity', 'Equipment', 'Address']);
  assert.equal(config.fields.find(field => field.col === 'Use').filter, true);
  assert.equal(placesConfig(bare, PLACES, 'Personnes'), bare, 'un annuaire de personnes ne change pas');
  const own = readConfig({ name: 'Name', fields: [{ col: 'Address' }] });
  assert.equal(placesConfig(own, PLACES, 'Directory_Places'), own, 'les champs de la personne sont gardés');
  const thin = { Directory_Places: { columns: PLACES.Directory_Places.columns.filter(each => each.id !== 'Equipment') } };
  assert.deepEqual(placesConfig(bare, thin, 'Directory_Places').fields.map(field => field.col), ['Kind', 'Use', 'Capacity', 'Address'], 'jamais une colonne absente');
});

test('les mots de la fenêtre disent « lieux », pas « personnes », dans les deux langues', () => {
  const said = placesT(t);
  assert.equal(said('an.count', { n: 2 }), '2 lieux');
  assert.equal(said('an.foot.some', { n: 3, total: 8 }), '3 sur 8 lieux');
  assert.equal(said('an.foot.all', { n: 1 }), '1 lieu dans l’annuaire');
  assert.equal(said('an.tree.label'), t('an.tree.label'), 'les autres textes restent');
  assert.equal(placesT(en)('an.count', { n: 1 }), '1 place');
  assert.doesNotMatch(said('an.list.none'), /personne/i);
});

test('un annuaire des lieux dit son genre, son usage et ses équipements dans la langue de la personne ; une valeur inconnue reste telle quelle', () => {
  assert.equal(placeWord('pl-kind', 'Room', t), 'Local');
  assert.equal(placeWord('pl-use', 'Meeting', t), 'Salle de réunion');
  assert.equal(placeWord('pl-use', 'Meeting', en), 'Meeting room');
  assert.equal(placeWord('pl-equip', 'Video', t), 'Visio');
  assert.equal(placeWord('pl-equip', 'Écran', en), 'Screen', 'une valeur écrite en français à la main');
  assert.equal(placeWord('pl-equip', 'Barbecue', t), 'Barbecue');
  assert.equal(equipmentOf('Tableau blanc'), 'whiteboard');
  assert.equal(shown('Meeting', 'pl-use', { t, locale: 'fr' }), 'Salle de réunion', 'toutes les listes passent par `shown`');
  assert.equal(shown('8', 'min', { t, locale: 'fr' }), '8 places ou plus');
  assert.equal(placeGenre(false, 'Use', 'choice'), 'choice', 'ailleurs rien ne change');
  assert.deepEqual(fieldGenres(placesConfig(readConfig({ name: 'Name' }), PLACES, 'Directory_Places'), 'Directory_Places', PLACES),
    { Kind: 'pl-kind', Use: 'pl-use', Capacity: 'number', Equipment: 'pl-equip', Address: 'text' });
});

test('« au moins N places » : chaque lieu porte les seuils qu\'il atteint, choisir un seuil garde les lieux d\'au moins autant', () => {
  const bare = buildPeople(placesConfig(readConfig({ name: 'Name' }), PLACES, 'Directory_Places'), 'Directory_Places', DATA, PLACES);
  assert.deepEqual(bare.find(person => person.name === 'Siège').fields.Capacity, [], 'Grist écrit 0 dans une capacité vide : pas « 0 place »');
  assert.deepEqual(bare.find(person => person.name === 'Salle Atlas').fields.Capacity, ['12']);
  assert.deepEqual(thresholdsOf(['12']), ['2', '4', '6', '8', '10', '12']);
  assert.deepEqual(thresholdsOf(['1']), []);
  assert.deepEqual(thresholdsOf([]), []);
  const config = placesConfig(readConfig({ name: 'Name' }), PLACES, 'Directory_Places');
  const people = buildPeople(config, 'Directory_Places', DATA, PLACES);
  const options = filterOptions(people, config, PLACES, 'Directory_Places');
  const min = options.find(option => option.col === '@M:Capacity');
  assert.equal(min.genre, 'min');
  assert.deepEqual(min.values.map(entry => entry.value), ['2', '4', '6', '8', '10', '12'], 'du plus petit au plus grand');
  assert.deepEqual(min.values.map(entry => entry.count), [3, 2, 1, 1, 1, 1], 'chaque seuil compte les lieux d\'au moins cette taille');
  const found = filterPeople(people, { filters: { '@M:Capacity': new Set(['8']) } });
  assert.deepEqual(found.map(person => person.name), ['Salle Atlas']);
  assert.deepEqual(valuesFor(people.find(person => person.name === 'Salle Atlas'), '@M:Capacity'), ['2', '4', '6', '8', '10', '12']);
  const equipment = options.find(option => option.col === 'Equipment');
  assert.equal(equipment.genre, 'pl-equip', 'les valeurs du filtre « Équipements » se disent dans la langue');
  assert.deepEqual(filterOptions(buildPeople(readConfig({ name: 'Nom' }), 'Personnes', { Personnes: { id: [1], Nom: ['A'], Bureau: [0] } }, PLACES),
    readConfig({ name: 'Nom', fields: [{ col: 'Bureau', filter: true }] }), PLACES, 'Personnes').some(option => option.genre === 'min'), false,
  'pas de seuil dans un annuaire de personnes');
});

test('qui est installé où : les annuaires de personnes dont le plan est cette table, chacun dit une fois', () => {
  const read = (rows, offices) => ({ people: rows.map(([row, name]) => ({ row, name })), plan: { offices: new Map(offices) } });
  const found = occupantsOf([read([[1, 'Camille'], [2, 'Noa']], [[1, 3], [2, 3]]), read([[9, 'Camille']], [[9, 3]]), null, { people: [{ row: 1, name: 'X' }], plan: null }]);
  assert.deepEqual(found.get(3), ['Camille', 'Noa']);
  assert.equal(found.size, 1);
});

test('la fiche d\'un lieu dit où il est et qui y est installé ; une salle de réunion n\'installe personne', () => {
  const places = { plan: placesPlan('Directory_Places', DATA), occupants: new Map([[3, ['Camille', 'Noa']]]) };
  assert.deepEqual(whereRows({ row: 3 }, places, t), [['Situé dans', 'Siège › Bâtiment A'], ['Installé ici', 'Camille, Noa']]);
  assert.deepEqual(whereRows({ row: 4 }, places, t), [['Situé dans', 'Siège › Bâtiment A'], ['Disponibilité', t('an.pl.avail.none')]],
    'une salle de réunion : pas de ligne d\'occupants, mais comment savoir si elle est libre');
  assert.deepEqual(whereRows({ row: 1 }, places, t), [['Installé ici', 'Personne pour l’instant']], 'un site sans usage : personne pour l\'instant');
  assert.equal(whereRows({ row: 99 }, places, t), null);
  const ctx = placesCtx({ places }, t);
  assert.equal(ctx.guide, false);
  assert.equal(ctx.presence, null);
  assert.deepEqual(placesCtx({ places: null }, t), {}, 'un annuaire de personnes garde sa fiche');
});

test('la fenêtre reçoit les mots et les noms des champs dans la langue de la personne, et les change avec elle', () => {
  const data = { places: {}, config: placesConfig(readConfig({ name: 'Name' }), PLACES, 'Directory_Places') };
  const fr = placesWording(t, data);
  assert.equal(fr.t('an.count', { n: 3 }), '3 lieux');
  assert.deepEqual(fr.data.config.fields.map(field => field.label), ['Genre', 'Usage', 'Places', 'Équipements', 'Adresse']);
  const english = placesWording(en, fr.data);
  assert.deepEqual(english.data.config.fields.map(field => field.label), ['Kind', 'Use', 'Seats', 'Equipment', 'Address'], 'la langue change : les noms suivent');
  const own = { places: {}, config: readConfig({ name: 'Name', fields: [{ col: 'Use', label: 'Fonction' }] }) };
  assert.equal(placesWording(en, own).data.config.fields[0].label, 'Fonction', 'un nom écrit par la personne est gardé');
  const people = { config: readConfig({ name: 'Nom' }) };
  assert.equal(placesWording(t, people).data, people, 'un annuaire de personnes ne change pas');
});

test('chaque mot remplacé existe dans les deux langues, et aucun texte d\'un lieu ne parle de personnes (fenêtres « Ajouter » et « Modifier » comprises)', () => {
  for (const [key, target] of Object.entries(PLACES_WORDS)) for (const [name, say] of [['fr', t], ['en', en]]) {
    assert.notEqual(say(target, { n: 2, total: 5, table: 'T', name: 'X', names: 'A', reason: 'R' }), target, `${target} (${name}) existe`);
    assert.notEqual(say(target), say(key), `${key} (${name}) change`);
    // ces deux textes renvoient exprès à l'annuaire des personnes (là où se font les vérifications et les groupes)
    if (!['an.pl.check.off', 'an.pl.grp.noLevels'].includes(target)) assert.doesNotMatch(say(target, { n: 2, total: 5, table: 'T', name: 'X', names: 'A', reason: 'R' }),
      name === 'fr' ? /personne/i : /\bperson|people\b/i, `${target} (${name}) ne parle pas de personnes`);
  }
  assert.equal(placesT(t)('an.add.title'), 'Ajouter des lieux');
  assert.equal(placesT(t)('an.edit.tip'), 'Modifier la fiche de ce lieu');
});

test('sans hiérarchie (un annuaire des lieux n\'a pas de niveau), la grille de la fenêtre n\'a pas de colonne vide pour elle', () => {
  const css = readFileSync(new URL('../css/annuaire.css', import.meta.url), 'utf8');
  const code = readFileSync(new URL('../js/annuaire/annuaire-window.js', import.meta.url), 'utf8');
  assert.match(code, /Object\.assign\(refs\.body\.dataset, \{[^}]*tree: String\(!refs\.tree\.hidden\)/, 'la fenêtre dit si la hiérarchie est montrée');
  assert.match(css, /\.an-body\[data-tree="false"\] \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  // la colonne de la fiche est la mesure `--an-side` (190 à 230 px, plus large dans un grand cadre : css/annuaire.css)
  assert.match(css, /\.an-body\[data-tree="false"\]\[data-side="true"\] \{ grid-template-columns: minmax\(0, 1fr\) var\(--an-side\); \}/);
  assert.match(css, /\.an-body \{ --an-side: minmax\(190px, 230px\); \}/);
  assert.match(css, /@container an \(max-width: 540px\) \{\s*\.mod-body\.an-body, [^{]*\.an-body\[data-tree="false"\]\[data-side="true"\]/, 'et le très étroit garde sa colonne unique');
});

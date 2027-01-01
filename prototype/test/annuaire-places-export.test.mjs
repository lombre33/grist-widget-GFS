// L'export « pour My Maps » de la carte des lieux (demande du porteur du 01/01/2027 ; choix du même jour : « Carte, puis export My Maps »). Du code pur, sans navigateur :
// les colonnes et les lignes du CSV, ce que My Maps lit (virgules, UTF-8, latitude et longitude en nombres), les lieux sans coordonnées, ce que l'annuaire dit après.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../js/i18n/i18n.js';
import { placesPlan } from '../js/annuaire/annuaire-places.js';
import { myMapsColumns, myMapsCsv, myMapsFile, myMapsNotice, MYMAPS_MAX } from '../js/annuaire/annuaire-places-export.js';

const { t } = createI18n('fr');
const table = () => ({
  id: [1, 2, 3, 4],
  Name: ['Dépôt Bastide', 'Entrepôt "Nord", quai 3', '=Local piégé', 'Remise Caudéran'],
  Kind: ['Site', 'Site', 'Room', 'Site'],
  Use: ['Service', '', 'Meeting', ''],
  Address: ['5 quai de Queyries, Bordeaux', '', '', '3 rue Fondaudège, Bordeaux'],
  Capacity: [0, 0, 8, 0],
  Parent: [0, 0, 1, 0],
  Lat: [44.85, -0.5, 44.856, 0],
  Lng: [-0.55, 1.25, 0, 0],
});
const plan = () => placesPlan('Directory_Places', { Directory_Places: table() });
const people = ids => ids.map(row => ({ row, name: `lieu ${row}`, fields: { Kind: ['Site'], Use: ['Service'], Capacity: [] } }));
const schema = { Directory_Places: { columns: ['Name', 'Kind', 'Use', 'Address', 'Capacity', 'Parent', 'Lat', 'Lng'].map(id => ({ id, type: 'Text' })) } };
const fields = [{ col: 'Kind', path: [], label: 'Genre', list: true }, { col: 'Use', path: [], label: 'Usage', column: true }, { col: 'Address', path: [], label: 'Adresse' },
  { col: 'Equipment', path: [], label: 'Équipements', filter: true }];
const read = () => ({ config: { fields }, schema, annuaire: { name: 'Lieux', table: 'Directory_Places' }, places: { plan: plan() } });
const words = { name: 'Nom', address: 'Adresse', lat: 'Latitude', lng: 'Longitude' };
const lines = text => text.split('\r\n');

test('les colonnes : le nom, l\'adresse, la latitude, la longitude, puis les champs que la liste montre (jamais l\'adresse deux fois, jamais un champ de filtre seul)', () => {
  const columns = myMapsColumns(read(), { t, locale: 'fr', words });
  assert.deepEqual(columns.map(column => column.label), ['Nom', 'Adresse', 'Latitude', 'Longitude', 'Genre', 'Usage']);
});

test('My Maps lit des virgules en UTF-8 : pas de point-virgule, pas de BOM, une ligne par lieu, des fins de ligne Windows', () => {
  const { text } = myMapsCsv(myMapsColumns(read(), { t, locale: 'fr', words }), people([1]), plan());
  assert.ok(!text.startsWith('﻿'), 'pas de BOM');
  assert.ok(!text.includes(';'));
  assert.deepEqual(lines(text), ['Nom,Adresse,Latitude,Longitude,Genre,Usage', 'Dépôt Bastide,"5 quai de Queyries, Bordeaux",44.85,-0.55,Site,"Technique, sanitaires"', '']);
});

test('la latitude et la longitude sont des nombres : une longitude négative n\'est jamais précédée d\'une apostrophe, un point sépare les décimales', () => {
  const { text } = myMapsCsv(myMapsColumns(read(), { t, locale: 'fr', words }), people([2]), plan());
  const cells = lines(text)[1];
  assert.ok(cells.includes(',-0.5,1.25,'), cells);
  assert.ok(!cells.includes("'-"), 'pas d\'apostrophe devant -0.5');
});

test('un texte que le tableur prendrait pour une formule est précédé d\'une apostrophe ; un guillemet ou une virgule est protégé', () => {
  const { text } = myMapsCsv(myMapsColumns(read(), { t, locale: 'fr', words }), people([2, 3]), plan());
  const [, quoted, formula] = lines(text);
  assert.ok(quoted.startsWith('"Entrepôt ""Nord"", quai 3",'), quoted);
  assert.ok(formula.startsWith("'=Local piégé,"), formula);
});

test('un lieu sans coordonnées garde ses cases vides (jamais 0) et son adresse ; il est compté ; une longitude 0 seule est une vraie position', () => {
  const result = myMapsCsv(myMapsColumns(read(), { t, locale: 'fr', words }), people([4, 3]), plan());
  assert.equal(result.count, 2);
  assert.equal(result.missing, 1, 'seul (0, 0), une cellule numérique vide de Grist, ne place rien');
  assert.ok(lines(result.text)[1].startsWith('Remise Caudéran,"3 rue Fondaudège, Bordeaux",,,'), lines(result.text)[1]);
  assert.ok(lines(result.text)[2].includes(',44.856,0,'), 'le méridien de Greenwich est une longitude');
});

test('la liste montrée fait le fichier : un lieu une seule fois, un lieu inconnu ignoré, rien de montré = seulement la ligne des colonnes', () => {
  const columns = myMapsColumns(read(), { t, locale: 'fr', words });
  assert.equal(myMapsCsv(columns, people([1, 1, 99, 2]), plan()).count, 2);
  const empty = myMapsCsv(columns, [], plan());
  assert.equal(empty.count, 0);
  assert.equal(lines(empty.text).length, 2, 'la ligne des colonnes et la fin de ligne');
});

test('le fichier porte le nom de l\'annuaire, le mot « My Maps » et le jour ; l\'anglais écrit ses colonnes en anglais', () => {
  const file = myMapsFile({ read: read(), people: people([1]), t, locale: 'fr', day: '2027-01-01' });
  assert.equal(file.name, 'lieux-my-maps-2027-01-01.csv');
  const en = createI18n('en').t;
  const english = myMapsFile({ read: read(), people: people([1]), t: en, locale: 'en', day: '2027-01-01' });
  assert.ok(english.text.startsWith('Name,Address,Latitude,Longitude,'), english.text.slice(0, 60));
});

test('ce que l\'annuaire dit après l\'export : le nom et le nombre ; les lieux sans coordonnées ; la limite de My Maps', () => {
  const one = myMapsNotice({ name: 'lieux-my-maps.csv', count: 1, missing: 0 }, t);
  assert.ok(one.includes('lieux-my-maps.csv') && one.includes('1 lieu.'), one);
  assert.ok(!one.includes('coordonnées') && !one.includes(String(MYMAPS_MAX)));
  const missing = myMapsNotice({ name: 'x.csv', count: 5, missing: 2 }, t);
  assert.ok(missing.includes('2 lieux n’ont pas de coordonnées') && missing.includes('« Adresse »') && missing.includes('5 lieux'), missing);
  const big = myMapsNotice({ name: 'x.csv', count: MYMAPS_MAX + 1, missing: 0 }, t);
  assert.ok(big.includes(`${MYMAPS_MAX} lignes`), big);
});

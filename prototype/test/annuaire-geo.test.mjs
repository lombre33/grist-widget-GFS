// Le fond de carte du plan des bâtiments (lot 5 ; choix du porteur du 01/12 : « une case dans le réglage de l'annuaire ») : les repères que la carte montre à chaque cran,
// la raison d'un bouton « Carte » grisé et la clé qui décide du recadrage (js/annuaire/annuaire-geo.js). Du code pur sur la table des lieux ; ce que le navigateur dessine
// (le cadre isolé, Leaflet, les tuiles) se mesure dans le vrai Grist (labo/run-annuaire-plan.mjs, section 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { readConfig } = await import('../js/annuaire/annuaire-config.js');
const { planOf, coordsOf, occupancy } = await import('../js/annuaire/annuaire-plan.js');
const { geoPoints, geoWhy, geoKey, GEO_KINDS } = await import('../js/annuaire/annuaire-geo.js');

// Deux sites à la racine : « Siège » (sans coordonnées) qui porte deux bâtiments placés, et « Lyon » (placé) sans bâtiment ; « Annexe » n'a ni coordonnées ni enfant.
// Le bâtiment A a un étage et un bureau.
const places = () => ({
  id: [1, 2, 3, 4, 5, 6, 7, 8],
  Name: ['Siège', 'Bâtiment A', 'Étage 1', 'Bureau 101', 'Bâtiment B', 'Lyon', 'Annexe', 'Sans nom de genre'],
  Kind: ['Site', 'Building', 'Floor', 'Room', 'Building', 'Site', 'Site', ''],
  Parent: [0, 1, 2, 3, 1, 0, 0, 7],
  Lat: [0, 45.75, 0, 0, 45.76, 45.7, 0, 0],
  Lng: [0, 4.85, 0, 0, 4.86, 4.8, 0, 0],
});
const config = readConfig({ name: 'Nom', plan: { table: 'Directory_Places', office: 'Bureau', map: true } });
const people = [{ row: 1 }, { row: 2 }, { row: 3 }];
const make = (extra = {}) => {
  const data = { Personnes: { id: [1, 2, 3], Nom: ['A', 'B', 'C'], Bureau: [4, 4, 5] }, Directory_Places: { ...places(), ...extra } };
  const plan = planOf(config, 'Personnes', data);
  return { plan, count: occupancy(plan, people) };
};
const names = points => points.map(point => point.name);

test('coordsOf : une position juste, sinon rien ; (0, 0) est une cellule numérique vide, l\'équateur et le méridien de Greenwich sont des lieux', () => {
  assert.deepEqual(coordsOf({ lat: 45.75, lng: 4.85 }), { lat: 45.75, lng: 4.85 });
  assert.deepEqual(coordsOf({ lat: 0, lng: 5 }), { lat: 0, lng: 5 }, 'sur l\'équateur');
  assert.deepEqual(coordsOf({ lat: 51, lng: 0 }), { lat: 51, lng: 0 }, 'sur le méridien de Greenwich');
  assert.equal(coordsOf({ lat: 0, lng: 0 }), null, 'Grist laisse 0 dans une cellule numérique vide');
  for (const bad of [{ lat: null, lng: 4 }, { lat: 4, lng: null }, { lat: 91, lng: 4 }, { lat: 4, lng: -181 }, { lat: null, lng: null }]) assert.equal(coordsOf(bad), null, JSON.stringify(bad));
});

test('à tous les lieux : les sites placés et, sous un site sans coordonnées, ses bâtiments placés ; un lieu sans position n\'est pas un repère', () => {
  const { plan, count } = make();
  const points = geoPoints(plan, 0, count);
  // dans l'ordre des sites (Annexe, Lyon, Siège), chacun remplacé par ses lieux placés
  assert.deepEqual(names(points), ['Lyon', 'Bâtiment A', 'Bâtiment B']);
  assert.deepEqual(points.map(point => [point.lat, point.lng]), [[45.7, 4.8], [45.75, 4.85], [45.76, 4.86]]);
  assert.ok(!names(points).includes('Annexe'), 'sans coordonnées, sans bâtiment : rien à montrer');
});

test('à un site : ses bâtiments placés, chacun avec son décompte des personnes que l\'annuaire montre', () => {
  const { plan, count } = make();
  const points = geoPoints(plan, 1, count);
  assert.deepEqual(points.map(point => [point.name, point.n]), [['Bâtiment A', 2], ['Bâtiment B', 1]]);
});

test('à un bâtiment (ses étages n\'ont pas de position) : le bâtiment lui-même ; sans coordonnées, son plus proche ancêtre placé, qui dit où il se trouve', () => {
  const { plan, count } = make();
  assert.deepEqual(names(geoPoints(plan, 2, count)), ['Bâtiment A']);
  assert.deepEqual(names(geoPoints(plan, 3, count)), ['Bâtiment A'], 'un étage se situe par son bâtiment');
  const unplaced = make({ Lat: [0, 0, 0, 0, 0, 0, 0, 0], Lng: [0, 0, 0, 0, 0, 0, 0, 0] });
  assert.deepEqual(geoPoints(unplaced.plan, 0, unplaced.count), [], 'aucune position nulle part : aucun repère');
  assert.deepEqual(geoPoints(unplaced.plan, 2, unplaced.count), []);
  const siteOnly = make({ Lat: [48.85, 0, 0, 0, 0, 0, 0, 0], Lng: [2.35, 0, 0, 0, 0, 0, 0, 0] });
  assert.deepEqual(names(geoPoints(siteOnly.plan, 2, siteOnly.count)), ['Siège'], 'un bâtiment sans coordonnées se situe par son site');
});

test('le bureau à repérer allume le repère du lieu qui le contient ; une recherche qui n\'en laisse aucune estompe le repère, sans le retirer', () => {
  const { plan, count } = make();
  const here = geoPoints(plan, 1, count, { here: 4 });
  assert.deepEqual(here.map(point => [point.name, point.here]), [['Bâtiment A', true], ['Bâtiment B', false]]);
  const filtered = geoPoints(plan, 1, { total: new Map([[2, 1]]) }, { filtered: true });
  assert.deepEqual(filtered.map(point => [point.name, point.n, point.dim]), [['Bâtiment A', 1, false], ['Bâtiment B', 0, true]]);
  assert.ok(geoPoints(plan, 1, { total: new Map() }, { filtered: false }).every(point => point.dim === false), 'sans filtre, jamais estompé');
});

test('geoWhy : la case d\'abord, puis le cran, puis les coordonnées ; vide quand la carte peut se montrer', () => {
  const { plan, count } = make();
  const at = id => ({ plan, current: id, points: geoPoints(plan, id, count) });
  assert.equal(geoWhy({ option: false, ...at(0) }), 'an.geo.off', 'la case du réglage n\'est pas cochée');
  assert.equal(geoWhy({ option: false, ...at(3) }), 'an.geo.off', 'la case passe avant le cran');
  assert.equal(geoWhy({ option: true, ...at(0) }), '');
  assert.equal(geoWhy({ option: true, ...at(1) }), '');
  assert.equal(geoWhy({ option: true, ...at(2) }), '');
  assert.equal(geoWhy({ option: true, ...at(3) }), 'an.geo.deep', 'un étage se voit sur son plan');
  assert.equal(geoWhy({ option: true, ...at(4) }), 'an.geo.deep', 'un local aussi');
  const { plan: bare, count: none } = make({ Lat: [0, 0, 0, 0, 0, 0, 0, 0], Lng: [0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal(geoWhy({ option: true, plan: bare, current: 1, points: geoPoints(bare, 1, none) }), 'an.geo.none');
  assert.deepEqual([...GEO_KINDS], ['site', 'building']);
});

test('geoKey : la carte se recadre quand les repères changent (d\'autres lieux, une autre position), pas quand un décompte bouge', () => {
  const { plan, count } = make();
  const key = geoKey(geoPoints(plan, 1, count));
  assert.equal(geoKey(geoPoints(plan, 1, { total: new Map([[2, 9]]) }, { filtered: true })), key, 'un décompte ne recadre rien');
  assert.notEqual(geoKey(geoPoints(plan, 0, count)), key, 'un autre cran, d\'autres repères');
  const moved = make({ Lat: [0, 45.8, 0, 0, 45.76, 45.7, 0, 0] });
  assert.notEqual(geoKey(geoPoints(moved.plan, 1, moved.count)), key, 'un lieu déplacé dans la table');
});

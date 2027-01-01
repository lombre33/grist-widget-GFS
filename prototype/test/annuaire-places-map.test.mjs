// La vue « Carte » d'un annuaire des lieux (demande du porteur du 01/01/2027 : « inventorier des lieux à la fois sur une carte et dans un tableur » ; choix du même
// jour : « Carte, puis export My Maps »). La même liste que le tableau, recherche et filtres compris, posée sur OpenStreetMap : un repère par lieu qui a une position,
// les autres dits avec un bouton qui ouvre leur fiche. Rien ne se charge avant « Afficher la carte ». Sans navigateur : le cadre isolé, Leaflet et les tuiles se mesurent
// dans le vrai Grist (labo/run-lieux-carte.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { placesMapPoints, placesMapWhy, MAP_MAX, UNPLACED_SHOWN } = await import('../js/annuaire/annuaire-places-points.js');
const { PlacesMap } = await import('../js/annuaire/annuaire-places-map.js');
const { pointMessage } = await import('../js/annuaire/annuaire-geo-map.js');
const { viewButtons } = await import('../js/annuaire/annuaire-tools.js');
const { placesPlan } = await import('../js/annuaire/annuaire-places.js');

const { t } = createI18n('fr');
const table = (extra = {}) => ({
  id: [1, 2, 3, 4, 5],
  Name: ['Siège', 'Entrepôt Nord', 'Salle 1', 'Point sans position', 'Annexe'],
  Kind: ['Site', 'Site', 'Room', 'Site', 'Site'],
  Parent: [0, 0, 1, 0, 0],
  Lat: [48.85, 45.76, 0, 0, 43.3],
  Lng: [2.35, 4.83, 0, 0, 5.37],
  ...extra,
});
const plan = extra => placesPlan('Directory_Places', { Directory_Places: table(extra) });
const rows = ids => ids.map(row => ({ row, name: `lieu ${row}` }));

test('un repère par lieu montré qui a une position ; les autres sont dits, jamais perdus', () => {
  const found = placesMapPoints(plan(), rows([1, 2, 3, 4, 5]));
  assert.deepEqual(found.points.map(point => point.id), [1, 2, 5], 'la salle et le point sans coordonnées (0, 0 : une cellule vide) n\'ont pas de repère');
  assert.deepEqual(found.unplaced, [{ id: 3, name: 'Salle 1' }, { id: 4, name: 'Point sans position' }]);
  assert.equal(found.more, 0);
  assert.ok(found.points.every(point => point.bare === true && point.n === 0 && point.dim === false), 'un lieu seul : pas de décompte de personnes');
  assert.deepEqual([found.points[0].lat, found.points[0].lng, found.points[0].name], [48.85, 2.35, 'Siège']);
});

test('la recherche et les filtres de l\'annuaire réduisent la carte : seuls les lieux montrés ont un repère', () => {
  const found = placesMapPoints(plan(), rows([2, 5]));
  assert.deepEqual(found.points.map(point => point.id), [2, 5]);
  assert.deepEqual(found.unplaced, []);
  assert.deepEqual(placesMapPoints(plan(), []).points, []);
});

test('le lieu dont la fiche est ouverte est repéré (`here`) ; un lieu montré deux fois n\'a qu\'un repère ; un lieu inconnu ou sans plan est ignoré', () => {
  const found = placesMapPoints(plan(), rows([1, 2, 2, 99]), 2);
  assert.deepEqual(found.points.map(point => [point.id, point.here]), [[1, false], [2, true]]);
  assert.deepEqual(placesMapPoints(null, rows([1])), { points: [], more: 0, unplaced: [] });
});

test('des coordonnées hors de la Terre ne placent rien', () => {
  const found = placesMapPoints(plan({ Lat: [91, 45.76, 0, 0, 43.3], Lng: [2.35, 181, 0, 0, 5.37] }), rows([1, 2, 5]));
  assert.deepEqual(found.points.map(point => point.id), [5]);
  assert.deepEqual(found.unplaced.map(place => place.id), [1, 2]);
});

test('au-delà de ce que le cadre accepte, la carte garde les premiers et compte les autres', () => {
  const n = MAP_MAX + 3;
  const ids = Array.from({ length: n }, (_, i) => i + 1);
  const big = placesPlan('Directory_Places', { Directory_Places: { id: ids, Name: ids.map(id => `Lieu ${id}`), Kind: ids.map(() => 'Site'), Parent: ids.map(() => 0),
    Lat: ids.map(() => 45), Lng: ids.map(() => 4) } });
  const found = placesMapPoints(big, rows(ids));
  assert.equal(found.points.length, MAP_MAX);
  assert.equal(found.more, 3);
});

test('ce que la vue dit quand il n\'y a rien à dessiner', () => {
  const some = placesMapPoints(plan(), rows([1]));
  const none = placesMapPoints(plan(), rows([4]));
  assert.equal(placesMapWhy(some, 1, 5), '');
  assert.equal(placesMapWhy(none, 1, 5), 'an.geo.none', 'des lieux montrés, aucun n\'a de position');
  assert.equal(placesMapWhy(placesMapPoints(plan(), []), 0, 5), 'an.pl.list.none', 'la recherche n\'en garde aucun');
  assert.equal(placesMapWhy(placesMapPoints(plan(), []), 0, 0), 'an.pl.list.empty', 'la table n\'a aucun lieu');
});

test('le repère envoyé au cadre : sans décompte de personnes pour un lieu seul, avec lui pour le plan des bâtiments', () => {
  const alone = pointMessage({ id: 1, name: 'Siège', lat: 1, lng: 2, n: 0, bare: true, dim: false, here: false }, t);
  assert.equal(alone.bare, true);
  assert.equal(alone.label, 'Siège', 'son nom dit tout');
  const counted = pointMessage({ id: 2, name: 'Bâtiment A', lat: 1, lng: 2, n: 5, dim: false, here: false }, t);
  assert.equal(counted.bare, undefined, 'le plan des bâtiments envoie ce qu\'il envoyait');
  assert.equal(counted.label, `Bâtiment A · ${t('an.count', { n: 5 })}`);
});

test('la barre des vues a la vue « Carte des lieux » en plus du « Plan » : ouverte dans un annuaire des lieux, grisée avec sa raison ailleurs, jamais masquée', () => {
  const ids = nodes => nodes.map(node => node.dataset.view);
  const why = id => (id === 'map' ? 'an.pm.placesOnly' : '');
  const grey = viewButtons('list', why, t);
  assert.deepEqual(ids(grey), ['list', 'cards', 'org', 'plan', 'map']);
  const map = grey[4];
  assert.equal(map.dataset.fk, 'v:map');
  assert.equal(map.attrs['aria-label'], t('an.view.map'));
  assert.equal(map.attrs['aria-disabled'], 'true');
  assert.equal(map.attrs.title, t('an.pm.placesOnly'), 'un clic ou le survol dit où elle se voit');
  const open = viewButtons('map', () => '', t)[4];
  assert.equal(open.attrs['aria-pressed'], 'true');
  assert.notEqual(open.attrs['aria-disabled'], 'true');
});

// --- le volet ---
const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const byFk = (view, fk) => walk(view.element).filter(each => each.dataset && each.dataset.fk === fk);
const byClass = (view, name) => walk(view.element).filter(each => (each.className || '').split(' ').includes(name));
const frames = view => walk(view.element).filter(each => each.tag === 'iframe' || each.tagName === 'iframe' || each.className === 'an-pl-geoframe');
// Un bouton qui a son propre gestionnaire (« Afficher la carte ») le reçoit ; les autres passent par le clic du volet.
const click = (view, target) => (target.listeners && target.listeners.click ? target : view.element).listeners.click.forEach(fn => fn({ target: { closest: () => target } }));
const text = node => (typeof node === 'string' ? node : [node.textContent || '', ...(node.children || []).map(text)].join(''));
const state = (extra = {}) => {
  const all = extra.all || [1, 2, 3, 4, 5];
  const view = { t, data: { people: rows(all), places: { plan: plan() } }, people: rows(all), selected: null, send: { go: () => {} }, ...extra };
  delete view.all;
  return view;
};
const fresh = () => new PlacesMap();

test('avant le geste, la vue dit ce qui sort du navigateur et ne charge rien ; « Afficher la carte » montre la carte dans un seul cadre', () => {
  const view = fresh();
  view.paint(state());
  assert.equal(frames(view).length, 0, 'ni la page du cadre, ni Leaflet, ni les tuiles avant le geste');
  assert.equal(byFk(view, 'pmap-consent').length, 1);
  assert.ok(text(byFk(view, 'pmap-consent')[0]).includes('tile.openstreetmap.org'), 'elle dit d\'où viennent les tuiles');
  assert.equal(byFk(view, 'pmap-accept').length, 1);
  assert.equal(text(byClass(view, 'an-count')[0]), '', 'pas de « n lieux sur la carte » quand la carte n\'est pas encore là');
  click(view, byFk(view, 'pmap-accept')[0]);
  assert.equal(frames(view).length, 1, 'un seul cadre');
  assert.ok(text(byClass(view, 'an-count')[0]).length > 0, 'le décompte se dit une fois la carte montrée');
  assert.equal(byClass(view, 'an-pl-geomap').length, 1);
  assert.equal(byFk(view, 'pmap-consent').length, 0);
  view.reset();
  assert.equal(frames(view).length, 0, 'la vue quittée : le cadre est retiré');
});

test('le choix vaut pour la page ouverte : la carte suivante se montre sans redemander ; une recherche qui redessine garde le même cadre', () => {
  const first = fresh();
  first.paint(state());
  const [frame] = frames(first);
  assert.ok(frame, 'déjà accepté dans cette page par l\'essai précédent');
  first.paint(state({ all: [1, 2], people: rows([1, 2]) }));
  assert.equal(frames(first)[0], frame, 'même nœud : la page du cadre n\'est pas rechargée');
  first.reset();
  const second = fresh();
  second.paint(state());
  assert.equal(frames(second).length, 1);
  second.reset();
});

test('les lieux sans position se disent, avec un bouton par lieu qui ouvre sa fiche', () => {
  const asked = [];
  const view = fresh();
  view.paint(state({ send: { go: id => asked.push(id) } }));
  const note = byFk(view, 'pmap-unplaced')[0];
  assert.ok(note, 'dit');
  assert.equal(byFk(view, 'pmap-un:3').length, 1);
  assert.equal(byFk(view, 'pmap-un:4').length, 1);
  assert.equal(byFk(view, 'pmap-un:1').length, 0, 'un lieu placé n\'est pas dans la liste des absents');
  click(view, byFk(view, 'pmap-un:4')[0]);
  assert.deepEqual(asked, [4]);
  view.reset();
});

test('pas plus de noms que la ligne n\'en tient : les autres se comptent', () => {
  const n = UNPLACED_SHOWN + 3;
  const ids = Array.from({ length: n }, (_, i) => i + 1);
  const unplaced = placesPlan('Directory_Places', { Directory_Places: { id: ids, Name: ids.map(id => `Lieu ${id}`), Kind: ids.map(() => 'Site'), Parent: ids.map(() => 0),
    Lat: ids.map(() => 0), Lng: ids.map(() => 0) } });
  const view = fresh();
  view.paint({ t, data: { people: rows(ids), places: { plan: unplaced } }, people: rows(ids), selected: null, send: { go: () => {} } });
  assert.equal(walk(view.element).filter(each => (each.dataset || {}).pm === 'open').length, UNPLACED_SHOWN);
  assert.ok(text(byFk(view, 'pmap-unplaced')[0]).includes(t('an.pm.unplacedMore', { n: 3 })));
  view.reset();
});

test('aucun lieu placé : un écran qui dit quoi remplir, sans carte ni cadre ; la recherche sans résultat le dit aussi', () => {
  const view = fresh();
  view.paint(state({ all: [3, 4], people: rows([3, 4]) }));
  assert.equal(frames(view).length, 0);
  assert.equal(byFk(view, 'pmap-none').length, 1);
  assert.ok(text(byFk(view, 'pmap-none')[0]).includes(t('an.geo.none')));
  view.paint(state({ people: [] }));
  assert.ok(text(byFk(view, 'pmap-none')[0]).includes(t('an.pl.list.none')));
  view.reset();
});

test('sans fonction d\'ouverture (`send`), la vue montre et redessine sans rien casser', () => {
  const view = fresh();
  assert.doesNotThrow(() => view.paint(state({ send: null })));
  assert.doesNotThrow(() => click(view, byFk(view, 'pmap-un:3')[0]));
  view.reset();
});

test('« Exporter pour My Maps » : dans la barre avant comme après « Afficher la carte », il donne les lieux montrés ; grisé, avec sa raison, quand la liste est vide', () => {
  const view = fresh();
  const asked = [];
  view.paint(state({ send: { go: () => {}, myMaps: people => asked.push(people.map(person => person.row)) } }));
  const [button] = byFk(view, 'pmap-export');
  assert.ok(button, 'le bouton est dans la barre');
  assert.equal(button.getAttribute('aria-disabled'), 'false');
  assert.equal(button.title, t('an.pm.exportTip'));
  click(view, button);
  assert.deepEqual(asked, [[1, 2, 3, 4, 5]], 'la liste que l\'annuaire montre, recherche et filtres compris');
  view.paint(state({ all: [2, 5], people: rows([2, 5]), send: { go: () => {}, myMaps: people => asked.push(people.map(person => person.row)) } }));
  click(view, byFk(view, 'pmap-export')[0]);
  assert.deepEqual(asked[1], [2, 5]);
  view.paint(state({ all: [], people: [], send: { go: () => {}, myMaps: people => asked.push(people) } }));
  const grey = byFk(view, 'pmap-export')[0];
  assert.equal(grey.getAttribute('aria-disabled'), 'true');
  assert.equal(grey.title, t('an.pm.exportNone'));
  click(view, grey);
  assert.equal(asked.length, 2, 'grisé : un clic ne donne rien');
  view.paint(state({ send: null }));
  assert.doesNotThrow(() => click(view, byFk(view, 'pmap-export')[0]), 'sans fonction d\'export, rien ne casse');
});

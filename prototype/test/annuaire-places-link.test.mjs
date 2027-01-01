// « Ouvrir dans Google Maps » sur la fiche d'un lieu (demande du porteur du 01/01/2027, dernier lot de « Carte, puis export My Maps ») : le lien officiel de Google, choisi
// d'après les coordonnées puis l'adresse, le lieu au-dessus quand il n'a rien, et la ligne de la fiche. Sans navigateur : le clic dans un vrai onglet se mesure dans le
// vrai Grist (labo/run-lieux-carte.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { googleMapsLink, googleMapsOf } from '../js/annuaire/annuaire-places-link.js';
import { placesPlan, placesCtx } from '../js/annuaire/annuaire-places.js';

installFakeDocument();
const { fiche } = await import('../js/annuaire/annuaire-panes.js');

const t = createI18n('fr').t;
const DATA = { Directory_Places: { id: [1, 2, 3, 4, 5], Name: ['Siège', 'Bâtiment A', 'Salle Atlas', 'Remise', 'Hangar & co'], Kind: ['Site', 'Building', 'Room', 'Site', 'Site'],
  Use: ['', '', 'Meeting', '', ''], Capacity: [0, 0, 12, 0, 0], Parent: [0, 1, 2, 0, 0], Address: ['1 rue A, Bordeaux', '', '', '3 rue Fondaudège, Bordeaux', '8 quai d\'Ô & Cie #2'],
  Lat: [0, 44.85, 0, 0, 0], Lng: [0, -0.55, 0, 0, 0] } };
const plan = placesPlan('Directory_Places', DATA);
const place = id => plan.byId.get(id);
const BASE = 'https://www.google.com/maps/search/?api=1&query=';

test('le lien officiel : les coordonnées d\'abord (virgule encodée, longitude négative gardée), sinon l\'adresse encodée, sinon rien', () => {
  assert.equal(googleMapsLink(place(2)), `${BASE}44.85%2C-0.55`);
  assert.equal(googleMapsLink(place(4)), `${BASE}${encodeURIComponent('3 rue Fondaudège, Bordeaux')}`);
  assert.equal(googleMapsLink(place(3)), '', 'ni coordonnées ni adresse');
  assert.equal(googleMapsLink({ ...place(4), lat: 0, lng: 0, address: '' }), '', '(0, 0) est une cellule vide : aucun lien au large de l\'Afrique');
});

test('une adresse ne peut pas sortir de la requête : & # et espaces sont encodés, l\'hôte ne change jamais', () => {
  const url = googleMapsLink(place(5));
  assert.ok(url.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.equal(url.slice(BASE.length), encodeURIComponent('8 quai d\'Ô & Cie #2'));
  assert.ok(!url.slice(BASE.length).match(/[&# ]/), url);
  assert.equal(new URL(url).searchParams.get('query'), '8 quai d\'Ô & Cie #2');
});

test('un lieu sans position se situe par le plus proche lieu au-dessus qui en a une (une salle par son bâtiment) ; le lieu lui-même d\'abord', () => {
  assert.deepEqual(googleMapsOf(plan, 3), { url: `${BASE}44.85%2C-0.55`, place: place(2), own: false });
  assert.equal(googleMapsOf(plan, 2).own, true);
  assert.equal(googleMapsOf(plan, 1).place.id, 1, 'le site a son adresse');
  assert.equal(googleMapsOf(plan, 99), null);
  assert.equal(googleMapsOf(null, 1), null);
  const lonely = placesPlan('Directory_Places', { Directory_Places: { id: [1], Name: ['Seul'], Kind: ['Site'], Parent: [0] } });
  assert.equal(googleMapsOf(lonely, 1), null, 'rien au-dessus non plus');
});

const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const text = node => (typeof node === 'string' ? node : (node.children || []).map(text).join(''));
const sheet = id => {
  const places = { table: 'Directory_Places', plan, occupants: new Map(), occupation: null, now: 0 };
  const ctx = { t, locale: 'fr', levels: [], config: { fields: [], levels: [] }, genres: {}, relations: [], index: new Map(), ...placesCtx({ places }, t, 'fr') };
  const person = { row: id, name: place(id).name, email: '', phone: '', title: '', fields: {}, levels: [] };
  return walk(fiche(person, ctx));
};

test('la fiche d\'un lieu : « Ouvrir dans Google Maps » est un lien dans un nouvel onglet, sans Referer, qui dit d\'où vient la position quand c\'est le lieu du dessus', () => {
  const own = sheet(2).filter(node => node.dataset && node.dataset.fk === 'gmaps');
  assert.equal(own.length, 1);
  assert.equal(own[0].tag, 'a');
  const attr = (node, name) => node.getAttribute(name);
  assert.equal(attr(own[0], 'href'), `${BASE}44.85%2C-0.55`);
  assert.equal(attr(own[0], 'target'), '_blank');
  assert.equal(attr(own[0], 'rel'), 'noopener noreferrer');
  assert.equal(text(own[0]), t('an.pl.map.open'));
  assert.equal(attr(own[0], 'title'), t('an.pl.map.hint'));
  const via = sheet(3).filter(node => node.dataset && node.dataset.fk === 'gmaps')[0];
  assert.equal(via.getAttribute('title'), t('an.pl.map.via', { name: 'Bâtiment A' }));
});

test('sans position ni adresse ici ni au-dessus, la ligne reste et dit quoi remplir (jamais masquée, jamais une impasse)', () => {
  const bare = placesPlan('Directory_Places', { Directory_Places: { id: [1], Name: ['Seul'], Kind: ['Site'], Parent: [0] } });
  const places = { table: 'Directory_Places', plan: bare, occupants: new Map(), occupation: null, now: 0 };
  const ctx = { t, locale: 'fr', levels: [], config: { fields: [], levels: [] }, genres: {}, relations: [], index: new Map(), ...placesCtx({ places }, t, 'fr') };
  const nodes = walk(fiche({ row: 1, name: 'Seul', email: '', phone: '', title: '', fields: {}, levels: [] }, ctx));
  assert.equal(nodes.filter(node => node.dataset && node.dataset.fk === 'gmaps').length, 0);
  const none = nodes.filter(node => node.dataset && node.dataset.fk === 'gmaps-none');
  assert.equal(none.length, 1);
  assert.equal(text(none[0]), t('an.pl.map.none'));
});

test('la fiche d\'une personne n\'a pas cette ligne', () => {
  const ctx = { t, locale: 'fr', levels: [], config: { fields: [], levels: [] }, genres: {}, relations: [], index: new Map() };
  const nodes = walk(fiche({ row: 1, name: 'Camille', email: '', phone: '', title: '', fields: {}, levels: [] }, ctx));
  assert.equal(nodes.filter(node => node.dataset && (node.dataset.fk === 'gmaps' || node.dataset.fk === 'gmaps-none')).length, 0);
});

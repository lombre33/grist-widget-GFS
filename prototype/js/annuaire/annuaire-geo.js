// Le fond de carte du plan des bâtiments (module Annuaire, plan des bâtiments, lot 5 ; demande du porteur du 27/11 : « une option pour que ça puisse être
// connecté sur OpenStreetMap au lieu d'un fond de carte fixe », choix du 01/12 : « une case dans le réglage de l'annuaire »). Ce que GFS sait des points d'une
// carte : du code sans effet de bord, essayé sous Node (test/annuaire-geo.test.mjs). Le cadre qui dessine la carte est à js/annuaire/annuaire-geo-map.js et
// carte/.
//
// La carte montre les lieux d'un cran de « tous les lieux », d'un site ou d'un bâtiment, chacun à sa position (ses colonnes « Lat » et « Lng » : aucun
// géocodage, une adresse seule ne place rien) avec son décompte de personnes ; un clic sur un repère va au lieu, comme la carte du lieu. Ce que la carte ne
// sait pas dire est grisé avec sa raison, jamais masqué.

import { childrenOf, coordsOf, kindAt, pathOf } from './annuaire-plan.js';

// Les genres de lieux dont la carte montre les enfants : un étage ou un local se voit sur son plan, pas sur une carte du monde.
export const GEO_KINDS = Object.freeze(['site', 'building']);
const MAX_POINTS = 500; // ce que le cadre de la carte accepte (carte/carte.js) : un document n'en a pas autant, la limite protège le cadre

// Les lieux qui ont une position, à partir de `id` et sans descendre sous un lieu positionné : le lieu lui-même, sinon ceux de dessous (un site sans
// coordonnées montre ses bâtiments).
function located(plan, id) {
  const place = plan.byId.get(id);
  if (!place) return [];
  return coordsOf(place) ? [place] : childrenOf(plan, id).flatMap(kid => located(plan, kid.id));
}

// Le plus proche lieu, en remontant depuis `id` (lui compris), qui a une position : un bâtiment sans coordonnées se situe par son site.
function nearest(plan, id) {
  for (let at = plan.byId.get(id); at; at = plan.byId.get(at.parent)) if (coordsOf(at)) return at;
  return null;
}

// Les repères de la carte quand le plan montre le lieu `current` (0 : tous les lieux) : [{ id, name, lat, lng, n (les personnes que l'annuaire montre), dim (la
// recherche n'en laisse aucune), here (le bureau à repérer est dedans) }]. Ce sont les lieux positionnés parmi les enfants du lieu où l'on est ; s'il n'y en a
// pas, le lieu lui-même ou son plus proche ancêtre positionné (la carte dit alors où il se trouve).
// `count` : { total } (js/annuaire/annuaire-plan.js : `occupancy`) ; `here` : le lieu à repérer (0 : aucun) ; `filtered` : l'annuaire a réduit les personnes.
export function geoPoints(plan, current, count, { here = 0, filtered = false } = {}) {
  let places = childrenOf(plan, current).flatMap(kid => located(plan, kid.id));
  if (!places.length && current) {
    const found = nearest(plan, current);
    places = found ? [found] : [];
  }
  const chain = new Set(here ? pathOf(plan, here).map(place => place.id) : []);
  return [...new Map(places.map(place => [place.id, place])).values()].slice(0, MAX_POINTS).map(place => {
    const n = count.total.get(place.id) || 0;
    const { lat, lng } = coordsOf(place);
    return { id: place.id, name: place.name, lat, lng, n, dim: Boolean(filtered && !n), here: chain.has(place.id) };
  });
}

// Pourquoi le bouton « Carte » est grisé (la clé du texte), ou '' : la case du réglage n'est pas cochée, le lieu où l'on est se voit sur son plan (un étage, un
// local), ou aucun lieu d'ici n'a de position. `state` : { option (la case), plan, current, points (geoPoints) }.
export function geoWhy({ option, plan, current, points }) {
  if (!option) return 'an.geo.off';
  const place = current ? plan.byId.get(current) : null;
  if (place && !GEO_KINDS.includes(kindAt(place))) return 'an.geo.deep';
  return points.length ? '' : 'an.geo.none';
}

// Une clé qui change quand l'ensemble des repères change (d'autres lieux, une autre position) : la carte se recadre alors ; un décompte qui bouge (la
// recherche) ne recadre rien.
export const geoKey = points => points.map(point => `${point.id}:${point.lat}:${point.lng}`).join('|');

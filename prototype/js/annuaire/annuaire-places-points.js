// Les repères de la carte d'un annuaire des lieux (module Annuaire, demande du porteur du 01/01/2027 : « inventorier des lieux à la fois sur une carte et dans
// un tableur ») : la même liste que le tableau, posée sur OpenStreetMap. Du code sans effet de bord, essayé sous Node (test/annuaire-places-points.test.mjs) ;
// le volet qui les montre est à js/annuaire/annuaire-places-map.js, le cadre de la carte à js/annuaire/annuaire-geo-map.js.
//
// Ce que la carte montre : les lieux que l'annuaire montre (la recherche et les filtres les ont déjà réduits) et qui ont une position (ses colonnes « Lat » et
// « Lng » : aucun géocodage, une adresse seule ne place rien). Les autres ne disparaissent pas : ils se disent, avec de quoi les ouvrir.

import { coordsOf } from './annuaire-plan.js';

export const MAP_MAX = 500; // ce que le cadre de la carte accepte (carte/carte.js)
export const UNPLACED_SHOWN = 6; // les noms des lieux sans position que le volet dit ; les autres se comptent

// `plan` : le plan de la table des lieux (annuaire-places.js : `placesPlan`) ; `people` : les lignes que l'annuaire montre (chacune porte `row`, l'identifiant
//   du lieu) ; `selected` : le lieu dont la fiche est ouverte (0 : aucun). Rend { points (les repères : sans décompte de personnes, `bare`), more (ceux que le
//   cadre ne peut pas prendre), unplaced ([{ id, name }] : les lieux montrés qui n'ont pas de position) }.
export function placesMapPoints(plan, people, selected = 0) {
  const points = [];
  const unplaced = [];
  const seen = new Set();
  for (const person of people) {
    const place = plan && plan.byId.get(person.row);
    if (!place || seen.has(place.id)) continue;
    seen.add(place.id);
    const at = coordsOf(place);
    if (at) points.push({ id: place.id, name: place.name, lat: at.lat, lng: at.lng, n: 0, bare: true, dim: false, here: place.id === selected });
    else unplaced.push({ id: place.id, name: place.name });
  }
  return { points: points.slice(0, MAP_MAX), more: Math.max(0, points.length - MAP_MAX), unplaced };
}

// Ce que le volet dit quand il n'y a rien à dessiner (la clé du texte), ou '' : la table n'a aucun lieu, la recherche n'en garde aucun, ou aucun des lieux
// montrés n'a de position. `shown` : les lieux que l'annuaire montre ; `total` : ceux de la table.
export function placesMapWhy({ points }, shown, total) {
  if (points.length) return '';
  if (shown) return 'an.geo.none';
  return total ? 'an.pl.list.none' : 'an.pl.list.empty';
}

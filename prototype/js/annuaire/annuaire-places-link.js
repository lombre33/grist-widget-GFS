// « Ouvrir dans Google Maps » sur la fiche d'un lieu (module Annuaire, demande du porteur du 01/01/2027 : « inventorier des lieux à la fois sur une carte et
// dans un tableur » ; dernier lot de « Carte, puis export My Maps », accordé le même jour). Le lien officiel de Google (`maps/search/?api=1&query=`, sans clé
// ni facturation) ouvre Google Maps sur le point, et l'appli Google Maps sur un téléphone. Rien n'est chargé : c'est un lien que la personne clique (nouvel
// onglet, sans `Referer`) ; Google ne reçoit la position ou l'adresse du lieu qu'à ce clic. Du code sans effet de bord, essayé sous Node
// (test/annuaire-places-link.test.mjs) ; la ligne est posée par js/annuaire/annuaire-panes.js (`mapRow`), le contexte de la fiche par
// js/annuaire/annuaire-places.js (`placesCtx`).

import { coordsOf } from './annuaire-plan.js';

const SEARCH = 'https://www.google.com/maps/search/?api=1&query=';

// Le lien d'un lieu : ses coordonnées (colonnes « Lat » et « Lng » : un couple (0, 0) est une cellule vide, 11.16) quand elles sont justes, sinon son adresse.
// '' sans l'un ni l'autre. Adresse fixe, seule la requête change : jamais une adresse lue dans le document pour l'hôte.
export function googleMapsLink(place) {
  const at = coordsOf(place);
  if (at) return `${SEARCH}${encodeURIComponent(`${at.lat},${at.lng}`)}`;
  return place.address ? `${SEARCH}${encodeURIComponent(place.address)}` : '';
}

// Où le lieu `id` s'ouvre dans Google Maps : le lieu lui-même, sinon son plus proche ancêtre qui a des coordonnées ou une adresse (un étage se situe par son
// bâtiment, comme « Voir sur une carte en ligne » du plan). Rend { url, place (celui dont la position sert), own (vrai : c'est le lieu lui-même) }, ou null.
export function googleMapsOf(plan, id) {
  const first = plan && plan.byId.get(id);
  for (let at = first; at; at = plan.byId.get(at.parent)) {
    const url = googleMapsLink(at);
    if (url) return { url, place: at, own: at === first };
  }
  return null;
}

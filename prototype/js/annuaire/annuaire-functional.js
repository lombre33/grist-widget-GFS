// L'« adresse fonctionnelle » (module Annuaire, demande du porteur du 22/12 : des adresses sans personne fixe derrière, « Accueil CNRS », « Juriste IOGS », à
// mettre dans les personnes ; réponse du 23/12 : « rien à part un champ suggéré »). Une adresse fonctionnelle est une ligne de plus de la table des personnes
// (son libellé dans la colonne du nom, le prénom vide : l'annuaire l'écrit tel quel) ; ce qui la distingue est une case oui/non que l'annuaire SUGGÈRE dans
// « Champs de la fiche » et crée sur demande, comme n'importe quelle colonne (fenêtre « Créer une colonne », rien n'est écrit avant « Créer la colonne »). Ce
// n'est donc qu'un champ : il se filtre, il s'écrit sur la fiche, une liste de diffusion peut s'en servir pour retenir ou retirer ces lignes. Aucun autre effet
// (ni pictogramme, ni compte à part : choix du porteur). Du code sans effet de bord, essayé sous Node (test/annuaire-functional.test.mjs) ; le bouton est à
// js/annuaire/annuaire-setup-fields.js.

import { normalize } from '../ui/search.js';
import { looksLikePlaces } from './annuaire-places.js';

// Le type de la colonne que la suggestion crée : un oui/non.
export const FUNCTIONAL_TYPE = 'Bool';

// Une colonne qui dit déjà « fonctionnel » ou « functional » (« Adresse_fonctionnelle », « Fonctionnelle », « Functional address »…), quelle que soit la casse.
const WORDS = /fonctionnel|functional/;

// La suggestion se propose-t-elle ? `table` : la table des personnes lue (`{ columns: [{ id }] }`), `config` : le réglage en cours. Non pour un répertoire de
// fiches ou un annuaire des lieux (ce ne sont pas des personnes), et non quand la table a déjà une colonne de ce nom : elle se propose alors comme toute
// colonne libre, ou elle est déjà un champ.
export function offersFunctional(table, config) {
  if (!table || !Array.isArray(table.columns) || !config || config.kind === 'items') return false;
  if (looksLikePlaces(table)) return false;
  return !table.columns.some(col => WORDS.test(normalize(col.id)));
}

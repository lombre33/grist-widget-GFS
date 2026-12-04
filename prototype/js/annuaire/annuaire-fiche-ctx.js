// Ce que la fiche d'un volet de droite reçoit pour se construire (module Annuaire, js/annuaire/annuaire-panes.js : `fiche`) : les données de l'annuaire que la
// fenêtre montre et les gestes qu'elle sait faire. Sorti de js/annuaire/annuaire-window.js (qui reste sous le seuil de l'outil d'audit) ; un annuaire des lieux
// en change ce qui parle de personnes (js/annuaire/annuaire-places.js : `placesCtx`).

import { fieldGenres } from './annuaire-model.js';
import { relationsOf, relationIndex } from './annuaire-relations.js';
import { ficheGroups } from './annuaire-edit-rights.js';
import { guideBlock } from './annuaire-guide-link.js';
import { placesCtx } from './annuaire-places.js';

// `own` : { t, locale, writeBlock (le texte qui empêche d'écrire, ou rien), editBlock(personne), guide (vrai : le guide des démarches est relié),
//   presence(personne) }.
export function ficheCtx(data, current, own) {
  const { t } = own;
  const relations = relationsOf(data.config, t);
  return { t, locale: own.locale, levels: data.config.levels, config: data.config, genres: fieldGenres(data.config, current.table, data.schema), relations,
    index: relationIndex(data.people, relations), plan: data.plan || null, writeBlock: own.writeBlock, editBlock: own.editBlock, masked: data.masked,
    guide: own.guide, guideBlock: guideBlock(data, t), presence: own.presence, insert: true, groups: person => ficheGroups(person, data),
      ...placesCtx(data, t, own.locale) };
}

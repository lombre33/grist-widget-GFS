// L'aperçu du regroupement dans le réglage de l'annuaire (module Annuaire, 22/12, « regrouper les établissements ») : tant que la colonne d'aide
// (`GFS_GroupBy`, js/annuaire/annuaire-groupby-plan.js) n'existe pas, ou ne porte pas les groupes que la personne vient de choisir, un propriétaire voit tout
// de même l'arbre regroupé : les adresses des groupes se lisent de lui (`Members`), GFS en tire les groupes de chaque personne, sans rien écrire. Du code sans
// effet de bord, essayé sous Node.

import { groupsOf } from '../sharing/sharing-model.js';
import { buildView } from './annuaire-model.js';

// La lecture `read` (js/annuaire/annuaire-store.js) avec, pour chaque personne, ses groupes d'après les lignes de la table des groupes (`rows`, que seul un
// propriétaire lit en entier) ; elle reste telle quelle sans regroupement choisi, ou quand les groupes ne se lisent pas.
export function previewRead(read, rows) {
  if (!read.regroup || !Array.isArray(rows)) return read;
  const members = new Map(groupsOf(rows).map(group => [group.name, new Set(group.members.map(address => address.trim().toLowerCase()))]));
  const people = read.people.map(person => {
    const mail = String(person.email || '').trim().toLowerCase();
    return { ...person, groups: mail ? read.regroup.names.filter(name => members.has(name) && members.get(name).has(mail)) : [] };
  });
  const regroup = { ...read.regroup, ok: true, preview: true };
  return { ...read, people, regroup, view: buildView(people, read.config.levels, read.annuaire.name, read.empties, regroup) };
}

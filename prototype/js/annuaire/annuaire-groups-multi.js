// « Cocher plusieurs… » de la fenêtre « Nouveau groupe depuis l'organigramme » (23/12, retour du porteur : « je ne peux pas cocher plusieurs éléments ») : la
// fenêtre du niveau garde un seul niveau à la fois ; ce bouton ouvre le choix à cases de « Gérer les partages » (js/sharing/org-pick-window.js : plusieurs
// services, postes ou personnes, Ctrl et Maj, « Service entier ») et la fenêtre garde ce choix à la place du niveau, jusqu'à « Créer le groupe ». Du code pur :
// ce que la fenêtre montre du choix et le point de départ du choix ; l'écriture est celle d'un groupe de postes (js/annuaire/annuaire-groups-control.js
// `savePoste`).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { summaryOf } from '../sharing/org-pick-model.js';
import { SEP, pathOf } from './annuaire-groups-view.js';

// Ce que la fenêtre garde de la réponse du choix à cases : { postes, people (les lignes des personnes), follow (les services suivis), summary (la phrase du
// pied du choix), suggest (le nom que le groupe propose : le chemin d'un service suivi seul, sinon rien : la personne le tape) }, ou null quand rien n'est
// coché. `orgTree` : l'arbre du choix à cases ; `tree` : la hiérarchie de l'annuaire (les mêmes identifiants de niveau).
export function multiChoice({ answer, orgTree, tree, t }) {
  const [postes, people, follow] = [answer.postes || [], answer.people || [], answer.follow || []];
  if (!postes.length && !people.length && !follow.length) return null;
  const alone = follow.length === 1 && !postes.length && !people.length;
  const path = alone ? pathOf(tree, follow[0]) : null;
  return { postes: [...postes], people: [...people], follow: [...follow], suggest: path ? path.join(SEP) : '',
    summary: summaryOf({ postes: new Set(postes), people: new Set(people), follow: new Set(follow) }, t, orgTree) };
}

// Le point de départ du choix à cases : le choix déjà fait, sinon le niveau choisi à gauche suivi tout entier (« ce niveau et dessous »), sinon rien.
export const startOf = ({ multi, node, scope }) => multi || { postes: [], people: [], follow: node && scope === 'below' ? [node] : [] };

// Ce que la colonne de droite montre quand un choix à cases remplace le niveau : ce qu'il contient, ce que le groupe fait de l'annuaire, et le retour au
// niveau.
export function multiNodes(multi, t) {
  return [h('div', { class: 'an-grp-n' }, h('span', { class: 'an-grp-nt' }, h('b', null, t('an.grp.multi.title')),
    h('small', { dataset: { fk: 'grp-multi-sum' } }, multi.summary))),
  h('button', { type: 'button', class: 'btn sm an-grp-back', dataset: { act: 'grp-multi-clear', fk: 'grp-multi-clear' } }, t('an.grp.multi.clear')),
  h('p', { class: 'an-grp-live' }, icon('refresh'), t(multi.follow.length ? 'an.grp.live' : 'an.grp.multi.live'))];
}

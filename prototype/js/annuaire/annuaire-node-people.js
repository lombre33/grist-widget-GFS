// Les personnes d'une structure, dans sa fiche (module Annuaire, retour du porteur du 22/12 : « le bouton "Voir les personnes" n'a pas de sens, les afficher
// par défaut »). Un clic sur une carte de structure de l'organigramme ouvre sa fiche et la liste de ses personnes, celles de toutes les structures dessous
// comprises (le nombre de la fiche) ; un clic sur une ligne ouvre la fiche de la personne. Les mêmes lignes que la liste du milieu (`personRow`), les mêmes
// phrases quand il n'y a personne ou quand il y en a trop (`listNotes`). Des nœuds construits d'après l'état, sans effet de bord ; la fenêtre
// (js/annuaire/annuaire-window.js) les pose sous la fiche (`nodeFiche`).

import { h } from '../ui/dom.js';
import { LIST_SHOWN } from '../ui/modal.js';
import { peopleIn } from './annuaire-model.js';
import { personRow, pathOf } from './annuaire-panes.js';
import { listNotes } from './annuaire-vitrine.js';

// Ce qui se choisit dans cette liste : les flèches vont d'une ligne à l'autre (js/annuaire/annuaire-keys.js, `listKeys`).
export const NODE_PEOPLE = '.an-node-people';

// La liste d'une structure : une ligne par personne, par nom, LIST_SHOWN au plus (une grosse structure reste fluide : la phrase dit combien il y en a). `ctx` :
// { t, masked (Set : les fiches masquées, grisées) }. Une structure sans personne garde sa phrase (« Personne n'est rangé dans cette structure. »).
export function nodePeople(node, ctx) {
  const { t } = ctx;
  const found = peopleIn(node);
  const rows = found.slice(0, LIST_SHOWN);
  return h('div', { class: 'an-node-people', role: 'group', 'aria-label': t('an.count', { n: node.count }) },
    ...rows.map((person, at) => {
      const row = personRow(person, { selected: false, tabStop: at === 0, masked: Boolean(ctx.masked && ctx.masked.has(person.row)), t });
      row.title = pathOf(person).join(' › '); // la pastille du niveau n'est pas dessinée ici (css/annuaire.css) : son chemin se lit à l'info-bulle
      return row;
    }),
    ...listNotes({ shown: rows.length, found: found.length, people: 0, nobody: node.level >= 0, t }));
}

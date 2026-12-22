// La phrase du volet de gauche quand des niveaux choisissent des groupes mais que le regroupement ne peut pas se dessiner (module Annuaire, 22/12, « regrouper
// les établissements », js/annuaire/annuaire-group-layer.js) : la colonne d'aide manque (un propriétaire la pose en enregistrant le réglage). Grisé, jamais
// masqué : la hiérarchie s'affiche comme avant, la phrase dit pourquoi le regroupement n'y est pas, et « Comment l'activer ? » dit quoi faire (jamais une
// impasse).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

// Le bloc à poser au-dessus de la hiérarchie, ou null quand il n'y a rien à dire. `data` : la lecture de l'annuaire (`regroup`, voir `regroupState`).
export function regroupNote(data, t) {
  const regroup = data && data.regroup;
  if (!regroup || regroup.ok) return null;
  return h('div', { class: 'an-gb-note', role: 'note' }, icon('info'), h('span', null, t('an.gb.unavail', { names: regroup.names.join(', ') })),
    h('button', { type: 'button', class: 'an-link-b', dataset: { act: 'plan-note', why: t('an.gb.howText'), fk: 'gb-how' } }, t('an.gb.how')));
}

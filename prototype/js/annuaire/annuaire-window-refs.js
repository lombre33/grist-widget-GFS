// Les nœuds du cadre de la fenêtre de l'annuaire (js/annuaire/annuaire-window.js) : le titre, le nom de l'annuaire, la recherche, les vues, la hiérarchie, la
// liste, la fiche et le pied, créés vides ; la fenêtre les assemble et les remplit. Ils sont ici pour que la fenêtre reste sous les 600 lignes de code de
// l'outil d'audit.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

export function windowRefs() {
  const crumb = h('div', { class: 'an-crumb' });
  const fbar = h('div', { class: 'an-fbar-row' });
  return {
    title: h('h2', { id: 'an-title' }), name: h('button', { type: 'button', class: 'an-name', 'aria-haspopup': 'dialog',
      dataset: { act: 'switch', fk: 'switch' } }), tag: h('span', { class: 'an-pill an-sub-tag' }),
    search: h('input', { type: 'search', autocomplete: 'off', dataset: { fk: 'search' } }),
    views: h('div', { class: 'an-seg', role: 'group' }), tools: h('span', { class: 'an-top-tools' }), config: h('button', { type: 'button', class: 'an-ib',
      dataset: { act: 'configure', fk: 'configure' } }, icon('sliders')),
    crumb, fbar, head: h('div', { class: 'an-main-head' }, crumb, fbar), list: h('div', { class: 'an-list' }),
    body: h('div', { class: 'mod-body an-body' }), state: h('div', { class: 'an-state' }), tree: h('nav', { class: 'an-card an-tree' }),
      main: h('div', { class: 'an-card an-main' }), side: h('aside', { class: 'an-card an-side' }),
    note: h('p', { class: 'mod-note an-foot', 'aria-live': 'polite' }), close: h('button',
      { type: 'button', class: 'btn', dataset: { act: 'close', fk: 'close' } }),
  };
}

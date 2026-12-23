// Les nœuds du cadre de l'annuaire (js/annuaire/annuaire-window.js) : le bouton qui en sort, le titre (pour un lecteur d'écran), le nom de l'annuaire, la
// recherche, les vues, « Ajouter », la hiérarchie, la liste, la fiche et la ligne du bas, créés vides ; l'annuaire les assemble et les remplit. Ils sont ici
// pour qu'il reste sous les 600 lignes de code de l'outil d'audit.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

export function windowRefs() {
  const crumb = h('div', { class: 'an-crumb' });
  const fbar = h('div', { class: 'an-fbar-row' });
  return {
    back: h('button', { type: 'button', class: 'btn an-back', hidden: true, dataset: { act: 'close', fk: 'close' } }),
    title: h('h2', { id: 'an-title', class: 'sr-only' }), name: h('button', { type: 'button', class: 'an-name', 'aria-haspopup': 'dialog',
      dataset: { act: 'switch', fk: 'switch' } }), tag: h('span', { class: 'an-pill an-sub-tag' }),
    add: h('span', { class: 'an-top-add' }), search: h('input', { type: 'search', autocomplete: 'off', dataset: { fk: 'search' } }),
    views: h('div', { class: 'an-seg', role: 'group' }), tools: h('span', { class: 'an-top-tools' }), config: h('button', { type: 'button', class: 'an-ib',
      dataset: { act: 'configure', fk: 'configure' } }, icon('sliders')),
    crumb, fbar, head: h('div', { class: 'an-main-head' }, crumb, fbar), list: h('div', { class: 'an-list' }),
    body: h('div', { class: 'mod-body an-body' }), state: h('div', { class: 'an-state' }), tree: h('nav', { class: 'an-card an-tree' }),
      main: h('div', { class: 'an-card an-main' }), side: h('aside', { class: 'an-card an-side' }),
    note: h('p', { class: 'an-foot', 'aria-live': 'polite' }),
  };
}

// Le cadre assemblé : une seule rangée en haut, la même pour les quatre vues (23/12, contrats 6.4 point 49), le corps, et la ligne du bas, qui ne se voit que
// quand elle a quelque chose à dire.
export function windowFrame(refs) {
  return h('section', { class: 'mod an', 'aria-labelledby': 'an-title' },
    h('header', { class: 'an-head' }, h('div', { class: 'an-top' }, refs.back, refs.title, refs.name, refs.tag, h('span', { class: 'an-grow' }),
      h('label', { class: 'inp-search an-search' }, icon('search'), refs.search), refs.tools, refs.views, refs.config, refs.add)),
    refs.body, refs.note);
}

// Ce que le cadre dit de l'endroit où l'annuaire est posé (`place` : ce que rend sa pose, js/shell/annuaire-place.js ou js/ui/modal.js `mountWindow`) : dans
// l'explorateur, une région de la page dont on sort par la barre des modules ; par-dessus une autre fenêtre, une boîte de dialogue avec son retour.
export function paintPlace(root, refs, place, t) {
  const section = root.firstElementChild;
  root.dataset.framed = String(Boolean(place.framed));
  section.setAttribute('role', place.framed ? 'region' : 'dialog');
  if (place.framed) section.removeAttribute('aria-modal'); else section.setAttribute('aria-modal', 'true');
  const exit = place.back ? place.back() : { label: t('an.back') };
  refs.back.hidden = !exit;
  if (!exit) return;
  refs.back.title = exit.label;
  refs.back.setAttribute('aria-label', exit.label);
  refs.back.replaceChildren(icon('back'), h('span', { class: 'an-tb-t' }, exit.label));
}

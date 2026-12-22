// La fenêtre « Nouveau groupe depuis un poste » (module Annuaire ; 22/12, « Groupe par poste ») : les postes de la table des postes avec leurs titulaires (une
// liste avec recherche et des cases), le nom, et ce que cela donne (combien de personnes, les postes vacants). Elle ne parle pas à Grist : ce qu'elle montre
// vient de js/annuaire/annuaire-groups-poste-view.js ; la lecture des tables, le plan et l'écriture sont à js/annuaire/annuaire-groups-control.js. Une fenêtre
// du widget sur la base commune (js/ui/modal.js), construite comme celle du niveau (js/annuaire/annuaire-groups-window.js). Grisé, jamais masqué : « Créer le
// groupe » reste là, avec ce qui l'empêche.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { filterPostes, posteDraft } from './annuaire-groups-poste-view.js';
import { formRow } from './annuaire-setup-shared.js';

// Une ligne de la liste : la case, le libellé du poste et ses titulaires (« vacant » quand il n'en a pas).
function posteRow(poste, checked, t) {
  const box = h('input', { type: 'checkbox', dataset: { poste: String(poste.id), fk: `pgrp-poste-${poste.id}` } });
  box.checked = checked;
  return h('label', { class: `an-pgrp-row${checked ? ' is-on' : ''}` }, box, h('span', { class: 'an-pgrp-name' }, poste.label),
    h('span', { class: `an-pill an-pgrp-n${poste.holders ? '' : ' is-vacant'}` },
      poste.holders ? t('an.pgrp.holders', { n: poste.holders }) : t('an.pgrp.vacant')));
}

// Ce que le groupe contiendra : le nombre de personnes, les postes choisis (pastilles), l'avertissement des postes vacants et le mot qui dit que le groupe suit
// les fiches.
function previewNodes(draft, t) {
  if (!draft.chosen.length) return [h('p', { class: 'an-set-hint' }, t('an.pgrp.pick'))];
  return [h('div', { class: 'an-grp-n' }, h('b', { class: 'an-grp-big' }, String(draft.people)),
    h('span', { class: 'an-grp-nt' }, h('b', null, t('an.pgrp.holders', { n: draft.people })),
      h('small', null, t('an.pgrp.chosen', { n: draft.chosen.length })))),
  h('div', { class: 'an-grp-chips' }, ...draft.chosen.map(poste => h('span', { class: 'an-pill' }, poste.label))),
  ...(draft.vacant.length ? [h('p', { class: 'an-lk-state is-warn an-grp-twin' }, icon('info'),
    h('span', null, t('an.pgrp.vacantWarn', { n: draft.vacant.length })))] : []),
  h('p', { class: 'an-grp-live' }, icon('refresh'), t('an.pgrp.live'))];
}

// opts : { container, inertTargets(), t, postes (js/annuaire/annuaire-groups-poste-view.js, `posteChoices`), annuaire (son nom), column (la colonne du poste,
//   pour
//   le pied), taken (les noms de groupes déjà pris, en minuscules) }. Rend { name, ids } quand la personne crée, null quand elle renonce.
export function openPosteWindow({ container, inertTargets, t, postes, annuaire, column, taken }) {
  const state = { ids: new Set(), name: '', edited: false, query: '' };
  const refs = { search: h('input', { type: 'search', class: 'an-set-input', autocomplete: 'off', placeholder: t('an.pgrp.search'),
    'aria-label': t('an.pgrp.list'),
    dataset: { fk: 'pgrp-q' } }),
  list: h('div', { class: 'an-grp-tree an-pgrp-list', role: 'group', 'aria-label': t('an.pgrp.list'), dataset: { fk: 'pgrp-list' } }),
  name: h('input', { type: 'text', class: 'an-set-input', autocomplete: 'off', 'aria-label': t('an.grp.name'), dataset: { fk: 'pgrp-name' } }),
  preview: h('div', { class: 'an-grp-pv', 'aria-live': 'polite' }), why: h('span', { class: 'an-grp-why', role: 'status' }),
  cancel: h('button', { type: 'button', class: 'btn', dataset: { fk: 'pgrp-cancel' } }, t('an.lock.cancel')),
  ok: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'pgrp-ok' } }, t('an.grp.create')) };
  const draftOf = () => posteDraft({ postes, ids: state.ids, name: state.name, edited: state.edited, taken });
  const paintList = () => {
    const shown = filterPostes(postes, state.query);
    refs.list.replaceChildren(...(shown.length ? shown.map(poste => posteRow(poste, state.ids.has(poste.id), t)) :
      [h('p', { class: 'an-set-hint' }, t(postes.length ? 'an.pgrp.noPoste' : 'an.pgrp.empty'))]));
  };
  const paint = () => {
    const draft = draftOf();
    refs.preview.replaceChildren(...previewNodes(draft, t));
    if (!state.edited) refs.name.value = draft.name;
    refs.name.disabled = !draft.chosen.length;
    refs.why.textContent = draft.problem ? t(draft.problem === 'poste' ? 'an.pgrp.p.poste' : `an.grp.p.${draft.problem}`) :
      t('an.pgrp.foot', { name: annuaire, column });
    refs.ok.setAttribute('aria-disabled', draft.problem ? 'true' : 'false');
    refs.ok.title = draft.problem ? refs.why.textContent : '';
    return draft;
  };
  const body = h('div', { class: 'mod-body an-set-body an-grp-body' },
    h('div', { class: 'an-grp-col' }, h('span', { class: 'an-set-label' }, t('an.pgrp.list')),
      h('label', { class: 'inp-search an-grp-search' }, icon('search'), refs.search),
      refs.list),
    h('div', { class: 'an-grp-col' }, formRow(t('an.grp.name'), refs.name), refs.preview));
  const section = h('section', { class: 'mod an-set an-grp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-pgrp-title' },
    h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-pgrp-title' }, t('an.pgrp.title')), h('span', { class: 'an-ed-who' }, annuaire)), body,
    h('footer', { class: 'mod-foot an-grp-foot' }, refs.why, refs.cancel, refs.ok));
  // Le nom tapé ne part jamais sans question (les postes cochés se refont d'un clic : ils ne comptent pas).
  const guard = leaveGuard({ container, inertTargets, t, dirty: () => state.edited && state.name.trim() !== '' });
  const { done, result } = openModal({ container, section, inertTargets, first: refs.search, cancel: null, keepOpen: () => guard.hold(() => done(null)) });
  const create = () => { const draft = paint(); if (!draft.problem) done({ name: draft.clean, ids: draft.chosen.map(poste => poste.id) }); };
  refs.list.addEventListener('change', event => {
    const id = Number(event.target.dataset.poste);
    if (!Number.isInteger(id)) return;
    if (event.target.checked) state.ids.add(id); else state.ids.delete(id);
    event.target.closest('label').classList.toggle('is-on', event.target.checked);
    paint();
  });
  refs.search.addEventListener('input', () => { state.query = refs.search.value; paintList(); });
  refs.name.addEventListener('input', () => { state.name = refs.name.value; state.edited = true; paint(); });
  refs.name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); create(); } });
  refs.cancel.addEventListener('click', () => guard.request(() => done(null)));
  refs.ok.addEventListener('click', create);
  paintList();
  paint();
  return result;
}

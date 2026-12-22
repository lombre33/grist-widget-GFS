// « Ajouter une colonne d'aide ? » (module Annuaire, 22/12, « regrouper les établissements ») : la fenêtre d'accord du regroupement, ouverte à « Enregistrer »
// quand la colonne `GFS_GroupBy` (js/annuaire/annuaire-groupby-plan.js) est à poser ou à mettre à jour. Elle dit ce que GFS ajoute, ce que les lecteurs
// verront, et ce qui ne change pas ; la formule exacte se montre à la demande. Rien ne s'écrit avant le bouton. Même forme que « Avant la première pose »
// (js/annuaire/annuaire-groups-window.js).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { GROUP_COLUMN } from './annuaire-group-layer.js';
import { codeBlock } from './annuaire-lock-window.js';

// Les lignes de la fenêtre : la colonne (posée ou mise à jour), ce que voient ceux qui lisent la table, ce que valent les groupes choisis.
export function groupByItems(plan, t, { table, groups }) {
  const names = plan.all.join(', ');
  const counts = plan.names.map(name => groups.find(group => group.name === name)).filter(Boolean)
    .map(group => `${group.name} : ${t('an.count', { n: group.count })}`).join(' · ');
  return [{ glyph: 'table', title: t(plan.adds ? 'an.gb.pose.add' : 'an.gb.pose.update', { col: GROUP_COLUMN, table }),
    text: t(plan.adds ? 'an.gb.pose.addText' : 'an.gb.pose.updateText', { names, table }) },
  { glyph: 'users', title: t('an.gb.pose.read'), text: t('an.gb.pose.readText') },
  ...(counts ? [{ glyph: 'info', title: t('an.gb.pose.members'), text: counts }] : [])];
}

// Rend vrai quand la personne accepte, faux quand elle renonce. `plan` : voir `planGroupBy` ; `groups` : [{ name, count }] (les groupes du document) ;
// `annuaire` : le nom de l'annuaire ; `table` : la table des personnes.
export function openGroupByWindow({ container, inertTargets, t, plan, annuaire, table, groups }) {
  const list = h('ul', { class: 'an-grp-steps' }, ...groupByItems(plan, t, { table, groups }).map(item =>
    h('li', null, h('span', { class: 'an-grp-si' }, icon(item.glyph)),
    h('span', null, h('b', null, item.title), item.text ? h('small', null, item.text) : null))));
  const code = codeBlock({ groups: [], helpers: [{ id: GROUP_COLUMN, formula: plan.formula }] });
  const toggle = h('button', { type: 'button', class: 'an-disclose-b', 'aria-expanded': 'false', dataset: { fk: 'gb-code' } }, icon('chev-right'),
    t('an.gb.pose.code'));
  toggle.addEventListener('click', () => {
    const open = code.hidden;
    code.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.replaceChildren(icon(open ? 'chev-down' : 'chev-right'), t('an.gb.pose.code'));
    if (open) code.scrollIntoView({ block: 'nearest' });
  });
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'gb-pose-cancel' } }, t('an.lock.cancel'));
  const ok = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'gb-pose-ok' } }, t(plan.adds ? 'an.gb.pose.ok' : 'an.gb.pose.okUpdate'));
  const section = h('section', { class: 'mod an-set an-grp-pose', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-gb-title' },
    h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-gb-title' }, t(plan.adds ? 'an.gb.pose.title' : 'an.gb.pose.titleUpdate')),
      h('span', { class: 'an-ed-who' }, annuaire)),
    h('div', { class: 'mod-body an-set-body an-lk-body' }, h('p', { class: 'an-set-hint' }, t('an.gb.pose.lead', { name: annuaire, table })), list,
      h('div', { class: 'an-disclose' }, toggle), code),
    h('footer', { class: 'mod-foot' }, h('span', { class: 'an-grp-why' }, icon('shield'), t('an.gb.pose.nothing')), cancel, ok));
  const { done, result } = openModal({ container, section, inertTargets, first: cancel, cancel: false });
  cancel.addEventListener('click', () => done(false));
  ok.addEventListener('click', () => done(true));
  return result;
}

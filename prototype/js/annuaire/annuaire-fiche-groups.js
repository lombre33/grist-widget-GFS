// Les groupes d'une personne, sur sa fiche, et qui peut la modifier (module Annuaire ; 03/12, suite des groupes de l'organigramme : « La fiche montre ses
// groupes », maquette du porteur). Un seul vocabulaire, les groupes, entre l'annuaire et le partage : la fiche dit à quels groupes la personne appartient (d'où
// ils viennent : l'organigramme, une table lue, une saisie) et qui peut la modifier. Seuls les propriétaires lisent les adresses d'un groupe : pour les autres,
// la section reste là, grisée, avec sa raison (jamais masquée). Ce qui se lit vient de `ficheGroups` (js/annuaire/annuaire-edit-rights.js) ; le réglage :
// js/annuaire/annuaire-setup-group.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { activeRules, whoList } from './annuaire-edit-rights.js';

const body = (found, t) => {
  if (found.state !== 'list') return h('p', { class: 'an-note an-fg-off', role: 'note' }, icon('lock'), t(`an.fiche.groups.${found.state}`));
  if (!found.items.length) return h('p', { class: 'an-note' }, t('an.fiche.groups.none'));
  return h('ul', { class: 'an-fg' }, ...found.items.map(item => h('li', { class: 'an-fg-i' }, icon('users'), h('span', { class: 'an-fg-n' }, item.name),
    h('span', { class: 'an-fg-k' }, t(`an.fiche.groups.${item.kind}`)))));
};

// Qui peut modifier cette fiche, en une phrase : les administrateurs du document, et les règles allumées du réglage.
const editable = (ctx, t) => (activeRules(ctx.config).length ? t('an.fiche.editableRules', { who: whoList(ctx.config, t, ctx.locale) }) :
  t('an.fiche.editableAdmins'));

// Les sections « Groupes » et « Fiche modifiable par » ; rien quand l'annuaire n'a pas lu les groupes (la liste fusionnée, une copie) : ce n'est pas un geste
// de moins, c'est une information qui n'a pas de sens là. `ctx.groups(personne)` : voir `ficheGroups`.
export function groupsSections(person, ctx) {
  const found = ctx.groups ? ctx.groups(person) : null;
  if (!found) return [];
  const { t } = ctx;
  const section = (title, ...content) => h('section', { class: 'an-fs' }, h('h4', { class: 'an-fs-h' }, title), ...content);
  return [section(t('an.fiche.groups'), body(found, t)), section(t('an.fiche.editable'), h('p', { class: 'an-fg-by' }, editable(ctx, t)))];
}

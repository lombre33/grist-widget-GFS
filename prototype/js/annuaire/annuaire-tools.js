// Les boutons et les repères que « À vérifier », « Écrire au groupe » et « Ma présence » posent dans la fenêtre de l'annuaire (module Annuaire, demande du
// porteur du
// 25/11) : des fonctions qui construisent des nœuds (js/annuaire/annuaire-window.js les place et lit les clics par `data-act`). Grisé, jamais masqué : « À
//   vérifier » reste dans la barre pour tout le monde (réservé aux administrateurs : grisé, avec sa raison) ; « Écrire » ouvre les listes de diffusion
//   (js/annuaire/annuaire-lists-window.js).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { switchButton } from './annuaire-setup-shared.js';
import { copyDate } from './annuaire-sub-menu.js';
import { groupBlock } from './annuaire-groups-view.js';

// La pastille de la barre : le triangle d'alerte et le nombre de points (ambre). `state` : { admin, on (au moins un contrôle allumé), total }. Un lecteur qui
// n'est pas administrateur la voit grisée ; sans contrôle allumé, un clic dit où les allumer.
export function checkButton(state, t) {
  const { admin, on, total, sub, merged } = state;
  const label = merged ? t('an.check.merged') : sub ? t('an.check.sub') : !admin ? t('an.check.admin') : (!on ? t('an.check.off') :
    t(total ? 'an.check.tip' : 'an.check.tipNone', { n: total }));
  const flagged = admin && on && total > 0;
  return h('button', { type: 'button', class: `an-ib an-chk-b${flagged ? ' is-flagged' : ''}`, title: label, 'aria-label': label,
    'aria-disabled': admin && !sub && !merged ? null : 'true',
    dataset: { act: 'check', fk: 'check' } }, icon('warning'), flagged ? h('b', { class: 'an-chk-n', 'aria-hidden': 'true' }, String(total)) : null);
}

const VIEWS = Object.freeze([['list', 'list', 'an.view.list'], ['cards', 'tiles', 'an.view.cards'], ['org', 'org', 'an.view.org'],
  ['plan', 'plan', 'an.view.plan'], ['map', 'map', 'an.view.map']]);

// Les boutons des vues (liste, cartes, organigramme, plan, carte des lieux : js/annuaire/annuaire-places-map.js) ; `current` : la vue montrée ; `why(id)` : la
// clé de la phrase qui dit pourquoi une vue est grisée, ou ''.
export const viewButtons = (current, why, t) => VIEWS.map(([id, glyph, key]) => h('button',
  { type: 'button', class: 'an-seg-b', 'aria-pressed': String(current === id),
  'aria-disabled': why(id) ? 'true' : null, title: why(id) ? t(why(id)) : t(key), 'aria-label': t(key), dataset: { act: 'view', view: id, fk: `v:${id}` } },
  icon(glyph), h('span', { class: 'an-seg-t' }, t(key))));

// Le bouton « Ma fiche » de la barre (14/12) : ouvre la fiche de la personne qui lit, d'où « Modifier ». `state` : { row } ou { why } (voir `mineState`) ;
// grisé, avec sa raison au survol, quand la personne n'est pas reconnue : un clic la redit dans le pied et mène à la recherche.
export function mineButton(state, t) {
  const label = state.why ? t(state.why, { email: state.email || '' }) : t('an.mine.tip');
  return h('button', { type: 'button', class: 'btn an-tbtn an-minebtn', title: label, 'aria-label': label, 'aria-disabled': state.why ? 'true' : null,
    dataset: { act: 'mine', fk: 'mine' } }, icon('user'), h('span', { class: 'an-tb-t' }, t('an.mine')));
}

// « Ajouter », au bout de la rangée du haut (le bouton bleu de l'annuaire, le même dans les quatre vues) : ajouter des personnes à cet annuaire (la fenêtre
// « Modifier », à vide). Grisé, avec sa raison au survol, quand la personne qui lit ne peut pas ajouter (administrateurs seuls, copie, liste fusionnée,
// document en lecture) : un clic la redit dans la ligne du bas.
export function addButton(blocked, t) {
  const label = blocked || t('an.add.tip');
  return h('button', { type: 'button', class: `btn${blocked ? '' : ' primary'} an-addbtn`, title: label, 'aria-label': label,
    'aria-disabled': blocked ? 'true' : null,
    dataset: { act: 'add', fk: 'add' } }, icon('user-plus'), h('span', { class: 'an-tb-t' }, t('an.add')));
}

// Le bouton « Groupe » de la barre de la liste (03/12, « Groupes de l'organigramme ») : créer un groupe du partage depuis le niveau qu'on voit (ses personnes,
// avec ce qui est dessous). Grisé, avec sa raison au survol, quand la personne qui lit ne peut pas (propriétaires seuls, copie, liste fusionnée, annuaire sans
// niveau, document en lecture) : un clic la redit dans le pied.
export function groupButton(data, writeBlock, t) {
  const blocked = groupBlock(data, writeBlock, t);
  const label = blocked || t('an.grp.tip');
  return h('button', { type: 'button', class: 'btn sm an-tbtn an-grpbtn', title: label, 'aria-label': label, 'aria-disabled': blocked ? 'true' : null,
    dataset: { act: 'group', fk: 'group' } }, icon('users'), h('span', { class: 'an-tb-t' }, t('an.grp.button')));
}

// Le bouton « Personnes » de l'organigramme (seulement dans la vue des structures) : dessiner ou non les personnes sous leur structure ; au-delà de `max`
// personnes il est grisé et dit pourquoi. `drawn` : le choix de la personne.
export function peopleToggle({ t, mode, found, max, drawn }) {
  const many = found > max;
  return mode !== 'structures' ? null : h('button', { type: 'button', class: 'btn sm an-tbtn an-ptoggle', 'aria-pressed': String(drawn && !many),
    'aria-disabled': many ? 'true' : null, 'aria-label': t('an.org.people'), title: many ? t('an.org.peopleMany', { n: found }) : t('an.org.peopleTip'),
    dataset: { act: 'org-people', fk: 'org-people' } }, icon('users'), h('span', { class: 'an-tb-t' }, t('an.org.people')));
}

// Le bouton qui ferme la fiche.
export const sideCloser = t => h('button', { type: 'button', class: 'an-ib an-side-x', title: t('an.fiche.close'), 'aria-label': t('an.fiche.close'),
  dataset: { act: 'side-close', fk: 'side-x' } }, icon('x'));

// Le bouton « Écrire » de la barre de la liste et de l'organigramme : ouvre « Listes de diffusion » (les adresses des personnes affichées et les listes de
// l'annuaire). Jamais grisé : même sans adresse, la fenêtre sert à créer une liste ; seul un annuaire des lieux le grise (`why` : une salle n'a pas d'adresse
// e-mail, il n'y a rien à écrire), avec sa raison au survol et dans le pied au clic.
export function mailButton({ count, why = null }, t) {
  const label = why || t('an.mail.tip', { n: count });
  return h('button', { type: 'button', class: 'btn sm an-tbtn an-mailbtn', title: label, 'aria-label': label, 'aria-disabled': why ? 'true' : null,
    dataset: { act: 'mail', fk: 'mail' } },
    icon('mail'),
    h('span', { class: 'an-tb-t' }, t('an.write')));
}

// Le pied de la fenêtre : combien de personnes passent la recherche et les filtres et, quand des valeurs sont choisies, lesquelles, avec le moyen de les
// retirer d'un clic (« 10 sur 16 personnes · Titulaire, Siège · Réinitialiser » : la maquette du porteur). `sub` : la copie d'un sous-annuaire (sa date) ;
// `merged` : la vue « Tous mes annuaires » ({ sources, skipped }) ; `chosen` : les valeurs choisies, déjà dites.
export function footNodes({ t, locale, total, found, chosen, sub, merged }) {
  const count = found === total ? t('an.foot.all', { n: total }) : t('an.foot.some', { n: found, total });
  const date = sub ? copyDate(sub.at, locale) : '';
  const stamp = sub ? `${count} · ${date ? t('an.sub.stamp', { date }) : t('an.sub.stampNoDate')}` : count;
  const text = merged ? [count, t('an.merge.foot', { n: merged.sources.filter(each => each.on).length }),
    merged.skipped.length ? t('an.merge.skipped', { names: merged.skipped.join(', ') }) : ''].filter(Boolean).join(' · ') : stamp;
  return [h('span', { class: 'an-foot-t' }, chosen ? `${text} · ${chosen}` : text),
    chosen ? h('button', { type: 'button', class: 'an-reset', dataset: { act: 'filters-reset', fk: 'filters-reset' } }, t('an.filters.reset')) :
      null].filter(Boolean);
}

// La pastille d'une personne dont la fiche est masquée (vue d'un administrateur, ou de la personne elle-même).
export const maskedPill = t => h('span', { class: 'an-pill an-masked', title: t('an.pres.maskedTip') }, icon('lock'), t('an.pres.masked'));

// La ligne « Apparaître dans l'annuaire » de la fiche : l'interrupteur et une phrase. `state` : { on (la fiche apparaît), can (la personne qui lit peut changer
// le choix), blocked (ce qui empêche d'écrire : le texte, ou rien) }. Grisé quand elle ne peut pas, avec sa raison.
export function presenceRow(person, state, t) {
  const { on, can, blocked } = state;
  const why = blocked || (can ? '' : t('an.pres.noRight'));
  return h('div', { class: 'an-pres' }, switchButton({ on, label: t('an.pres.label'), fk: 'presence', disabled: Boolean(why), title: why,
    data: { act: 'presence', row: String(person.row) } }),
  h('span', { class: 'an-pres-t' }, h('b', null, t('an.pres.label')), h('small', null, why || t(on ? 'an.pres.on' : 'an.pres.off'))));
}

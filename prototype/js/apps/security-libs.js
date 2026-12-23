// La vue « Bibliothèques » de la fenêtre « Sécurité » (maquette validée par le porteur le 23/12) : ce que les réglages font charger d'abord, puis des volets
// (chargées à l'usage, chargées par les apps elles-mêmes, désactivées, pour aucune de vos apps). Une ligne = un bouton qui ouvre le détail
// (js/apps/security-library.js). Les lignes viennent de js/apps/security-shelf.js ; rien ne s'écrit ici.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { GROUPS } from './security-shelf.js';

const LOOK = { ok: ['ok', 'check'], flaw: ['bad', 'warning'], newer: ['info', 'download'], unknown: ['muted', 'info'] };

// Un état en un mot et une icône : la couleur ne le porte jamais seule. Rien n'est chargé : un tiret.
export function stateTag(t, state, latest) {
  if (state === 'idle') return h('span', { class: 'sc-idle' }, '—');
  const [tone, glyph] = LOOK[state];
  const text = state === 'newer' && !latest ? t('secw.state.newer.many') : t(`secw.state.${state}`, { version: latest });
  return h('span', { class: `dp-chip dp-${tone}` }, icon(glyph), text);
}

function row(t, item, onItem) {
  return h('li', null, h('button', { type: 'button', class: 'sc-row', dataset: { fk: `sc-lib-${item.id}`, kind: item.kind, state: item.state },
    on: { click: () => onItem(item) } },
  h('span', { class: 'sc-tile-ic', 'aria-hidden': 'true' }, icon('package')), h('span', { class: 'sc-row-text' },
    h('strong', null, item.title), h('span', { class: 'sc-sub' }, item.detail)), stateTag(t, item.state, item.latest),
  h('span', { class: 'sc-go', 'aria-hidden': 'true' }, icon('chev-right'))));
}

// Ce que dit l'entête d'un volet, à droite de son nom.
function summaryOf(t, key, items, surveyed) {
  const flaws = items.filter(item => item.state === 'flaw').length;
  if (flaws) return t('secw.libs.sum.flaws', { n: flaws });
  if (key === 'onuse') return t(surveyed ? 'secw.libs.sum.clean' : 'secw.libs.sum.unsurveyed');
  return t(key === 'own' ? 'secw.libs.sum.own' : 'secw.libs.sum.idle');
}

// Un volet : un bouton et son contenu, qui s'ouvre sans se redessiner.
function volet({ t, key, items, open, surveyed, note, onVolet, onItem }) {
  const id = `sc-volet-${key}`;
  const head = h('button', { type: 'button', class: 'sc-volet-head', 'aria-expanded': String(open), 'aria-controls': id, dataset: { fk: `sc-volet-${key}` } },
    h('span', { class: 'sc-turn', 'aria-hidden': 'true' }, icon('chev-right')),
    h('span', { class: 'sc-volet-name' }, t(`secw.libs.${key}`), h('span', { class: 'sc-n' }, String(items.length))),
    h('small', null, summaryOf(t, key, items, surveyed)));
  const node = h('div', { class: `sc-volet${open ? ' is-open' : ''}`, dataset: { group: key } }, head,
    h('div', { class: 'sc-volet-body', id }, h('div', null, note ? h('p', { class: 'sc-sub sc-volet-note' }, note) : null,
      h('ul', { class: 'sc-rows' }, ...items.map(item => row(t, item, onItem))))));
  head.addEventListener('click', () => {
    const now = !node.classList.contains('is-open');
    node.classList.toggle('is-open', now);
    head.setAttribute('aria-expanded', String(now));
    onVolet(key, now, node);
  });
  return node;
}

// opts : { t, shelf (les groupes, déjà filtrés), open (Set des volets ouverts), filtering (une recherche ou « En retard »), surveyed, checked (un contrôle
//   des apps a été lu), note (le compte du bas), onItem(ligne), onVolet(groupe, ouvert, nœud) }. Rend la section.
export function buildShelf({ t, shelf, open, filtering, surveyed, checked, note, onItem, onVolet }) {
  const activated = shelf.activated.length ? h('ul', { class: 'sc-rows' }, ...shelf.activated.map(item => row(t, item, onItem)))
    : filtering ? null : h('p', { class: 'sc-none' }, t('secw.load.none'));
  const volets = GROUPS.slice(1).filter(key => shelf[key].length).map(key => volet({ t, key, items: shelf[key], surveyed, onVolet, onItem,
    open: filtering || open.has(key), note: key === 'own' ? t(checked ? 'dep.c.note.top.checked' : 'dep.c.note.top') : null }));
  const nothing = GROUPS.every(key => !shelf[key].length);
  return h('section', { class: 'sc-view sc-libs', 'aria-label': t('secw.tab.libs') },
    activated ? h('h3', { class: 'sc-h' }, t('secw.libs.activated')) : null, activated, ...volets,
    nothing ? h('p', { class: 'sc-none sc-empty', role: 'status' }, t('dep.none')) : null,
    filtering ? null : h('p', { class: 'sc-sub sc-libs-note' }, note));
}

// Ce que les flèches parcourent : les lignes visibles et les entêtes des volets.
export const shelfItems = node => [...node.querySelectorAll('.sc-row, .sc-volet-head')].filter(each => !each.closest('.sc-volet:not(.is-open) .sc-volet-body'));

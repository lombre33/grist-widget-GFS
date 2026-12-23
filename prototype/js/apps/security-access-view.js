// L'onglet « Accès » de la fenêtre « Sécurité » (maquette validée par le porteur le 23/12) : d'abord ce que les apps peuvent sur les tables du document, puis
// une carte par app (et une pour GFS) qui dit ce qu'elle peut faire en plus. Une carte s'ouvre à la fois, sans se redessiner. Les faits viennent de
// js/apps/security-access.js ; rien ne s'écrit ici.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const SITES = Object.freeze({ youtube: 'YouTube', vimeo: 'Vimeo' });

// La phrase d'une capacité.
function lineOf(t, extra) {
  const { key } = extra;
  if (key === 'forms') return t(extra.public ? 'secw.acc.line.forms.public' : 'secw.acc.line.forms');
  if (key === 'files') return t(`secw.acc.line.files.${extra.add ? 'add' : extra.write ? 'write' : 'read'}`);
  if (key === 'tables') {
    if (extra.create) return t('secw.acc.line.tables.create');
    return t(`secw.acc.line.tables.${extra.rename ? (extra.pages ? 'both' : 'rename') : 'pages'}`);
  }
  if (key === 'players') return t('secw.acc.line.players', { sites: extra.sites.map(site => SITES[site] || site).join(', ') });
  if (key === 'network') return t('secw.acc.line.network', { hosts: extra.hosts.join(', ') });
  return t(`secw.acc.line.${key}`);
}

function card({ t, card: each, open, onOpen }) {
  const id = `sc-acc-${each.id}`;
  const name = each.name || t('secw.acc.gfs');
  const head = h('button', { type: 'button', class: 'sc-acc-head', 'aria-expanded': String(open), 'aria-controls': id, dataset: { fk: `sc-acc-${each.id}` } },
    h('span', { class: 'sc-turn', 'aria-hidden': 'true' }, icon('chev-right')), h('strong', null, name),
    h('span', { class: 'sc-pills' }, ...(each.extras.length ? each.extras.map(extra => h('span', { class: 'sc-pill' }, t(`secw.acc.chip.${extra.key}`)))
      : [h('span', { class: 'sc-sub' }, t('secw.acc.nothing'))])));
  const lines = each.extras.map(extra => lineOf(t, extra));
  if (each.scope !== 'all') lines.push(t('secw.acc.limited'));
  if (!lines.length) lines.push(t('secw.acc.nothing.line'));
  const node = h('li', { class: `sc-acc${open ? ' is-open' : ''}`, dataset: { app: each.id } }, head,
    h('div', { class: 'sc-volet-body', id }, h('div', null, h('ul', { class: 'sc-acc-lines' }, ...lines.map(text => h('li', null, text))))));
  head.addEventListener('click', () => onOpen(node.classList.contains('is-open') ? null : each.id));
  return node;
}

// Ouvre la carte `id` (ou aucune) sans redessiner : le mouvement se voit, le clavier reste sur son bouton. La carte ouverte vient à l'écran une fois dépliée.
function openCard(list, id) {
  for (const node of list.children) {
    const open = node.dataset.app === id;
    node.classList.toggle('is-open', open);
    node.querySelector('.sc-acc-head').setAttribute('aria-expanded', String(open));
    if (open) setTimeout(() => node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 260);
  }
}

const bannerText = (t, banner) => (banner.kind === 'some' ? t('secw.acc.some', { apps: banner.names.join(', '), n: banner.names.length })
  : t(`secw.acc.${banner.kind}`));

// opts : { t, access (ce que `appsAccessOf` rend), open (l'id de la carte ouverte, ou null), onOpen(id) }. Rend la section.
export function buildAccess({ t, access, open, onOpen }) {
  const list = h('ul', { class: 'sc-accs' });
  const choose = id => { openCard(list, id); onOpen(id); };
  list.append(...access.cards.map(each => card({ t, card: each, open: open === each.id, onOpen: choose })));
  return h('section', { class: 'sc-view sc-access' },
    h('div', { class: 'sc-banner' }, h('span', { class: 'sc-seal', 'aria-hidden': 'true' }, icon('lock')),
      h('div', null, h('p', null, bannerText(t, access.banner)), h('span', { class: 'sc-sub' }, t('secw.acc.rights')))),
    h('h3', { class: 'sc-h' }, t('secw.acc.more')), list);
}

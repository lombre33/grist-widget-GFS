// La vue « Aperçu » de la fenêtre « Sécurité » (choix du porteur du 23/12, maquette validée) : ce qui mérite l'attention d'abord, puis ce que les réglages de
// la personne font charger. Une carte rouge pour ce que la personne peut régler, avec un seul bouton bleu (le premier) ; une carte orange pour ce que seule
// l'équipe d'une app peut corriger, et qui le dit (contrats 2.6 point 16) ; quand il n'y a rien, une phrase calme ; quand GFS ne peut pas le savoir, elle le
// dit. Rien ne s'écrit ici : chaque geste est rendu à la fenêtre.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { isYours } from './security-points.js';

// Le titre et la phrase d'un point, d'après son genre (js/apps/security-points.js).
export function pointText(t, point) {
  if (point.kind === 'flaw') {
    const { row } = point;
    return { title: t('secw.p.flaw', { level: t(`dep.level.${row.worst.niveau}`), lib: row.paquet }),
      text: t('secw.p.flaw.text', { lib: row.paquet, version: row.version, apps: row.apps.join(', ') }) };
  }
  if (point.kind === 'network') return { title: t('secw.p.network', { app: point.app.name }), text: t('secw.d.who.app', { app: point.app.name }) };
  if (point.kind === 'rules') return { title: t('secw.p.rules', { app: point.app.name, n: point.rules.length }),
    text: t('secw.d.who.app', { app: point.app.name }) };
  if (point.kind === 'alert') return { title: t('secw.p.alert', { app: point.app.name, n: point.n }), text: t('secw.d.who.alert', { app: point.app.name }) };
  return { title: t('secw.p.catalogue', { n: point.n }), text: t('secw.p.catalogue.text') };
}

// Une carte de points : « alert » (à régler, le premier bouton est bleu) ou « watch » (à surveiller, aucun bouton bleu : il n'y a rien à faire ici).
function pointsCard(t, { points, look, onPoint }) {
  const items = points.map((point, at) => {
    const { title, text } = pointText(t, point);
    return h('li', { class: 'sc-point', dataset: { point: point.key, kind: point.kind } },
      h('span', { class: 'sc-point-main' }, h('strong', null, title), h('span', { class: 'sc-sub' }, text)),
      h('button', { type: 'button', class: `btn xs${look === 'alert' && at === 0 ? ' primary' : ''}`, dataset: { fk: `sc-point-${point.key}` },
        'aria-label': t('secw.view.label', { title }), on: { click: () => onPoint(point) } }, t('secw.view')));
  });
  return h('section', { class: `sc-hero is-${look}`, 'aria-labelledby': `sc-hero-${look}` },
    h('div', { class: 'sc-hero-head' }, h('span', { class: 'sc-seal', 'aria-hidden': 'true' }, icon('warning')),
      h('h3', { id: `sc-hero-${look}` }, t(look === 'alert' ? 'secw.points' : 'secw.watch', { n: points.length }))),
    h('ul', { class: 'sc-points' }, ...items));
}

// Le haut de l'aperçu : les points à régler, puis ceux à surveiller, ou « rien à régler », ou « contrôle incomplet ».
function heroes(t, { points, certain, onPoint }) {
  const cards = [['alert', points.filter(isYours)], ['watch', points.filter(point => !isYours(point))]].filter(([, list]) => list.length);
  return cards.length ? cards.map(([look, list]) => pointsCard(t, { points: list, look, onPoint })) : [quietCard(t, certain)];
}

function quietCard(t, certain) {
  const state = certain.known ? 'calm' : 'unknown';
  const extra = certain.known && certain.unchecked ? t('secw.unchecked', { n: certain.unchecked }) : '';
  return h('section', { class: `sc-hero is-${state}`, 'aria-labelledby': 'sc-hero-title' },
    h('div', { class: 'sc-hero-head' }, h('span', { class: 'sc-seal', 'aria-hidden': 'true' }, icon(certain.known ? 'check' : 'info')),
      h('h3', { id: 'sc-hero-title' }, t(`secw.${state}.title`))),
    h('p', { class: 'sc-calm' }, [t(`secw.${state}.text`), extra].filter(Boolean).join(' ')));
}

// Ce que dit la pastille d'une fonction : un mot et une icône, la couleur ne le porte jamais seule.
function stateTag(t, entry) {
  const look = { ok: ['ok', 'check'], flaw: ['bad', 'warning'], newer: ['info', 'download'], unknown: ['muted', 'info'] }[entry.state];
  const newest = entry.state === 'newer' && entry.rows.length === 1 ? entry.rows[0].latest : null;
  const text = entry.state === 'newer' ? t(newest ? 'secw.state.newer' : 'secw.state.newer.many', { version: newest }) : t(`secw.state.${entry.state}`);
  return h('span', { class: `dp-chip dp-${look[0]}` }, icon(look[1]), text);
}

function tile(t, entry, onTile) {
  const [first] = entry.rows;
  const library = entry.rows.length === 1 ? `${first.paquet} ${first.version}` : t('secw.load.libs', { n: entry.rows.length });
  return h('li', null, h('button', { type: 'button', class: 'sc-tile', dataset: { unit: entry.key, fk: `sc-tile-${entry.key}` },
    on: { click: () => onTile(entry) } },
    h('span', { class: 'sc-tile-ic', 'aria-hidden': 'true' }, icon('package')),
    h('span', { class: 'sc-point-main' }, h('strong', null, entry.what), h('span', { class: 'sc-sub' }, `${library} · ${entry.appName}`)),
    stateTag(t, entry)));
}

const link = (label, fk, run) => h('button', { type: 'button', class: 'sc-link', dataset: { fk }, on: { click: run } }, h('span', null, label),
  icon('chev-right'));

// opts : { t, points, certain (js/apps/security-points.js), loaded (les fonctions ajoutées), onUse (combien de bibliothèques à l'usage), onPoint(point),
//   onTile(fonction), onLibs() (vers l'onglet « Bibliothèques »), onChecks() (vers les vérifications règle par règle) }. Rend la section.
export function buildOverview({ t, points, certain, loaded, onUse, onPoint, onTile, onLibs, onChecks }) {
  const tiles = loaded.length ? h('ul', { class: 'sc-tiles' }, ...loaded.map(entry => tile(t, entry, onTile)))
    : h('p', { class: 'sc-none' }, t('secw.load.none'));
  return h('section', { class: 'sc-view sc-overview', 'aria-label': t('secw.tab.overview') },
    ...heroes(t, { points, certain, onPoint }),
    h('h3', { class: 'sc-h' }, t('secw.load.title')), tiles,
    onUse ? link(t('secw.onuse', { n: onUse }), 'sc-onuse', onLibs) : null,
    link(t('secw.checks'), 'dep-view-security', onChecks));
}

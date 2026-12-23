// L'onglet « Audit » (maquette validée par le porteur le 23/12) : à gauche GFS et les apps avec leur note ; à droite l'anneau, le verdict et les six parties ;
// une partie s'ouvre sur ses constats, dits en mots simples, chacun se déplie. Les faits viennent de js/apps/security-audit.js ; rien ne s'écrit ni ne part.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { formatDate } from './dependencies-model.js';
import { AUDIT_PARTS } from './security-audit.js';
import { AUDIT_STRINGS } from '../i18n/i18n-audit.js';

// Le titre et la phrase d'une règle : ceux de GFS, sinon le titre du rapport.
function textOf(t, found) {
  const key = `secw.aud.r.${found.regle}`;
  if (!Object.hasOwn(AUDIT_STRINGS.fr, `${key}.t`)) return { title: found.titre, detail: null };
  return { title: t(`${key}.t`), detail: t(`${key}.d`) };
}

const nameOf = (t, app) => app.name || t('secw.acc.gfs');

function appButton({ t, app, current, onApp }) {
  return h('button', { type: 'button', class: 'sc-aud-app', 'aria-current': current ? 'true' : null, dataset: { fk: `sc-aud-app-${app.id}`, app: app.id },
    on: { click: () => onApp(app.id) } },
  h('span', { class: 'sc-aud-name' }, nameOf(t, app)), h('span', { class: 'sc-aud-score' }, app.entry ? String(app.entry.note) : '—'));
}

function appList({ t, audit, chosen, onApp }) {
  const make = app => appButton({ t, app, current: app.id === chosen.id, onApp });
  const installed = audit.apps.filter(app => app.installed);
  const others = audit.apps.filter(app => !app.installed);
  return h('nav', { class: 'sc-aud-apps', 'aria-label': t('secw.aud.apps') }, ...installed.map(make),
    others.length ? h('span', { class: 'sc-h sc-aud-group' }, t('secw.aud.other')) : null, ...others.map(make));
}

function summary({ t, locale, app, onPart }) {
  const { entry } = app;
  const ring = h('div', { class: 'sc-ring', 'aria-hidden': 'true', vars: { '--v': entry.note } }, h('b', null, String(entry.note)));
  const head = h('div', { class: 'sc-aud-sum' }, ring, h('div', null, h('strong', null, t(`secw.aud.verdict.${entry.verdict}`)),
    h('span', { class: 'sc-sub' }, t('secw.aud.sum', { date: formatDate(entry.mesure, locale) }))));
  const parts = AUDIT_PARTS.filter(part => Number.isFinite(entry.parties[part])).map(part => h('button', { type: 'button', class: 'sc-aud-part',
    dataset: { fk: `sc-aud-part-${part}` }, on: { click: () => onPart(part) } },
  h('span', { class: 'sc-aud-line' }, t(`secw.aud.part.${part}`), h('b', null, String(entry.parties[part]))),
  h('span', { class: 'sc-meter', 'aria-hidden': 'true' }, h('i', { vars: { '--v': entry.parties[part] } }))));
  return [head, h('div', { class: 'sc-aud-parts' }, ...parts)];
}

const tagOf = (t, found) => (found.avis ? t(`secw.aud.tag.${found.avis}`) : t(`secw.aud.sev.${found.severite}`));

function finding({ t, found, open, at, onFinding }) {
  const { title, detail } = textOf(t, found);
  const id = `sc-aud-find-${at}`;
  const head = h('button', { type: 'button', class: 'sc-aud-find', 'aria-expanded': String(open), 'aria-controls': id,
    dataset: { fk: `sc-aud-find-${found.regle}` } },
    h('span', { class: 'sc-turn', 'aria-hidden': 'true' }, icon('chev-right')), h('span', { class: 'sc-aud-title' }, title),
    h('span', { class: `sc-aud-tag${found.avis ? ' is-said' : ''}` }, tagOf(t, found)));
  const lines = [detail ? h('p', null, detail) : null, found.motif ? h('p', null, t('secw.aud.say', { why: t(`secw.aud.why.${found.motif}`) })) : null,
    found.n > 1 ? h('p', { class: 'sc-sub' }, t('secw.aud.times', { n: found.n })) : null];
  const node = h('li', { class: `sc-acc${open ? ' is-open' : ''}`, dataset: { rule: found.regle } }, head,
    h('div', { class: 'sc-volet-body', id }, h('div', null, h('div', { class: 'sc-aud-text' }, ...lines.filter(Boolean)))));
  head.addEventListener('click', () => onFinding(node.classList.contains('is-open') ? null : found.regle, node));
  return node;
}

// Ouvre le constat `rule` (ou aucun) sans redessiner ; celui qui s'ouvre vient à l'écran une fois déplié.
function openFinding(list, rule) {
  for (const node of list.children) {
    const open = node.dataset.rule === rule;
    node.classList.toggle('is-open', open);
    node.querySelector('.sc-aud-find').setAttribute('aria-expanded', String(open));
    if (open) setTimeout(() => node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 260);
  }
}

function partView({ t, app, state, onBack, onFinding }) {
  const { entry } = app;
  const { part } = state;
  const found = entry.constats.filter(each => each.partie === part);
  const list = h('ul', { class: 'sc-accs' });
  const choose = rule => { openFinding(list, rule); onFinding(rule); };
  list.append(...found.map((each, at) => finding({ t, found: each, at, open: state.finding === each.regle, onFinding: choose })));
  return [h('button', { type: 'button', class: 'sc-back sc-aud-back', title: t('secw.aud.back'), dataset: { fk: 'sc-aud-back' }, on: { click: onBack } },
    icon('chev-left'), `${t(`secw.aud.part.${part}`)} · ${entry.parties[part]}`),
  h('p', { class: 'sc-sub' }, t(`secw.aud.about.${part}`)),
  found.length ? list : h('p', { class: 'sc-aud-empty' }, t('secw.aud.empty'))];
}

function pane({ t, locale, app, state, onPart, onBack, onFinding, from }) {
  const inner = !app.entry ? [h('p', { class: 'sc-aud-empty' }, t('secw.aud.missing'))]
    : state.part ? partView({ t, app, state, onBack, onFinding }) : summary({ t, locale, app, onPart });
  return h('div', { class: `sc-aud-pane${from ? ` sc-from-${from}` : ''}` }, ...inner);
}

// opts : { t, locale, audit (ce que `auditOf` rend), state ({ app, part, finding }), onApp(id), onPart(partie), onBack(), onFinding(règle ou null),
// from ('left' | 'right' | null : d'où le volet de droite arrive) }. Rend la section.
export function buildAudit({ t, locale, audit, state, onApp, onPart, onBack, onFinding, from }) {
  if (!audit.read) return h('section', { class: 'sc-view sc-audit' }, h('p', { class: 'sc-aud-empty' }, t('secw.aud.none')));
  const app = audit.apps.find(each => each.id === state.app) || audit.apps[0];
  return h('section', { class: 'sc-view sc-audit' }, h('div', { class: 'sc-aud' }, appList({ t, audit, chosen: app, onApp }),
    pane({ t, locale, app, state, onPart, onBack, onFinding, from })));
}

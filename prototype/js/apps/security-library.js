// Le détail d'une bibliothèque (vues « Bibliothèques » et « Aperçu » de la fenêtre « Sécurité », maquette validée par le porteur le 23/12) : son état en une
// phrase, les gestes (désactiver ou activer la fonction, enregistrer un signalement), la copie servie et, repliés, la licence et la vérification de la copie
// (js/apps/dependencies-detail.js). Une bibliothèque qu'une app charge elle-même n'a que ce qu'elle en déclare et ce que GFS en a retrouvé. Rien ne s'écrit
// ici : chaque geste est rendu à la fenêtre.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { auditFacts, advisoryLine } from './dependencies-detail.js';
import { carriedFacts } from './dependencies-carried-view.js';
import { sourceBody } from './dependencies-source-view.js';
import { sourceOf } from './dependencies-source.js';
import { categoryOf } from './security-points.js';
import { switchesOf, shelfUses } from './security-shelf.js';
import { fold } from './security-point.js';

const unique = list => [...new Set(list)];

const heading = (title, sub) => h('div', { class: 'sc-lib-head' }, h('h3', { id: 'sc-point-title', tabindex: '-1' }, title),
  h('span', { class: 'sc-sub' }, sub));

const line = (glyph, text) => h('p', { class: 'sc-status' }, icon(glyph), h('span', null, text));

// L'état en une phrase : la faille et ses avis d'abord, sinon ce que les réglages font de la bibliothèque et de sa version.
function status(t, row, group, surveyed) {
  if (row.flagged) return h('div', { class: 'sc-flaw' }, h('p', { class: 'sc-flag' }, icon('warning'),
    t('secw.lib.flaw', { level: t(`dep.level.${row.worst.niveau}`) })),
  h('ul', { class: 'dp-lines' }, ...row.advisories.map(advisory => advisoryLine(t, row, advisory))));
  if (group === 'off' || group === 'none') return line('info', t(`secw.lib.${group}`));
  const key = !surveyed || row.releveAncien || row.ecart === 'inconnu' ? 'unsurveyed' : row.updatable ? 'newer' : 'ok';
  const sentence = t(`secw.lib.${key}`, { version: row.latest });
  return line(key === 'unsurveyed' ? 'info' : 'check', group === 'onuse' ? `${sentence} ${t('secw.lib.onuse')}` : sentence);
}

// Les interrupteurs des fonctions ajoutées (un par extension) et le signalement d'une faille. Le premier « Désactiver » d'une faille est le seul bleu.
function actions({ t, row, blocked, onSwitch, onBlocked, onSave }) {
  const switches = switchesOf(row);
  const many = switches.length > 1;
  const first = row.flagged ? switches.find(each => each.on) : null;
  const buttons = switches.map(each => h('button', { type: 'button', class: `btn sm${each === first ? ' primary' : ''}`,
    dataset: { fk: `sc-switch-${each.app}-${each.id}` },
    'aria-disabled': blocked === null ? null : 'true', title: blocked,
    on: { click: () => (blocked === null ? onSwitch(each, !each.on) : onBlocked(blocked)) } },
  t(each.on ? 'secw.lib.disable' : 'secw.lib.enable', { what: each.what }), many ? ` (${each.appName})` : null));
  if (row.flagged) buttons.push(h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'sc-save' }, on: { click: onSave } }, icon('download'),
    t('secw.d.save')));
  return buttons.length ? h('div', { class: 'sc-actions' }, ...buttons) : null;
}

// La copie servie : le segment « En ligne | Figée », ce qu'il vaut, pourquoi il est grisé.
function source({ t, row, blocked, pick }) {
  const found = sourceOf(row);
  const [segment, ...notes] = sourceBody({ t, row, blocked, pick });
  return h('div', { class: 'sc-src' }, h('div', { class: 'sc-src-line' }, h('span', { class: 'sc-h' }, t('secw.lib.src')), segment), ...notes.filter(Boolean),
    row.flagged && found.open.length ? h('p', { class: 'dp-sub' }, t('secw.lib.src.noflawfix')) : null,
    found.open.length > 1 ? h('p', { class: 'dp-sub' }, t('secw.lib.for', { list: found.open.map(unit => `${unit.what} (${unit.appName})`).join(', ') })) :
      null);
}

// opts : { t, locale, row, surveyed (la date du relevé, lisible, ou ''), state (ce qu'une vérification a rendu), tech (le repli est ouvert), onTech(ouvert),
//   blocked (la raison pour laquelle rien ne s'écrit, ou null), verify(), pick(mode), onSwitch(interrupteur, ajouter), onBlocked(raison), onSave() }.
// Rend { node, setIntegrity(state) }.
export function buildLibrary(opts) {
  const { t, locale, row, surveyed, blocked } = opts;
  const group = categoryOf(row);
  const uses = shelfUses(row, group);
  const what = unique(uses.map(use => use.what)).join(', ');
  const apps = unique(uses.map(use => use.appName)).join(', ');
  const { facts, setIntegrity } = auditFacts({ t, locale, row, surveyed, state: opts.state, verify: opts.verify });
  const node = h('section', { class: 'sc-view sc-lib-view', 'aria-labelledby': 'sc-point-title', dataset: { key: row.key } },
    heading(what || row.paquet, [`${row.paquet} ${row.version}`, apps].filter(Boolean).join(' · ')),
    status(t, row, group, surveyed),
    actions({ t, row, blocked, onSwitch: opts.onSwitch, onBlocked: opts.onBlocked, onSave: opts.onSave }),
    source({ t, row, blocked, pick: opts.pick }),
    fold({ label: t('secw.lib.audit'), fk: 'sc-audit', open: opts.tech, onToggle: opts.onTech, body: h('dl', { class: 'dp-facts' }, ...facts) }));
  return { node, setIntegrity };
}

// Une bibliothèque que l'app charge elle-même : GFS ne la sert pas, il dit ce que le contrôle a retrouvé. opts : { t, locale, item (js/apps/security-shelf.js),
// check (ce que `carriedCheck` rend, ou null), checked (un contrôle a été lu) }.
export function buildOwn({ t, locale, item, check, checked }) {
  const { entry } = item;
  const advisories = check && check.library && !check.library.erreur ? check.library.avis : [];
  const state = item.state === 'flaw' ? h('div', { class: 'sc-flaw' }, h('p', { class: 'sc-flag' }, icon('warning'), t('secw.own.flaw')),
    h('ul', { class: 'dp-lines' }, ...advisories.map(advisory => h('li', null, `${t(`dep.level.${advisory.niveau}`)} · ${advisory.id}`))))
    : line(item.state === 'ok' ? 'check' : 'info', t(`secw.own.${item.state}`, { version: item.latest }));
  return h('section', { class: 'sc-view sc-lib-view', 'aria-labelledby': 'sc-point-title', dataset: { key: entry.key } },
    heading(entry.name, [entry.version, entry.host, entry.appName].filter(Boolean).join(' · ')), state,
    h('dl', { class: 'dp-facts' }, ...carriedFacts({ t, entry, check, checked, locale })));
}

// La vérification d'une copie : « en cours », puis ce que l'audit rend (ou l'erreur), montrés tout de suite si le détail est ouvert.
export async function runCheck({ checks, row, verify, show }) {
  const set = next => { checks.set(row.key, next); show(row.key, next); };
  set('running');
  try { set(await verify(row)); } catch (error) {
    set([{ state: 'erreur', reason: String((error && error.message) || error).slice(0, 120), address: '' }]);
  }
}

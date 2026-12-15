// Le groupe « Organigramme » de l'onglet « Apparence » du réglage de l'annuaire (module Annuaire, demande du porteur du 08/12 ; maquette validée, lot 1) : le
// style des cartes (quatre vignettes), le sens de lecture (deux vignettes, décidé le 09/12), les couleurs (quatre vignettes, une teinte à choisir pour « Une
// seule teinte »), les traits (trois vignettes, une épaisseur) et des cases. Grisé, jamais masqué : une case qui ne sert qu'à un style ou à une couleur reste
// là, grisée, avec sa raison. Le choix se garde dans le brouillon du réglage (`look.org`, js/annuaire/annuaire-org-look.js) et ne s'écrit qu'au clic sur
// « Enregistrer ». `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { TINTS } from './annuaire-look.js';
import { ORG_STYLES, ORG_COLORS, ORG_LINES, ORG_FLOWS, ORG_WEIGHTS, ORG_FLAGS, orgRules } from './annuaire-org-look.js';
import { styleMini, colorMini, linesMini, flowMini } from './annuaire-setup-org-minis.js';
import { switchRow, block } from './annuaire-setup-shared.js';

// Les choix à une valeur, par clé de `look.org`.
const CHOICES = Object.freeze({ style: ORG_STYLES, flow: ORG_FLOWS, color: ORG_COLORS, lines: ORG_LINES, weight: ORG_WEIGHTS, tint: TINTS });

// Un titre de groupe de l'onglet (« Vue Cartes », « Organigramme »).
export const groupTitle = text => h('p', { class: 'an-set-group' }, h('span', null, text), h('span', { class: 'an-set-rule', 'aria-hidden': 'true' }));

// Une vignette : un bouton sur toute sa surface, le dessin, le nom, la phrase, la coche de celle qui est choisie.
function vignette({ t, look }, kind, value, picture) {
  return h('button', { type: 'button', class: 'an-look', 'aria-pressed': String(look[kind] === value),
    dataset: { act: 'org-set', kind, value, fk: `ox:${kind}:${value}` } },
  h('span', { class: 'an-look-chk', 'aria-hidden': 'true' }, icon('check')), h('span', { class: 'an-look-pv', 'aria-hidden': 'true' }, picture),
  h('span', { class: 'an-look-n' }, t(`an.org.set.${kind}.${value}`)), h('span', { class: 'an-look-d' }, t(`an.org.set.${kind}.${value}Sub`)));
}

const grid = (host, kind, size, pictures) => h('div', { class: `an-look-grid is-${size}`, role: 'group', 'aria-label': host.t(`an.org.set.${kind}`) },
  ...CHOICES[kind].map(value => vignette(host, kind, value, pictures(value))));

// Une case : grisée avec sa raison quand sa règle (js/annuaire/annuaire-org-look.js, `orgRules`) en donne une.
const flagRow = ({ t, look, rules }, key) => switchRow({ on: look[key], label: t(`an.org.set.${key}`),
  sub: rules[key] ? t(rules[key]) : t(`an.org.set.${key}Sub`),
  fk: `ox:flag:${key}`, data: { act: 'org-flag', key }, disabled: Boolean(rules[key]), title: rules[key] ? t(rules[key]) : '' });

// Les sept teintes, en ronds : celle de toute l'organisation, grisée tant que « Une seule teinte » n'est pas choisi.
function tintRow({ t, look, rules }) {
  const why = rules.tint ? t(rules.tint) : '';
  return h('div', { class: `an-ob-row an-ot-row${why ? ' is-off' : ''}` }, h('span', { class: 'an-ob-t' }, h('b', null, t('an.org.set.tint')),
    h('small', null, why || t('an.org.set.tintSub'))),
    h('span', { class: 'an-ot-dots', role: 'group', 'aria-label': t('an.org.set.tint') }, ...TINTS.map(tint => h('button', { type: 'button', class: 'an-ot',
      'aria-pressed': String(look.tint === tint), 'aria-disabled': why ? 'true' : null, 'aria-label': t(`lk.c.${tint}`), title: why || t(`lk.c.${tint}`),
      dataset: { act: 'org-set', kind: 'tint', value: tint, tint, fk: `ox:tint:${tint}` } }))));
}

// L'épaisseur du trait : trois boutons, un seul à la fois.
const weightRow = ({ t, look }) => h('div', { class: 'an-ob-row an-ot-row' }, h('span', { class: 'an-ob-t' }, h('b', null, t('an.org.set.weight')),
  h('small', null, t('an.org.set.weightSub'))),
  h('div', { class: 'an-seg', role: 'group', 'aria-label': t('an.org.set.weight') },
    ...ORG_WEIGHTS.map(value => h('button', { type: 'button', class: 'an-seg-b',
    'aria-pressed': String(look.weight === value), dataset: { act: 'org-set', kind: 'weight', value, fk: `ox:weight:${value}` } },
      t(`an.org.set.weight.${value}`)))));

// Les blocs du groupe « Organigramme », dans l'ordre de la maquette.
export function orgBlocks(host) {
  const { t } = host;
  const look = host.draft.config.look.org;
  const ctx = { t, look, rules: orgRules(look) };
  return [groupTitle(t('an.org.set.group')), h('p', { class: 'an-set-help' }, t('an.org.set.help')),
    block(t('an.org.set.style'), t('an.org.set.styleSub'), grid(ctx, 'style', 'four',
      style => styleMini(style, look.color === 'single' ? look.tint : '', look.flow))),
    block(t('an.org.set.flow'), t('an.org.set.flowSub'), grid(ctx, 'flow', 'two', flowMini)),
    block(t('an.org.set.color'), t('an.org.set.colorSub'), grid(ctx, 'color', 'four', color => colorMini(color, look.tint, look.style, look.flow)),
      tintRow(ctx),
      flagRow(ctx, 'lineColor'), flagRow(ctx, 'nameInk')),
    block(t('an.org.set.lines'), t('an.org.set.linesSub'), grid(ctx, 'lines', 'three', kind => linesMini(kind, look.flow)), weightRow(ctx)),
    block(t('an.org.set.card'), t('an.org.set.cardSub'), ...['center', 'count', 'avatar', 'sub', 'names', 'dots'].map(key => flagRow(ctx, key)))];
}

// ---------- les gestes ----------

const ACTS = Object.freeze({
  'org-set': (host, data) => {
    const look = host.draft.config.look.org;
    if (!CHOICES[data.kind] || !CHOICES[data.kind].includes(data.value)) return;
    if (data.kind === 'tint' && orgRules(look).tint) return; // grisé : la phrase de la ligne dit pourquoi
    look[data.kind] = data.value;
    host.repaint();
    host.focus(`ox:${data.kind}:${data.value}`);
  },
  'org-flag': (host, data) => {
    const look = host.draft.config.look.org;
    if (!ORG_FLAGS.includes(data.key) || orgRules(look)[data.key]) return;
    look[data.key] = !look[data.key];
    host.repaint();
    host.focus(`ox:flag:${data.key}`);
  },
});

// Rend true quand le geste est de ce groupe.
export function orgAct(host, act, data) {
  const run = ACTS[act];
  if (run) run(host, data);
  return Boolean(run);
}

// Le groupe « Organigramme » de l'onglet « Apparence » du réglage de l'annuaire (module Annuaire, demandes du porteur du 08/12 et du 22/12 : cinq cartes
// harmonisées) : le style des cartes (cinq vignettes), les options de la Vitrine, la forme (taille, coins, relief), ce que la carte montre, le sens de lecture
// (deux vignettes, décidé le 09/12), les couleurs (quatre vignettes, une teinte à choisir pour « Une seule teinte »), les traits (trois vignettes, une
// épaisseur). Grisé, jamais masqué : ce qui ne sert qu'à un style ou à une couleur reste là, grisé, avec sa raison. Le choix se garde dans le brouillon du
// réglage (`look.org`, js/annuaire/annuaire-org-look.js) et ne s'écrit qu'au clic sur « Enregistrer ». `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { TINTS } from './annuaire-look.js';
import { ORG_STYLES, ORG_COLORS, ORG_LINES, ORG_FLOWS, ORG_WEIGHTS, ORG_SIZES, ORG_CORNERS, ORG_RELIEFS, ORG_VISUALS, ORG_NUMBERS, ORG_FLAGS, ORG_AUTO,
  orgRules, shown } from './annuaire-org-look.js';
import { fieldLabel } from './annuaire-config.js';
import { colorMini, linesMini, flowMini } from './annuaire-setup-org-minis.js';
import { stylePreview } from './annuaire-setup-org-previews.js';
import { switchRow, block, chooser } from './annuaire-setup-shared.js';

// Les choix à une valeur, par clé de `look.org`.
const CHOICES = Object.freeze({ style: ORG_STYLES, flow: ORG_FLOWS, color: ORG_COLORS, lines: ORG_LINES, weight: ORG_WEIGHTS, tint: TINTS, size: ORG_SIZES,
  corners: ORG_CORNERS, relief: ORG_RELIEFS, visual: ORG_VISUALS, number: ORG_NUMBERS });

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

// Une case : grisée avec sa raison quand sa règle (js/annuaire/annuaire-org-look.js, `orgRules`) en donne une. Les cases « comme le style » montrent ce que les
// cartes montrent vraiment.
const flagRow = ({ t, look, rules, show }, key) => switchRow({ on: ORG_AUTO.includes(key) || key === 'type' ? show[key] : look[key],
  label: t(`an.org.set.${key}`), sub: rules[key] ? t(rules[key]) : t(`an.org.set.${key}Sub`), fk: `ox:flag:${key}`, data: { act: 'org-flag', key },
  disabled: Boolean(rules[key]), title: rules[key] ? t(rules[key]) : '' });

// Les sept teintes, en ronds : celle de toute l'organisation, grisée tant que « Une seule teinte » n'est pas choisi.
function tintRow({ t, look, rules }) {
  const why = rules.tint ? t(rules.tint) : '';
  return h('div', { class: `an-ob-row an-ot-row${why ? ' is-off' : ''}` }, h('span', { class: 'an-ob-t' }, h('b', null, t('an.org.set.tint')),
    h('small', null, why || t('an.org.set.tintSub'))),
    h('span', { class: 'an-ot-dots', role: 'group', 'aria-label': t('an.org.set.tint') }, ...TINTS.map(tint => h('button', { type: 'button', class: 'an-ot',
      'aria-pressed': String(look.tint === tint), 'aria-disabled': why ? 'true' : null, 'aria-label': t(`lk.c.${tint}`), title: why || t(`lk.c.${tint}`),
      dataset: { act: 'org-set', kind: 'tint', value: tint, tint, fk: `ox:tint:${tint}` } }))));
}

// Des boutons côte à côte, un seul à la fois. `value` : celui qui est enfoncé ; un choix que la règle refuse reste là, grisé, et la ligne dit pourquoi.
function segRow({ t, rules }, kind, value) {
  const greyed = rules[kind] || {};
  const why = CHOICES[kind].map(each => greyed[each]).find(Boolean);
  return h('div', { class: 'an-ob-row an-ot-row' }, h('span', { class: 'an-ob-t' }, h('b', null, t(`an.org.set.${kind}`)),
    h('small', null, t(why || `an.org.set.${kind}Sub`))),
    h('div', { class: 'an-seg is-wrap', role: 'group', 'aria-label': t(`an.org.set.${kind}`) },
      ...CHOICES[kind].map(each => h('button', { type: 'button', class: 'an-seg-b', 'aria-pressed': String(value === each),
        'aria-disabled': greyed[each] ? 'true' : null, title: greyed[each] ? t(greyed[each]) : null,
        dataset: { act: 'org-set', kind, value: each, fk: `ox:${kind}:${each}` } }, t(`an.org.set.${kind}.${each}`)))));
}

// Le champ au choix : une liste avec recherche des champs de la fiche ; sans champ, le bouton qui mène à « Champs de la fiche » (jamais d'impasse).
function fieldRow({ t, look, rules }, config) {
  const fields = config.fields.filter(field => field.col);
  const field = fields.find(each => each.col === look.field);
  const reason = rules.field ? t(rules.field) : (fields.length ? '' : t('an.org.set.fieldNeed'));
  const action = !rules.field && !fields.length ? h('button', { type: 'button', class: 'btn sm', dataset: { act: 'tab', tab: 'fields', fk: 'ox:field:need' } },
    t('an.org.set.fieldNeedBtn')) : null;
  return h('div', { class: `an-ob-row an-ot-row${reason ? ' is-off' : ''}` }, h('span', { class: 'an-ob-t' }, h('b', null, t('an.org.set.field')),
    h('small', null, reason || t('an.org.set.fieldSub'))),
    chooser(t, 'ox:field', field ? fieldLabel(field) : t('an.org.set.fieldNone'), { act: 'org-field' }, { disabled: Boolean(reason), title: reason }), action);
}

const flowBlocks = (ctx, look) => [
  block(ctx.t('an.org.set.flow'), ctx.t('an.org.set.flowSub'), grid(ctx, 'flow', 'two', flowMini)),
  block(ctx.t('an.org.set.color'), ctx.t('an.org.set.colorSub'), grid(ctx, 'color', 'four', color => colorMini(color, look.tint, look.style, look.flow)),
    tintRow(ctx), flagRow(ctx, 'lineColor'), flagRow(ctx, 'nameInk')),
  block(ctx.t('an.org.set.lines'), ctx.t('an.org.set.linesSub'), grid(ctx, 'lines', 'three', kind => linesMini(kind, look.flow)),
    segRow(ctx, 'weight', look.weight), flagRow(ctx, 'dots')),
];

// Les blocs du groupe « Organigramme », dans l'ordre de la maquette.
export function orgBlocks(host) {
  const { t } = host;
  const { config } = host.draft;
  const look = config.look.org;
  const show = shown(look);
  const ctx = { t, look, show, rules: orgRules(look) };
  return [groupTitle(t('an.org.set.group')), h('p', { class: 'an-set-help' }, t('an.org.set.help')),
    block(t('an.org.set.style'), t('an.org.set.styleSub'), grid(ctx, 'style', 'three', style => stylePreview(style, config, t))),
    block(t('an.org.set.vitrine'), t('an.org.set.vitrineSub'), flagRow(ctx, 'banner'), flagRow(ctx, 'inside'), flagRow(ctx, 'center')),
    block(t('an.org.set.form'), t('an.org.set.formSub'), segRow(ctx, 'size', look.size), segRow(ctx, 'corners', look.corners),
      segRow(ctx, 'relief', look.relief)),
    block(t('an.org.set.card'), t('an.org.set.cardSub'), segRow(ctx, 'visual', show.visual), segRow(ctx, 'number', show.number),
      flagRow(ctx, 'type'), flagRow(ctx, 'resp'), flagRow(ctx, 'contact'), fieldRow(ctx, config), flagRow(ctx, 'names')),
    ...flowBlocks(ctx, look)];
}

// ---------- les gestes ----------

const draftLook = host => host.draft.config.look.org;

// Une valeur choisie : rien quand le réglage ou ce choix est grisé (la phrase de la ligne dit pourquoi) ou inconnu.
function setValue(host, { kind, value }) {
  const look = draftLook(host);
  if (!CHOICES[kind] || !CHOICES[kind].includes(value)) return;
  const rule = orgRules(look)[kind];
  if (kind === 'tint' ? rule : rule && rule[value]) return;
  look[kind] = value;
  host.repaint();
  host.focus(`ox:${kind}:${value}`);
}

function setFlag(host, { key }) {
  const look = draftLook(host);
  if (![...ORG_FLAGS, ...ORG_AUTO].includes(key) || orgRules(look)[key]) return;
  look[key] = ORG_AUTO.includes(key) || key === 'type' ? !shown(look)[key] : !look[key];
  host.repaint();
  host.focus(`ox:flag:${key}`);
}

async function pickField(host) {
  const { t, draft } = host;
  const look = draftLook(host);
  if (orgRules(look).field) return;
  const fields = draft.config.fields.filter(field => field.col);
  if (!fields.length) return;
  const items = [{ value: '', label: t('an.org.set.fieldEmpty'), glyph: 'x', fk: 'pick-none' },
    ...fields.map(field => ({ value: field.col, label: fieldLabel(field), glyph: 'list' }))];
  const chosen = await host.list({ title: t('an.org.set.field'), text: t('an.org.set.fieldPickText'), items, current: look.field });
  if (chosen === null) return;
  look.field = chosen;
  host.repaint();
  host.focus('ox:field');
}

const ACTS = Object.freeze({ 'org-set': setValue, 'org-flag': setFlag, 'org-field': pickField });

// Rend true quand le geste est de ce groupe.
export function orgAct(host, act, data) {
  const run = ACTS[act];
  if (run) run(host, data);
  return Boolean(run);
}

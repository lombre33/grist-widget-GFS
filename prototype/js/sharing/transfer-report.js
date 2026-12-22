// « Accès d'une personne », lot 3 : ce que l'aperçu et le compte rendu disent d'une reprise (js/sharing/transfer-plan.js dit ce qui s'écrit,
// js/sharing/transfer-window.js pose les fenêtres). Des phrases, jamais des chiffres sans mot : ce qui part, ce qui se fond, ce qui reste, ce qui ne change pas
// ici.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const SHOWN = 6;
const sec = text => h('div', { class: 'sec' }, text);
const line = (fk, text) => h('p', { class: 'tr-line', dataset: fk ? { fk } : {} }, text);

// « a, b, c … et 3 autres » : chaque ligne par son nom et son droit, les premières seulement (la liste complète ne tient pas dans 700 × 400).
function describe(ctx, lines) {
  const { t, label } = ctx;
  const names = lines.slice(0, SHOWN).map(item => `${label(item)} (${t(`share.right.${item.right}`)})`).join(', ');
  return lines.length > SHOWN ? `${names}${t('transfer.more', { n: lines.length - SHOWN })}` : names;
}

// Les partages directs de la personne (cibles et droits).
export function linesBlock(ctx, plan) {
  const { t, from, to } = ctx;
  const s = plan.sections.lines;
  const rows = [['moved', 'transfer.lines.moved'], ['removed', 'transfer.lines.removed'], ['merged', 'transfer.lines.merged'],
    ['conflicts', 'transfer.lines.conflict']]
    .filter(([key]) => s[key].length).map(([key, text]) => line(`transfer-lines-${key}`, t(text, { to, from, what: describe(ctx, s[key]) })));
  const n = s.moved.length + s.merged.length + s.removed.length + s.conflicts.length;
  return [sec(t('transfer.sec.lines', { n })), ...(rows.length ? rows : [line('transfer-lines-none', t('transfer.lines.none'))])];
}

// Les groupes saisis dans GFS où la personne figure : remplacée, déjà là, ou retirée.
export function groupsBlock(ctx, plan) {
  const { t, from, to } = ctx;
  const moved = plan.sections.groups.moved;
  const text = item => t(plan.mode === 'remove' ? 'transfer.groups.removed' : (item.already ? 'transfer.groups.already' : 'transfer.groups.moved'),
    { name: item.name, from, to });
  return [sec(t('transfer.sec.groups', { n: moved.length })), ...(moved.length ? [h('ul', { class: 'so-list tr-list', dataset: { fk: 'transfer-groups' } },
    ...moved.map(item => h('li', null, text(item))))] : [line('transfer-groups-none', t('transfer.groups.none'))])];
}

// Les fichiers qu'elle a créés : ce qui passe, les partages de dossiers qui suivent, ce qui se fond. `full` : le plan avec les fichiers (pour dire ce que la
// case ferait), `plan` : le plan d'à présent.
export function filesBlock(ctx, plan, full, options) {
  const { t, from, to } = ctx;
  const all = full.sections ? full.sections.files : { count: 0, folders: 0, filing: 0 };
  const files = plan.sections ? plan.sections.files : all;
  const check = h('input', { type: 'checkbox', checked: Boolean(options.files) && all.count + all.folders + all.filing > 0,
    disabled: all.count + all.folders + all.filing === 0,
    dataset: { fk: 'transfer-files' } });
  const label = h('label', { class: 'chk tr-files' }, check, h('span', null, h('b', null, t('transfer.files.check', { to })),
    h('small', null, all.count + all.folders ? t('transfer.files.text', { files: all.count, folders: all.folders, to }) : t('transfer.files.none', { from }))));
  const notes = !options.files ? [t('transfer.files.off', { from })] : [files.retargeted ? t('transfer.files.shares', { n: files.retargeted }) : '',
    files.adopted ? t('transfer.files.adopted', { n: files.adopted }) : '', files.merged ? t('transfer.files.merged', { n: files.merged, to }) :
      ''].filter(Boolean);
  return { check, nodes: [sec(t('transfer.sec.files', { n: all.count })), label, ...notes.map(text => h('p', { class: 'fine tr-note' }, text))] };
}

// Ce qu'elle a donné (les partages qu'elle a écrits) : les laisser ou les retirer. `ceasing` : ceux qui ne vaudront plus.
export function givenBlock(ctx, plan, options) {
  const { t, from } = ctx;
  const given = plan.sections.given;
  const radio = mode => {
    const input = h('input', { type: 'radio', name: 'transfer-given', value: mode, checked: options.given === mode,
      dataset: { fk: `transfer-given-${mode}` } });
    return { input, mode, node: h('label', { class: 'chk' }, input, h('span', null, h('b', null, t(`transfer.given.${mode}`)))) };
  };
  const radios = [radio('keep'), radio('remove')];
  const nodes = [sec(t('transfer.sec.given', { n: given.count })), h('p', { class: 'fine' }, t('transfer.given.lead', { from })),
    ...radios.map(item => item.node)];
  if (given.ceasing) nodes.push(h('p', { class: 'so-beta tr-ceasing', role: 'note', dataset: { fk: 'transfer-ceasing' } }, icon('warning'),
    h('span', null, t('transfer.given.ceasing', { n: given.ceasing }))));
  return { radios, nodes };
}

// Ce qui ne change pas ici et se fait ailleurs, dit sans jamais le cacher.
export function elsewhereBlock(ctx, plan, handRules) {
  const { t, from } = ctx;
  const s = plan.sections;
  const names = s.groups.elsewhere.map(item => `« ${item.name} »`).join(', ');
  const items = [names ? t('transfer.elsewhere.groups', { names }) : '', s.lines.exceptions ?
    t('transfer.elsewhere.exceptions', { n: s.lines.exceptions, from }) : '',
    s.files.otherRows ? t('transfer.elsewhere.rows', { n: s.files.otherRows }) : '',
      handRules.length ? t('transfer.elsewhere.hand', { n: handRules.length }) : '',
    t('transfer.elsewhere.grist')].filter(Boolean);
  return [sec(t('transfer.sec.elsewhere')), h('ul', { class: 'so-list tr-list', dataset: { fk: 'transfer-elsewhere' } },
    ...items.map(text => h('li', null, text)))];
}

// Le compte rendu relu dans Grist : avant → après, une ligne par personne.
export function statsLines(ctx, answer) {
  const { t } = ctx;
  const row = (who, before, after) => line(`transfer-stats-${who}`, t('transfer.done.person',
    { who, l0: before.lines, l1: after.lines, g0: before.groups, g1: after.groups,
    f0: before.files, f1: after.files }));
  if (!answer.after) return [];
  return [row(ctx.from, answer.before.from, answer.after.from), ...(ctx.to ? [row(ctx.to, answer.before.to, answer.after.to)] : [])];
}

// L'aperçu entier, dans l'ordre où on le lit. `remove` : « Retirer tous ses accès » (ni fichiers, ni destinataire). Rend { nodes, files, given } (les cases à
// brancher).
export function previewNodes({ ctx, plan, full, options, remove, handRules }) {
  const { t, to } = ctx;
  const files = remove ? null : filesBlock(ctx, plan, full, options);
  const given = plan.sections.given.count ? givenBlock(ctx, plan, options) : null;
  const access = remove ? [] : [h('p', { class: 'so-beta', role: 'note', dataset: { fk: 'transfer-access' } }, icon('warning'),
    h('span', null, t('transfer.warn.access', { to })))];
  const nodes = [h('p', { class: 'so-lead' }, icon('info'), h('span', null, t(remove ? 'transfer.lead.remove' : 'transfer.lead'))), ...access,
    ...linesBlock(ctx, plan), ...groupsBlock(ctx, plan), ...(files ? files.nodes : []), ...(given ? given.nodes : []), ...elsewhereBlock(ctx, plan, handRules)];
  return { nodes, files, given };
}

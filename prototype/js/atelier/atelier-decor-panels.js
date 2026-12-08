// Les quatre volets de la fenêtre « Numéros, filigrane et infos » de l'atelier PDF (lot 2) : numéros de page, filigrane, en-tête et pied, informations du PDF.
// Chacun est fait de champs qui écrivent dans le `decor` de la fenêtre (js/atelier/atelier-marks.js) et préviennent `ctx.changed()` : la fenêtre
// (js/atelier/atelier-decor.js) rend alors l'aperçu et garde le travail. Un champ tapé dans une section éteinte l'allume (jamais un texte tapé pour rien) ;
// éteindre une section garde son texte (règle absolue : aucun texte tapé n'est perdu).

import { h } from '../ui/dom.js';
import { POSITIONS, OPACITIES, ANGLES } from './atelier-marks.js';

// Le contexte `ctx` : { t, state (le `decor` en cours de saisie), changed(), toggles ({ section → la case qui l'allume}) }.

function setValue(ctx, section, key, value) {
  ctx.state[section][key] = value;
  if (key !== 'on' && 'on' in ctx.state[section] && !ctx.state[section].on) {
    ctx.state[section].on = true;
    if (ctx.toggles[section]) ctx.toggles[section].checked = true;
  }
  ctx.changed();
}

// Une case qui allume une section.
function toggle(ctx, section, text) {
  const box = h('input', { type: 'checkbox', checked: ctx.state[section].on, dataset: { fk: `at-dc-${section}-on` } });
  ctx.toggles[section] = box;
  box.addEventListener('change', () => { ctx.state[section].on = box.checked; ctx.changed(); });
  return h('label', { class: 'at-dc-check' }, box, h('span', null, text));
}

// Un champ de texte (ou de nombre) lié à `state[section][key]` ; `show` et `keep` passent de ce qui est gardé à ce qui s'affiche, et inversement (les numéros
// de page s'affichent depuis 1, se gardent depuis 0).
function field(ctx, section, key, { label, placeholder = '', max = 120, type = 'text', show = value => value, keep = value => value, grow = false }) {
  const input = h('input', { type, class: 'at-dc-input', value: show(ctx.state[section][key]), maxlength: type === 'text' ? max : null, spellcheck: 'false',
    autocomplete: 'off', placeholder, dataset: { fk: `at-dc-${section}-${key}` }, ...(type === 'number' ? { min: '0', max: '99999' } : {}) });
  input.addEventListener('input', () => setValue(ctx, section, key, keep(input.value)));
  return { input, node: h('label', { class: `at-dc-field${grow ? ' is-grow' : ''}` }, h('span', { class: 'at-dc-label' }, label), input) };
}

// Des boutons qui remplissent un champ d'un texte tout fait.
function presets(ctx, section, key, input, list) {
  return h('div', { class: 'at-dc-presets' }, ...list.map(([label, value]) => {
    const button = h('button', { type: 'button', class: 'btn sm', title: value, dataset: { fk: `at-dc-${section}-${key}-${label}` } }, label);
    button.addEventListener('click', () => { input.value = value; setValue(ctx, section, key, value); });
    return button;
  }));
}

// Un groupe de choix à une seule réponse (boutons radio) : `choices` = [[valeur, texte]].
function choice(ctx, section, key, label, choices) {
  const name = `at-dc-${section}-${key}`;
  const radios = choices.map(([value, text]) => {
    const radio = h('input', { type: 'radio', name, value: String(value), checked: ctx.state[section][key] === value, dataset: { fk: `${name}-${value}` } });
    radio.addEventListener('change', () => { if (radio.checked) setValue(ctx, section, key, value); });
    return h('label', { class: 'at-dc-radio' }, radio, h('span', null, text));
  });
  return h('fieldset', { class: 'at-dc-group' }, h('legend', { class: 'at-dc-label' }, label), h('div', { class: 'at-dc-row' }, ...radios));
}

// Le choix de la position des numéros : un petit dessin de page, six points.
function position(ctx) {
  const dots = POSITIONS.map(pos => {
    const radio = h('input', { type: 'radio', name: 'at-dc-numbers-pos', value: pos, class: `at-dc-dot pos-${pos}`, checked: ctx.state.numbers.pos === pos,
      title: ctx.t(`at.decor.pos.${pos}`), 'aria-label': ctx.t(`at.decor.pos.${pos}`), dataset: { fk: `at-dc-pos-${pos}` } });
    radio.addEventListener('change', () => { if (radio.checked) setValue(ctx, 'numbers', 'pos', pos); });
    return radio;
  });
  return h('fieldset', { class: 'at-dc-group' }, h('legend', { class: 'at-dc-label' }, ctx.t('at.decor.num.pos')),
    h('div', { class: 'at-dc-page', role: 'presentation' }, ...dots));
}

export function numbersPanel(ctx) {
  const { t } = ctx;
  const format = field(ctx, 'numbers', 'format', { label: t('at.decor.num.format'), max: 60, grow: true });
  const list = [['1', '{n}'], [t('at.decor.num.page', { n: 1 }), t('at.decor.num.page')], ['1 / 12', '{n} / {total}'],
    [t('at.decor.num.pageOf', { n: 1, total: 12 }),
    t('at.decor.num.pageOf')]];
  const start = field(ctx, 'numbers', 'start', { label: t('at.decor.num.start'), type: 'number' });
  const from = field(ctx, 'numbers', 'skip', { label: t('at.decor.num.from'), type: 'number', show: skip => skip + 1,
    keep: value => Math.max(0, Number(value) - 1) });
  return h('div', { class: 'at-dc-panel-in' }, toggle(ctx, 'numbers', t('at.decor.num.on')),
    h('div', { class: 'at-dc-cols' }, position(ctx), h('div', { class: 'at-dc-stack' }, format.node, presets(ctx, 'numbers', 'format', format.input, list),
      h('p', { class: 'mod-note' }, t('at.decor.num.formatHint')), h('div', { class: 'at-dc-row' }, start.node, from.node))));
}

export function watermarkPanel(ctx) {
  const { t } = ctx;
  const text = field(ctx, 'watermark', 'text', { label: t('at.decor.wm.text'), grow: true });
  const list = ['p1', 'p2', 'p3'].map(key => [t(`at.decor.wm.${key}`), t(`at.decor.wm.${key}`)]);
  const strength = choice(ctx, 'watermark', 'opacity', t('at.decor.wm.strength'),
    [[OPACITIES.light, t('at.decor.wm.light')], [OPACITIES.medium, t('at.decor.wm.medium')],
    [OPACITIES.strong, t('at.decor.wm.strong')]]);
  const angle = choice(ctx, 'watermark', 'angle', t('at.decor.wm.angle'), [[ANGLES[0], t('at.decor.wm.diagonal')], [ANGLES[1], t('at.decor.wm.flat')]]);
  return h('div', { class: 'at-dc-panel-in' }, toggle(ctx, 'watermark', t('at.decor.wm.on')), text.node, presets(ctx, 'watermark', 'text', text.input, list),
    strength, angle);
}

// Une rangée d'en-tête ou de pied : sa case et ses trois champs.
function frameRow(ctx, section, title) {
  const { t } = ctx;
  const fields = [['left', 'at.decor.fr.left'], ['center', 'at.decor.fr.center'], ['right', 'at.decor.fr.right']]
    .map(([key, text]) => field(ctx, section, key, { label: t(text), grow: true }).node);
  return h('div', { class: 'at-dc-stack' }, toggle(ctx, section, title), h('div', { class: 'at-dc-row' }, ...fields));
}

export function framePanel(ctx) {
  const { t } = ctx;
  const skip = h('input', { type: 'checkbox', checked: ctx.state.header.skipFirst || ctx.state.footer.skipFirst, dataset: { fk: 'at-dc-frame-skip' } });
  skip.addEventListener('change', () => { ctx.state.header.skipFirst = skip.checked; ctx.state.footer.skipFirst = skip.checked; ctx.changed(); });
  return h('div', { class: 'at-dc-panel-in' }, frameRow(ctx, 'header', t('at.decor.fr.header')), frameRow(ctx, 'footer', t('at.decor.fr.footer')),
    h('label', { class: 'at-dc-check' }, skip, h('span', null, t('at.decor.fr.skip'))), h('p', { class: 'mod-note' }, t('at.decor.fr.hint')));
}

export function infoPanel(ctx) {
  const { t } = ctx;
  const one = (key, placeholder = '') => field(ctx, 'info', key, { label: t(`at.decor.info.${key}`), placeholder, max: 300, grow: true }).node;
  return h('div', { class: 'at-dc-panel-in' }, h('div', { class: 'at-dc-row' }, one('title', t('at.decor.info.titleHint')), one('author')),
    h('div', { class: 'at-dc-row' }, one('subject'), one('keywords', t('at.decor.info.keywordsHint'))), h('p', { class: 'mod-note' }, t('at.decor.info.note')));
}

// Les champs de « Nouveau > Répertoire… » (14/12, deuxième étape : « les champs d'abord, avec une vue en direct ») : la liste des champs de la fiche, un par
// ligne, et le réglage du champ ouvert (son nom, sa forme, ses valeurs, ses trois interrupteurs). Des fonctions qui construisent des nœuds ; aucune ne parle à
// Grist ni ne garde d'état (js/annuaire/repertoire-window.js tient le brouillon et les gestes, par `data-act`). Un interrupteur qui n'a pas de sens pour la
// forme du champ reste là, grisé, et dit pourquoi (charte : grisé, jamais masqué).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { formRow, iconButton, switchRow } from './annuaire-setup-shared.js';
import { SHAPE_IDS, canFilter, canRank } from './repertoire-spec.js';

// Le résumé d'un champ sous son nom : sa forme, puis ce qu'il fait (sur la carte, filtre, rangé).
function chips(t, field) {
  const chip = text => h('span', { class: 'rp-chip' }, text);
  return h('span', { class: 'rp-f-chips' }, chip(t(`rp.shape.${field.shape}`)), field.card ? chip(t('rp.chip.card')) : null,
    field.filter || field.rank ? chip(field.rank ? t('rp.chip.rank', { n: field.rank }) : t('rp.chip.filter')) : null);
}

// La ligne d'un champ : un bouton qui l'ouvre (ou le referme), son nom et son résumé.
function head(t, field, open) {
  return h('button', { type: 'button', class: 'rp-f-head', 'aria-expanded': String(open), 'aria-label': t('rp.f.open', { name: field.label || t('rp.f.new') }),
    dataset: { act: 'open', id: field.id, fk: `rp-open:${field.id}` } },
  icon(open ? 'chev-down' : 'chev-right'), h('span', { class: 'rp-f-name', dataset: { name: field.id } }, field.label || t('rp.f.new')), chips(t, field));
}

// Les formes à choisir : un bouton chacune, celle du champ est enfoncée.
function shapes(t, field) {
  return h('div', { class: 'rp-shapes', role: 'group', 'aria-label': t('rp.f.shape') }, ...SHAPE_IDS.map(id => h('button', { type: 'button', class: 'rp-shape',
    'aria-pressed': String(field.shape === id), dataset: { act: 'shape', id: field.id, shape: id, fk: `rp-shape:${field.id}:${id}` } }, t(`rp.shape.${id}`))));
}

// Les trois interrupteurs d'un champ : « Ranger par ce champ », « Filtre », « Sur la carte ». Ceux que la forme ne permet pas restent grisés, avec leur raison.
function switches(t, field) {
  const rankOff = !canRank(field);
  const filterOff = !canFilter(field) || field.rank > 0;
  const filterWhy = canFilter(field) ? t('rp.f.filterRanked') : t('rp.f.filterWhy');
  const data = act => ({ act, id: field.id });
  return [switchRow({ on: field.rank > 0, label: t('rp.f.rank'), sub: rankOff ? t('rp.f.rankWhy') : t('rp.f.rankSub'), fk: `rp-rank:${field.id}`,
    data: data('rank'),
    disabled: rankOff, title: rankOff ? t('rp.f.rankWhy') : '' }),
  switchRow({ on: field.filter && !filterOff, label: t('rp.f.filter'), sub: filterOff ? filterWhy : t('rp.f.filterSub'), fk: `rp-filter:${field.id}`,
    data: data('filter'),
    disabled: filterOff, title: filterOff ? filterWhy : '' }),
  switchRow({ on: field.card, label: t('rp.f.card'), sub: t('rp.f.cardSub'), fk: `rp-card:${field.id}`, data: data('card') })];
}

// Monter, descendre, retirer. Le titre ne bouge ni ne se retire (le bouton reste, grisé, et dit pourquoi).
function actions(t, field, at, last) {
  const title = at === 0;
  return h('div', { class: 'rp-f-acts' },
    iconButton(t, { glyph: 'chev-up', label: t('rp.f.up'), fk: `rp-up:${field.id}`, data: { act: 'up', id: field.id }, disabled: at <= 1 }),
    iconButton(t, { glyph: 'chev-down', label: t('rp.f.down'), fk: `rp-down:${field.id}`, data: { act: 'down', id: field.id }, disabled: title ||
      at === last }),
    h('button', { type: 'button', class: 'btn', 'aria-disabled': title ? 'true' : null, title: title ? t('rp.f.titleLocked') : null,
      dataset: { act: 'remove', id: field.id, fk: `rp-remove:${field.id}` } }, icon('trash'), t('rp.f.remove')));
}

// Le réglage d'un champ ouvert. `at` : sa place (0 : le titre, qui ne change ni de forme ni de place) ; `last` : la dernière place.
function body(t, field, at, last) {
  const title = at === 0;
  const input = (act, value, label) => h('input', { type: 'text', class: 'an-set-input', autocomplete: 'off', value, 'aria-label': label,
    dataset: { act, id: field.id, fk: `rp-${act}:${field.id}` } });
  const withValues = !title && ['choice', 'tags'].includes(field.shape);
  return h('div', { class: 'rp-f-body' }, formRow(t('rp.f.name'), input('name', field.label, t('rp.f.name'))),
    title ? h('p', { class: 'an-set-hint' }, t('rp.f.titleLocked')) : formRow(t('rp.f.shape'), shapes(t, field)),
    withValues ? formRow(t('rp.f.values'), input('values', field.values.join(', '), t('rp.f.values')), t('rp.f.valuesHint')) : null,
    ...(title ? [] : switches(t, field)), actions(t, field, at, last));
}

// La liste des champs du brouillon, avec celui qui est ouvert (`open`, son numéro local, ou null) et le bouton « Ajouter un champ ».
export function fieldsPane({ t, draft, open }) {
  const last = draft.fields.length - 1;
  const rows = draft.fields.map((field, at) => h('div', { class: `rp-f${field.id === open ? ' is-open' : ''}`, dataset: { id: field.id } },
    head(t, field, field.id === open), field.id === open ? body(t, field, at, last) : null));
  return h('div', { class: 'rp-fields' }, h('p', { class: 'an-set-hint' }, t('rp.f.intro')), ...rows,
    h('button', { type: 'button', class: 'btn', dataset: { act: 'add', fk: 'rp-add' } }, icon('plus'), t('rp.f.add')));
}

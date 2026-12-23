// Les morceaux du volet de droite de « Listes de diffusion » (module Annuaire, demande du porteur du 08/12, maquette, écrans 1 à 3 et 7) : le choix du format,
// ses options, l'aperçu, les membres d'une liste avec ce qui est vacant, et la barre des gestes. Ils ne font que bâtir du DOM d'après l'état que la fenêtre
// leur donne (js/annuaire/annuaire-lists-window.js) ; chaque bouton porte son geste dans `data-act`.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { FORMATS, SEPARATORS, CUSTOM_MAX, pickColumns } from './annuaire-formats.js';
import { GLYPHS } from './annuaire-lists-pick.js';
import { lineLabel } from './annuaire-lists-resolve.js';

// L'aperçu montre les premières lignes ; copier et télécharger prennent tout. Les membres d'une liste se montrent de même, au plus `MEMBERS_SHOWN`.
export const PREVIEW_ROWS = 100;
const MEMBERS_SHOWN = 300;

// Les quatre formats, un bouton chacun (un seul est pressé).
export function formatBar({ prefs, t }) {
  return h('div', { class: 'an-ls-seg an-ls-formats', role: 'group', 'aria-label': t('an.ls.format') },
    ...FORMATS.map(format => h('button', { type: 'button', class: 'an-ls-seg-b', 'aria-pressed': String(prefs.format === format),
      dataset: { act: 'ls-format', format, fk: `ls-f:${format}` } }, t(`an.ls.f.${format}`))));
}

const check = (label, checked, data, fk) => h('label', { class: 'an-ls-ck' }, h('input',
  { type: 'checkbox', checked: checked ? true : null, dataset: { ...data, fk } }), label);

// Les options du format choisi : « avec les noms » (une adresse par ligne, ou avec séparateur), le séparateur, ou les colonnes (tableau, CSV).
export function optionsBar({ prefs, offered, t }) {
  const names = check(t('an.ls.names'), prefs.names, { act: 'ls-names' }, 'ls-names');
  if (prefs.format === 'lines') return h('div', { class: 'an-ls-opts' }, names, h('span', { class: 'an-ls-hint' }, t('an.ls.namesHint')));
  if (prefs.format === 'sep') {
    const chips = SEPARATORS.map(sep => h('button', { type: 'button', class: 'an-ls-chip', 'aria-pressed': String(prefs.sep === sep.id),
      dataset: { act: 'ls-sep', sep: sep.id, fk: `ls-s:${sep.id}` } }, t(`an.ls.sep.${sep.id}`)));
    const custom = prefs.sep === 'custom' ? h('input', { type: 'text', class: 'an-set-input an-ls-custom', value: prefs.custom, maxlength: CUSTOM_MAX,
      autocomplete: 'off',
      'aria-label': t('an.ls.sep.custom'), dataset: { act: 'ls-custom', fk: 'ls-custom' } }) : null;
    return h('div', { class: 'an-ls-opts' }, h('span', null, t('an.ls.separator')), ...chips, custom, names);
  }
  const kept = new Set(pickColumns(offered, prefs).map(column => column.key));
  return h('div', { class: 'an-ls-opts an-ls-cols' }, h('span', null, t('an.ls.columns')),
    ...offered.map(column => check(column.label, kept.has(column.key), { act: 'ls-col', key: column.key }, `ls-c:${column.key}`)));
}

// L'aperçu : le texte tel qu'il sera copié (les premières lignes seulement : la phrase dessous le dit).
export function previewBox({ text, cut, format, t }) {
  const box = h('div', { class: `an-ls-pv is-${format}`, tabindex: '0', role: 'region', 'aria-label': t('an.ls.preview'), dataset: { fk: 'ls-preview' } },
    text || t('an.ls.previewEmpty'));
  return h('div', { class: 'an-ls-pvw' }, box, cut ? h('small', { class: 'an-ls-hint' }, t('an.ls.previewCut', { n: PREVIEW_ROWS })) : null);
}

// Les membres d'une liste, groupés par ligne de la liste ; une ligne qui ne désigne personne y figure en gris avec sa raison et le bouton qui la règle.
export function membersTable({ got, list, ctx, t, can }) {
  const via = at => h('span', { class: 'an-ls-via', title: t(`an.ls.kind.${list.include[at].kind}`) }, icon(GLYPHS[list.include[at].kind]),
    t(`an.ls.via.${list.include[at].kind}`));
  const warn = text => h('span', { class: 'an-ls-warn' }, text);
  const rows = got.rows.slice(0, MEMBERS_SHOWN).map(row => {
    if (!row.person) {
      return h('tr', { class: 'is-off' }, h('td', null, lineLabel(list.include[row.line], ctx)), h('td', null, via(row.line)),
        h('td', null, warn(t(`an.ls.issue.${row.issue}`)),
        h('button', { type: 'button', class: 'btn sm', 'aria-disabled': can.edit ? null : 'true', title: can.edit ? null : can.why,
          dataset: { act: 'ls-edit', fk: `ls-m:${row.line}` } },
          t('an.ls.editShort'))));
    }
    const { person } = row;
    const noMail = !String(person.email || '').trim();
    return h('tr', { class: noMail ? 'is-off' : null }, h('td', null, person.name), h('td', null, via(row.line)),
      h('td', null, noMail ? [warn(t('an.ls.noMail')), h('button', { type: 'button', class: 'btn xs',
        dataset: { act: 'ls-open', row: String(person.row), fk: `ls-o:${person.row}` } },
        t('an.ls.openFiche'))] : person.email));
  });
  return h('div', { class: 'an-ls-members', tabindex: '0', role: 'region', 'aria-label': t('an.ls.membersLabel'), dataset: { fk: 'ls-members' } },
    h('table', { class: 'an-ls-tbl' }, h('thead', null, h('tr', null, h('th', null, t('an.ls.col.name')), h('th', null, t('an.ls.col.via')),
      h('th', null, t('an.ls.col.mail')))),
      h('tbody', null, ...rows)), got.rows.length > MEMBERS_SHOWN ? h('small', { class: 'an-ls-hint' },
        t('an.ls.membersCut', { n: got.rows.length - MEMBERS_SHOWN })) : null);
}

// La barre des gestes : ce que le format donne (le compte) à gauche, copier, télécharger, écrire à droite ; un geste impossible est grisé, jamais retiré.
// `none` : rien à copier ni à télécharger ; `noMail` : aucune adresse pour écrire ; `why(geste)` : la raison d'un geste grisé, au survol comme au clic.
export function actionBar({ info, ext, none, noMail, why, t }) {
  const button = (act, glyph, label, off) => h('button', { type: 'button', class: `btn${act === 'ls-copy' ? ' primary' : ''}`,
    'aria-disabled': off ? 'true' : null, title: off ? why(act) : null,
    dataset: { act, fk: act } }, icon(glyph), label);
  return h('div', { class: 'an-ls-act' }, h('span', { class: 'an-ls-info' }, info),
    h('span', { class: 'an-ls-btns' }, button('ls-copy', 'copy', t('an.ls.copy'), none),
    button('ls-download', 'download', t('an.ls.download', { ext }), none), button('ls-write', 'mail', t('an.ls.write'), noMail)));
}

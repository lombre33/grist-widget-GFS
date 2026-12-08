// La fenêtre « Enregistrer en images » de l'atelier PDF (lot 2b) : le format (PNG sans perte, JPEG plus léger) et la netteté (écran, impression, haute) des
// images des pages choisies. Une fenêtre sur la base commune (js/ui/modal.js). Rend { format, dpi } (« Télécharger »), ou null (« Annuler », Échap). Elle ne
// fabrique rien : js/atelier/atelier-export.js le fait.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { FORMATS, RENDER_DPI } from './atelier-images.js';

// opts : { container, inertTargets(), t, count (le nombre de pages choisies), withMarks (les numéros, le filigrane… sont dessinés sur les images) }.
export function openExportWindow(opts) {
  const { t } = opts;
  const choices = (name, values, label, checked) => h('fieldset', { class: 'at-dc-group' }, h('legend', { class: 'at-dc-label' }, t(label)),
    h('div', { class: 'at-dc-stack' }, ...values.map(([value, text, hint]) => {
      const radio = h('input', { type: 'radio', name, value: String(value), checked: value === checked, dataset: { fk: `${name}-${value}` } });
      return h('label', { class: 'at-dc-radio' }, radio, h('span', null, h('b', null, t(text)), ' ', h('span', { class: 'at-dc-hint' }, t(hint))));
    })));
  const format = choices('at-img-format', FORMATS.map(value => [value, `at.img.${value}`, `at.img.${value}Hint`]), 'at.img.format', 'png');
  const dpi = choices('at-img-dpi', RENDER_DPI.map(value => [value, `at.img.dpi${value}`, `at.img.dpi${value}Hint`]), 'at.img.dpi', 150);
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-img-cancel' } }, t('at.cancel'));
  const confirm = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-img-confirm' } }, icon('download'), t('at.img.go'));
  const section = h('section', { class: 'mod at-img', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-img-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'at-img-title' }, t('at.img.title'))),
    h('div', { class: 'mod-body at-img-body' }, h('p', { class: 'at-img-text' }, t(opts.count > 1 ? 'at.img.textMany' : 'at.img.textOne', { n: opts.count })),
      h('div', { class: 'at-img-cols' }, format, dpi), opts.withMarks ? h('p', { class: 'mod-note' }, t('at.img.marks')) : null),
    h('footer', { class: 'mod-foot' }, cancel, confirm));
  const { done, result } = openModal({ container: opts.container, section, inertTargets: opts.inertTargets, first: confirm, cancel: null });
  const picked = name => Number(section.querySelector(`input[name="${name}"]:checked`).value);
  cancel.addEventListener('click', () => done(null));
  confirm.addEventListener('click', () => done({ format: section.querySelector('input[name="at-img-format"]:checked').value, dpi: picked('at-img-dpi') }));
  return result;
}

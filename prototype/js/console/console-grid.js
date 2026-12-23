// Le tableau d'un résultat (contrats 6.4 point 45) : les lignes que la console montre, en lecture comme dans l'aperçu d'une modification (point 46). Seules les
// `SHOWN_ROWS` premières lignes se dessinent : cinq cents cellules ne gênent personne, vingt mille ralentiraient la fenêtre.

import { h } from '../ui/dom.js';
import { cellText } from './console-export.js';

export const SHOWN_ROWS = 500;

function cell(value, t) {
  if (value === null || value === undefined) return h('td', { class: 'cs-null' }, t('cs.result.null'));
  const text = cellText(value);
  return h('td', { title: text.length > 40 ? text : null, class: typeof value === 'number' ? 'cs-num' : null }, text);
}

export function grid(result, t) {
  const head = h('tr', null, h('th', { class: 'cs-row-n', scope: 'col' }), ...result.columns.map(name => h('th', { scope: 'col', title: name }, name)));
  const rows = result.rows.slice(0, SHOWN_ROWS).map((row, at) => h('tr', null, h('th', { class: 'cs-row-n', scope: 'row' }, String(at + 1)),
    ...row.map(value => cell(value, t))));
  return h('div', { class: 'cs-scroll', tabindex: '0', role: 'region', 'aria-label': t('cs.title') },
    h('table', { class: 'cs-grid' }, h('thead', null, head), h('tbody', null, ...rows)));
}

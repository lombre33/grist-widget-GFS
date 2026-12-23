// Ce que la console SQL montre sous la requête (contrats 6.4 point 45) : rien encore, l'exécution en cours, le tableau du résultat, ou le refus dit en toutes
// lettres. Seules les `SHOWN_ROWS` premières lignes se dessinent (cinq cents boutons ou cellules ne gênent personne, vingt mille ralentiraient la fenêtre) ;
// « Copier » et « CSV » prennent tout le résultat gardé. Les valeurs sont celles que Grist rend, sans traduction : un booléen vaut 0 ou 1, une date des
// secondes, une liste un texte JSON, une référence un numéro de ligne (mesuré le 23/12, faits vérifiés 365).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { STATEMENT_MAX } from './console-guard.js';
import { cellText } from './console-export.js';

export const SHOWN_ROWS = 500;

// Un refus : sa phrase, et ce que Grist en a dit quand il le dit.
export function problemText(result, t) {
  const { problem, detail } = result;
  const vars = { max: STATEMENT_MAX, table: detail, detail };
  if (problem === 'failed') return t('cs.p.failed', { detail }).trim();
  return t(`cs.p.${problem}`, vars);
}

function cell(value, t) {
  if (value === null || value === undefined) return h('td', { class: 'cs-null' }, t('cs.result.null'));
  const text = cellText(value);
  return h('td', { title: text.length > 40 ? text : null, class: typeof value === 'number' ? 'cs-num' : null }, text);
}

function grid(result, t) {
  const head = h('tr', null, h('th', { class: 'cs-row-n', scope: 'col' }), ...result.columns.map(name => h('th', { scope: 'col', title: name }, name)));
  const rows = result.rows.slice(0, SHOWN_ROWS).map((row, at) => h('tr', null, h('th', { class: 'cs-row-n', scope: 'row' }, String(at + 1)),
    ...row.map(value => cell(value, t))));
  return h('div', { class: 'cs-scroll', tabindex: '0', role: 'region', 'aria-label': t('cs.title') },
    h('table', { class: 'cs-grid' }, h('thead', null, head), h('tbody', null, ...rows)));
}

// `result` : { state: 'idle' } | { state: 'running' } | { ok: true, columns, rows, total, truncated, ms } | { ok: false, problem, detail }. Rend { node, note
//   } : le nœud à poser sous la requête, et la ligne d'état du pied (le compte des lignes, ou rien).
export function resultView(result, t) {
  if (result.state === 'running') return { node: h('p', { class: 'cs-state' }, t('cs.running')), note: '' };
  if (result.ok === undefined) return { node: h('p', { class: 'cs-state' }, t('cs.idle')), note: '' };
  if (!result.ok) {
    return { node: h('div', { class: 'cs-problem', role: 'alert' }, icon('warning'), h('p', null, problemText(result, t))), note: '' };
  }
  const count = t('cs.result.count', { n: result.total, ms: result.ms });
  const notes = [count];
  if (result.truncated) notes.push(t('cs.result.truncated', { n: result.rows.length }));
  else if (result.rows.length > SHOWN_ROWS) notes.push(t('cs.result.capped', { shown: SHOWN_ROWS }));
  if (!result.columns.length) return { node: h('p', { class: 'cs-state' }, t('cs.result.none')), note: notes.join(' · ') };
  return { node: grid(result, t), note: notes.join(' · ') };
}

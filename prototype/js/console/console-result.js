// Ce que la console SQL montre sous la requête (contrats 6.4 point 45) : rien encore, l'exécution en cours, le tableau du résultat, ou le refus dit en toutes
// lettres. Seules les `SHOWN_ROWS` premières lignes se dessinent (cinq cents boutons ou cellules ne gênent personne, vingt mille ralentiraient la fenêtre) ;
// « Copier » et « CSV » prennent tout le résultat gardé. Les valeurs sont celles que Grist rend, sans traduction : un booléen vaut 0 ou 1, une date des
// secondes, une liste un texte JSON, une référence un numéro de ligne (mesuré le 23/12, faits vérifiés 365).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { STATEMENT_MAX } from './console-guard.js';
import { grid, SHOWN_ROWS } from './console-grid.js';
import { previewView, appliedView, journalView } from './console-write-view.js';

export { SHOWN_ROWS };

const PYTHON_WORDS = new Set(['empty', 'ceiling', 'stale', 'bad', 'library', 'busy']);

// Un refus : sa phrase, et ce que Grist en a dit quand il le dit.
export function problemText(result, t) {
  const { problem, detail } = result;
  const vars = { max: STATEMENT_MAX, table: detail, detail };
  if (problem === 'failed') return t('cs.p.failed', { detail }).trim();
  // un refus que le volet Python dit à sa façon (le script, pas une requête)
  return t(result.python && PYTHON_WORDS.has(problem) ? `cs.py.p.${problem}` : `cs.p.${problem}`, vars);
}

// `result` : { state: 'idle' } | { state: 'running' } | { ok: true, columns, rows, total, truncated, ms } | { ok: false, problem, detail } | { state: 'preview'
//   |
//   'applied' | 'journal', … } (une modification, js/console/console-write-view.js). Rend { node, note } : le nœud à poser sous la requête, et la ligne d'état
//   du
//   pied (le compte des lignes, ou rien).
export function resultView(result, t) {
  if (result.state === 'preview') return previewView(result, t);
  if (result.state === 'applied') return appliedView(result, t);
  if (result.state === 'journal') return journalView(result, t);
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

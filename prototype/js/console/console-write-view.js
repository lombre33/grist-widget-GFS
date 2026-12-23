// Ce que la console montre d'une modification (contrats 6.4 point 46) : l'aperçu avant d'écrire, ce qui vient d'être écrit, et le journal. Trois nœuds sous la
// requête, au même endroit que le tableau d'un résultat. Les gestes (« Appliquer », « Ne pas appliquer », « Annuler cette modification », le bouton de chaque
// ligne du journal) sont des boutons `data-act` que la fenêtre (js/console/console-window.js) écoute ; ce module ne fait que les dessiner. Un geste qui ne peut
// pas se faire est grisé avec sa raison, jamais masqué.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { grid } from './console-grid.js';

// Le nom d'une colonne de l'aperçu : « id », la colonne telle quelle, ou « colonne (avant) » et « colonne (après) » pour un `UPDATE`.
function headName(cell, t) {
  if (cell.id) return t('cs.w.id');
  if (cell.side === 'before') return t('cs.w.before', { name: cell.column });
  if (cell.side === 'after') return t('cs.w.after', { name: cell.column });
  return cell.column;
}

// Un geste du bandeau. Un seul est plein (le bleu va à l'action, contrats 6.4 point 46 du 23/12 : « Appliquer ») et, comme tout bouton qui valide, il n'a pas
// de coche
// (`glyph` : null) ; « Ne pas appliquer » et « Annuler » sont neutres.
function action(act, glyph, label, { primary = false, off = '', extra = {}, line = false } = {}) {
  return h('button', { type: 'button', class: `btn${line ? ' xs' : ''}${primary ? ' primary' : ''}`, dataset: { act, fk: act, ...extra },
    'aria-disabled': off ? 'true' : null,
    title: off || null }, glyph ? icon(glyph) : null, h('span', { class: 'cs-label' }, label));
}

// `result` : { state: 'preview', plan } (js/console/console-write-plan.js). Les lignes que la requête atteindrait, sans qu'une seule soit écrite. Le plan d'un
// script Python (`plan.steps`, js/console/console-python-plan.js) en a un tableau par pas, chacun sous sa phrase.
export function previewView(result, t) {
  const { plan } = result;
  if (plan.steps) return pythonPreview(plan, t);
  const sentences = [plan.count ? t(`cs.w.${plan.kind}`, { n: plan.count, table: plan.table }) : t('cs.w.zero', { table: plan.table })];
  if (plan.kind === 'update' && plan.count && plan.matched > plan.count) sentences.push(t('cs.w.same', { same: plan.matched - plan.count }));
  const banner = h('div', { class: 'cs-banner', role: 'status' }, icon('info'), h('p', null, sentences.join(' ')),
    action('apply', null, t('cs.w.apply'), { primary: true, off: plan.count ? '' : t('cs.w.nothing') }),
    action('discard', 'x', t('cs.w.discard')));
  const table = plan.count ? grid({ columns: plan.head.map(cell => headName(cell, t)), rows: plan.rows }, t) : null;
  return { node: h('div', { class: 'cs-write' }, banner, table), note: t('cs.w.safe') };
}

function pythonPreview(plan, t) {
  const sentences = [plan.count ? t('cs.w.python', { n: plan.count, table: plan.table }) : t('cs.w.zero', { table: plan.table || '…' })];
  if (plan.missing) sentences.push(t('cs.py.missing', { n: plan.missing }));
  const banner = h('div', { class: 'cs-banner', role: 'status' }, icon('info'), h('p', null, sentences.join(' ')),
    action('apply', null, t('cs.w.apply'), { primary: true, off: plan.count ? '' : t('cs.w.nothing') }),
    action('discard', 'x', t('cs.w.discard')));
  const steps = plan.steps.map(step => h('section', { class: 'cs-step' }, h('p', { class: 'cs-step-t' },
    t(`cs.w.${step.kind}`, { n: step.count, table: step.table })),
    grid({ columns: step.head.map(cell => headName(cell, t)), rows: step.rows }, t)));
  return { node: h('div', { class: 'cs-write' }, banner, ...steps), note: t('cs.w.safe') };
}

// `result` : { state: 'applied', entry, undoable } : ce qui vient d'être écrit, et le geste pour le défaire.
export function appliedView(result, t) {
  const { entry } = result;
  const off = entry.undo ? '' : t('cs.w.undo.lost');
  const banner = h('div', { class: 'cs-banner cs-done', role: 'status' }, icon('check'),
    h('p', null, t(`cs.w.done.${entry.kind}`, { n: entry.count, table: entry.table })),
    action('undo', 'undo', t('cs.w.undo'), { off, extra: { entry: String(entry.id) } }));
  return { node: h('div', { class: 'cs-write' }, banner), note: t('cs.w.written') };
}

function when(at) {
  try { return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (error) { return ''; }
}

// Le bouton d'une ligne du journal : « Annuler » pour la plus récente, grisé avec sa raison pour les autres.
function journalButton(entry, undoableId, t) {
  if (entry.state === 'undone') return h('span', { class: 'cs-j-state' }, t('cs.w.j.undone'));
  const off = entry.id === undoableId ? '' : t(entry.undo ? 'cs.w.undo.order' : 'cs.w.undo.lost');
  return action('undo', 'undo', t('cs.w.undo.short'), { off, extra: { entry: String(entry.id) }, line: true });
}

// `result` : { state: 'journal', entries (la plus récente d'abord), undoableId }.
export function journalView(result, t) {
  const { entries, undoableId } = result;
  if (!entries.length) return { node: h('p', { class: 'cs-state' }, t('cs.w.j.none')), note: '' };
  const rows = entries.map(entry => h('li', { class: 'cs-j-row' },
    h('span', { class: 'cs-j-when' }, when(entry.at)),
    h('span', { class: 'cs-j-what' }, t(`cs.w.j.${entry.kind}`, { n: entry.count, table: entry.table })),
    h('code', { class: 'cs-j-sql', title: entry.statement }, String(entry.statement).replace(/\s+/g, ' ').trim()),
    journalButton(entry, undoableId, t)));
  return { node: h('div', { class: 'cs-write' }, h('div', { class: 'cs-banner' }, icon('clock'), h('p', null, t('cs.w.j.title')),
    action('discard', 'x', t('cs.w.j.close'))), h('ul', { class: 'cs-journal' }, rows)), note: '' };
}

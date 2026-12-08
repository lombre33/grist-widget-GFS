// La fenêtre « Compresser le PDF » de l'atelier PDF (lot 3, demande du porteur du 08/12) : quatre niveaux (telle quelle, léger, moyen, fort), chacun avec le
// poids que le moteur a mesuré en fabriquant vraiment le PDF à ce niveau (js/atelier/atelier-frame.js, `measure`) : jamais une estimation. Les poids arrivent
// un à un ; choisir ne demande pas d'attendre le dernier. Une fenêtre sur la base commune (js/ui/modal.js). Rend { level ('' : telle quelle), ratio (le poids
// rapporté à celui du PDF tel quel, 0 s'il n'est pas mesuré) } (« Appliquer »), ou null (« Annuler », Échap). Elle ne change rien au travail :
// js/atelier/atelier-compress.js le fait.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { formatBytes } from '../weight/weight.js';

const LEVELS = Object.freeze(['none', 'light', 'medium', 'strong']);
const ADVISED = 'medium';
const SMALL_GAIN = 0.05; // en dessous, le PDF est dit « déjà léger »

// opts : { container, inertTargets(), t, locale (le code de langue), name (le document), level ('' | 'light' | 'medium' | 'strong' : celui du moment),
//   measure(onLevel) -> { promise, cancel } (js/atelier/atelier-frame.js) }.
export function openCompressWindow(opts) {
  const { t, locale } = opts;
  const size = bytes => formatBytes(bytes, locale, t);
  const got = {}; // les poids mesurés : niveau → { size, images, reduced }
  let running = null;
  let state = 'run'; // 'run' | 'done' | 'failed'
  const row = level => {
    const radio = h('input', { type: 'radio', name: 'at-cp-level', value: level, checked: level === (opts.level || 'none'),
      dataset: { fk: `at-cp-${level}` } });
    const weight = h('span', { class: 'at-cp-size' });
    const detail = h('span', { class: 'at-opt-t' }, t(`at.cp.${level}Hint`));
    const node = h('label', { class: 'at-opt at-cp-row' }, radio, h('span', { class: 'at-opt-b' },
      h('span', { class: 'at-opt-h' }, h('b', null, t(`at.cp.${level}`)),
      level === ADVISED ? h('span', { class: 'at-badge' }, t('at.cp.advised')) : null), detail), weight);
    return { level, radio, weight, detail, node };
  };
  const rows = LEVELS.map(row);
  const status = h('p', { class: 'mod-note at-cp-status', 'aria-live': 'polite' });
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-cp-cancel' } }, t('at.cancel'));
  const retry = h('button', { type: 'button', class: 'btn', hidden: true, dataset: { fk: 'at-cp-retry' } }, t('at.cp.retry'));
  const apply = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-cp-apply' } }, icon('check'), t('at.cp.apply'));
  const section = h('section', { class: 'mod at-cp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-cp-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'at-cp-title' }, t('at.cp.title')),
      h('span', { class: 'at-dc-for' }, t('at.cp.for', { name: opts.name }))),
    h('div', { class: 'mod-body at-cp-body' }, h('p', { class: 'at-cp-text' }, t('at.cp.text')),
      h('fieldset', { class: 'at-cp-levels' }, h('legend', { class: 'at-cp-legend' }, t('at.cp.levels')), ...rows.map(one => one.node)), status),
    h('footer', { class: 'mod-foot' }, retry, cancel, apply));

  const paint = () => {
    const base = got.none ? got.none.size : 0;
    const next = LEVELS.find(level => !got[level]);
    for (const one of rows) {
      const measured = got[one.level];
      if (!measured) { one.weight.textContent = state === 'failed' ? '—' : t(one.level === next && state === 'run' ? 'at.cp.run' : 'at.cp.wait'); continue; }
      const gain = base ? 1 - measured.size / base : 0;
      one.weight.textContent = one.level === 'none' ? size(measured.size) :
        (gain >= 0.01 ? t('at.cp.gain', { size: size(measured.size), pct: Math.round(gain * 100) }) : t('at.cp.same', { size: size(measured.size) }));
      if (one.level !== 'none') {
        one.detail.textContent = measured.images ? `${t(`at.cp.${one.level}Hint`)} ${t('at.cp.images', { n: measured.reduced, total: measured.images })}` :
          `${t(`at.cp.${one.level}Hint`)} (${t('at.cp.noImages')})`;
      }
    }
    const count = LEVELS.filter(level => got[level]).length;
    const best = LEVELS.slice(1).reduce((most, level) => (got[level] && base ? Math.max(most, 1 - got[level].size / base) : most), 0);
    status.classList.toggle('is-error', state === 'failed');
    status.textContent = state === 'failed' ? t('at.cp.failed') : (state === 'run' ?
      t('at.cp.measuring', { k: Math.min(count + 1, LEVELS.length), n: LEVELS.length }) :
      t(best < SMALL_GAIN ? 'at.cp.light-doc' : 'at.cp.done'));
    retry.hidden = state !== 'failed';
  };
  const measure = () => {
    state = 'run';
    for (const level of LEVELS) delete got[level];
    paint();
    running = opts.measure(found => { got[found.level] = found; paint(); });
    running.promise.then(outcome => {
      if (outcome === 'cancelled') return;
      state = outcome === 'done' ? 'done' : 'failed';
      paint();
    });
  };
  const modal = openModal({ container: opts.container, section, inertTargets: opts.inertTargets, first: apply, cancel: null });
  const close = value => { if (running) running.cancel(); modal.done(value); };
  const chosen = () => rows.find(one => one.radio.checked) || rows[0];
  cancel.addEventListener('click', () => close(null));
  retry.addEventListener('click', () => { if (running) running.cancel(); measure(); });
  apply.addEventListener('click', () => {
    const level = chosen().level;
    const ratio = level !== 'none' && got[level] && got.none ? got[level].size / got.none.size : 0;
    close({ level: level === 'none' ? '' : level, ratio });
  });
  // Échap ferme (la mesure en cours est arrêtée avec elle).
  modal.result.then(() => { if (running) running.cancel(); });
  measure();
  return modal.result;
}

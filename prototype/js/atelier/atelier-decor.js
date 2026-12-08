// La fenêtre « Numéros, filigrane et infos » de l'atelier PDF (lot 2, demande du porteur du 08/12) : numéros de page, filigrane, en-tête et pied de page, et
// les informations du PDF (titre, auteur, sujet, mots-clés), pour le document final. Une fenêtre sur la base commune (js/ui/modal.js) : quatre volets à gauche
// (js/atelier/atelier-decor-panels.js), l'aperçu d'une page à droite (js/atelier/atelier-decor-preview.js), dessiné par le moteur lui-même (celui qui
// fabriquera le PDF : ce qu'on voit est ce qui s'écrit). Pas de « Annuler » : chaque réglage s'applique et se garde tout de suite (règle absolue du porteur :
// aucun texte tapé n'est perdu), « Terminé » ferme, et « Annuler » de l'atelier défait tout ce qui s'est fait ici d'un seul geste. Échap ferme comme « Terminé
// ».

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { cleanDecor, unsupportedIn } from './atelier-marks.js';
import { numbersPanel, watermarkPanel, framePanel, infoPanel } from './atelier-decor-panels.js';
import { PreviewPane } from './atelier-decor-preview.js';

const TABS = Object.freeze([['numbers', numbersPanel], ['watermark', watermarkPanel], ['frame', framePanel], ['info', infoPanel]]);

// Les volets et leurs onglets : [{ id, panel, button }].
function buildTabs(ctx) {
  return TABS.map(([id, build]) => ({ id,
    panel: h('div', { class: 'at-dc-panel', role: 'tabpanel', id: `at-dc-panel-${id}`, hidden: true, 'aria-labelledby': `at-dc-tab-${id}` }, build(ctx)),
    button: h('button', { type: 'button', class: 'at-dc-tab', role: 'tab', id: `at-dc-tab-${id}`, 'aria-controls': `at-dc-panel-${id}`,
      dataset: { fk: `at-dc-tab-${id}` } }, ctx.t(`at.decor.tab.${id}`)) }));
}

// L'onglet choisi, et les flèches pour passer de l'un à l'autre (un seul arrêt de Tab pour toute la rangée).
function wireTabs(tabs, startId) {
  const show = id => {
    for (const tab of tabs) {
      const on = tab.id === id;
      tab.panel.hidden = !on;
      tab.button.setAttribute('aria-selected', String(on));
      tab.button.tabIndex = on ? 0 : -1;
    }
  };
  tabs.forEach((tab, i) => {
    tab.button.addEventListener('click', () => show(tab.id));
    tab.button.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const other = tabs[(i + step + tabs.length) % tabs.length];
      show(other.id);
      other.button.focus();
    });
  });
  const first = tabs.find(tab => tab.id === startId) || tabs[0];
  show(first.id);
  return first;
}

// opts : { container, inertTargets(), t, name (le document), count() -> le nombre de pages, decor (celui de la ligne, ou null), change(decor) (chaque réglage :
// le contrôle le garde), preview(decor, at) -> { promise, cancel } (js/atelier/atelier-frame.js, `preview` ; la promesse vaut { bitmap, w, h } ou null),
// startTab ('numbers' … 'info') }. Rend une promesse, tenue à la fermeture.
export function openDecorWindow(opts) {
  const { t } = opts;
  const warn = h('p', { class: 'mod-note at-dc-warn', 'aria-live': 'polite' });
  const pane = new PreviewPane({ t, count: opts.count, preview: opts.preview });
  const ctx = { t, state: cleanDecor(opts.decor), toggles: {}, changed: () => change() };
  const tabs = buildTabs(ctx);
  const done = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-dc-done' } }, icon('check'), t('at.decor.done'));
  const section = h('section', { class: 'mod at-decor', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-dc-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'at-dc-title' }, t('at.decor.title')),
      h('span', { class: 'at-dc-for' }, t('at.decor.for', { name: opts.name }))),
    h('div', { class: 'mod-body at-dc-body' },
      h('div', { class: 'at-dc-main' }, h('div', { class: 'at-dc-tabs', role: 'tablist', 'aria-label': t('at.decor.tabs') }, ...tabs.map(tab => tab.button)),
        ...tabs.map(tab => tab.panel)), pane.element),
    h('footer', { class: 'mod-foot' }, h('div', { class: 'at-dc-notes' }, warn, h('p', { class: 'mod-note' }, t('at.decor.hint'))), done));
  const sayChars = clean => {
    const chars = unsupportedIn(clean);
    warn.textContent = chars.length ? t('at.decor.chars', { chars: chars.join(' ') }) : '';
  };
  function change() {
    const clean = cleanDecor(ctx.state);
    sayChars(clean);
    opts.change(clean);
    pane.refresh(clean);
  }
  const modal = openModal({ container: opts.container, section, inertTargets: opts.inertTargets, first: tabs[0].button, cancel: null });
  wireTabs(tabs, opts.startTab).button.focus();
  sayChars(cleanDecor(ctx.state));
  done.addEventListener('click', () => modal.done(null));
  pane.refresh(cleanDecor(ctx.state), 0);
  return modal.result.then(value => { pane.close(); return value; });
}

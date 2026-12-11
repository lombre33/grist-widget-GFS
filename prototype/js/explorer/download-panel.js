// Le panneau du « Télécharger en ZIP » (demande du porteur du 10/12), dans l'explorateur : le même panneau que la liste d'import (js/explorer/import-list.js),
// en bas à droite de la liste. Il dit où en est la tâche (js/files/downloads.js) : « Préparation du ZIP · 3 sur 12 » avec une barre et le fichier en cours, et
// « Annuler » ; quand des fichiers n'ont pas pu être lus, il dit lesquels et pourquoi, et offre ce qui reste à faire (télécharger ce qui est prêt, réessayer,
// annuler) : jamais une phrase seule. Il ne fait que montrer l'état de la tâche ; la tâche continue explorateur fermé, et le panneau la retrouve à sa
// réouverture.

import { h } from '../ui/dom.js';

const SHOWN_FAILED = 4;

export class DownloadPanel {
  #opts;
  #root;

  // opts : { host (l'élément qui le porte), jobs (js/files/downloads.js), t(clé, variables), focus() (rend le clavier à la liste quand le panneau disparaît) }
  constructor(opts) {
    this.#opts = opts;
    this.#root = h('section', { class: 'dl', hidden: true, dataset: { fk: 'download-panel' } });
    opts.host.append(this.#root);
    opts.jobs.onChange(() => this.render());
  }

  #button(key, label, run, primary = false) {
    return h('button', { type: 'button', class: `btn sm${primary ? ' primary' : ''}`, dataset: { fk: key }, on: { click: run } }, label);
  }

  #title(state) {
    const { t } = this.#opts;
    if (state.single) return t(state.phase === 'reading' ? 'zip.one.running' : 'zip.one.failedTitle', { name: state.name });
    if (state.phase === 'reading') return t('zip.running', { done: state.done, n: state.total });
    if (state.phase === 'building') return t('zip.building');
    if (state.phase === 'partial') return t('zip.partial', { ready: state.ready, n: state.total });
    return t('zip.failedTitle');
  }

  // Les fichiers qui n'ont pas pu être lus : les premiers, avec leur raison ; le nombre des autres.
  #failures(state) {
    const { t } = this.#opts;
    if (!state.failed.length) return [];
    const rows = state.failed.slice(0, SHOWN_FAILED).map(item => h('li', { class: 'dl-fail', title: item.path },
      h('span', { class: 'dl-name' }, item.path.split('/').pop()), h('span', { class: 'dl-state' }, item.text)));
    const more = state.failed.length - SHOWN_FAILED;
    return [h('ul', { class: 'dl-list dl-failed' }, ...rows, ...(more > 0 ? [h('li', { class: 'dl-fail dl-state' }, t('zip.failedMore', { n: more }))] :
      []))];
  }

  // Ce que chaque état propose (jamais une phrase seule).
  #body(state) {
    const { t, jobs } = this.#opts;
    if (state.phase === 'reading') {
      // un seul document : la barre n'a pas de fin à montrer (indéterminée)
      const bar = state.single ? { 'aria-label': this.#title(state) } : { max: state.total, value: state.done, 'aria-label': this.#title(state) };
      return [h('progress', { class: 'dl-bar', ...bar }),
        h('span', { class: 'dl-state dl-current' }, state.current)];
    }
    if (state.phase === 'building') return [h('span', { class: 'dl-state' }, t('zip.buildingText'))];
    const buttons = state.phase === 'partial' ?
      [this.#button('zip-deliver', t('zip.deliverReady', { n: state.ready }), () => void jobs.deliverReady(), true), this.#button('zip-retry', t('zip.retry'),
        () => void jobs.retry()), this.#button('zip-cancel', t('zip.cancel'), () => jobs.cancel())] :
      state.phase === 'failed' ? [this.#button('zip-retry', t('zip.retry'), () => void jobs.retry(), true),
        this.#button('zip-cancel', t('zip.close'), () => jobs.cancel())] :
        [this.#button('zip-rebuild', t('zip.retry'), () => void jobs.rebuild(), true), this.#button('zip-cancel', t('zip.cancel'), () => jobs.cancel())];
    const lead = state.phase === 'buildFailed' ? [h('span', { class: 'dl-state dl-warn' }, state.error || t('zip.err.build'))] : [];
    return [...lead, ...this.#failures(state), h('div', { class: 'dl-actions' }, ...buttons)];
  }

  render() {
    const { t, jobs } = this.#opts;
    const state = jobs.state;
    const active = this.#root.ownerDocument.activeElement;
    const held = active && this.#root.contains(active) ? active.dataset.fk : null;
    this.#root.hidden = !state;
    this.#root.replaceChildren();
    if (!state) { if (held) this.#opts.focus(); return; }
    this.#root.setAttribute('aria-label', t(state.single ? 'zip.one.region' : 'zip.region'));
    this.#root.append(h('header', { class: 'dl-head' }, h('h2', { class: 'dl-title', 'aria-live': 'polite' }, this.#title(state)),
      state.phase === 'reading' ? this.#button('zip-cancel', t('zip.cancel'), () => jobs.cancel()) : null),
    h('div', { class: 'dl-body' }, ...this.#body(state)));
    if (!held) return;
    const again = this.#root.querySelector(`[data-fk="${held}"]`);
    if (again) again.focus(); else this.#opts.focus();
  }
}

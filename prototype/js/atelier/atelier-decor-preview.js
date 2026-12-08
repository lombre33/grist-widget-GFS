// L'aperçu de la fenêtre « Numéros, filigrane et infos » (lot 2) : une page du document final dessinée par le moteur avec ses repères, et de quoi passer d'une
// page à l'autre. Le dessin est demandé un instant après le dernier réglage (on tape sans que chaque lettre en fasse un), la demande d'avant est annulée, et
// une réponse qui arrive trop tard est jetée (le bitmap fermé). Quand le dessin échoue, la fenêtre le dit : les réglages ne sont pas perdus pour autant.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const DELAY_MS = 250;

export class PreviewPane {
  #o;
  #at = 0;
  #job = null;
  #timer = null;
  #closed = false;
  #decor = null;

  // opts : { t, count() -> le nombre de pages du document, preview(decor, at) -> { promise, cancel } }
  constructor(opts) {
    this.#o = opts;
    const { t } = opts;
    const nav = (key, glyph) => h('button', { type: 'button', class: 'btn sm at-ib2', title: t(`at.decor.${key}`), 'aria-label': t(`at.decor.${key}`),
      dataset: { fk: `at-dc-${key}` } }, icon(glyph));
    this.canvas = h('canvas', { class: 'at-dc-canvas', hidden: true, role: 'img', 'aria-label': t('at.decor.preview') });
    this.message = h('p', { class: 'at-dc-msg mod-note', 'aria-live': 'polite' }, t('at.decor.previewLoading'));
    this.prev = nav('prev', 'chev-left');
    this.next = nav('next', 'chev-right');
    this.where = h('span', { class: 'at-dc-where', 'aria-live': 'polite' });
    this.prev.addEventListener('click', () => this.go(this.#at - 1));
    this.next.addEventListener('click', () => this.go(this.#at + 1));
    this.element = h('div', { class: 'at-dc-side' }, h('div', { class: 'at-dc-sheet' }, this.canvas, this.message),
      h('div', { class: 'at-dc-pager' }, this.prev,
      this.where, this.next));
  }

  go(at) {
    this.#at = at;
    this.refresh(this.#decor, 0);
  }

  // Les réglages ont changé : un nouvel aperçu, un instant après (tout de suite avec `delay` 0).
  refresh(decor, delay = DELAY_MS) {
    this.#decor = decor;
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#run(), delay);
  }

  close() {
    this.#closed = true;
    if (this.#timer !== null) clearTimeout(this.#timer);
    if (this.#job) this.#job.cancel();
  }

  #say(text) {
    this.canvas.hidden = true;
    this.message.hidden = false;
    this.message.textContent = text;
  }

  async #run() {
    this.#timer = null;
    const { t, count, preview } = this.#o;
    const n = Math.max(0, count());
    this.#at = Math.max(0, Math.min(this.#at, n - 1));
    this.where.textContent = n ? t('at.decor.pageOf', { n: this.#at + 1, total: n }) : '';
    this.prev.disabled = this.#at <= 0;
    this.next.disabled = this.#at >= n - 1;
    if (this.#job) this.#job.cancel();
    this.#job = null;
    if (!n) { this.#say(t('at.decor.previewNone')); return; }
    const job = preview(this.#decor, this.#at);
    this.#job = job;
    const got = await job.promise;
    if (this.#closed || this.#job !== job) { if (got) got.bitmap.close(); return; }
    if (!got) { this.#say(t('at.decor.previewFailed')); return; }
    this.canvas.width = got.w;
    this.canvas.height = got.h;
    this.canvas.getContext('2d').drawImage(got.bitmap, 0, 0);
    got.bitmap.close();
    this.canvas.hidden = false;
    this.message.hidden = true;
  }
}

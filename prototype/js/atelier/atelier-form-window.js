// La fenêtre « Remplir le formulaire » de l'atelier PDF (lot 4c, demande du porteur : « formulaire » parmi les modifications du lot 4). Une fenêtre sur la base
// commune
// (js/ui/modal.js) : la page au milieu, avec ses champs posés dessus (js/atelier/atelier-form-stage.js) ; on clique dans un champ et on tape, Tab passe au
//   suivant ; « Terminé » en bas. Pas d'« Annuler » de fenêtre : chaque geste se garde tout de suite (règle absolue du porteur : un texte tapé n'est jamais
//   perdu) et « Annuler » de l'atelier défait toute la séance d'un coup. Échap ferme comme « Terminé ». Le PDF d'origine ne change pas : à l'enregistrement le
//   formulaire est rempli dans une copie, puis aplati.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { FormStage } from './atelier-form-stage.js';
import { readFields, unwritable } from './atelier-form-model.js';

export const PREVIEW_WIDTH = 1100; // des pixels : de quoi rester net jusqu'au plus grand zoom de la scène

class FormWindow {
  #o;
  #session;
  #stage;
  #refs;
  #modal = null;
  #job = null;
  #generation = 0;
  #said = ''; // une phrase du pied qui reste (« ce champ est en lecture seule ») jusqu'au prochain geste
  #typed = ''; // le texte du champ qui a le curseur

  // opts : { container, inertTargets(), t, name (le document), session (js/atelier/atelier-form-session.js), read(at) -> les champs de la page `at` ({ w, h,
  //   fields } du moteur)
  //   ou null, base(at) -> { promise, cancel } : la page `at` de la ligne telle que le moteur la dessine SANS ses champs remplis, droite, à PREVIEW_WIDTH
  //   pixels ; la promesse
  //   vaut { bitmap, w, h, pw, ph } ou null }
  constructor(opts) {
    this.#o = opts;
    this.#session = opts.session;
  }

  open() {
    const { container, inertTargets } = this.#o;
    this.#build();
    this.#modal = openModal({ container, section: this.#refs.section, inertTargets, first: this.#refs.done, cancel: null, keepOpen: () => false });
    this.#refs.done.addEventListener('click', () => this.#modal.done(null));
    this.#paint();
    void this.#load();
    return this.#modal.result.then(value => { this.#cleanup(); return value; });
  }

  // ---------- le cadre ----------

  #build() {
    const { t, name } = this.#o;
    const session = this.#session;
    this.#stage = new FormStage({ doc: this.#o.container.ownerDocument, t, label: field => this.#label(field), value: field => session.value(field),
      on: { input: (field, value) => this.#fill(field, value), said: text => { this.#said = text; this.#paint(); }, focus: field => this.#focused(field) } });
    const button = (key, glyph, text, click) => h('button', { type: 'button', class: 'btn sm at-ib2', dataset: { fk: `at-fm-${key}` }, title: t(text),
      'aria-label': t(text),
      on: { click } }, icon(glyph));
    const refs = {
      title: h('h2', { id: 'at-fm-title' }, t('at.form')), for: h('span', { class: 'at-dc-for' }, t('at.ed.for', { name })),
      prev: button('prev', 'chev-left', 'at.ed.prev', () => this.#go(-1)), next: button('next', 'chev-right', 'at.ed.next', () => this.#go(1)),
      where: h('span', { class: 'at-dc-where', 'aria-live': 'polite' }),
      zoomOut: button('zoom-out', 'minus', 'at.ed.zoomOut', () => this.#stage.zoomBy(-1)),
        zoomFit: button('zoom-fit', 'fit', 'at.ed.zoomFit', () => this.#stage.zoomFit()),
      zoomIn: button('zoom-in', 'plus', 'at.ed.zoomIn', () => this.#stage.zoomBy(1)),
      warn: h('p', { class: 'mod-note at-dc-warn', 'aria-live': 'polite', dataset: { fk: 'at-fm-warn' } }),
      info: h('p', { class: 'mod-note', 'aria-live': 'polite', dataset: { fk: 'at-fm-note' } }),
      done: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-fm-done' } }, icon('check'), t('at.ed.done')),
    };
    refs.section = h('section', { class: 'mod at-fm', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-fm-title' },
      h('header', { class: 'mod-head at-ed-head' }, h('div', { class: 'at-ed-top' }, refs.title, refs.for, h('span', { class: 'at-grow' }), refs.prev,
        refs.where, refs.next,
        h('span', { class: 'at-sep' }, ''), refs.zoomOut, refs.zoomFit, refs.zoomIn)),
      h('div', { class: 'mod-body at-fm-body' }, this.#stage.element),
      h('footer', { class: 'mod-foot' }, h('div', { class: 'at-dc-notes' }, refs.warn, refs.info), refs.done));
    this.#refs = refs;
  }

  // Le nom d'un champ pour les lecteurs d'écran : son nom dans le PDF (un bouton radio dit aussi son choix).
  #label(field) { return field.kind === 'radio' && field.option ? `${field.name} : ${field.option}` : field.name; }

  // ---------- la page montrée ----------

  // La page de rang `at` de la séance et ses champs : la scène les montre quand ils arrivent ; une réponse arrivée trop tard est jetée.
  async #load() {
    const { t, read, base } = this.#o;
    const turn = ++this.#generation;
    if (this.#job) this.#job.cancel();
    this.#job = null;
    const session = this.#session;
    const page = session.page;
    if (!page) { this.#stage.say(t('at.ed.noPage')); this.#paint(); return; }
    if (page.blank) { this.#none(); return; }
    this.#stage.say(t('at.ed.loading'));
    const job = base(session.at);
    this.#job = job;
    const [got, raw] = await Promise.all([job.promise, Promise.resolve(read(session.at)).catch(() => null)]);
    if (turn !== this.#generation || !this.#modal) { if (got) got.bitmap.close(); return; }
    const data = readFields(raw);
    if (!got || !(got.pw > 0) || !(got.ph > 0) || !data) {
      if (got) got.bitmap.close();
      this.#stage.say(t('at.fm.failed'), [{ text: t('at.engine.retry'), fk: 'at-fm-retry', click: () => void this.#load() }]);
      this.#paint();
      return;
    }
    session.setFields(page.uid, data);
    if (!data.fields.length) { got.bitmap.close(); this.#none(); return; }
    this.#stage.show({ w: got.pw, h: got.ph, bitmap: got.bitmap, fields: data.fields, label: t('at.fm.sheet', { n: session.at + 1 }) });
    this.#stage.fitWidth();
    this.#stage.focusFirst();
    this.#paint();
  }

  // Une page sans champ : une phrase, et le moyen d'ajouter du texte à sa place (« Modifier la page »).
  #none() {
    const { t } = this.#o;
    this.#session.setFields(this.#session.page ? this.#session.page.uid : null, { w: 0, h: 0, fields: [] });
    this.#stage.say(t('at.fm.none'), [{ text: t('at.edit'), fk: 'at-fm-add', click: () => this.#modal.done('edit') }]);
    this.#paint();
  }

  #go(step) {
    if (!this.#session.go(this.#session.at + step)) return;
    this.#said = '';
    this.#typed = '';
    void this.#load();
    this.#paint();
  }

  // ---------- les gestes ----------

  #fill(field, value) {
    this.#said = '';
    this.#typed = typeof value === 'string' ? value : '';
    this.#session.fill(field, value);
    this.#paint();
  }

  #focused(field) {
    this.#said = '';
    this.#typed = typeof this.#session.value(field) === 'string' ? this.#session.value(field) : '';
    this.#paint();
  }

  // ---------- le pied et la barre ----------

  #paint() {
    const { t } = this.#o;
    const session = this.#session;
    const refs = this.#refs;
    refs.where.textContent = session.count ? t('at.ed.pageOf', { n: session.at + 1, total: session.count }) : '';
    refs.prev.disabled = session.at <= 0;
    refs.next.disabled = session.at >= session.count - 1;
    for (const button of [refs.zoomOut, refs.zoomFit, refs.zoomIn]) button.disabled = !this.#stage.size;
    refs.warn.textContent = unwritable(this.#typed) ? t('at.fm.chars') : '';
    const count = session.filledCount;
    refs.info.textContent = this.#said || (count ? `${t('at.fm.count', { n: count })} ${t('at.fm.flat')}` : t('at.fm.hint'));
  }

  #cleanup() {
    this.#generation++;
    if (this.#job) this.#job.cancel();
    this.#stage.close();
    this.#modal = null;
  }
}

export function openFormWindow(opts) {
  return new FormWindow(opts).open();
}

// La fenêtre « Modifier le texte » de l'atelier PDF (lot 4d, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu déjà
// présent »). La page est montrée comme le moteur l'écrira, avec une boîte par ligne de texte ; à droite, la liste des lignes (elle sert au clavier, et aux
// petites pages où le texte est minuscule), et sous elle le champ où la ligne choisie se réécrit : chaque lettre tapée est gardée aussitôt (règle absolue du
// porteur : un texte tapé n'est jamais perdu), et la page se redessine peu après. Le moteur dit, pour chaque ligne réécrite, ce que la personne doit savoir
//   (une police voisine, un caractère remplacé, une ligne qui dépasse). Une fenêtre sur la base commune (js/ui/modal.js) ; « Terminé » en bas ; « Annuler » et
//   « Rétablir » défont et refont les gestes de la séance un à un. Ce que les lignes grisées disent est la raison pour laquelle elles ne se réécrivent pas :
//   grisées, jamais cachées. Lot 4d-2 : « Par paragraphe » (au départ) ou « Par ligne » choisit ce que la liste et la page montrent ; un paragraphe se réécrit
//   d'une pièce, Maj + Entrée y coupe une ligne à la main, et le moteur le recoupe à la largeur d'origine.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { RetextStage } from './atelier-retext-stage.js';
import { ALIGNS, REASONS, changedCount, isPara } from './atelier-retext-model.js';
import { MODES } from './atelier-retext-session.js';

export const PREVIEW_WIDTH = 1100; // des pixels : de quoi rester net jusqu'au plus grand zoom de la scène
const REFRESH_MS = 350; // la page ne se redessine pas à chaque lettre
const ALIGN_GLYPH = Object.freeze({ left: 'align-left', center: 'align-center', right: 'align-right' });

class RetextWindow {
  #o;
  #session;
  #stage;
  #refs;
  #modal = null;
  #job = null;
  #generation = 0;
  #timer = null;
  #said = '';

  // opts : { container, inertTargets(), t, name (le document), session (js/atelier/atelier-retext-session.js), base(at) -> { promise, cancel } : la page `at`
  //   de la ligne telle que
  //   le moteur l'écrit (retouches faites, sans les ajouts), droite, à PREVIEW_WIDTH pixels ; la promesse vaut { bitmap, w, h, pw, ph, retexts } ou null,
  //   read(at) -> Promise<{ w, h, mismatch, lines } | null> : les lignes de la page, rotated(at) -> la page est tournée dans l'atelier }
  constructor(opts) {
    this.#o = opts;
    this.#session = opts.session;
  }

  open() {
    const { container, inertTargets } = this.#o;
    this.#build();
    this.#modal = openModal({ container, section: this.#refs.section, inertTargets, first: this.#refs.done, cancel: null, keepOpen: () => this.#escape() });
    this.#refs.done.addEventListener('click', () => this.#close());
    this.#refs.section.addEventListener('keydown', event => this.#key(event));
    this.#paint();
    void this.#load();
    return this.#modal.result.then(value => { this.#cleanup(); return value; });
  }

  // ---------- le cadre ----------

  #button(key, glyph, text, click) {
    const { t } = this.#o;
    return h('button', { type: 'button', class: 'btn sm at-ib2', dataset: { fk: `at-rt-${key}` }, title: t(text), 'aria-label': t(text), on: { click } },
      icon(glyph));
  }

  #build() {
    const { t, name } = this.#o;
    const stage = new RetextStage({ doc: this.#o.container.ownerDocument, t, on: { choose: key => this.#choose(key, false) } });
    this.#stage = stage;
    const refs = {
      title: h('h2', { id: 'at-rt-title' }, t('at.rt.title')), for: h('span', { class: 'at-dc-for' }, t('at.ed.for', { name })),
      prev: this.#button('prev', 'chev-left', 'at.ed.prev', () => this.#go(-1)), next: this.#button('next', 'chev-right', 'at.ed.next', () => this.#go(1)),
      where: h('span', { class: 'at-dc-where', 'aria-live': 'polite' }),
      zoomOut: this.#button('zoom-out', 'minus', 'at.ed.zoomOut', () => this.#zoom(-1)),
        zoomFit: this.#button('zoom-fit', 'fit', 'at.ed.zoomFit', () => this.#zoom(0)),
      zoomIn: this.#button('zoom-in', 'plus', 'at.ed.zoomIn', () => this.#zoom(1)),
      undo: this.#button('undo', 'undo', 'at.ed.undo', () => this.#undo(false)), redo: this.#button('redo', 'redo', 'at.ed.redo', () => this.#undo(true)),
      warn: h('p', { class: 'mod-note at-dc-warn', 'aria-live': 'polite' }), info: h('p', { class: 'mod-note', 'aria-live': 'polite' }),
      done: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-rt-done' } }, icon('check'), t('at.ed.done')),
      count: h('span', { class: 'at-ed-label at-rt-count', 'aria-live': 'polite' }),
      modes: MODES.map(value => h('button', { type: 'button', class: 'btn sm at-ed-seg at-rt-mode', dataset: { fk: `at-rt-mode-${value}`, mode: value },
        'aria-pressed': 'false' },
        t(`at.rt.mode.${value}`))),
        list: h('ul', { class: 'at-rt-list', role: 'listbox', 'aria-label': t('at.rt.lines'),
        dataset: { fk: 'at-rt-list' } }),
      field: h('textarea', { class: 'at-rt-field', rows: 2, spellcheck: 'false', 'aria-label': t('at.rt.field'), dataset: { fk: 'at-rt-field' } }),
      original: h('p', { class: 'mod-note at-rt-original' }), note: h('p', { class: 'mod-note at-rt-note', 'aria-live': 'polite',
        dataset: { fk: 'at-rt-note' } }),
      revert: h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'at-rt-revert' }, title: t('at.rt.revert'), 'aria-label': t('at.rt.revert') },
        t('at.rt.revertShort')),
    };
    refs.aligns = ALIGNS.map(value => h('button', { type: 'button', class: 'btn sm at-ed-seg', dataset: { fk: `at-rt-align-${value}`, align: value },
      'aria-pressed': 'false',
      title: t(`at.rt.align.${value}`), 'aria-label': t(`at.rt.align.${value}`) }, icon(ALIGN_GLYPH[value])));
    refs.modeRow = h('div', { class: 'at-ed-row at-rt-modes', role: 'group', 'aria-label': t('at.rt.mode') }, ...refs.modes);
    refs.alignRow = h('div', { class: 'at-ed-row', role: 'group', 'aria-label': t('at.rt.align') }, ...refs.aligns);
    refs.fieldText = h('span', {}, t('at.rt.field'));
    refs.edit = h('div', { class: 'at-rt-edit' }, h('label', { class: 'at-ed-label' }, refs.fieldText, refs.field), refs.original,
      h('div', { class: 'at-rt-tools' }, refs.alignRow, refs.revert), refs.note);
    refs.side = h('aside', { class: 'at-rt-side', 'aria-label': t('at.rt.lines') },
      refs.modeRow, h('div', { class: 'at-rt-head' }, refs.count),
      refs.list, refs.edit);
    refs.section = h('section', { class: 'mod at-ed at-rt', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-rt-title' },
      h('header', { class: 'mod-head at-ed-head' }, h('div', { class: 'at-ed-top' }, refs.title, refs.for, h('span', { class: 'at-grow' }), refs.prev,
        refs.where, refs.next,
        h('span', { class: 'at-sep' }, ''), refs.zoomOut, refs.zoomFit, refs.zoomIn, h('span', { class: 'at-sep' }, ''), refs.undo, refs.redo)),
      h('div', { class: 'mod-body at-ed-body at-rt-body' }, stage.element, refs.side),
      h('footer', { class: 'mod-foot' }, h('div', { class: 'at-dc-notes' }, refs.warn, refs.info), refs.done));
    refs.field.addEventListener('input', () => this.#typed());
    refs.field.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); this.#focusRow(this.#session.selected); } });
    refs.revert.addEventListener('click', () => this.#revert());
    refs.aligns.forEach(button => button.addEventListener('click', () => this.#align(button.dataset.align)));
    refs.modes.forEach(button => button.addEventListener('click', () => this.#mode(button.dataset.mode)));
    refs.list.addEventListener('click', event => { const row = event.target.closest('[data-key]'); if (row) this.#choose(row.dataset.key, false); });
    refs.list.addEventListener('keydown', event => this.#listKey(event));
    this.#refs = refs;
  }

  // ---------- la page montrée ----------

  // La page de rang `at`, dessinée par le moteur avec ses retouches, et ses lignes lues : la scène et la liste s'en servent quand elles arrivent ; une réponse
  // trop tardive est jetée.
  async #load() {
    const { t, read, base } = this.#o;
    const turn = ++this.#generation;
    if (this.#job) this.#job.cancel();
    this.#job = null;
    const session = this.#session;
    const page = session.page;
    if (!page) { this.#stage.say(t('at.rt.noPage')); this.#paint(); return; }
    if (page.blank) { this.#nothing(); return; }
    this.#stage.say(t('at.rt.loading'));
    const uid = page.uid;
    const job = base(session.at);
    this.#job = job;
    const [got, data] = await Promise.all([job.promise, session.read === undefined ? read(session.at) : Promise.resolve(session.read)]);
    if (turn !== this.#generation || !this.#modal) { if (got) got.bitmap.close(); return; }
    if (session.read === undefined && data) session.setRead(uid, data);
    if (!got || !(got.pw > 0) || !data) {
      if (got) got.bitmap.close(); this.#stage.say(t('at.rt.failed'), [{ text: t('at.engine.retry'), fk: 'at-rt-retry', click: () => void this.#load() }]);
      this.#paint(); return; }
    session.setReport(uid, got.retexts);
    this.#show(got);
    this.#paint();
  }

  #show(got) {
    const { t } = this.#o;
    this.#stage.show({ w: got.pw, h: got.ph, bitmap: got.bitmap, label: t('at.rt.sheet', { n: this.#session.at + 1 }) });
  }

  // Une page sans texte à modifier (une page vierge) ou que le moteur ne sait pas lire : la phrase, et le moyen d'ajouter du texte quand même. (Une page lue
  // qui n'a pas de lignes le dit dans la colonne de droite : `#paintEditor`.)
  #nothing() {
    const { t } = this.#o;
    const mismatch = Boolean(this.#session.read && this.#session.read.mismatch);
    this.#stage.say(t(mismatch ? 'at.rt.mismatch' : 'at.rt.noText'), [{ text: t('at.rt.noTextButton'), fk: 'at-rt-add',
      click: () => this.#modal.done('edit') }]);
    this.#paint();
  }

  // Le texte vient d'être tapé : il est déjà dans le plan et le brouillon ; la page se redessine dans un instant.
  #typed() {
    this.#session.type(this.#refs.field.value);
    this.#paint({ keepField: true });
    this.#later();
  }

  #later() {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => { this.#timer = null; void this.#refresh(); }, REFRESH_MS);
  }

  // La page redessinée avec les retouches du moment (sans recharger les lignes : elles ne changent pas).
  async #refresh() {
    const session = this.#session;
    const page = session.page;
    if (!page || page.blank || !this.#modal) return;
    const turn = ++this.#generation;
    if (this.#job) this.#job.cancel();
    const job = this.#o.base(session.at);
    this.#job = job;
    const got = await job.promise;
    if (turn !== this.#generation || !this.#modal) { if (got) got.bitmap.close(); return; }
    if (!got || !(got.pw > 0)) { if (got) got.bitmap.close(); return; }
    session.setReport(page.uid, got.retexts);
    this.#show(got);
    this.#paint({ keepField: true });
  }

  #go(step) {
    this.#flush();
    if (!this.#session.go(this.#session.at + step)) return;
    this.#said = '';
    void this.#load();
    this.#paint();
  }

  // Une retouche en attente se dessine tout de suite quand on change de page ou de ligne (la frappe, elle, est déjà gardée).
  #flush() {
    if (this.#timer !== null) { clearTimeout(this.#timer); this.#timer = null; }
  }

  #zoom(step) {
    if (step === 0) this.#stage.zoomFit(); else this.#stage.zoomBy(step);
  }

  // ---------- les gestes ----------

  #choose(key, focusField) {
    const session = this.#session;
    this.#flush();
    if (!session.choose(key)) return;
    this.#said = '';
    this.#paint();
    this.#stage.reveal(key);
    if (focusField && !this.#refs.field.disabled) this.#refs.field.focus();
    const line = session.current;
    if (line) this.#refs.info.textContent = this.#o.t(isPara(line) ? 'at.rt.said.chosenPara' : 'at.rt.said.chosen',
      { text: session.textOf(line).slice(0, 60) });
    this.#said = 'chosen';
  }

  #align(value) {
    const button = this.#refs.aligns.find(one => one.dataset.align === value);
    if (button && button.getAttribute('aria-disabled') === 'true') { this.#refs.info.textContent = this.#refs.note.textContent; this.#said = 'why'; return; }
    if (this.#session.align(value)) { this.#paint({ keepField: true }); this.#later(); }
  }

  // « Par paragraphe » / « Par ligne » : la liste et la page montrent autre chose ; sur une page sans paragraphe, le premier est grisé et un clic dit pourquoi.
  #mode(value) {
    const session = this.#session;
    const { t } = this.#o;
    this.#flush();
    if (value === 'para' && !session.hasParas) { this.#refs.info.textContent = t('at.rt.noPara'); this.#said = 'why'; return; }
    if (!session.setMode(value)) return;
    this.#said = 'mode';
    this.#refs.info.textContent = t(`at.rt.said.mode.${value}`);
    this.#paint();
    if (session.selected) this.#stage.reveal(session.selected);
  }

  #revert() {
    if (!this.#session.revert()) return;
    this.#said = 'reverted';
    this.#refs.info.textContent = this.#o.t('at.rt.said.reverted');
    this.#paint();
    this.#later();
  }

  #undo(again) {
    const session = this.#session;
    this.#flush();
    const before = session.at;
    if (!(again ? session.redo() : session.undo())) return;
    this.#said = '';
    if (session.at !== before) void this.#load(); else { this.#paint(); void this.#refresh(); }
  }

  // Échap : la saisie se termine (le focus revient à la liste), puis le choix se défait ; la fenêtre ne se ferme que quand il n'y a plus rien de tel.
  #escape() {
    const session = this.#session;
    const active = this.#refs.section.ownerDocument.activeElement;
    if (active === this.#refs.field) { this.#focusRow(session.selected); return true; }
    if (session.selected) { session.selected = null; this.#paint(); return true; }
    return false;
  }

  #close() {
    this.#flush();
    this.#modal.done(null);
  }

  #cleanup() {
    this.#generation++;
    this.#flush();
    if (this.#job) this.#job.cancel();
    this.#stage.close();
    this.#modal = null;
  }

  // ---------- le clavier ----------

  #key(event) {
    const target = event.target;
    if (target.closest && target.closest('textarea, input')) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const table = [[mod && key === 'z', () => this.#undo(event.shiftKey)], [mod && key === 'y', () => this.#undo(true)], [mod || event.altKey, () => false],
      [key === '+' || key === '=', () => this.#zoom(1)], [key === '-', () => this.#zoom(-1)], [key === '0', () => this.#zoom(0)],
      [key === 'PageUp' || key === 'PageDown', () => this.#go(key === 'PageUp' ? -1 : 1)]];
    const found = table.find(([matches]) => matches);
    if (!found || found[1]() === false) return;
    event.preventDefault();
    event.stopPropagation();
  }

  // Les flèches vont de ligne en ligne dans la liste, à partir de la ligne qui a le focus (sinon la ligne choisie) ; Entrée met le focus dans le champ de la
  // ligne.
  #listKey(event) {
    const lines = this.#session.lines;
    const focused = event.target.closest && event.target.closest('[data-key]');
    const from = focused ? focused.dataset.key : this.#session.selected;
    const at = lines.findIndex(line => line.key === from);
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move !== undefined && lines.length) {
      event.preventDefault();
      event.stopPropagation();
      const next = lines[Math.max(0, Math.min(lines.length - 1, at < 0 ? (move > 0 ? 0 : lines.length - 1) : at + move))];
      this.#choose(next.key, false);
      this.#focusRow(next.key);
    } else if (event.key === 'Enter' && at >= 0 && !this.#refs.field.disabled) {
      event.preventDefault();
      event.stopPropagation();
      if (lines[at].key !== this.#session.selected) this.#choose(lines[at].key, false);
      this.#refs.field.focus();
    }
  }

  #focusRow(key) {
    const row = key && this.#refs.list.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (row) row.focus({ preventScroll: false }); else this.#refs.list.querySelector('[data-key]')?.focus();
  }

  // ---------- ce qui se voit ----------

  #warnText(status) {
    const { t } = this.#o;
    if (!status) return '';
    if (status.status === 'skipped') return t({ changed: 'at.rt.skip.changed', shared: 'at.rt.skip.shared' }[status.reason] || 'at.rt.skip.other');
    return status.warns.map(name => t(`at.rt.warn.${name}`)).join(' ');
  }

  // Une ligne de la liste : son texte (celui tapé, sinon celui du PDF), « modifiée » ou « grisée ».
  #row(line, first) {
    const { t } = this.#o;
    const session = this.#session;
    const shown = session.textOf(line) || '—';
    const chosen = line.key === session.selected;
    const tag = session.changed(line) ? h('span', { class: 'at-rt-tag' }, t('at.rt.changed')) :
      (line.editable ? (isPara(line) ? h('span', { class: 'at-rt-tag is-para' }, t('at.rt.paraTag', { n: line.count })) : null) :
        h('span', { class: 'at-rt-tag is-off' }, t('at.rt.off')));
    return h('li', { role: 'none' }, h('button', { type: 'button', role: 'option',
      class: `at-rt-row${line.editable ? '' : ' is-off'}${chosen ? ' is-selected' : ''}`,
      'aria-selected': String(chosen), 'aria-label': t(isPara(line) ? 'at.rt.rowPara' : 'at.rt.row', { text: shown }),
        dataset: { key: line.key, fk: 'at-rt-row' }, tabindex: chosen ||
        (!session.selected && first) ? '0' : '-1' },
    h('span', { class: 'at-rt-text' }, shown), tag));
  }

  #paintList() {
    const lines = this.#session.lines;
    this.#refs.list.replaceChildren(...lines.map(line => this.#row(line, line === lines[0])));
  }

  // Les trois alignements : celui de la retouche pressé ; le centre et la droite grisés quand la ligne n'est pas d'un seul morceau (un clic dit pourquoi : la
  // note).
  #paintAligns(line, entry) {
    const off = !line || !line.editable;
    const alignable = Boolean(line && line.editable && line.oneOp && !isPara(line));
    this.#refs.aligns.forEach(button => {
      const value = button.dataset.align;
      button.setAttribute('aria-pressed', String(Boolean(line) && (entry ? entry.align : 'left') === value));
      grey(button, (!alignable && value !== 'left') || off);
    });
  }

  // La phrase sous le champ : ce que le moteur a dit de la retouche, et pourquoi la ligne est grisée ou l'alignement indisponible.
  #noteFor(line, entry) {
    const { t } = this.#o;
    const session = this.#session;
    let note = '';
    if (!line) note = t('at.rt.pick');
    else if (!line.editable) note = t(`at.rt.why.${REASONS.includes(line.reason) ? line.reason : 'codes'}`);
    else if (isPara(line)) note = t('at.rt.alignPara');
    else if (!line.oneOp) note = t('at.rt.alignOff');
    const warn = line && entry ? this.#warnText(session.status) : '';
    // le rappel d'un paragraphe cède la place à l'avertissement : la colonne est petite
    return [warn, isPara(line) && warn ? '' : note].filter(Boolean).join(' ');
  }

  #paintEditor(keepField) {
    const { t } = this.#o;
    const session = this.#session;
    const refs = this.#refs;
    const line = session.current;
    const entry = session.entry;
    const retouched = session.retouched;
    refs.field.disabled = !line || !line.editable;
    refs.field.rows = isPara(line) ? 3 : 2;
    refs.fieldText.textContent = t(isPara(line) ? 'at.rt.fieldPara' : 'at.rt.field');
    refs.field.setAttribute('aria-label', refs.fieldText.textContent);
    if (!keepField) refs.field.value = line ? session.textOf(line) : '';
    refs.original.textContent = retouched && line ? t('at.rt.original', { text: line.text }) : '';
    refs.original.title = retouched && line ? line.text : '';
    refs.original.hidden = !(retouched && line);
    this.#paintAligns(line, entry);
    grey(refs.revert, !retouched);
    if (!session.lines.length && session.read) { this.#noLines(); return; }
    refs.note.textContent = this.#noteFor(line, entry);
  }

  // Une page lue qui n'a aucune ligne (un scan, un texte que le moteur ne sait pas lire) : la phrase et le bouton qui ouvre « Modifier la page » à la place.
  #noLines() {
    const { t } = this.#o;
    const mismatch = this.#session.read.mismatch;
    this.#refs.note.replaceChildren(t(mismatch ? 'at.rt.mismatch' : 'at.rt.noText'), ' ',
      h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'at-rt-add' },
      on: { click: () => this.#modal.done('edit') } }, t('at.rt.noTextButton')));
  }

  // Ce qu'il y a dans la liste : « 3 lignes, dont 1 modifiée » ; par paragraphe : « 2 paragraphes et 4 lignes, 1 retouche ».
  #countText() {
    const { t } = this.#o;
    const session = this.#session;
    const changed = changedCount(session.edits);
    if (session.mode === 'line' || !session.hasParas) {
      return changed ? t('at.rt.countChanged', { n: session.lines.length, m: changed }) : t('at.rt.count', { n: session.lines.length });
    }
    const { paras, lines } = session.counts;
    const base = lines ? t('at.rt.countPara', { p: paras, l: lines }) : t('at.rt.countParaOnly', { p: paras });
    return changed ? `${base}, ${t('at.rt.edits', { m: changed })}` : base;
  }

  // Les deux façons de choisir : celle qui est en cours est pressée ; « Par paragraphe » est grisé quand la page n'a aucun paragraphe.
  #paintModes() {
    const session = this.#session;
    const on = session.hasParas ? session.mode : 'line';
    this.#refs.modes.forEach(button => {
      const value = button.dataset.mode;
      button.setAttribute('aria-pressed', String(value === on));
      grey(button, value === 'para' && !session.hasParas);
    });
  }

  #paint({ keepField = false } = {}) {
    const { t } = this.#o;
    const session = this.#session;
    const refs = this.#refs;
    if (!refs) return;
    grey(refs.undo, !session.canUndo);
    grey(refs.redo, !session.canRedo);
    grey(refs.prev, session.at <= 0);
    grey(refs.next, session.at >= session.count - 1);
    refs.where.textContent = session.count ? t('at.ed.pageOf', { n: session.at + 1, total: session.count }) : '';
    refs.warn.textContent = this.#o.rotated(session.at) ? t('at.ed.rotated') : '';
    refs.count.textContent = this.#countText();
    this.#paintModes();
    if (!this.#said) refs.info.textContent = t('at.rt.hint');
    const focusRow = this.#refs.section.ownerDocument.activeElement && this.#refs.list.contains(this.#refs.section.ownerDocument.activeElement);
    const keep = focusRow ? session.selected : null;
    this.#paintList();
    this.#paintEditor(keepField);
    this.#stage.mark(session.lines, session.selected, session.changedKeys);
    if (keep) this.#focusRow(keep);
  }
}

// Un bouton grisé : jamais masqué, il garde son rôle et un clic dit pourquoi.
const grey = (node, off) => { node.setAttribute('aria-disabled', String(off)); node.classList.toggle('is-off', off); };

// Ouvre la fenêtre ; rend une promesse, tenue à sa fermeture : 'edit' quand la personne demande à ajouter du texte (« Modifier la page »), sinon null.
export function openRetextWindow(opts) {
  return new RetextWindow(opts).open();
}

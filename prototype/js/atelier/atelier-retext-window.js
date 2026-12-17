// La fenêtre « Modifier le texte » de l'atelier PDF (lot 4d, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu déjà
// présent »). Lot 4d-3 (retour du 09/12 : « juste avoir le curseur dans le texte que l'on veut modifier, comme un document modifiable classiquement, sans le
// volet à droite ») : la page est montrée comme le moteur l'écrira, avec une boîte autour de chaque texte ; un clic dans un texte agrandit la page dessus et y
// pose le curseur, et l'on écrit. Chaque lettre tapée est gardée aussitôt (règle absolue du porteur : un texte tapé n'est jamais perdu), et la page se
// redessine quand on s'arrête ou qu'on quitte le texte. En haut, une barre : « Par paragraphe » ou « Par ligne », l'alignement, « Remettre l'original » ; en
// bas, la phrase de ce que le moteur a dit (une police voisine, un caractère remplacé, un texte qui dépasse) ou de pourquoi un texte est grisé : grisés, jamais
// cachés. Une fenêtre sur la base commune (js/ui/modal.js) ; « Terminé » en bas ; « Annuler » et « Rétablir » défont et refont les gestes de la séance un à un.
// Un paragraphe se réécrit d'une pièce, Entrée y coupe une ligne à la main, et le moteur le recoupe à la largeur d'origine ; une ligne, elle, se termine par
// Entrée.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { RetextStage } from './atelier-retext-stage.js';
import { ALIGNS, REASONS, changedCount, isPara, rewritten, retextsOf, rivalsOf } from './atelier-retext-model.js';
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
  #reporting = 0; // le rang du dernier rapport demandé pendant la frappe
  #reportJob = null;
  #timer = null;
  #said = ''; // la phrase d'un geste (« Texte d'origine rétabli »…), jusqu'au geste suivant

  // opts : { container, inertTargets(), t, name (le document), session (js/atelier/atelier-retext-session.js), base(at, retexts?) -> { promise, cancel } : la
  //   page `at`
  //   de la ligne telle que le moteur l'écrit (retouches faites, ou `retexts` quand il est donné ; sans les ajouts), droite, à PREVIEW_WIDTH pixels ; la
  //   promesse
  //   vaut { bitmap, w, h, pw, ph, retexts } ou null, read(at) -> Promise<{ w, h, mismatch, lines } | null> : les lignes de la page, rotated(at) -> la page est
  //   tournée dans l'atelier }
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
    this.#stage = new RetextStage({ doc: this.#o.container.ownerDocument, t, label: unit => this.#nameOf(unit),
      on: { choose: (key, point) => this.#choose(key, point), step: (key, move) => this.#step(key, move), input: value => this.#typed(value),
        blur: () => this.#left(), key: event => this.#editorKey(event), move: (key, offset) => this.#moved(key, offset),
        nudge: (key, dx, dy) => this.#nudged(key, dx, dy) } });
    const refs = {
      title: h('h2', { id: 'at-rt-title' }, t('at.rt.title')), for: h('span', { class: 'at-dc-for' }, t('at.ed.for', { name })),
      prev: this.#button('prev', 'chev-left', 'at.ed.prev', () => this.#go(-1)), next: this.#button('next', 'chev-right', 'at.ed.next', () => this.#go(1)),
      where: h('span', { class: 'at-dc-where', 'aria-live': 'polite' }),
      zoomOut: this.#button('zoom-out', 'minus', 'at.ed.zoomOut', () => this.#zoom(-1)),
      zoomFit: this.#button('zoom-fit', 'fit', 'at.ed.zoomFit', () => this.#zoom(0)),
      zoomIn: this.#button('zoom-in', 'plus', 'at.ed.zoomIn', () => this.#zoom(1)),
      undo: this.#button('undo', 'undo', 'at.ed.undo', () => this.#undo(false)), redo: this.#button('redo', 'redo', 'at.ed.redo', () => this.#undo(true)),
      warn: h('p', { class: 'mod-note at-dc-warn', 'aria-live': 'polite' }),
      info: h('p', { class: 'mod-note at-rt-info', 'aria-live': 'polite', dataset: { fk: 'at-rt-note' } }),
      done: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-rt-done' } }, icon('check'), t('at.ed.done')),
      count: h('span', { class: 'at-ed-label at-rt-count', 'aria-live': 'polite', dataset: { fk: 'at-rt-count' } }),
      modes: MODES.map(value => h('button', { type: 'button', class: 'btn sm at-ed-seg at-rt-mode', dataset: { fk: `at-rt-mode-${value}`, mode: value },
        'aria-pressed': 'false', on: { click: () => this.#mode(value) } }, t(`at.rt.mode.${value}`))),
      aligns: ALIGNS.map(value => h('button', { type: 'button', class: 'btn sm at-ed-seg', dataset: { fk: `at-rt-align-${value}`, align: value },
        'aria-pressed': 'false', title: t(`at.rt.align.${value}`), 'aria-label': t(`at.rt.align.${value}`), on: { click: () => this.#align(value) } },
      icon(ALIGN_GLYPH[value]))),
      revert: h('button', { type: 'button', class: 'btn sm at-rt-revert', dataset: { fk: 'at-rt-revert' }, title: t('at.rt.revert'),
        'aria-label': t('at.rt.revert'),
        on: { click: () => this.#revert() } }, t('at.rt.revertShort')),
    };
    refs.bar = h('div', { class: 'at-rt-bar', role: 'toolbar', 'aria-label': t('at.rt.bar') },
      h('div', { class: 'at-ed-row at-rt-modes', role: 'group', 'aria-label': t('at.rt.mode') }, ...refs.modes),
      h('div', { class: 'at-ed-row', role: 'group', 'aria-label': t('at.rt.align') }, ...refs.aligns), refs.revert, refs.count);
    refs.section = h('section', { class: 'mod at-ed at-rt', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-rt-title' },
      h('header', { class: 'mod-head at-ed-head' }, h('div', { class: 'at-ed-top' }, refs.title, refs.for, h('span', { class: 'at-grow' }), refs.prev,
        refs.where, refs.next,
        h('span', { class: 'at-sep' }, ''), refs.zoomOut, refs.zoomFit, refs.zoomIn, h('span', { class: 'at-sep' }, ''), refs.undo, refs.redo)),
      h('div', { class: 'mod-body at-ed-body at-rt-body' }, refs.bar, this.#stage.element),
      h('footer', { class: 'mod-foot' }, h('div', { class: 'at-dc-notes' }, refs.warn, refs.info), refs.done));
    this.#refs = refs;
  }

  // Le nom d'un texte pour les lecteurs d'écran : « Ligne : … » ou « Paragraphe : … ».
  #nameOf(unit) {
    return this.#o.t(isPara(unit) ? 'at.rt.rowPara' : 'at.rt.row', { text: this.#session.textOf(unit) || '—' });
  }

  // ---------- la page montrée ----------

  // La page de rang `at`, dessinée par le moteur avec ses retouches, et ses lignes lues : la scène s'en sert quand elles arrivent ; une réponse trop tardive
  // est jetée.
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
    this.#stage.fitWidth();
    this.#paint();
  }

  #show(got) {
    const { t } = this.#o;
    this.#stage.show({ w: got.pw, h: got.ph, bitmap: got.bitmap, label: t('at.rt.sheet', { n: this.#session.at + 1 }) });
  }

  // Une page vierge, ou que le moteur ne sait pas lire : la phrase, et le moyen d'ajouter du texte quand même. (Une page lue qui n'a pas de lignes se montre,
  // et le dit en bas : `#infoNodes`.)
  #nothing() {
    const { t } = this.#o;
    const mismatch = Boolean(this.#session.read && this.#session.read.mismatch);
    this.#stage.say(t(mismatch ? 'at.rt.mismatch' : 'at.rt.noText'), [{ text: t('at.rt.noTextButton'), fk: 'at-rt-add',
      click: () => this.#modal.done('edit') }]);
    this.#paint();
  }

  // La page redessinée avec les retouches du moment (sans recharger les lignes : elles ne changent pas).
  async #refresh() {
    const session = this.#session;
    const page = session.page;
    if (!page || page.blank || !this.#modal) return;
    const turn = ++this.#generation;
    this.#reporting++;
    if (this.#job) this.#job.cancel();
    const job = this.#o.base(session.at, this.#blanked());
    this.#job = job;
    const got = await job.promise;
    if (turn !== this.#generation || !this.#modal) { if (got) got.bitmap.close(); return; }
    if (!got || !(got.pw > 0)) { if (got) got.bitmap.close(); return; }
    session.setReport(page.uid, got.retexts);
    this.#show(got);
    this.#paint();
  }

  // Pendant la frappe, la page montre le texte choisi EFFACÉ : le champ posé dessus en porte le texte, et aucune lettre de l'ancien dessin ne dépasse de lui
  // (une police du document plus large que celle du champ). Les retouches à dessiner alors : celles de la page, avec ce texte-là vide ; rien (le dessin
  // ordinaire) hors de la frappe.
  #blanked() {
    const session = this.#session;
    const unit = session.current;
    if (!unit || !unit.editable || this.#stage.editing !== unit.key) return undefined;
    return retextsOf(rewritten(session.edits, unit, '', null, rivalsOf(unit, session.paras)));
  }

  // Pendant la frappe, la page ne change pas (elle montre le texte effacé) mais le moteur dit déjà ce qu'il fera du texte tapé (une police voisine, un texte
  // qui
  // dépasse…) : son rapport est relu, l'image jetée. Hors de la frappe, la page se redessine.
  async #report() {
    const session = this.#session;
    const page = session.page;
    if (!page || page.blank || !this.#modal) return;
    const turn = ++this.#reporting;
    if (this.#reportJob) this.#reportJob.cancel();
    const job = this.#o.base(session.at);
    this.#reportJob = job;
    const got = await job.promise;
    if (got) got.bitmap.close();
    if (!got || turn !== this.#reporting || !this.#modal) return;
    session.setReport(page.uid, got.retexts);
    this.#paint();
  }

  #later() {
    this.#flush();
    this.#timer = setTimeout(() => { this.#timer = null; void (this.#stage.editing ? this.#report() : this.#refresh()); }, REFRESH_MS);
  }

  // Une retouche en attente se dessine tout de suite quand on change de page ou de texte (la frappe, elle, est déjà gardée).
  #flush() {
    if (this.#timer !== null) { clearTimeout(this.#timer); this.#timer = null; }
  }

  #go(step) {
    this.#flush();
    this.#stage.endEdit();
    if (!this.#session.go(this.#session.at + step)) return;
    this.#said = '';
    void this.#load();
    this.#paint();
  }

  #zoom(step) {
    if (step === 0) this.#stage.zoomFit(); else this.#stage.zoomBy(step);
  }

  // ---------- les gestes ----------

  // Un clic (ou Entrée sur une boîte) : le texte se choisit, la page s'agrandit dessus et le curseur y est, à l'endroit cliqué ; un texte grisé se choisit
  // aussi, et le bas de la fenêtre dit pourquoi il ne se modifie pas. Un clic à côté de tout texte ne choisit plus rien.
  #choose(key, point) {
    const session = this.#session;
    this.#flush();
    this.#said = '';
    if (key === null) { session.selected = null; this.#paint(); return; }
    if (!session.choose(key)) return;
    const unit = session.current;
    this.#paint();
    if (!unit || !unit.editable) return;
    this.#stage.editor.setAttribute('aria-label', this.#o.t(isPara(unit) ? 'at.rt.fieldPara' : 'at.rt.field'));
    this.#stage.zoomTo(unit);
    this.#stage.edit(unit, session.textOf(unit), point);
    this.#paint();
    void this.#refresh();
  }

  // Les flèches vont d'un texte au suivant (le focus, sans rien choisir).
  #step(key, move) {
    const lines = this.#session.lines;
    const at = lines.findIndex(line => line.key === key);
    if (at < 0 || !lines.length) return;
    this.#stage.focusBox(lines[Math.max(0, Math.min(lines.length - 1, at + move))].key);
  }

  // Le texte vient d'être tapé : il est déjà dans le plan et le brouillon ; la page se redessine quand la frappe s'arrête (`#left`), son rapport se relit dans
  // un instant.
  #typed(value) {
    this.#said = '';
    this.#session.type(value);
    this.#paint();
    this.#later();
  }

  // Un texte glissé puis lâché (js/atelier/atelier-retext-drag.js) : il est choisi et posé à sa nouvelle place, la page se redessine tout de suite (le double
  // du texte reste à sa place d'ici là) ; « Annuler » le remet.
  #moved(key, offset) {
    const session = this.#session;
    this.#flush();
    if (!session.choose(key) || !session.move(offset)) { this.#stage.drag.clear(); this.#paint(); return; }
    this.#said = this.#o.t('at.rt.said.moved');
    this.#paint();
    void this.#refresh();
  }

  // Une flèche sur la poignée : le texte glisse d'un point (dix avec Maj) ; la page se redessine quand les pas s'arrêtent.
  #nudged(key, dx, dy) {
    const session = this.#session;
    if (!session.choose(key)) return;
    this.#said = '';
    if (session.nudge(dx, dy)) { this.#paint(); this.#later(); }
  }

  // La frappe s'est arrêtée parce que le champ a perdu le curseur (un clic ailleurs, un bouton) : la page se redessine tout de suite.
  #left() {
    this.#flush();
    void this.#refresh();
    this.#paint();
  }

  // Entrée termine la saisie d'une ligne ; dans un paragraphe elle coupe une ligne à la main.
  #editorKey(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || isPara(this.#session.current)) return;
    event.preventDefault();
    event.stopPropagation();
    this.#endEdit();
  }

  // La saisie se termine : le champ disparaît, la page se redessine, le clavier revient sur la boîte du texte.
  #endEdit() {
    const key = this.#stage.editing;
    this.#stage.endEdit();
    this.#left();
    if (key) this.#stage.focusBox(key);
  }

  #align(value) {
    const button = this.#refs.aligns.find(one => one.dataset.align === value);
    if (button && button.getAttribute('aria-disabled') === 'true') { this.#said = this.#alignWhy(); this.#paint(); return; }
    this.#said = '';
    if (this.#session.align(value)) { this.#paint(); this.#later(); }
  }

  // « Par paragraphe » / « Par ligne » : la page montre autre chose ; sur une page sans paragraphe, le premier est grisé et un clic dit pourquoi.
  #mode(value) {
    const session = this.#session;
    const { t } = this.#o;
    this.#flush();
    if (value === 'para' && !session.hasParas) { this.#said = t('at.rt.noPara'); this.#paint(); return; }
    if (!session.setMode(value)) return;
    this.#said = t(`at.rt.said.mode.${value}`);
    this.#paint();
  }

  #revert() {
    if (!this.#session.revert()) return;
    this.#said = this.#o.t('at.rt.said.reverted');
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

  // Échap : le glisser en cours s'annule, ou la saisie se termine (le clavier revient sur la boîte), puis le choix se défait ; la fenêtre ne se ferme que quand
  //   il n'y a plus rien de tel.
  #escape() {
    const session = this.#session;
    if (this.#stage.drag.cancel()) return true; // un texte qu'on tire : Échap le lâche où il était
    if (this.#stage.editing) { this.#endEdit(); return true; }
    if (session.selected) { session.selected = null; this.#said = ''; this.#paint(); return true; }
    return false;
  }

  #close() {
    this.#flush();
    this.#modal.done(null);
  }

  #cleanup() {
    this.#generation++;
    this.#reporting++;
    this.#flush();
    if (this.#job) this.#job.cancel();
    if (this.#reportJob) this.#reportJob.cancel();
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

  // ---------- ce qui se voit ----------

  #warnText(status) {
    const { t } = this.#o;
    if (!status) return '';
    if (status.status === 'skipped') return t({ changed: 'at.rt.skip.changed', shared: 'at.rt.skip.shared' }[status.reason] || 'at.rt.skip.other');
    return status.warns.map(name => t(`at.rt.warn.${name}`)).join(' ');
  }

  // Pourquoi l'alignement demandé n'est pas disponible.
  #alignWhy() {
    const { t } = this.#o;
    const line = this.#session.current;
    if (!line) return t('at.rt.pick');
    if (!line.editable) return t(`at.rt.why.${REASONS.includes(line.reason) ? line.reason : 'codes'}`);
    return t(isPara(line) ? 'at.rt.alignPara' : 'at.rt.alignOff');
  }

  // Les trois alignements : celui de la retouche pressé ; le centre et la droite grisés quand la ligne n'est pas d'un seul morceau (un clic dit pourquoi).
  #paintAligns(line, entry) {
    const off = !line || !line.editable;
    const alignable = Boolean(line && line.editable && line.oneOp && !isPara(line));
    this.#refs.aligns.forEach(button => {
      const value = button.dataset.align;
      button.setAttribute('aria-pressed', String(Boolean(line) && (entry ? entry.align : 'left') === value));
      grey(button, (!alignable && value !== 'left') || off);
    });
  }

  // La phrase du bas, par ordre d'importance : ce que la personne vient de faire, pourquoi le texte choisi est grisé, ce que le moteur dit de la retouche (en
  // rouge), la page sans texte (avec son bouton), sinon ce qu'on peut faire.
  #infoNodes() {
    const { t } = this.#o;
    const session = this.#session;
    const line = session.current;
    const plain = text => ({ nodes: [text], warn: false });
    if (this.#said) return plain(this.#said);
    if (line && !line.editable) return plain(t(`at.rt.why.${REASONS.includes(line.reason) ? line.reason : 'codes'}`));
    const warn = line && session.entry ? this.#warnText(session.status) : '';
    if (warn) return { nodes: [warn], warn: true };
    if (session.read && !session.lines.length) {
      const add = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'at-rt-add' }, on: { click: () => this.#modal.done('edit') } },
        t('at.rt.noTextButton'));
      return { nodes: [t(session.read.mismatch ? 'at.rt.mismatch' : 'at.rt.noText'), ' ', add], warn: false };
    }
    if (this.#stage.editing) return plain(t(isPara(line) ? 'at.rt.hintPara' : 'at.rt.hintLine'));
    return plain(t('at.rt.hint'));
  }

  // Ce qu'il y a sur la page : « 3 lignes, dont 1 modifiée » ; par paragraphe : « 2 paragraphes et 4 lignes, 1 retouche ».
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

  #paint() {
    const { t } = this.#o;
    const session = this.#session;
    const refs = this.#refs;
    if (!refs) return;
    const line = session.current;
    grey(refs.undo, !session.canUndo);
    grey(refs.redo, !session.canRedo);
    grey(refs.prev, session.at <= 0);
    grey(refs.next, session.at >= session.count - 1);
    refs.where.textContent = session.count ? t('at.ed.pageOf', { n: session.at + 1, total: session.count }) : '';
    refs.warn.textContent = this.#o.rotated(session.at) ? t('at.ed.rotated') : '';
    refs.count.textContent = this.#countText();
    this.#paintModes();
    this.#paintAligns(line, session.entry);
    grey(refs.revert, !session.retouched);
    const retouched = session.retouched && line;
    refs.revert.title = retouched ? t('at.rt.original', { text: line.text }) : t('at.rt.revert');
    const info = this.#infoNodes();
    refs.info.replaceChildren(...info.nodes);
    refs.info.classList.toggle('at-dc-warn', info.warn);
    this.#stage.mark(session.lines, session.selected, session.changedKeys);
  }
}

// Un bouton grisé : jamais masqué, il garde son rôle et un clic dit pourquoi.
const grey = (node, off) => { node.setAttribute('aria-disabled', String(off)); node.classList.toggle('is-off', off); };

// Ouvre la fenêtre ; rend une promesse, tenue à sa fermeture : 'edit' quand la personne demande à ajouter du texte (« Modifier la page »), sinon null.
export function openRetextWindow(opts) {
  return new RetextWindow(opts).open();
}

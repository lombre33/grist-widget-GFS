// La page de la fenêtre « Modifier la page » (lot 4 de l'atelier PDF) : l'image de la page, dessinée par le moteur (celui qui fabriquera le PDF), et par-dessus
// un dessin SVG dans le repère de la page (une unité = un point, js/atelier/atelier-edit-draw.js) où la personne trace, choisit, déplace et règle ses ajouts à
// la souris, au doigt et au clavier. La scène ne décide de rien : chaque geste passe par la séance (js/atelier/atelier-edit-session.js), qui le rend au plan et
// au brouillon ; la scène se redessine d'après elle. Le texte se tape dans un champ posé exactement sur lui, dans la même police, à la même taille et à la même
// ligne (le dessin du texte, lui, est celui du PDF : mêmes lignes, mêmes retours à la ligne).

import { h } from '../ui/dom.js';
import { describe, moved, resized, dragged, placed, keepIn, LINE_HEIGHT } from './atelier-edits.js';
import { node, measurer, itemNode, selectionNode, ghostNode, FONT } from './atelier-edit-draw.js';

export const ZOOMS = Object.freeze([1, 1.5, 2, 3, 4]);
const PAD = 10;
const DRAG_PX = 3; // en deçà, un geste reste un clic

export class Stage {
  #o;
  #W = 0;
  #H = 0;
  #k = 1;
  #zoom = 0; // le rang dans ZOOMS
  #measure;
  #drag = null;
  #live = null; // l'ajout tel qu'on le tire, avant d'être posé : { id, edit }
  #ghost = null; // l'ajout qu'on trace, avant d'être posé
  #typing = null; // l'identifiant du texte que le champ écrit
  #watch = null;

  // opts : { doc, t, session, pictures (la réserve d'images posées : js/atelier/atelier-pictures.js), on: { changed() (la séance a changé : le reste de la
  //   fenêtre se
  //   redessine), said(texte) (ce qu'un lecteur d'écran doit entendre) } }
  constructor(opts) {
    this.#o = opts;
    const { doc, t } = opts;
    this.#measure = measurer(doc);
    this.canvas = h('canvas', { class: 'at-ed-base', 'aria-hidden': 'true' });
    this.layer = node(doc, 'svg', { class: 'at-ed-layer', preserveAspectRatio: 'none' });
    this.items = node(doc, 'g');
    this.ghost = node(doc, 'g');
    this.ui = node(doc, 'g');
    this.layer.append(this.items, this.ghost, this.ui);
    this.field = h('textarea', { class: 'at-ed-field', hidden: true, spellcheck: 'false', 'aria-label': t('at.ed.textLabel'), rows: 1 });
    this.sheet = h('div', { class: 'at-ed-sheet', tabindex: '0', role: 'group', hidden: true, dataset: { fk: 'at-ed-sheet' } }, this.canvas, this.layer,
      this.field);
    this.message = h('div', { class: 'at-ed-msg', 'aria-live': 'polite' });
    this.element = h('div', { class: 'at-ed-stage' }, this.sheet, this.message);
    this.#wire();
  }

  get size() { return this.#W ? { w: this.#W, h: this.#H } : null; }
  get zoomLevel() { return ZOOMS[this.#zoom]; }

  #wire() {
    const { layer, field, sheet } = this;
    layer.addEventListener('pointerdown', event => this.#down(event));
    layer.addEventListener('pointermove', event => this.#move(event));
    layer.addEventListener('pointerup', event => this.#up(event));
    layer.addEventListener('pointercancel', () => this.cancelDrag());
    layer.addEventListener('dblclick', event => this.#doubleClick(event));
    layer.addEventListener('focusin', event => this.#focused(event));
    field.addEventListener('input', () => this.#typed());
    field.addEventListener('blur', () => this.#blurred());
    if (typeof ResizeObserver === 'function') {
      this.#watch = new ResizeObserver(() => { if (this.#W) { this.#layout(); this.render(); } });
      this.#watch.observe(this.element);
    }
    sheet.addEventListener('keydown', event => this.#sheetKey(event));
  }

  close() {
    if (this.#watch) this.#watch.disconnect();
  }

  // ---------- la page ----------

  // La page est prête : `w` et `h` en points, `bitmap` l'image dessinée par le moteur (fermée ici une fois recopiée).
  show({ w, h: tall, bitmap }) {
    this.#W = w;
    this.#H = tall;
    this.canvas.width = bitmap.width;
    this.canvas.height = bitmap.height;
    this.canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    this.layer.setAttribute('viewBox', `0 0 ${w} ${tall}`);
    this.sheet.hidden = false;
    this.message.replaceChildren();
    this.#layout();
    this.render();
  }

  // Pas d'image (la page se dessine, ou n'a pas pu l'être) : une phrase à sa place, et un bouton quand on peut réessayer.
  say(text, retry = null) {
    this.#W = 0;
    this.#typing = null;
    this.field.hidden = true;
    this.sheet.hidden = true;
    this.message.replaceChildren(h('p', { class: 'mod-note' }, text),
      ...(retry ? [h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'at-ed-retry' }, on: { click: retry } }, this.#o.t('at.engine.retry'))] : []));
  }

  // ---------- le zoom ----------

  zoomBy(step) {
    this.#zoom = Math.max(0, Math.min(ZOOMS.length - 1, this.#zoom + step));
    this.#relayout();
  }

  zoomFit() {
    this.#zoom = 0;
    this.#relayout();
  }

  #relayout() {
    if (!this.#W) return;
    this.#layout();
    this.render();
  }

  // Les pixels par point : la page entière tient dans la scène au zoom de départ, les autres niveaux l'agrandissent (la scène défile alors).
  #layout() {
    const width = Math.max(60, this.element.clientWidth - PAD * 2);
    const height = Math.max(60, this.element.clientHeight - PAD * 2);
    this.#k = Math.min(width / this.#W, height / this.#H) * ZOOMS[this.#zoom];
    this.sheet.style.width = `${Math.round(this.#W * this.#k)}px`;
    this.sheet.style.height = `${Math.round(this.#H * this.#k)}px`;
    this.sheet.setAttribute('aria-label', this.#o.t('at.ed.sheet', { n: this.#o.session.at + 1 }));
  }

  // ---------- le dessin ----------

  render() {
    if (!this.#W) return;
    const { doc, session } = this.#o;
    this.sheet.dataset.tool = session.tool;
    const active = doc.activeElement;
    const keep = active && this.layer.contains(active) && active.dataset ? active.dataset.id : null;
    const shown = edit => (this.#live && this.#live.id === edit.id ? this.#live.edit : edit);
    this.items.replaceChildren(...session.edits.map(edit => this.#item(shown(edit))));
    this.ghost.replaceChildren(...(this.#ghost ? [ghostNode(doc, this.#ghost, this.#measure)] : []));
    this.#renderSelection();
    this.#placeField();
    // Le clavier reste sur l'ajout qu'il avait ; si cet ajout n'est plus choisi (Échap l'a défait), il revient sur la page (sinon il le rechoisirait).
    if (keep) {
      const again = session.selected === keep ? this.items.querySelector(`[data-id="${keep}"]`) : this.sheet;
      if (again) again.focus({ preventScroll: true });
    }
  }

  #renderSelection() {
    const { doc, session } = this.#o;
    const edit = session.current;
    const shown = edit && this.#live && this.#live.id === edit.id ? this.#live.edit : edit;
    this.ui.replaceChildren(...(shown && session.editing !== shown.id ? [selectionNode(doc, shown, { measure: this.#measure, k: this.#k })] : []));
    for (const group of this.items.children) group.classList.toggle('is-selected', group.dataset.id === session.selected);
  }

  // ---------- la frappe ----------

  // Le champ du texte en cours de frappe, posé sur le texte ; sans frappe, caché.
  #placeField() {
    const { session } = this.#o;
    const edit = session.edits.find(one => one.id === session.editing);
    const field = this.field;
    if (!edit) { this.#typing = null; field.hidden = true; return; }
    const style = field.style;
    style.left = `${edit.x * this.#k}px`;
    style.top = `${edit.y * this.#k}px`;
    style.width = `${edit.w * this.#k}px`;
    style.fontSize = `${edit.size * this.#k}px`;
    style.lineHeight = String(LINE_HEIGHT);
    style.color = edit.color;
    style.fontFamily = FONT;
    style.fontWeight = edit.bold ? 'bold' : 'normal';
    style.fontStyle = edit.italic ? 'italic' : 'normal';
    field.hidden = false;
    if (this.#typing !== edit.id) {
      this.#typing = edit.id;
      field.value = edit.text;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    } else if (field.value !== edit.text) field.value = edit.text;
    this.#fitField();
  }

  #fitField() {
    this.field.style.height = 'auto';
    this.field.style.height = `${this.field.scrollHeight}px`;
  }

  // Une lettre tapée : le texte est dans le plan et le brouillon tout de suite (jamais un texte tapé de perdu), et ne fait qu'un pas dans « Annuler ».
  #typed() {
    const { session } = this.#o;
    const edit = session.edits.find(one => one.id === this.#typing);
    if (!edit) return;
    session.update(edit.id, { ...edit, text: this.field.value }, 'text');
    this.#fitField();
    this.#redrawItems();
    this.#o.on.changed();
  }

  #blurred() {
    const { session } = this.#o;
    if (!this.#typing || this.#typing !== session.editing) return;
    this.#typing = null;
    session.finishEditing();
    this.render();
    this.#o.on.changed();
  }

  // Les ajouts sont redessinés sans toucher au champ (il garde le clavier).
  #redrawItems() {
    this.items.replaceChildren(...this.#o.session.edits.map(edit => this.#item(edit)));
    this.#renderSelection();
  }

  // Un ajout dessiné : son nom pour les lecteurs d'écran, et l'aperçu de son image (une image dont l'aperçu n'est pas encore là se dessine en cadre vide).
  #item(edit) {
    const { doc, session, t, pictures } = this.#o;
    return itemNode(doc, edit, { measure: this.#measure, k: this.#k, label: describe(edit, t), hidden: session.editing === edit.id,
      url: edit.k === 'image' && pictures ? pictures.url(edit.ref) : null });
  }

  // ---------- la souris ----------

  #point(event) {
    const box = this.layer.getBoundingClientRect();
    const clamp = (value, max) => Math.max(0, Math.min(max, value));
    return { x: clamp(((event.clientX - box.left) / box.width) * this.#W, this.#W), y: clamp(((event.clientY - box.top) / box.height) * this.#H, this.#H) };
  }

  #down(event) {
    if (event.button !== 0 || !this.#W) return;
    const { session } = this.#o;
    const at = this.#point(event);
    const target = event.target;
    const item = target.closest ? target.closest('[data-id]') : null;
    const handle = target.dataset ? target.dataset.handle : undefined;
    const base = { x0: at.x, y0: at.y, moved: false, pointer: event.pointerId };
    if (session.tool !== 'select') this.#drag = { ...base, mode: 'create', tool: session.tool };
    else if (handle && session.current) this.#drag = { ...base, mode: 'resize', origin: session.current, handle };
    else if (item) { session.choose(item.dataset.id); this.#drag = { ...base, mode: 'move', origin: session.current }; } else session.choose(null);
    if (this.#drag) try { this.layer.setPointerCapture(event.pointerId); } catch (error) { /* le navigateur ne le permet pas : le geste se suit sans */ }
    this.#renderSelection();
    this.#o.on.changed();
  }

  #move(event) {
    const drag = this.#drag;
    if (!drag) return;
    const at = this.#point(event);
    const dx = at.x - drag.x0;
    const dy = at.y - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) * this.#k < DRAG_PX) return;
    drag.moved = true;
    const { session } = this.#o;
    if (drag.mode === 'create') {
      const shape = dragged(drag.tool, drag.x0, drag.y0, at.x, at.y);
      this.#ghost = shape ? session.make(shape, drag.tool) : null;
    } else if (drag.mode === 'move') this.#live = { id: drag.origin.id, edit: keepIn(moved(drag.origin, dx, dy), this.#W, this.#H, this.#measure) };
    else this.#live = { id: drag.origin.id, edit: resized(drag.origin, drag.handle, dx, dy) };
    this.render();
  }

  #up(event) {
    const drag = this.#drag;
    if (!drag) return;
    const at = this.#point(event);
    this.#drag = null;
    try { this.layer.releasePointerCapture(drag.pointer); } catch (error) { /* déjà rendu */ }
    const { session } = this.#o;
    const live = this.#live;
    this.#live = null;
    this.#ghost = null;
    if (drag.mode === 'create') this.#create(drag, at);
    else if (live && drag.moved) session.update(live.id, live.edit);
    this.render();
    this.#o.on.changed();
  }

  // Un tracé qui s'arrête : la forme tracée, ou, pour un simple clic, celle que l'outil pose par défaut.
  #create(drag, at) {
    const { session, t } = this.#o;
    const geometry = dragged(drag.tool, drag.x0, drag.y0, at.x, at.y) || placed(drag.tool, drag.x0, drag.y0);
    const edit = session.add(keepIn(session.make(geometry, drag.tool), this.#W, this.#H, this.#measure));
    if (edit) this.#o.on.said(t('at.ed.said.added', { what: describe(edit, t) }));
  }

  // Le geste en cours est abandonné (Échap) : rend vrai quand il y en avait un.
  cancelDrag() {
    if (!this.#drag) return false;
    this.#drag = null;
    this.#live = null;
    this.#ghost = null;
    this.render();
    return true;
  }

  #doubleClick(event) {
    const item = event.target.closest ? event.target.closest('[data-id]') : null;
    if (!item) return;
    this.#o.session.startEditing(item.dataset.id);
    this.render();
    this.#o.on.changed();
  }

  // Un ajout pris au clavier (Tab) est choisi, comme au clic.
  #focused(event) {
    const item = event.target.closest ? event.target.closest('[data-id]') : null;
    const { session, t } = this.#o;
    if (!item || session.selected === item.dataset.id) return;
    session.choose(item.dataset.id);
    this.#renderSelection();
    this.#o.on.changed();
    const edit = session.current;
    if (edit) this.#o.on.said(t('at.ed.said.chosen', { what: describe(edit, t) }));
  }

  // ---------- le clavier de la page ----------

  // Entrée sur la page pose au centre ce que l'outil choisi pose ; Entrée sur un texte le fait taper.
  #sheetKey(event) {
    const { session } = this.#o;
    const item = event.target.closest ? event.target.closest('[data-id]') : null;
    if (event.key !== 'Enter' || event.ctrlKey || event.metaKey) return;
    if (item && !this.field.contains(event.target)) {
      event.preventDefault();
      session.startEditing(item.dataset.id);
      this.render();
      this.#o.on.changed();
    } else if (event.target === this.sheet && session.tool !== 'select') {
      event.preventDefault();
      this.#create({ tool: session.tool, x0: this.#W / 2, y0: this.#H / 2 }, { x: this.#W / 2, y: this.#H / 2 });
      this.render();
      this.#o.on.changed();
    }
  }

  // Les flèches déplacent l'ajout choisi (d'un point, ou de dix avec Maj). Rend vrai quand il y en avait un.
  nudge(dx, dy) {
    const { session } = this.#o;
    const edit = session.current;
    if (!edit || !this.#W) return false;
    session.update(edit.id, keepIn(moved(edit, dx, dy), this.#W, this.#H, this.#measure), 'nudge');
    this.render();
    this.#o.on.changed();
    return true;
  }

  // Retire l'ajout choisi. Rend vrai quand il y en avait un.
  removeCurrent() {
    const { session, t } = this.#o;
    const edit = session.current;
    if (!edit) return false;
    const label = describe(edit, t);
    session.remove(edit.id);
    this.render();
    this.sheet.focus({ preventScroll: true });
    this.#o.on.changed();
    this.#o.on.said(t('at.ed.said.removed', { what: label }));
    return true;
  }
}

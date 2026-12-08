// La page de la fenêtre « Modifier le texte » (lot 4d de l'atelier PDF) : l'image de la page, dessinée par le moteur AVEC les retouches déjà faites (ce qu'on
// voit est ce qui sera écrit), et par-dessus un dessin SVG dans le repère de la page (une unité = un point) : une boîte par ligne de texte. Un clic sur une
// boîte choisit la ligne (la liste de la fenêtre la montre aussi : elle sert au clavier et aux petites pages). Les lignes qu'on ne peut pas réécrire ont leur
// boîte en pointillés : grisées, jamais cachées. La scène ne décide de rien : elle dit `on.choose(clé)`, et la fenêtre la redessine. Le zoom est celui de
// « Modifier la page » (js/atelier/atelier-edit-stage.js).

import { h } from '../ui/dom.js';
import { node } from './atelier-edit-draw.js';
import { ZOOMS } from './atelier-edit-stage.js';

const PAD = 10;
const GROW = 1; // la boîte d'une ligne déborde de son texte d'un point

export class RetextStage {
  #o;
  #W = 0;
  #H = 0;
  #zoom = 0;
  #watch = null;
  #lines = [];
  #marks = { selected: null, changed: new Set() };

  // opts : { doc, t, on: { choose(clé) } }
  constructor(opts) {
    this.#o = opts;
    const { doc } = opts;
    this.canvas = h('canvas', { class: 'at-ed-base', 'aria-hidden': 'true' });
    this.layer = node(doc, 'svg', { class: 'at-ed-layer at-rt-layer', preserveAspectRatio: 'none' });
    this.sheet = h('div', { class: 'at-ed-sheet', role: 'group', hidden: true, dataset: { fk: 'at-rt-sheet' } }, this.canvas, this.layer);
    this.message = h('div', { class: 'at-ed-msg', 'aria-live': 'polite' });
    this.element = h('div', { class: 'at-ed-stage', dataset: { fk: 'at-rt-stage' } }, this.sheet, this.message);
    this.layer.addEventListener('click', event => {
      const box = event.target.closest && event.target.closest('[data-key]');
      if (box) opts.on.choose(box.dataset.key);
    });
    if (typeof ResizeObserver === 'function') {
      this.#watch = new ResizeObserver(() => { if (this.#W) this.#layout(); });
      this.#watch.observe(this.element);
    }
  }

  get size() { return this.#W ? { w: this.#W, h: this.#H } : null; }
  get zoomLevel() { return ZOOMS[this.#zoom]; }

  close() { if (this.#watch) this.#watch.disconnect(); }

  // La page est prête : `w` et `h` en points, `bitmap` l'image dessinée par le moteur (fermée ici une fois recopiée).
  show({ w, h: tall, bitmap, label }) {
    this.#W = w;
    this.#H = tall;
    this.canvas.width = bitmap.width;
    this.canvas.height = bitmap.height;
    this.canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    this.layer.setAttribute('viewBox', `0 0 ${w} ${tall}`);
    this.sheet.setAttribute('aria-label', label);
    this.sheet.hidden = false;
    this.message.replaceChildren();
    this.#layout();
    this.#draw();
  }

  // Pas d'image : une phrase à sa place, et des boutons quand il y a quelque chose à faire ([{ text, fk, click }]).
  say(text, buttons = []) {
    this.#W = 0;
    this.sheet.hidden = true;
    this.message.replaceChildren(h('p', { class: 'mod-note' }, text),
      ...buttons.map(one => h('button', { type: 'button', class: 'btn sm', dataset: { fk: one.fk }, on: { click: one.click } }, one.text)));
  }

  zoomBy(step) {
    this.#zoom = Math.max(0, Math.min(ZOOMS.length - 1, this.#zoom + step));
    this.#layout();
  }

  zoomFit() {
    this.#zoom = 0;
    this.#layout();
  }

  // Les boîtes : `lines` (celles du moteur), la ligne choisie, les clés des lignes réécrites.
  mark(lines, selected, changed) {
    this.#lines = lines;
    this.#marks = { selected, changed: new Set(changed) };
    this.#draw();
  }

  // La ligne choisie vient dans la vue (la scène défile à son niveau quand la page est agrandie).
  reveal(key) {
    const box = this.layer.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  #layout() {
    const width = Math.max(60, this.element.clientWidth - PAD * 2);
    const height = Math.max(60, this.element.clientHeight - PAD * 2);
    const k = Math.min(width / this.#W, height / this.#H) * ZOOMS[this.#zoom];
    this.sheet.style.width = `${Math.round(this.#W * k)}px`;
    this.sheet.style.height = `${Math.round(this.#H * k)}px`;
  }

  #draw() {
    if (!this.#W) return;
    const { doc } = this.#o;
    const { selected, changed } = this.#marks;
    this.layer.replaceChildren(...this.#lines.filter(line => line.box).map(line => {
      const { x, y, w, h: tall } = line.box;
      const classes = ['at-rt-box', line.editable ? '' : 'is-off', changed.has(line.key) ? 'is-changed' : '', line.key === selected ? 'is-selected' : ''];
      return node(doc, 'rect', { class: classes.filter(Boolean).join(' '), x: x - GROW, y: y - GROW, width: w + GROW * 2, height: tall + GROW * 2,
        'data-key': line.key });
    }));
  }
}

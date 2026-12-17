// La page de la fenêtre « Modifier le texte » (lot 4d de l'atelier PDF) : l'image de la page, dessinée par le moteur AVEC les retouches déjà faites (ce qu'on
// voit est ce qui sera écrit), et par-dessus un dessin SVG dans le repère de la page (une unité = un point) : une boîte par texte (une ligne, ou un paragraphe
// d'une pièce). Lot 4d-3 (retour du porteur du 09/12 : « le curseur dans le texte que l'on veut modifier, comme un document modifiable classiquement ») : un
// clic dans un texte agrandit la page dessus et pose un champ exactement sur le texte, même taille, même largeur, le curseur là où l'on a cliqué ; on tape, et
// la page se redessine dès qu'on s'arrête. Les textes qu'on ne peut pas réécrire ont leur boîte en pointillés : grisés, jamais cachés. La scène ne décide de
// rien : elle dit `on.choose(clé, point)`, `on.input(texte)`, et la fenêtre la redessine. Un clic près d'un texte vaut un clic dessus
//   (js/atelier/atelier-retext-zoom.js). Lot 4d-4 (demande du porteur du 15/12 : « drag and drop les champs de texte où je veux ») : un texte se déplace à la
//   souris, par sa boîte ou par sa poignée (js/atelier/atelier-retext-drag.js) ; la scène dit alors `on.move(clé, déplacement)`.

import { h } from '../ui/dom.js';
import { node, FONT } from './atelier-edit-draw.js';
import { ZOOMS } from './atelier-edit-stage.js';
import { unitAt, factorFor, stepFrom, dominantColor, HIT_PX, MAX_FACTOR } from './atelier-retext-zoom.js';
import { RetextDrag } from './atelier-retext-drag.js';

const PAD = 10;
const SCROLLBAR = 16; // de la place pour l'ascenseur de la scène, qui apparaît quand la page est plus haute qu'elle
const GROW = 1; // la boîte d'un texte déborde de ses lettres d'un point
const EDIT_PAD = 2; // le champ déborde de la boîte d'autant de points, pour couvrir les lettres dessous
const KEYS = Object.freeze({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 });

export class RetextStage {
  #o;
  #W = 0;
  #H = 0;
  #factor = 1; // 1 : la page entière dans la scène
  #k = 0; // des pixels par point
  #watch = null;
  #units = [];
  #marks = { selected: null, changed: new Set() };
  #hover = null;
  #editing = null; // le texte (unité) en cours de frappe
  #measure = null;
  #ground = ''; // la couleur du fond sous le texte en cours de frappe

  // opts : { doc, t, label(unité) -> son nom pour les lecteurs d'écran, on: { choose(clé | null, point | null), step(clé, ±1), input(texte), blur(),
  //   key(événement), move(clé, { dx, dy }) (un texte glissé et lâché), nudge(clé, dx, dy) (une flèche sur la poignée) } }
  constructor(opts) {
    this.#o = opts;
    const { doc } = opts;
    this.canvas = h('canvas', { class: 'at-ed-base', 'aria-hidden': 'true' });
    this.layer = node(doc, 'svg', { class: 'at-ed-layer at-rt-layer', preserveAspectRatio: 'none' });
    this.editor = h('textarea', { class: 'at-rt-editor', hidden: true, spellcheck: 'false', rows: 1, dataset: { fk: 'at-rt-field' } });
    this.sheet = h('div', { class: 'at-ed-sheet', role: 'group', hidden: true, dataset: { fk: 'at-rt-sheet' } }, this.canvas, this.layer, this.editor);
    this.message = h('div', { class: 'at-ed-msg', 'aria-live': 'polite' });
    this.element = h('div', { class: 'at-ed-stage', dataset: { fk: 'at-rt-stage' } }, this.sheet, this.message);
    this.drag = new RetextDrag({ doc, sheet: this.sheet, layer: this.layer, canvas: this.canvas, editor: this.editor, scroller: this.element, t: opts.t,
      geometry: () => (this.#W ? { k: this.#k, w: this.#W, h: this.#H } : null), pointOf: event => this.#pointOf(event),
        unitAt: event => this.#unitAtEvent(event),
      editing: () => this.editing, ground: unit => this.#groundOf(unit), on: { drop: (key, move) => opts.on.move(key, move),
        nudge: (key, dx, dy) => opts.on.nudge(key, dx, dy) } });
    this.layer.addEventListener('click', event => this.#clicked(event));
    this.layer.addEventListener('pointermove', event => this.#hovered(this.#unitAtEvent(event)));
    this.layer.addEventListener('pointerleave', () => this.#hovered(null));
    this.layer.addEventListener('keydown', event => this.#boxKey(event));
    this.editor.addEventListener('input', () => { this.#fit(); opts.on.input(this.editor.value); });
    this.editor.addEventListener('keydown', event => opts.on.key(event));
    this.editor.addEventListener('blur', () => { if (this.#editing) { this.endEdit(); opts.on.blur(); } });
    if (typeof ResizeObserver === 'function') {
      this.#watch = new ResizeObserver(() => { if (this.#W) this.#layout(); });
      this.#watch.observe(this.element);
    }
  }

  get size() { return this.#W ? { w: this.#W, h: this.#H } : null; }
  get zoomLevel() { return this.#factor; }
  get editing() { return this.#editing ? this.#editing.key : null; }

  close() { if (this.#watch) this.#watch.disconnect(); }

  // La page est prête : `w` et `h` en points, `bitmap` l'image dessinée par le moteur (fermée ici une fois recopiée).
  show({ w, h: tall, bitmap, label }) {
    this.drag.clear(); // la page redessinée remplace le double du texte qu'on vient de glisser
    this.#W = w;
    this.#H = tall;
    this.canvas.width = bitmap.width;
    this.canvas.height = bitmap.height;
    this.canvas.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0); // on y relit le fond sous le texte (`#groundOf`)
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
    this.drag.clear();
    this.#W = 0;
    this.#editing = null;
    this.editor.hidden = true;
    this.sheet.hidden = true;
    this.message.replaceChildren(h('p', { class: 'mod-note' }, text),
      ...buttons.map(one => h('button', { type: 'button', class: 'btn sm', dataset: { fk: one.fk }, on: { click: one.click } }, one.text)));
  }

  zoomBy(step) {
    this.#factor = stepFrom(ZOOMS, this.#factor, step);
    this.#layout();
  }

  zoomFit() {
    this.#factor = 1;
    this.#layout();
    this.element.scrollTo(0, 0);
  }

  // La page à la largeur de la scène, comme un document qu'on ouvre : ses lettres se lisent, on la fait défiler (le bouton « page entière » la remet en
  // entier).
  fitWidth() {
    if (!this.#W) return;
    const room = this.element.clientWidth - PAD * 2 - SCROLLBAR;
    this.#factor = Math.max(1, Math.min(MAX_FACTOR, room / (this.#W * this.#fitK())));
    this.#layout();
    this.element.scrollTo(0, 0);
  }

  // La page s'agrandit assez pour qu'on lise `unit`, puis la scène la montre ; rien ne change quand elle se lit déjà.
  zoomTo(unit) {
    if (!unit || !unit.box || !this.#W) return;
    const next = factorFor({ current: this.#factor, size: unit.size, boxW: unit.box.w, kFit: this.#fitK(),
      stageW: this.element.clientWidth - PAD * 2 - SCROLLBAR });
    if (next !== this.#factor) { this.#factor = next; this.#layout(); }
    this.reveal(unit);
  }

  // Les boîtes : `units` (celles du moteur), le texte choisi, les clés des textes réécrits.
  mark(units, selected, changed) {
    this.#units = units;
    this.#marks = { selected, changed: new Set(changed) };
    this.#follow();
    this.#draw();
    this.drag.place(units.find(unit => unit.key === selected) || null);
  }

  // Le champ ouvert suit son texte quand celui-ci a glissé (le déplacement qu'on vient de faire, ou « Annuler »).
  #follow() {
    const open = this.#editing;
    const again = open && this.#units.find(unit => unit.key === open.key);
    if (!again || !again.box || (again.box.x === open.box.x && again.box.y === open.box.y)) return;
    this.#editing = again;
    this.#ground = this.#groundOf(again);
    this.#fit();
  }

  // Le texte vient dans la vue : la scène défile à son niveau (au milieu en largeur, un peu sous le haut en hauteur).
  reveal(unit) {
    const box = unit && unit.box;
    if (!box || !this.#k) return;
    const stage = this.element;
    const left = this.sheet.offsetLeft + box.x * this.#k;
    const top = this.sheet.offsetTop + box.y * this.#k;
    const goalX = left - Math.max(PAD, (stage.clientWidth - box.w * this.#k) / 2);
    const goalY = top - Math.min(stage.clientHeight / 3, 60);
    stage.scrollTo(Math.max(0, goalX), Math.max(0, goalY));
  }

  // Le focus sur la boîte du texte `key` (le clavier va de texte en texte).
  focusBox(key) {
    const box = this.layer.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (box) box.focus({ preventScroll: true });
    if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ---------- le champ posé sur le texte ----------

  // `unit` se tape directement sur la page : le champ est posé sur sa boîte, rempli de `text`, le curseur au point cliqué (`point`, en points de la page) ou à
  // la fin.
  edit(unit, text, point) {
    if (!unit || !unit.box || !this.#W) return;
    this.#editing = unit;
    this.#ground = this.#groundOf(unit);
    const ed = this.editor;
    ed.hidden = false;
    this.#place();
    ed.value = text;
    this.#fit();
    ed.focus({ preventScroll: true });
    const at = point ? this.#indexAt(unit, text, point) : text.length;
    ed.setSelectionRange(at, at);
  }

  // La frappe se termine : le champ disparaît, la page montre ce que le moteur dessine.
  endEdit() {
    this.#editing = null;
    this.editor.hidden = true;
  }

  // Le champ, sur la boîte du texte en cours : la même police à la même taille, le même interligne ; un paragraphe garde sa largeur et se recoupe, une ligne
  // s'allonge.
  #place() {
    const unit = this.#editing;
    if (!unit || !this.#k) return;
    const { x, y, w, h: tall } = unit.box;
    const k = this.#k;
    const style = this.editor.style;
    const para = unit.para === true;
    style.transform = ''; // le champ qu'on tirait par sa poignée est posé là où le texte est
    style.left = `${(x - EDIT_PAD) * k}px`;
    style.top = `${(y - EDIT_PAD) * k}px`;
    style.fontSize = `${unit.size * k}px`;
    style.lineHeight = `${(para && unit.pitch > 0 ? unit.pitch : tall) * k}px`;
    style.color = unit.color;
    style.fontFamily = FONT;
    style.minHeight = `${(tall + EDIT_PAD * 2) * k}px`;
    style.paddingLeft = `${EDIT_PAD * k}px`;
    style.paddingTop = `${EDIT_PAD * k}px`;
    style.background = this.#ground;
    style.width = `${Math.min(para ? w + EDIT_PAD * 2 : Math.max(w + EDIT_PAD * 2, this.#textWidth(this.editor.value, unit.size) + EDIT_PAD * 4), this.#W - x + EDIT_PAD) * k}px`;
    this.editor.classList.toggle('is-para', para);
  }

  // La couleur du fond sous `unit`, lue dans l'image que le moteur a dessinée : le champ la reprend (une page sombre, des lettres claires). '' : celle de la
  // page.
  #groundOf(unit) {
    const scale = this.canvas.width / this.#W;
    const { x, y, w, h: tall } = unit.box;
    const left = Math.max(0, Math.floor((x - EDIT_PAD) * scale));
    const top = Math.max(0, Math.floor((y - EDIT_PAD) * scale));
    const width = Math.min(this.canvas.width - left, Math.ceil((w + EDIT_PAD * 2) * scale));
    const height = Math.min(this.canvas.height - top, Math.ceil((tall + EDIT_PAD * 2) * scale));
    if (!(width > 0 && height > 0)) return '';
    try { return dominantColor(this.canvas.getContext('2d').getImageData(left, top, width, height).data); } catch { return ''; }
  }

  #textWidth(text, size) {
    if (!this.#measure) this.#measure = this.element.ownerDocument.createElement('canvas').getContext('2d');
    this.#measure.font = `100px ${FONT}`;
    return Math.max(...String(text).split('\n').map(row => this.#measure.measureText(row).width)) * size / 100;
  }

  // La hauteur du champ suit son texte (un paragraphe qui s'allonge descend) ; la largeur d'une ligne aussi.
  #fit() {
    if (!this.#editing) return;
    this.#place();
    const ed = this.editor;
    ed.style.height = 'auto';
    ed.style.height = `${Math.max(ed.scrollHeight, (this.#editing.box.h + EDIT_PAD * 2) * this.#k)}px`;
  }

  // Le rang de la lettre sous le point cliqué (en points de la page) : le même texte, au même endroit, dans un double invisible que le navigateur sait
  // interroger.
  #indexAt(unit, text, point) {
    const doc = this.element.ownerDocument;
    const ask = doc.caretPositionFromPoint ? (x, y) => {
      const found = doc.caretPositionFromPoint(x, y); return found && { node: found.offsetNode, offset: found.offset }; }
      : (doc.caretRangeFromPoint ? (x, y) => {
        const found = doc.caretRangeFromPoint(x, y); return found && { node: found.startContainer, offset: found.startOffset }; } : null);
    if (!ask) return text.length;
    const mirror = h('div', { class: 'at-rt-mirror', 'aria-hidden': 'true' }, text);
    const style = mirror.style;
    const from = this.editor.style;
    for (const name of ['left', 'top', 'width', 'fontSize', 'lineHeight', 'fontFamily', 'paddingLeft', 'paddingTop']) style[name] = from[name];
    style.whiteSpace = unit.para ? 'pre-wrap' : 'pre';
    this.sheet.append(mirror);
    try {
      const rect = this.sheet.getBoundingClientRect();
      const found = ask(rect.left + point.x * this.#k, rect.top + point.y * this.#k);
      return found && found.node === mirror.firstChild ? Math.min(found.offset, text.length) : text.length;
    } finally { mirror.remove(); }
  }

  // ---------- les gestes ----------

  #pointOf(event) {
    const rect = this.sheet.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / this.#k, y: (event.clientY - rect.top) / this.#k };
  }

  #unitAtEvent(event) {
    if (!this.#k) return null;
    const point = this.#pointOf(event);
    return unitAt(this.#units, point.x, point.y, HIT_PX / this.#k);
  }

  #clicked(event) {
    if (!this.#k || this.drag.consumeClick()) return; // le clic qui suit un glisser ne choisit rien
    const unit = this.#unitAtEvent(event);
    this.#o.on.choose(unit ? unit.key : null, unit ? this.#pointOf(event) : null);
  }

  #hovered(unit) {
    if (this.drag.active) return;
    const key = unit ? unit.key : null;
    if (key === this.#hover) return;
    this.#hover = key;
    for (const box of this.layer.querySelectorAll('.at-rt-box')) box.classList.toggle('is-hover', box.dataset.key === key);
  }

  // Au clavier : Entrée ou espace choisit le texte qui a le focus ; les flèches vont d'un texte au suivant.
  #boxKey(event) {
    const box = event.target.closest && event.target.closest('[data-key]');
    if (!box || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.#o.on.choose(box.dataset.key, null);
    } else if (KEYS[event.key] !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      this.#o.on.step(box.dataset.key, KEYS[event.key]);
    }
  }

  // ---------- le dessin ----------

  #fitK() {
    const width = Math.max(60, this.element.clientWidth - PAD * 2);
    const height = Math.max(60, this.element.clientHeight - PAD * 2);
    return Math.min(width / this.#W, height / this.#H);
  }

  #layout() {
    const k = this.#fitK() * this.#factor;
    this.sheet.style.width = `${Math.round(this.#W * k)}px`;
    this.sheet.style.height = `${Math.round(this.#H * k)}px`;
    this.#k = Math.round(this.#W * k) / this.#W; // des pixels entiers : la boîte et le champ tombent sur les lettres de l'image
    if (this.#editing) this.#fit();
  }

  // Les boîtes se mettent à jour sur place tant que ce sont les mêmes textes : un clic commencé sur une boîte (le bouton enfoncé fait perdre le curseur au
  // champ, et la fenêtre repeint) ne doit pas la voir disparaître avant de finir, le navigateur ne rendrait pas le clic ; le clavier garde aussi sa boîte.
  #draw() {
    if (!this.#W) return;
    const { doc, label } = this.#o;
    const { selected, changed } = this.#marks;
    const shown = this.#units.filter(unit => unit.box);
    const focusable = shown.some(unit => unit.key === selected) ? selected : (shown[0] && shown[0].key);
    const make = unit => {
      const { x, y, w, h: tall } = unit.box;
      const classes = ['at-rt-box', unit.editable ? '' : 'is-off', unit.para ? 'is-para' : '', changed.has(unit.key) ? 'is-changed' : '',
        unit.key === selected ? 'is-selected' : '',
        unit.key === this.#hover ? 'is-hover' : ''];
      return { class: classes.filter(Boolean).join(' '), x: x - GROW, y: y - GROW, width: w + GROW * 2, height: tall + GROW * 2, 'data-key': unit.key,
        role: 'button',
        tabindex: unit.key === focusable ? '0' : '-1', 'aria-label': label(unit), 'aria-pressed': String(unit.key === selected) };
    };
    const have = [...this.layer.children];
    const same = have.length === shown.length && have.every((rect, at) => rect.getAttribute('data-key') === shown[at].key);
    if (same) {
      shown.forEach((unit, at) => {
        for (const [name, value] of Object.entries(make(unit))) if (have[at].getAttribute(name) !== String(value)) have[at].setAttribute(name, String(value));
        });
      return;
    }
    const active = doc.activeElement;
    const held = active && this.layer.contains(active) ? active.dataset.key : null; // le clavier reste sur le texte qu'il avait
    this.layer.replaceChildren(...shown.map(unit => node(doc, 'rect', make(unit))));
    if (held) { const again = this.layer.querySelector(`[data-key="${CSS.escape(held)}"]`); if (again) again.focus({ preventScroll: true }); }
  }
}

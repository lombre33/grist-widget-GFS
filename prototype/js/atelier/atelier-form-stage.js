// La page de la fenêtre « Remplir le formulaire » (lot 4c de l'atelier PDF) : l'image de la page, dessinée par le moteur, et par-dessus les champs du
// formulaire, posés exactement sur leur place dans la page (un champ texte, une case, un bouton radio, une liste) : on clique dedans et on tape, comme dans un
// document qu'on remplit ; Tab passe au champ suivant, dans l'ordre de lecture. Les champs qu'on ne peut pas remplir ici (lecture seule, signature, choix
// multiple) ont leur place en pointillés : grisés, jamais cachés, un clic dit pourquoi. La scène ne décide de rien : elle dit `on.input(champ, valeur)`,
// `on.said(texte)`, et la fenêtre (le plan) garde. La page s'ouvre à la largeur de la scène ; un clic dans un champ aux lettres trop petites agrandit la page
// dessus (js/atelier/atelier-retext-zoom.js).

import { h } from '../ui/dom.js';
import { ZOOMS } from './atelier-edit-stage.js';
import { factorFor, stepFrom, MAX_FACTOR } from './atelier-retext-zoom.js';

const PAD = 10;
const SCROLLBAR = 16; // de la place pour l'ascenseur de la scène, qui apparaît quand la page est plus haute qu'elle
const MIN_FONT = 5; // des points : le plus petit des lettres d'un champ
const MAX_FONT = 18;

// La taille des lettres d'un champ, en points : celle du PDF quand il en fixe une, sinon la plus grande qui tient dans sa hauteur (un champ sur plusieurs
// lignes : douze points).
export function fontOf(field) {
  if (field.size > 0) return Math.min(MAX_FONT, Math.max(MIN_FONT, field.size));
  if (field.multi) return 12;
  return Math.min(MAX_FONT, Math.max(MIN_FONT, field.h * 0.7));
}

export class FormStage {
  #o;
  #W = 0;
  #H = 0;
  #factor = 1; // 1 : la page entière dans la scène
  #k = 0; // des pixels par point
  #watch = null;
  #items = [];

  // opts : { doc, t, label(champ) -> son nom pour les lecteurs d'écran, value(champ) -> ce qu'il montre, on: { input(champ, valeur), said(texte), focus(champ)
  //   } }
  constructor(opts) {
    this.#o = opts;
    this.canvas = h('canvas', { class: 'at-ed-base', 'aria-hidden': 'true' });
    this.layer = h('div', { class: 'at-fm-layer', dataset: { fk: 'at-fm-layer' } });
    this.sheet = h('div', { class: 'at-ed-sheet', role: 'group', hidden: true, dataset: { fk: 'at-fm-sheet' } }, this.canvas, this.layer);
    this.message = h('div', { class: 'at-ed-msg', 'aria-live': 'polite' });
    this.element = h('div', { class: 'at-ed-stage', dataset: { fk: 'at-fm-stage' } }, this.sheet, this.message);
    if (typeof ResizeObserver === 'function') {
      this.#watch = new ResizeObserver(() => { if (this.#W) this.#layout(); });
      this.#watch.observe(this.element);
    }
  }

  get size() { return this.#W ? { w: this.#W, h: this.#H } : null; }
  get zoomLevel() { return this.#factor; }
  get count() { return this.#items.length; }

  close() { if (this.#watch) this.#watch.disconnect(); }

  // La page est prête : `w` et `h` en points, `bitmap` l'image du moteur (fermée ici une fois recopiée), `fields` ses champs, rangés dans l'ordre de lecture.
  show({ w, h: tall, bitmap, fields, label }) {
    this.#W = w;
    this.#H = tall;
    this.canvas.width = bitmap.width;
    this.canvas.height = bitmap.height;
    this.canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    this.sheet.setAttribute('aria-label', label);
    this.sheet.hidden = false;
    this.message.replaceChildren();
    this.#items = fields.map(field => this.#make(field));
    this.layer.replaceChildren(...this.#items.map(item => item.node));
    this.#layout();
  }

  // Pas d'image : une phrase à sa place, et des boutons quand il y a quelque chose à faire ([{ text, fk, click }]).
  say(text, buttons = []) {
    this.#W = 0;
    this.#items = [];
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

  // La page à la largeur de la scène, comme un document qu'on ouvre : ses lettres se lisent, on la fait défiler.
  fitWidth() {
    if (!this.#W) return;
    const room = this.element.clientWidth - PAD * 2 - SCROLLBAR;
    this.#factor = Math.max(1, Math.min(MAX_FACTOR, room / (this.#W * this.#fitK())));
    this.#layout();
    this.element.scrollTo(0, 0);
  }

  // Le curseur va au premier champ qu'on peut remplir (un champ grisé n'a pas le curseur).
  focusFirst() {
    const item = this.#items.find(one => !one.field.lock);
    if (item) item.node.querySelector('input, textarea, select').focus({ preventScroll: true });
    if (item) this.#reveal(item.field);
  }

  // ---------- les champs ----------

  #make(field) {
    const node = field.lock ? this.#locked(field) : this.#control(field);
    const box = h('div', { class: `at-fm-box is-${field.kind}${field.lock ? ' is-off' : ''}`,
      dataset: { name: field.name, kind: field.kind, option: field.option } }, node);
    return { field, node: box, control: node };
  }

  // Un champ qu'on ne remplit pas ici : sa place en pointillés, un clic (ou Entrée) dit pourquoi.
  #locked(field) {
    const { t } = this.#o;
    const why = t(`at.fm.why.${field.lock}`);
    return h('button', { type: 'button', class: 'at-fm-lock', 'aria-disabled': 'true', title: why, 'aria-label': `${this.#o.label(field)} : ${why}`,
      on: { click: () => this.#o.on.said(why) } });
  }

  #control(field) {
    const value = this.#o.value(field);
    const label = this.#o.label(field);
    // `tabindex` : un arrêt de Tab écrit, dans l'ordre de lecture du formulaire (la liste unique des fenêtres, js/ui/tab-stops.js, compte aussi
    //   les zones de texte, les listes et les liens depuis le 17/12 : cette ligne n'est plus nécessaire à Tab)
    const common = { class: 'at-fm-input', title: label, 'aria-label': label, tabindex: '0', dataset: { fk: 'at-fm-field' } };
    const focus = () => { this.#o.on.focus(field); this.zoomTo(field); };
    let node;
    if (field.kind === 'check') {
      node = h('input', { ...common, type: 'checkbox', on: { change: () => this.#o.on.input(field, node.checked), focus } });
      node.checked = value === true;
    } else if (field.kind === 'radio') {
      node = h('input', { ...common, type: 'radio', name: `fm-${field.name}`, on: { change: () => { if (node.checked) this.#o.on.input(field, field.option); },
        focus } });
      node.checked = value === field.option && field.option !== '';
    } else if (field.kind === 'choice') {
      node = h('select', { ...common, on: { change: () => this.#o.on.input(field, node.value), focus } },
        h('option', { value: '' }, this.#o.t('at.fm.choose')), ...field.options.map(one => h('option', { value: one.value }, one.label)));
      node.value = typeof value === 'string' ? value : '';
    } else {
      const tag = field.multi ? 'textarea' : 'input';
      node = h(tag, { ...common, spellcheck: 'false', ...(field.multi ? {} : { type: field.secret ? 'password' : 'text' }),
        ...(field.max ? { maxlength: field.max } : {}),
        on: { input: () => this.#o.on.input(field, node.value), focus, keydown: event => this.#enter(event, field) } });
      node.value = typeof value === 'string' ? value : '';
    }
    return node;
  }

  // Entrée dans un champ d'une ligne passe au champ suivant (comme Tab) ; dans un champ de plusieurs lignes, Entrée coupe une ligne.
  #enter(event, field) {
    if (event.key !== 'Enter' || field.multi || event.shiftKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.#step(field, 1);
  }

  #step(field, by) {
    const open = this.#items.filter(item => !item.field.lock);
    const at = open.findIndex(item => item.field === field);
    const next = open[at + by];
    if (next) { next.control.focus({ preventScroll: true }); this.#reveal(next.field); }
  }

  // La page s'agrandit assez pour qu'on lise les lettres du champ `field`, puis la scène le montre ; rien ne change quand elles se lisent déjà.
  zoomTo(field) {
    if (!this.#W) return;
    const next = factorFor({ current: this.#factor, size: fontOf(field), boxW: field.w, kFit: this.#fitK(),
      stageW: this.element.clientWidth - PAD * 2 - SCROLLBAR });
    if (next !== this.#factor) { this.#factor = next; this.#layout(); }
    this.#reveal(field);
  }

  // Le champ vient dans la vue : la scène défile à son niveau.
  #reveal(field) {
    if (!this.#k) return;
    const stage = this.element;
    const left = this.sheet.offsetLeft + field.x * this.#k;
    const top = this.sheet.offsetTop + field.y * this.#k;
    const right = left + field.w * this.#k;
    const bottom = top + field.h * this.#k;
    if (left < stage.scrollLeft + PAD || right > stage.scrollLeft + stage.clientWidth - PAD) stage.scrollLeft = Math.max(0,
      left - Math.max(PAD, (stage.clientWidth - field.w * this.#k) / 2));
    if (top < stage.scrollTop + PAD || bottom > stage.scrollTop + stage.clientHeight - PAD) stage.scrollTop = Math.max(0,
      top - Math.min(stage.clientHeight / 3, 60));
  }

  // ---------- le dessin ----------

  #fitK() {
    const width = Math.max(60, this.element.clientWidth - PAD * 2);
    const height = Math.max(60, this.element.clientHeight - PAD * 2);
    return Math.min(width / this.#W, height / this.#H);
  }

  // La page à son échelle, et chaque champ sur sa place : des pixels entiers, pour que le champ tombe sur le cadre dessiné dans l'image.
  #layout() {
    const k = this.#fitK() * this.#factor;
    this.sheet.style.width = `${Math.round(this.#W * k)}px`;
    this.sheet.style.height = `${Math.round(this.#H * k)}px`;
    this.#k = Math.round(this.#W * k) / this.#W;
    for (const { field, node, control } of this.#items) {
      node.style.left = `${Math.round(field.x * this.#k)}px`;
      node.style.top = `${Math.round(field.y * this.#k)}px`;
      node.style.width = `${Math.max(6, Math.round(field.w * this.#k))}px`;
      node.style.height = `${Math.max(6, Math.round(field.h * this.#k))}px`;
      if (!field.lock) control.style.fontSize = `${Math.max(6, fontOf(field) * this.#k).toFixed(1)}px`;
    }
  }
}

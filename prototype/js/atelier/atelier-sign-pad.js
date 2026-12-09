// Le cadre où l'on dessine sa signature (lot 4b de l'atelier PDF) : un canevas, des traits tracés à la souris, au stylet ou au doigt, une couleur d'encre, de
// quoi tout effacer et en tirer une image PNG transparente rognée sur le tracé. Le dessin est refait d'après les traits à chaque geste (une signature n'en a
// que quelques-uns) : changer la couleur ne laisse rien de l'ancienne. La fenêtre qui le porte est js/atelier/atelier-sign-window.js ; la géométrie sans écran
// est atelier-sign-model.js.

import { h } from '../ui/dom.js';
import { SIGN_SCALE, PEN, boundsOfStrokes, pathOf } from './atelier-sign-model.js';

export const PAD_W = 560; // les pixels du dessin (le cadre s'adapte à la fenêtre)
export const PAD_H = 150;

export class SignPad {
  #strokes = [];
  #pointer = null;
  #context;
  #o;
  ink;

  // opts : { ink (la couleur de départ), label (le nom du cadre pour les lecteurs d'écran), onChange() (le tracé a changé) }
  constructor(opts) {
    this.#o = opts;
    this.ink = opts.ink;
    this.element = h('canvas', { class: 'at-sg-pad', width: PAD_W, height: PAD_H, tabindex: '0', role: 'img', 'aria-label': opts.label,
      dataset: { fk: 'at-sg-pad' } });
    this.#context = this.element.getContext('2d');
    this.element.addEventListener('pointerdown', event => this.#down(event));
    this.element.addEventListener('pointermove', event => this.#move(event));
    this.element.addEventListener('pointerup', event => this.#lift(event));
    this.element.addEventListener('pointercancel', event => this.#lift(event));
  }

  get empty() { return this.#strokes.length === 0; }

  setInk(color) {
    this.ink = color;
    this.paint();
  }

  clear() {
    this.#strokes.length = 0;
    this.paint();
  }

  // Le dessin entier, refait d'après les traits.
  paint() {
    const context = this.#context;
    context.clearRect(0, 0, PAD_W, PAD_H);
    context.lineWidth = PEN * SIGN_SCALE;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = this.ink;
    context.fillStyle = this.ink;
    for (const stroke of this.#strokes) {
      context.beginPath();
      for (const [kind, ...v] of pathOf(stroke)) {
        if (kind === 'dot') { context.arc(v[0], v[1], v[2], 0, Math.PI * 2); context.fill(); } else if (kind === 'move') context.moveTo(v[0], v[1]);
        else if (kind === 'curve') context.quadraticCurveTo(...v); else context.lineTo(v[0], v[1]);
      }
      context.stroke();
    }
  }

  // L'image : le tracé rogné, sur fond transparent (un PNG), ou null quand rien n'est dessiné.
  blob() {
    const box = boundsOfStrokes(this.#strokes, { w: PAD_W, h: PAD_H });
    if (!box) return Promise.resolve(null);
    const cut = this.element.ownerDocument.createElement('canvas');
    cut.width = box.w;
    cut.height = box.h;
    cut.getContext('2d').drawImage(this.element, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    return new Promise(resolve => cut.toBlob(resolve, 'image/png'));
  }

  #at(event) {
    const box = this.element.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * PAD_W, y: ((event.clientY - box.top) / box.height) * PAD_H };
  }

  #down(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    this.#pointer = event.pointerId;
    try { this.element.setPointerCapture(event.pointerId); } catch (error) { /* le geste se suit sans */ }
    this.#strokes.push([this.#at(event)]);
    this.paint();
    this.#o.onChange();
  }

  #move(event) {
    if (this.#pointer !== event.pointerId) return;
    this.#strokes[this.#strokes.length - 1].push(this.#at(event));
    this.paint();
  }

  #lift(event) {
    if (this.#pointer === event.pointerId) this.#pointer = null;
  }
}

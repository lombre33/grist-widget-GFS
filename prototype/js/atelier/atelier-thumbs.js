// Les vignettes de l'atelier PDF (demande du porteur du 08/12) : chaque page de la grille est un canevas que ce module remplit avec ce que le moteur dessine
// (js/atelier/atelier-frame.js, `thumb`). Une vignette ne se demande que quand elle approche de l'écran (une page de PDF de deux cents pages ne coûte rien tant
// qu'on ne la voit pas), une page déjà dessinée (la même page, la même rotation) se redessine sans rien demander, et une vignette qui n'a plus à venir (la page
// est partie, ou a tourné) est annulée. Le moteur dessine une vignette à la fois. Une page à laquelle la personne a ajouté du texte ou des formes (lot 4), ou
// une page vierge qui en porte, est dessinée par le moteur avec ce qu'elle porte (`preview`) : sa vignette montre le résultat, pas la page d'origine.

import { specsOf } from './atelier-plan.js';
import { editsKey } from './atelier-edits.js';

export const THUMB_WIDTH = 168; // la largeur de dessin, en pixels : assez pour une vignette de 72 pixels sur un écran dense
const CACHE_MAX = 400; // les vignettes gardées (un bitmap de 168 pixels pèse une centaine de Ko)

const keyOf = spec => `${spec.blank ? `b${spec.w}x${spec.h}` : `${spec.src}:${spec.i}`}:${spec.rot}:${editsKey(spec.edits)}`;

export class Thumbs {
  #frame;
  #root;
  #cache = new Map(); // clé → { bitmap, w, h } ; le plus récemment servi en dernier
  #states = new WeakMap(); // canevas → { spec, key, shown, visible, job }
  #observer = null;
  #closed = false;

  // opts : { frame (un AtelierFrame), root (le conteneur qui défile : les vignettes qui en sont loin attendent), observe (un IntersectionObserver, ou rien pour
  //   que tout soit demandé) }
  constructor({ frame, root, observe = globalThis.IntersectionObserver }) {
    this.#frame = frame;
    this.#root = root;
    if (typeof observe === 'function') {
      this.#observer = new observe(entries => entries.forEach(entry => this.#seen(entry.target, entry.isIntersecting)), { root, rootMargin: '240px 0px' });
    }
  }

  // La page `spec` ({ src, i, rot, edits? }, ou { blank, w, h, rot, edits } pour une page vierge) se dessine dans `canvas` : tout de suite quand elle est
  // gardée, sinon quand elle approche de l'écran.
  paint(canvas, spec) {
    if (this.#closed) return;
    const state = this.#states.get(canvas) || this.#start(canvas);
    const key = keyOf(spec);
    if (state.key === key) return;
    this.#abandon(state);
    state.spec = spec;
    state.key = key;
    if (this.#draw(canvas, key)) { state.shown = key; return; }
    if (state.visible) this.#ask(canvas, state);
  }

  // Le canevas quitte la grille : sa vignette en route est annulée.
  release(canvas) {
    const state = this.#states.get(canvas);
    if (!state) return;
    this.#abandon(state);
    if (this.#observer) this.#observer.unobserve(canvas);
    this.#states.delete(canvas);
  }

  close() {
    this.#closed = true;
    if (this.#observer) this.#observer.disconnect();
    for (const one of this.#cache.values()) one.bitmap.close();
    this.#cache.clear();
  }

  #start(canvas) {
    const state = { spec: null, key: '', shown: '', visible: !this.#observer, job: null };
    this.#states.set(canvas, state);
    if (this.#observer) this.#observer.observe(canvas);
    return state;
  }

  #abandon(state) {
    if (state.job) { state.job.cancel(); state.job = null; }
  }

  #seen(canvas, visible) {
    const state = this.#states.get(canvas);
    if (!state) return;
    state.visible = visible;
    if (visible && state.key && state.shown !== state.key && !state.job) this.#ask(canvas, state);
  }

  #ask(canvas, state) {
    const { spec, key } = state;
    const edited = spec.blank || (spec.edits && spec.edits.length);
    const job = edited ? this.#frame.preview(specsOf([spec])[0], null, null, 0, 1, THUMB_WIDTH) : this.#frame.thumb(spec.src, spec.i, spec.rot, THUMB_WIDTH);
    state.job = job;
    job.promise.then(result => {
      if (state.job === job) state.job = null;
      if (!result) return;
      if (this.#closed || state.key !== key || !this.#states.has(canvas)) { result.bitmap.close(); return; }
      this.#keep(key, result);
      if (this.#draw(canvas, key)) state.shown = key;
    });
  }

  #keep(key, result) {
    const old = this.#cache.get(key);
    if (old) old.bitmap.close();
    this.#cache.set(key, result);
    for (const [oldKey, one] of this.#cache) {
      if (this.#cache.size <= CACHE_MAX) break;
      one.bitmap.close();
      this.#cache.delete(oldKey);
    }
  }

  // Dessine la vignette gardée sous `key` dans `canvas`, et donne à sa boîte la proportion de la page. Rend false quand elle n'est pas gardée.
  #draw(canvas, key) {
    const one = this.#cache.get(key);
    if (!one) return false;
    this.#cache.delete(key);
    this.#cache.set(key, one);
    canvas.width = one.w;
    canvas.height = one.h;
    const context = canvas.getContext('2d');
    if (context) context.drawImage(one.bitmap, 0, 0);
    if (canvas.parentElement) canvas.parentElement.style.setProperty('--ar', `${one.w} / ${one.h}`);
    return true;
  }
}

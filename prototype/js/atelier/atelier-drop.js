// Déposer des PDF de l'ordinateur dans la fenêtre de l'atelier PDF (demande du porteur du 08/12, retour sur le lot 1) : un PDF déposé sur une ligne s'y insère
// à l'intervalle le plus proche du pointeur (avant la première page comme après la dernière) ; déposé ailleurs, ou sur la bande « nouvelle ligne » qui apparaît
// pendant le survol, il devient une ligne de plus. Le trait d'insertion est celui du glisser de pages (js/atelier/atelier-drag.js). Ce module ne lit pas les
// fichiers et ne touche pas au plan : il rend `on.files(fichiers, cible)` (`cible` : { kind: 'line', line, at } ou { kind: 'new' }) ; le contrôle les lit (le
// moteur dit ce qui n'est pas un PDF) et les pose. Le glisser de fichiers du système est celui du navigateur (événements `drag*`), contrairement au glisser de
// pages (événements de pointeur).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { isCovered } from '../ui/modal.js';
import { gapIndex, placeBar } from './atelier-drag.js';
import { PAGE_CLASS } from './atelier-grid.js';

const FILES = 'Files';
export const carriesFiles = event => Boolean(event.dataTransfer) && Array.prototype.includes.call(event.dataTransfer.types || [], FILES);

export class FileDrop {
  #o;
  #bar = h('div', { class: 'at-ins', hidden: true });
  #strip;
  #lit = null; // la ligne éclairée

  // opts : { root (la fenêtre : le voile), body (ce qui défile, où la bande se pose), grid (les lignes), t, say(texte), lineName(id) -> le nom de la ligne,
  //   on: { files(fichiers, cible) } }
  constructor(opts) {
    this.#o = opts;
    this.#strip = h('div', { class: 'at-drop-new', hidden: true, dataset: { fk: 'at-drop-new' } }, icon('line-plus'),
      h('span', null, opts.t('at.drop.newLine')));
    opts.body.append(this.#strip);
    const { root } = opts;
    for (const type of ['dragenter', 'dragover']) root.addEventListener(type, event => this.#over(event));
    root.addEventListener('dragleave', event => this.#leave(event));
    root.addEventListener('drop', event => this.#drop(event));
  }

  // Où tomberait le fichier : la ligne sous le pointeur et l'intervalle le plus proche, sinon une nouvelle ligne.
  #locate(x, y) {
    const { root, grid } = this.#o;
    for (const node of root.ownerDocument.elementsFromPoint(x, y)) {
      const line = node.closest && node.closest('.at-line');
      if (!line || !grid.contains(line)) continue;
      const pages = line.querySelector('.at-pages');
      const rects = [...pages.querySelectorAll(`.${PAGE_CLASS}`)].map(tile => tile.getBoundingClientRect());
      return { kind: 'line', line: pages.dataset.line, at: gapIndex(rects, x, y), pages, rects, element: line };
    }
    return { kind: 'new' };
  }

  #over(event) {
    if (!carriesFiles(event) || isCovered(this.#o.root)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.#strip.hidden = false;
    this.#show(this.#locate(event.clientX, event.clientY));
  }

  #show(target) {
    const { t, say, lineName } = this.#o;
    this.#bar.hidden = true;
    if (this.#lit && this.#lit !== target.element) this.#lit.classList.remove('is-drop');
    this.#lit = target.element || null;
    if (this.#lit) this.#lit.classList.add('is-drop');
    this.#strip.classList.toggle('is-over', target.kind === 'new');
    if (target.kind === 'new') { say(t('at.drop.hintNew')); return; }
    placeBar(this.#bar, target.pages, target.rects, target.at);
    const name = lineName(target.line);
    say(!target.rects.length || target.at === 0 ? t('at.drop.hintStart', { name }) :
      (target.at >= target.rects.length ? t('at.drop.hintEnd', { name }) : t('at.drop.hintAt', { name, n: target.at + 1 })));
  }

  // Le pointeur sort de la fenêtre (et non d'un enfant à l'autre) : plus rien n'est éclairé.
  #leave(event) {
    if (!carriesFiles(event) || this.#o.root.contains(event.relatedTarget)) return;
    this.reset();
  }

  #drop(event) {
    if (!carriesFiles(event) || isCovered(this.#o.root)) return;
    event.preventDefault();
    const target = this.#locate(event.clientX, event.clientY);
    const files = [...(event.dataTransfer.files || [])];
    this.reset();
    if (files.length) this.#o.on.files(files, target.kind === 'new' ? { kind: 'new' } : { kind: 'line', line: target.line, at: target.at });
  }

  reset() {
    this.#bar.hidden = true;
    this.#strip.hidden = true;
    this.#strip.classList.remove('is-over');
    if (this.#lit) this.#lit.classList.remove('is-drop');
    this.#lit = null;
  }

  close() {
    this.reset();
    this.#strip.remove();
    this.#bar.remove();
  }

  // La langue a changé : le texte de la bande se relit.
  relabel(t) {
    this.#o = { ...this.#o, t };
    this.#strip.replaceChildren(icon('line-plus'), h('span', null, t('at.drop.newLine')));
  }
}

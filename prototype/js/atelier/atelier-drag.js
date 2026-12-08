// Glisser des pages dans l'atelier PDF (demande du porteur du 08/12) : à la souris et au doigt (événements de pointeur : le glisser HTML5 ne se termine pas
// sous Firefox sans écran, mesuré le 08/12), sans écouteur sur le document tant qu'aucun glissement n'est commencé. Une page glissée dans sa propre ligne se
// déplace ; glissée dans une autre ligne elle est COPIÉE (la ligne d'origine reste intacte : c'est ainsi qu'on remplace la page 1 d'un PDF par celle d'un
// autre). Pendant le glissement dans sa propre ligne, les pages glissées sortent de la grille (la place qu'elles laissent se referme), un trait montre où elles
// tomberaient, et la grille défile quand le pointeur est près d'un bord. Ce module ne touche pas au plan : il rend le geste par `on.drop({ from, uids, to, gap,
// copy })` ; `gap` est l'intervalle de la ligne d'arrivée, compté comme à js/atelier/atelier-plan.js (`movePages`, `copyPages`) dans la ligne telle qu'elle
// était avant le geste.

import { h } from '../ui/dom.js';
import { PAGE_CLASS } from './atelier-grid.js';

const THRESHOLD = 5; // les pixels à parcourir avant qu'un appui devienne un glissement
const EDGE = 36; // la distance d'un bord à partir de laquelle la grille défile
const STEP = 14; // les pixels de défilement par tour

// L'intervalle (de 0 à n) le plus proche d'un point, parmi les rectangles des pages dans l'ordre de lecture : avant ou après la page la plus proche, selon que
// le point est à gauche ou à droite de son centre. Sans page : 0.
export function gapIndex(rects, x, y) {
  if (!rects.length) return 0;
  let best = 0;
  let bestDistance = Infinity;
  rects.forEach((rect, i) => {
    const dx = Math.max(rect.left - x, 0, x - rect.right);
    const dy = Math.max(rect.top - y, 0, y - rect.bottom);
    const distance = dy * 4 + dx; // la ligne compte plus que la colonne : une page de la ligne voisine ne vole pas le point
    if (distance < bestDistance) { best = i; bestDistance = distance; }
  });
  const rect = rects[best];
  return x > (rect.left + rect.right) / 2 ? best + 1 : best;
}

// Le trait qui montre l'intervalle `at` d'une ligne (`pages` : sa zone des pages, `rects` : les rectangles de ses pages telles qu'elles seraient).
export function placeBar(bar, pages, rects, at) {
  const box = pages.getBoundingClientRect();
  const edge = at < rects.length ? { x: rects[at].left - 4, rect: rects[at] } : (rects.length ?
    { x: rects[rects.length - 1].right + 4, rect: rects[rects.length - 1] } : { x: box.left + 6, rect: { top: box.top + 4, bottom: box.top + 80 } });
  if (bar.parentNode !== pages) pages.append(bar);
  bar.hidden = false;
  bar.style.left = `${edge.x - box.left + pages.scrollLeft}px`;
  bar.style.top = `${edge.rect.top - box.top}px`;
  bar.style.height = `${edge.rect.bottom - edge.rect.top}px`;
}

export class PageDrag {
  #o;
  #drag = null;
  #wasDrag = false;

  // opts : { root (la grille : l'élément `.at-lines`), scroller (ce qui défile), host (où poser le fantôme), selection() -> Set d'`uid`, select(uid) (choisit
  //   la page seule), t,
  //   on: { drop({ from, uids, to, gap, copy }), cancel() } }
  constructor(opts) {
    this.#o = opts;
    opts.root.addEventListener('pointerdown', event => this.#down(event));
    // Un glissement qui s'achève ne doit pas être pris pour un clic (qui choisirait la page lâchée).
    opts.root.addEventListener('click', event => { if (this.#wasDrag) { event.stopPropagation(); event.preventDefault(); this.#wasDrag = false; } }, true);
  }

  get dragging() { return this.#drag !== null && this.#drag.live; }

  #down(event) {
    const tile = event.target.closest(`.${PAGE_CLASS}`);
    if (event.button !== 0 || !tile || event.target.closest('button') || !this.#o.root.contains(tile)) return;
    const doc = this.#o.root.ownerDocument;
    const drag = { uid: tile.dataset.uid, from: tile.dataset.line, x: event.clientX, y: event.clientY, live: false, ghost: null, bar: null,
      pointer: event.pointerId,
      move: move => this.#move(move), up: up => this.#up(up), key: key => this.#key(key), timer: null, last: null, uids: [], target: null };
    this.#drag = drag;
    doc.addEventListener('pointermove', drag.move);
    doc.addEventListener('pointerup', drag.up);
    doc.addEventListener('pointercancel', drag.up);
    doc.addEventListener('keydown', drag.key, true);
  }

  #move(event) {
    const drag = this.#drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.live) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < THRESHOLD) return;
      this.#begin(drag);
    }
    drag.last = { x: event.clientX, y: event.clientY };
    this.#track(drag);
    event.preventDefault();
  }

  #begin(drag) {
    const { root, selection, select, host } = this.#o;
    if (!selection().has(drag.uid)) select(drag.uid);
    drag.uids = [...root.querySelectorAll(`.${PAGE_CLASS}`)].filter(tile => tile.dataset.line === drag.from &&
      selection().has(tile.dataset.uid)).map(tile => tile.dataset.uid);
    drag.live = true;
    root.classList.add('is-dragging');
    drag.ghost = this.#ghostOf(drag, host.ownerDocument);
    drag.bar = h('div', { class: 'at-ins', hidden: true });
    drag.hint = h('span', { class: 'at-ghost-hint' });
    drag.ghost.append(drag.hint);
    host.append(drag.ghost);
    drag.timer = setInterval(() => this.#scroll(drag), 30);
  }

  // Le fantôme : la vignette de la page saisie, et le nombre de pages quand il y en a plusieurs.
  #ghostOf(drag, doc) {
    const source = this.#o.root.querySelector(`.${PAGE_CLASS}[data-uid="${CSS.escape(drag.uid)}"] canvas`);
    const copy = h('canvas', { class: 'at-ghost-th' });
    if (source && source.width > 1) {
      copy.width = source.width;
      copy.height = source.height;
      const context = copy.getContext('2d');
      if (context) context.drawImage(source, 0, 0);
    }
    const ghost = doc.createElement('div');
    ghost.className = 'at-ghost';
    ghost.append(copy);
    if (drag.uids.length > 1) ghost.append(h('span', { class: 'at-ghost-n' }, String(drag.uids.length)));
    return ghost;
  }

  // Où tomberait la page : la ligne sous le pointeur, l'intervalle le plus proche, et le trait qui le montre.
  #track(drag) {
    const { x, y } = drag.last;
    drag.ghost.style.transform = `translate(${x + 10}px, ${y + 10}px)`;
    const pages = this.#pagesUnder(x, y);
    this.#lift(drag, pages);
    drag.target = pages ? this.#target(drag, pages, x, y) : null;
    this.#showBar(drag);
  }

  #pagesUnder(x, y) {
    const doc = this.#o.root.ownerDocument;
    const stack = doc.elementsFromPoint(x, y);
    for (const node of stack) {
      const line = node.closest && node.closest('.at-line');
      if (line && this.#o.root.contains(line)) return line.querySelector('.at-pages');
    }
    return null;
  }

  // Dans sa propre ligne les pages glissées sortent de la grille ; au-dessus d'une autre ligne (ou d'aucune) elles reviennent, atténuées : la copie ne les
  // retire pas.
  #lift(drag, pages) {
    const same = Boolean(pages) && pages.dataset.line === drag.from;
    const lifted = new Set(drag.uids);
    for (const tile of this.#o.root.querySelectorAll(`.${PAGE_CLASS}`)) {
      const mine = tile.dataset.line === drag.from && lifted.has(tile.dataset.uid);
      tile.classList.toggle('is-lifted', mine && same);
      tile.classList.toggle('is-grabbed', mine && !same);
    }
  }

  #target(drag, pages, x, y) {
    const to = pages.dataset.line;
    const same = to === drag.from;
    const lifted = new Set(drag.uids);
    const tiles = [...pages.querySelectorAll(`.${PAGE_CLASS}`)];
    const shown = same ? tiles.filter(tile => !lifted.has(tile.dataset.uid)) : tiles;
    const gap = gapIndex(shown.map(tile => tile.getBoundingClientRect()), x, y);
    // L'intervalle se compte dans la ligne d'avant le geste : avant la page qu'il précède, ou à la fin.
    const index = gap < shown.length ? tiles.indexOf(shown[gap]) : tiles.length;
    return { to, gap: index, copy: !same, pages, shown, at: gap };
  }

  #showBar(drag) {
    const { target, bar, hint } = drag;
    if (!target) { bar.hidden = true; hint.textContent = ''; return; }
    const { t } = this.#o;
    hint.textContent = t(target.copy ? 'at.copyHint' : 'at.moveHint', { n: drag.uids.length });
    placeBar(bar, target.pages, target.shown.map(tile => tile.getBoundingClientRect()), target.at);
  }

  // La grille défile quand le pointeur est près de son bord haut ou bas.
  #scroll(drag) {
    if (!drag.last) return;
    const box = this.#o.scroller.getBoundingClientRect();
    const { y } = drag.last;
    const step = y < box.top + EDGE ? -STEP : (y > box.bottom - EDGE ? STEP : 0);
    if (!step) return;
    this.#o.scroller.scrollTop += step;
    this.#track(drag);
  }

  #up(event) {
    const drag = this.#drag;
    if (!drag || event.pointerId !== drag.pointer) return;
    const { target, uids, from, live } = drag;
    this.#end();
    if (live && event.type === 'pointerup') {
      this.#wasDrag = true;
      setTimeout(() => { this.#wasDrag = false; }, 0);
      if (target) this.#o.on.drop({ from, uids, to: target.to, gap: target.gap, copy: target.copy });
      else this.#o.on.cancel();
    }
  }

  // Échap abandonne le glissement : rien ne bouge, et Échap ne ferme pas l'atelier à ce moment-là.
  #key(event) {
    const drag = this.#drag;
    if (!drag || !drag.live || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.#end();
    this.#wasDrag = true;
    setTimeout(() => { this.#wasDrag = false; }, 0);
    this.#o.on.cancel();
  }

  #end() {
    const drag = this.#drag;
    if (!drag) return;
    const doc = this.#o.root.ownerDocument;
    doc.removeEventListener('pointermove', drag.move);
    doc.removeEventListener('pointerup', drag.up);
    doc.removeEventListener('pointercancel', drag.up);
    doc.removeEventListener('keydown', drag.key, true);
    clearInterval(drag.timer);
    if (drag.ghost) drag.ghost.remove();
    if (drag.bar) drag.bar.remove();
    this.#o.root.classList.remove('is-dragging');
    for (const tile of this.#o.root.querySelectorAll('.is-lifted, .is-grabbed')) tile.classList.remove('is-lifted', 'is-grabbed');
    this.#drag = null;
  }

  close() { this.#end(); }
}

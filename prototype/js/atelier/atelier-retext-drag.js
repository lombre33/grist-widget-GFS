// Déplacer un texte de « Modifier le texte » (lot 4d-4 de l'atelier PDF, demande du porteur du 15/12 : « il faut que je puisse drag and drop les champs de
// texte où je veux sur le pdf »). Trois gestes : tirer un texte de la page (la souris bouge de plus de quelques pixels : c'est un glisser, sinon c'est un clic
// et le texte se modifie comme avant), tirer la POIGNÉE qui accompagne le texte choisi (c'est le seul moyen quand le champ est ouvert : tirer dans le champ
// sélectionne des lettres), ou les flèches du clavier sur la poignée (un point, dix avec Maj). Pendant le glissé, un double du texte (un morceau de l'image de
// la page) suit la souris et la scène défile quand on approche de son bord ; le texte ne sort jamais de la page ; Échap annule (la fenêtre le passe à
// `cancel`). Au lâcher, le double reste à sa place jusqu'à ce que la page redessinée par le moteur arrive (le texte ne saute pas). Le module ne décide de
// rien : il dit `on.drop(clé, { dx, dy })` (depuis la place d'origine, dans la page vue) et `on.nudge(clé, dx, dy)`.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { keptInside } from './atelier-retext-model.js';

export const DRAG_PX = 5; // de combien de pixels la souris doit bouger avant que ce soit un glisser et non un clic
export const BIG_STEP = 10; // un pas de flèche avec Maj, en points
const STEPS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });
const EDGE = 28; // la scène défile quand la souris est à moins de tant de pixels de son bord
const SCROLL = 16; // de combien de pixels par image
const GRIP = 22; // le côté de la poignée, en pixels
const GROW = 1; // le double déborde du texte d'un point, comme sa boîte
const SETTLE_MS = 4000; // au plus, le double attend la page redessinée

// La souris a-t-elle assez bougé (pixels de l'écran, du point d'appui `from` à `now`) pour que ce soit un glisser ?
export const farEnough = (from, now) => Math.hypot(now.x - from.x, now.y - from.y) > DRAG_PX;

// Où se pose `unit` quand on la glisse de `delta` points de plus que là où elle est montrée : un déplacement depuis sa place d'origine, ramené dans la page
// `page` ({ w, h }).
export function targetOf(unit, delta, page) {
  const home = unit.home || unit.box;
  return keptInside(home, page, { dx: unit.box.x - home.x + delta.x, dy: unit.box.y - home.y + delta.y });
}

// Le pas d'une touche fléchée, en points (BIG_STEP avec Maj) ; null pour toute autre touche.
export function stepOf(event) {
  const step = STEPS[event.key];
  const size = event.shiftKey ? BIG_STEP : 1;
  return step ? { dx: step[0] * size, dy: step[1] * size } : null;
}

// De combien la scène défile (pixels) quand la souris est en `at` dans le rectangle `rect` : vers le bord le plus proche, plus vite à mesure qu'on s'en
// approche.
export function scrollFor(at, rect) {
  const push = (value, low, high) => (value < low + EDGE ? -Math.ceil(SCROLL * Math.min(1, (low + EDGE - value) / EDGE))
    : (value > high - EDGE ? Math.ceil(SCROLL * Math.min(1, (value - (high - EDGE)) / EDGE)) : 0));
  return { x: push(at.x, rect.left, rect.right), y: push(at.y, rect.top, rect.bottom) };
}

export class RetextDrag {
  #o;
  #armed = null; // l'appui qui peut devenir un glisser : { unit, holder, id, from (pixels), grip }
  #live = null; // le glisser en cours : { unit, base ({ dx, dy } avant le glisser), target, start (le point cliqué, en points) }
  #pointer = null; // le dernier point de la souris (pixels)
  #ghost = null;
  #patch = null;
  #timer = null;
  #frame = 0;
  #swallow = false; // le clic qui suit un glisser ne choisit rien
  #unit = null; // le texte de la poignée
  #onMove = event => this.#move(event);
  #onUp = event => this.#up(event, false);
  #onCancel = event => this.#up(event, true);

  // opts : { doc, sheet, layer, canvas, editor, scroller, t, geometry() -> { k, w, h } | null, pointOf(event) -> { x, y } (points), unitAt(event) -> le texte
  //   sous la souris,
  //   editing() -> la clé du texte dont le champ est ouvert, ground(texte) -> la couleur du fond, on: { drop(clé, { dx, dy }), nudge(clé, dx, dy) } }
  constructor(opts) {
    this.#o = opts;
    const label = opts.t('at.rt.grip');
    this.grip = h('button', { type: 'button', class: 'at-rt-grip', hidden: true, title: label, 'aria-label': label, dataset: { fk: 'at-rt-grip' } },
      icon('text-move'));
    opts.sheet.append(this.grip);
    opts.layer.addEventListener('pointerdown', event => this.#down(event, null));
    this.grip.addEventListener('pointerdown', event => this.#down(event, this.#unit));
    // sans pointerdown annulé (d'autres navigateurs), le champ garderait quand même le curseur
    this.grip.addEventListener('mousedown', event => event.preventDefault());
    this.grip.addEventListener('keydown', event => this.#key(event));
  }

  get active() { return this.#live !== null; }

  // Échap pendant un glisser (la fenêtre le demande avant de fermer quoi que ce soit) : il est annulé, le texte reste où il était ; rend vrai quand il y en
  // avait un.
  cancel() {
    if (!this.#live) return false;
    this.#end(true);
    return true;
  }

  // Le clic qui vient après un glisser ne compte pas (la scène le demande une fois).
  consumeClick() {
    const was = this.#swallow;
    this.#swallow = false;
    return was;
  }

  // La poignée suit le texte choisi (`unit`, ou null quand rien n'est choisi, que le texte est grisé ou penché).
  place(unit) {
    const geo = this.#o.geometry();
    this.#unit = unit && unit.editable && unit.box ? unit : null;
    if (!this.#unit || !geo) { this.grip.hidden = true; return; }
    const { x, y, h: tall } = this.#unit.box;
    const style = this.grip.style;
    this.grip.hidden = false;
    style.left = `${Math.max(-9, x * geo.k - GRIP - 4)}px`;
    style.top = `${Math.max(-9, (y + tall / 2) * geo.k - GRIP / 2)}px`;
  }

  // Le double et le cache de l'ancienne place s'en vont (la page redessinée est arrivée, ou la page change).
  clear() {
    if (this.#timer !== null) { clearTimeout(this.#timer); this.#timer = null; }
    if (this.#ghost) { this.#ghost.remove(); this.#ghost = null; }
    if (this.#patch) { this.#patch.remove(); this.#patch = null; }
  }

  // ---------- la souris ----------

  #down(event, fixed) {
    this.#swallow = false;
    if (event.button !== 0 || event.isPrimary === false || this.#live) return;
    const unit = fixed || this.#o.unitAt(event);
    if (!unit || !unit.editable || !unit.box || !this.#o.geometry()) return;
    this.#disarm();
    const holder = event.currentTarget;
    if (fixed) event.preventDefault(); // le champ ouvert garde le curseur pendant qu'on tire la poignée
    this.#armed = { unit, holder, id: event.pointerId, from: { x: event.clientX, y: event.clientY }, grip: Boolean(fixed), start: this.#o.pointOf(event) };
    this.#pointer = { x: event.clientX, y: event.clientY };
    holder.addEventListener('pointermove', this.#onMove);
    holder.addEventListener('pointerup', this.#onUp);
    holder.addEventListener('pointercancel', this.#onCancel);
  }

  #disarm() {
    const armed = this.#armed;
    if (!armed) return;
    armed.holder.removeEventListener('pointermove', this.#onMove);
    armed.holder.removeEventListener('pointerup', this.#onUp);
    armed.holder.removeEventListener('pointercancel', this.#onCancel);
    this.#armed = null;
  }

  #move(event) {
    const armed = this.#armed;
    if (!armed || event.pointerId !== armed.id) return;
    this.#pointer = { x: event.clientX, y: event.clientY };
    if (!this.#live) {
      if (!farEnough(armed.from, this.#pointer)) return;
      this.#begin(armed);
    }
    this.#follow();
  }

  #begin(armed) {
    const geo = this.#o.geometry();
    const { unit } = armed;
    const home = unit.home || unit.box;
    const editing = this.#o.editing() === unit.key;
    this.clear();
    try { armed.holder.setPointerCapture(armed.id); }
      catch { /* la capture est un confort : sans elle le glisser marche tant que la souris reste sur la page */ }
    this.#live = { unit, base: { dx: unit.box.x - home.x, dy: unit.box.y - home.y }, target: null, start: armed.start, editing };
    this.#o.sheet.classList.add('is-dragging');
    if (!editing) this.#ghost = this.#makeGhost(unit, geo);
    this.#frame = this.#o.doc.defaultView.requestAnimationFrame(() => this.#tick());
  }

  // Le double : le morceau de l'image de la page où le texte est (le champ lui-même quand il est ouvert : c'est lui qui montre le texte).
  #makeGhost(unit, geo) {
    const { box } = unit;
    const scale = this.#o.canvas.width / geo.w;
    const left = Math.max(0, Math.floor((box.x - GROW) * scale));
    const top = Math.max(0, Math.floor((box.y - GROW) * scale));
    const width = Math.max(1, Math.min(this.#o.canvas.width - left, Math.ceil((box.w + GROW * 2) * scale)));
    const height = Math.max(1, Math.min(this.#o.canvas.height - top, Math.ceil((box.h + GROW * 2) * scale)));
    const crop = this.#o.doc.createElement('canvas');
    crop.width = width;
    crop.height = height;
    try { crop.getContext('2d').drawImage(this.#o.canvas, left, top, width, height, 0, 0, width, height); }
      catch { /* un double vide vaut mieux que pas de glisser */ }
    const ghost = h('div', { class: 'at-rt-ghost', 'aria-hidden': 'true' }, crop);
    ghost.style.left = `${(box.x - GROW) * geo.k}px`;
    ghost.style.top = `${(box.y - GROW) * geo.k}px`;
    ghost.style.width = `${(box.w + GROW * 2) * geo.k}px`;
    ghost.style.height = `${(box.h + GROW * 2) * geo.k}px`;
    this.#o.sheet.append(ghost);
    return ghost;
  }

  // Le texte suit la souris : sa place visée (dans la page), et le double (ou le champ) qui y glisse.
  #follow() {
    const live = this.#live;
    const geo = this.#o.geometry();
    if (!live || !geo || !this.#pointer) return;
    const at = this.#o.pointOf({ clientX: this.#pointer.x, clientY: this.#pointer.y });
    live.target = targetOf(live.unit, { x: at.x - live.start.x, y: at.y - live.start.y }, { w: geo.w, h: geo.h });
    const shift = `translate(${(live.target.dx - live.base.dx) * geo.k}px, ${(live.target.dy - live.base.dy) * geo.k}px)`;
    if (live.editing) this.#o.editor.style.transform = shift; else if (this.#ghost) this.#ghost.style.transform = shift;
  }

  // Près du bord de la scène, elle défile et le texte suit (la page est plus haute que la scène : sans cela on ne pourrait pas le descendre).
  #tick() {
    if (!this.#live) return;
    const scroller = this.#o.scroller;
    const move = scrollFor(this.#pointer, scroller.getBoundingClientRect());
    if (move.x || move.y) { scroller.scrollBy(move.x, move.y); this.#follow(); }
    this.#frame = this.#o.doc.defaultView.requestAnimationFrame(() => this.#tick());
  }

  #up(event, cancelled) {
    const armed = this.#armed;
    if (!armed || event.pointerId !== armed.id) return;
    this.#end(cancelled);
  }

  // Le glisser se termine : lâché (le texte se pose, le double reste en attendant la page neuve) ou annulé (tout revient).
  #end(cancelled) {
    const armed = this.#armed;
    const live = this.#live;
    this.#disarm();
    this.#live = null;
    if (this.#frame) { this.#o.doc.defaultView.cancelAnimationFrame(this.#frame); this.#frame = 0; }
    this.#o.sheet.classList.remove('is-dragging');
    if (armed) { try { armed.holder.releasePointerCapture(armed.id); } catch { /* déjà relâchée */ } }
    if (!live) return;
    this.#swallow = true; // le clic qui suit le lâcher ne choisit rien (jusqu'à l'appui suivant)
    const moved = !cancelled && live.target && (live.target.dx !== live.base.dx || live.target.dy !== live.base.dy);
    if (live.editing) this.#o.editor.style.transform = '';
    if (!moved) { this.clear(); return; }
    if (!live.editing) this.#cover(live.unit);
    this.#timer = setTimeout(() => this.clear(), SETTLE_MS);
    this.#o.on.drop(live.unit.key, live.target);
  }

  // L'ancienne place se couvre de la couleur du fond jusqu'à la page redessinée : le texte n'y est plus.
  #cover(unit) {
    const geo = this.#o.geometry();
    if (!geo) return;
    const { box } = unit;
    const patch = h('div', { class: 'at-rt-patch', 'aria-hidden': 'true' });
    patch.style.left = `${(box.x - GROW) * geo.k}px`;
    patch.style.top = `${(box.y - GROW) * geo.k}px`;
    patch.style.width = `${(box.w + GROW * 2) * geo.k}px`;
    patch.style.height = `${(box.h + GROW * 2) * geo.k}px`;
    patch.style.background = this.#o.ground(unit) || 'var(--image-ground)';
    this.#o.sheet.insertBefore(patch, this.#ghost || this.grip);
    this.#patch = patch;
  }

  // ---------- le clavier ----------

  // Les flèches sur la poignée : le texte glisse d'un point (dix avec Maj).
  #key(event) {
    const step = stepOf(event);
    if (!step || event.ctrlKey || event.metaKey || event.altKey || !this.#unit) return;
    event.preventDefault();
    event.stopPropagation();
    this.#o.on.nudge(this.#unit.key, step.dx, step.dy);
  }
}

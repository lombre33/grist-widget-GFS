// La console de fichiers fixée en bas de GFS (retour du porteur du 23/12 : « une option pour la snap en bas de GFS, elle reste partout avec nous dans
// l'explorateur »). Un panneau, pas une fenêtre : rien n'est mis de côté, ni voile ni piège du clavier, l'explorateur (ou l'app ouverte) reste utilisable
// au-dessus. Il se pose APRÈS la scène (`#stage`) dans la page, qui devient une colonne : la scène garde tout ce qu'elle a (l'explorateur, les cadres des apps,
// la barre flottante) et en perd seulement la hauteur du panneau, donc la barre dit aux apps ce qu'elle recouvre sans rien changer. Fermé, la page est
// exactement celle d'avant. Il tient le même volet (js/console/console-shell-pane.js) que la fenêtre : le contrôleur (js/console/console-control.js) lui donne
// le journal et les commandes. La hauteur se tire à la souris par la poignée du haut, ou aux flèches ↑ ↓ ; elle est gardée sur l'onglet.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { keyStore } from '../shell/stored-choice.js';
import { ShellPane } from './console-shell-pane.js';
import { followSwitch } from './follow-switch.js';

export const DOCK_HEIGHT_KEY = 'gfs.console.dock.height';
const MIN = 120; // la hauteur la plus petite du panneau
const SPARE = 160; // ce que la scène garde au moins au-dessus de lui
const STEP = 16; // un appui sur ↑ ou ↓
const SHORT = 320; // sous cette hauteur la scène ne tient plus la barre de l'explorateur debout : elle se couche (css/explorer.css, `data-cs-short`)

const clamp = (value, max) => Math.max(MIN, Math.min(value, max));

export class ConsoleDock {
  #o;
  #refs = null;
  #pane = null;
  #switch = null; // le commutateur du dossier (js/console/follow-switch.js)
  #watch = null; // l'observateur de la hauteur de la scène
  #height;
  #store;

  // opts : { stage (la scène : le panneau se pose après elle), t, shell (les options du volet : draft, onDraft, onRun, history, onComplete), follow (la
  //   position
  //   du commutateur du dossier : 'off' | 'console' | 'explorer'), onFollow(position), onWindow() (« Dans une fenêtre »), onClose(), win? }
  constructor(opts) {
    this.#o = opts;
    this.#store = keyStore(opts.win || window, DOCK_HEIGHT_KEY, 'sessionStorage');
    const kept = Number(this.#store.read());
    this.#height = Number.isFinite(kept) && kept > 0 ? kept : 0;
  }

  get isOpen() { return this.#refs !== null; }

  get pane() { return this.#pane; }

  get node() { return this.#refs ? this.#refs.root : null; }

  open() {
    if (this.#refs) return;
    this.#build();
    const { stage } = this.#o;
    stage.after(this.#refs.root);
    stage.ownerDocument.body.dataset.csDock = '';
    this.#size(this.#height || this.#fallback());
    this.#paint();
    const { ResizeObserver: Observer } = stage.ownerDocument.defaultView;
    if (Observer) { this.#watch = new Observer(() => this.#short()); this.#watch.observe(stage); }
  }

  close() {
    if (!this.#refs) return;
    const { stage } = this.#o;
    this.#refs.root.remove();
    delete stage.ownerDocument.body.dataset.csDock;
    delete stage.ownerDocument.body.dataset.csShort;
    if (this.#watch) this.#watch.disconnect();
    this.#watch = null;
    this.#refs = null;
    this.#pane = null;
    this.#o.onClose();
  }

  relocalize({ t }) {
    this.#o = { ...this.#o, t };
    if (this.#pane) this.#pane.relocalize({ t });
    this.#paint();
  }

  // Le commutateur du dossier a changé ailleurs (la fenêtre) : il le dit.
  setFollow(follow) {
    this.#o = { ...this.#o, follow };
    this.#paint();
  }

  // Un tiers de la page, entre 140 et 240 px : de quoi lire quelques lignes sans prendre l'explorateur (700 × 400 : il reste plus de la moitié de la scène).
  #fallback() {
    const page = this.#o.stage.ownerDocument.body.clientHeight || 400;
    return Math.max(140, Math.min(240, Math.round(page / 3)));
  }

  #max() {
    const page = this.#o.stage.ownerDocument.body.clientHeight || 400;
    return Math.max(MIN, page - SPARE);
  }

  // La hauteur du panneau (un jeton de la page : la feuille de style la lit) ; gardée seulement quand la personne la tire.
  #size(value, keep = false) {
    const height = clamp(value, this.#max());
    this.#refs.root.style.setProperty('--cs-dock-h', `${height}px`);
    this.#refs.grip.setAttribute('aria-valuenow', String(height));
    this.#refs.grip.setAttribute('aria-valuemin', String(MIN));
    this.#refs.grip.setAttribute('aria-valuemax', String(this.#max()));
    if (keep) { this.#height = height; this.#store.write(String(height)); }
    this.#short();
    return height;
  }

  // La scène a perdu de la hauteur : sous 320 px la barre de l'explorateur se couche en haut, comme dans un panneau bas (la règle de hauteur de
  // css/explorer.css lit la fenêtre, non la scène).
  #short() {
    if (!this.#refs) return;
    const { stage } = this.#o;
    const body = stage.ownerDocument.body;
    if (stage.getBoundingClientRect().height < SHORT) body.dataset.csShort = '';
    else delete body.dataset.csShort;
  }

  #build() {
    const o = this.#o;
    this.#switch = followSwitch({ t: o.t, win: o.stage.ownerDocument.defaultView, onPick: mode => o.onFollow(mode), onGated: () => {} });
    const button = (act, glyph) => h('button', { type: 'button', class: 'btn sm cs-dock-btn', dataset: { act, fk: `dock-${act}` } }, icon(glyph),
      h('span', { class: 'cs-label' }));
    const refs = {
      grip: h('div', { class: 'cs-dock-grip', role: 'separator', 'aria-orientation': 'horizontal', tabindex: '0', dataset: { fk: 'dock-grip' } }),
      title: h('span', { class: 'cs-dock-title' }),
      follow: this.#switch.node,
      window: button('window', 'expand'),
      close: button('close', 'x'),
    };
    this.#pane = new ShellPane({ t: o.t, primary: false, ...o.shell });
    this.#pane.hidden = false;
    refs.root = h('section', { class: 'cs-dock', role: 'region' }, refs.grip,
      h('div', { class: 'cs-dock-head' }, icon('terminal', 'cs-logo'), refs.title, h('span', { class: 'cs-grow' }), refs.follow, refs.window, refs.close),
        this.#pane.node);
    this.#refs = refs;
    refs.root.addEventListener('click', event => this.#click(event));
    refs.grip.addEventListener('pointerdown', event => this.#drag(event));
    refs.grip.addEventListener('keydown', event => this.#gripKey(event));
    refs.root.addEventListener('keydown', event => this.#key(event));
  }

  #paint() {
    const { t, follow } = this.#o;
    const r = this.#refs;
    r.root.setAttribute('aria-label', t('cs.dock.label'));
    r.title.textContent = t('cs.dock.label');
    r.grip.setAttribute('aria-label', t('cs.dock.size'));
    r.grip.title = t('cs.dock.size');
    for (const [button, label, tip] of [[r.window, 'cs.dock.off', 'cs.dock.off.tip'], [r.close, 'cs.close', 'cs.dock.close.tip']]) {
      button.querySelector('.cs-label').textContent = t(label);
      button.title = t(tip);
    }
    this.#switch.relocalize({ t });
    this.#switch.paint({ mode: follow, disabled: false });
  }

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || !this.#refs.root.contains(button)) return;
    const acts = { window: () => this.#o.onWindow(), close: () => this.close() };
    if (acts[button.dataset.act]) acts[button.dataset.act]();
  }

  // La poignée suit la souris tant que le bouton est enfoncé ; le haut de la poignée est le haut du panneau.
  #drag(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const doc = this.#o.stage.ownerDocument;
    const grip = this.#refs.grip;
    const move = at => this.#size(doc.body.getBoundingClientRect().bottom - at.clientY, true);
    const stop = () => {
      doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', stop); doc.removeEventListener('pointercancel', stop); };
    doc.addEventListener('pointermove', move);
    doc.addEventListener('pointerup', stop);
    doc.addEventListener('pointercancel', stop);
    if (grip.focus) grip.focus({ preventScroll: true });
  }

  // Tab complète dans la ligne de commande (sinon il passe au bouton suivant) ; Échap rend le clavier à la page sans fermer le panneau, et l'explorateur, qui
  // ferme sur Échap, ne le voit pas (l'événement est déjà traité).
  #key(event) {
    if (event.key === 'Tab' && event.target === this.#pane.input) this.#pane.completeKey(event);
    else if (event.key === 'Escape') { event.preventDefault(); if (event.target.blur) event.target.blur(); }
  }

  #gripKey(event) {
    const now = Number(this.#refs.grip.getAttribute('aria-valuenow'));
    const keys = { ArrowUp: now + STEP, ArrowDown: now - STEP, Home: MIN, End: this.#max() };
    if (!(event.key in keys)) return;
    event.preventDefault();
    this.#size(keys[event.key], true);
  }
}

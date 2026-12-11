// La fenêtre « Modifier la page » de l'atelier PDF (lot 4, demande du porteur du 08/12 : « modifier les PDF ») : le texte, les formes, les traits et flèches et
// le surlignage, une image ou sa signature (lot 4b) se posent SUR la page ; rien de ce qui est dans le PDF ne change. Une fenêtre sur la base commune
// (js/ui/modal.js) : les outils à gauche, la page au milieu (js/atelier/atelier-edit-stage.js), les réglages à droite (js/atelier/atelier-edit-props.js),
// « Terminé » en bas. Pas d'« Annuler » de
// fenêtre : chaque geste se garde tout de suite (règle absolue du porteur : un texte tapé n'est jamais perdu), « Annuler » et « Rétablir » défont et refont ses
// gestes un à un, et « Annuler » de l'atelier défait toute la séance d'un coup. Échap ferme comme « Terminé », sauf s'il y a d'abord une frappe, un tracé, un
// outil ou un choix à défaire.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { TOOLS } from './atelier-edit-session.js';
import { Stage } from './atelier-edit-stage.js';
import { Props } from './atelier-edit-props.js';
import { ColorMenus } from './atelier-color-field.js';
import { Inserter } from './atelier-edit-insert.js';
import { unsupportedIn } from './atelier-edits.js';

const PREVIEW_WIDTH = 1100; // des pixels : de quoi rester net jusqu'au plus grand zoom de la scène
const GLYPH = Object.freeze({ select: 'pointer', text: 'text', rect: 'shape-rect', ellipse: 'ellipse', line: 'stroke', arrow: 'arrow', hilite: 'highlight',
  redact: 'redact' });

// Poser une image ou une signature n'est pas un outil qu'on garde en main : un geste qui pose, puis « Choisir » reprend la main.
const ACTIONS = Object.freeze(['image', 'signature']);
const ACTION_GLYPH = Object.freeze({ image: 'image-add', signature: 'signature' });
const ACTION_KEY = Object.freeze({ i: 'image', s: 'signature' });

const NUDGE = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });
const SHORTCUT = Object.freeze({ v: 'select', t: 'text', r: 'rect', e: 'ellipse', l: 'line', a: 'arrow', h: 'hilite', c: 'redact' });

class EditWindow {
  #o;
  #session;
  #stage;
  #props;
  #colors;
  #inserter;
  #refs;
  #modal = null;
  #job = null;
  #generation = 0;
  #held = false; // une phrase du pied qui reste (« Ajouté : Rectangle ») jusqu'au prochain geste

  // opts : { container, inertTargets(), t, lang() → 'fr' | 'en' (le sélecteur de couleur), name (le document), session (js/atelier/atelier-edit-session.js),
  //   pictures (la réserve d'images posées,
  //   js/atelier/atelier-pictures.js), base(at) -> { promise, cancel } : la page `at` de
  //   la ligne telle
  //   que le moteur la dessine SANS ses ajouts, droite, à PREVIEW_WIDTH pixels ; la promesse vaut { bitmap, w, h, pw, ph } (pw et ph : sa taille en points) ou
  //   null,
  //   rotated(at) -> la page est tournée dans l'atelier }
  constructor(opts) {
    this.#o = opts;
    this.#session = opts.session;
  }

  open() {
    const { container, inertTargets } = this.#o;
    this.#build();
    this.#modal = openModal({ container, section: this.#refs.section, inertTargets, first: this.#refs.tools[0], cancel: null, keepOpen: () => this.#escape() });
    this.#refs.done.addEventListener('click', () => this.#close());
    this.#refs.section.addEventListener('keydown', event => this.#key(event));
    this.#repaint();
    void this.#load();
    return this.#modal.result.then(() => this.#cleanup());
  }

  // ---------- le cadre ----------

  #build() {
    const { t, name } = this.#o;
    const stage = new Stage({ doc: this.#o.container.ownerDocument, t, session: this.#session, pictures: this.#o.pictures,
      on: { changed: () => this.#repaint(), said: text => this.#say(text) } });
    // Les couleurs : le sélecteur de GFS, dont le menu se pose sur le voile de cette fenêtre (js/atelier/atelier-color-field.js).
    this.#colors = new ColorMenus({ lang: this.#o.lang, container: this.#o.container, inertTargets: this.#o.inertTargets,
      host: () => this.#refs.section.parentNode });
    const props = new Props({ t, session: this.#session, colors: this.#colors, on: { set: values => { this.#session.set(values); this.#after(); },
      remove: () => stage.removeCurrent() } });
    this.#stage = stage;
    this.#props = props;
    this.#inserter = new Inserter({ doc: this.#o.container.ownerDocument, container: this.#o.container, inertTargets: this.#o.inertTargets, t,
      session: this.#session,
      stage, pictures: this.#o.pictures, say: text => this.#say(text), changed: () => this.#repaint(), open: () => Boolean(this.#modal), lang: this.#o.lang,
      ...this.#o.insert });
    const button = (key, glyph, text, click) => h('button', { type: 'button', class: 'btn sm at-ib2', dataset: { fk: `at-ed-${key}` }, title: t(text),
      'aria-label': t(text),
      on: { click } }, icon(glyph));
    const refs = {
      title: h('h2', { id: 'at-ed-title' }, t('at.ed.title')), for: h('span', { class: 'at-dc-for' }, t('at.ed.for', { name })),
      prev: button('prev', 'chev-left', 'at.ed.prev', () => this.#go(-1)), next: button('next', 'chev-right', 'at.ed.next', () => this.#go(1)),
      where: h('span', { class: 'at-dc-where', 'aria-live': 'polite' }),
      zoomOut: button('zoom-out', 'minus', 'at.ed.zoomOut', () => this.#zoom(-1)), zoomFit: button('zoom-fit', 'fit', 'at.ed.zoomFit', () => this.#zoom(0)),
      zoomIn: button('zoom-in', 'plus', 'at.ed.zoomIn', () => this.#zoom(1)),
      undo: button('undo', 'undo', 'at.ed.undo', () => this.#undo(false)), redo: button('redo', 'redo', 'at.ed.redo', () => this.#undo(true)),
      warn: h('p', { class: 'mod-note at-dc-warn', 'aria-live': 'polite' }), info: h('p', { class: 'mod-note', 'aria-live': 'polite' }),
      done: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-ed-done' } }, icon('check'), t('at.ed.done')),
    };
    refs.tools = TOOLS.map(tool => h('button', { type: 'button', class: 'btn sm at-ed-tool', dataset: { fk: `at-ed-tool-${tool}`, tool },
      'aria-pressed': 'false',
      title: t(`at.ed.tool.${tool}`), 'aria-label': t(`at.ed.tool.${tool}`), on: { click: () => this.#use(tool) } }, icon(GLYPH[tool])));
    refs.actions = ACTIONS.map(kind => h('button', { type: 'button', class: 'btn sm at-ed-act', dataset: { fk: `at-ed-act-${kind}`, act: kind },
      title: t(`at.ed.act.${kind}`), 'aria-label': t(`at.ed.act.${kind}`), on: { click: () => void this.#insert(kind) } }, icon(ACTION_GLYPH[kind])));
    refs.section = h('section', { class: 'mod at-ed', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-ed-title' },
      h('header', { class: 'mod-head at-ed-head' }, h('div', { class: 'at-ed-top' }, refs.title, refs.for, h('span', { class: 'at-grow' }), refs.prev,
        refs.where, refs.next,
        h('span', { class: 'at-sep' }, ''), refs.zoomOut, refs.zoomFit, refs.zoomIn, h('span', { class: 'at-sep' }, ''), refs.undo, refs.redo)),
      h('div', { class: 'mod-body at-ed-body' }, h('div', { class: 'at-ed-tools', role: 'toolbar', 'aria-orientation': 'vertical',
        'aria-label': t('at.ed.tools') }, ...refs.tools, ...refs.actions),
        stage.element, props.element),
      h('footer', { class: 'mod-foot' }, h('div', { class: 'at-dc-notes' }, refs.warn, refs.info), refs.done));
    this.#refs = refs;
  }

  // ---------- la page montrée ----------

  // La page de rang `at` de la séance, dessinée par le moteur sans ses ajouts : la scène la montre quand elle arrive ; une réponse arrivée trop tard est jetée.
  async #load() {
    const { t, base } = this.#o;
    const turn = ++this.#generation;
    if (this.#job) this.#job.cancel();
    this.#job = null;
    const session = this.#session;
    if (!session.page) { this.#stage.say(t('at.ed.noPage')); return; }
    this.#stage.say(t('at.ed.loading'));
    const job = base(session.at);
    this.#job = job;
    const got = await job.promise;
    if (turn !== this.#generation || !this.#modal) { if (got) got.bitmap.close(); return; }
    if (!got || !(got.pw > 0) || !(got.ph > 0)) { if (got) got.bitmap.close(); this.#stage.say(t('at.ed.failed'), () => void this.#load()); return; }
    this.#stage.show({ w: got.pw, h: got.ph, bitmap: got.bitmap });
    this.#repaint();
  }

  #go(step) {
    const session = this.#session;
    session.finishEditing();
    if (!this.#stage.cancelDrag() && !session.go(session.at + step)) return;
    this.#held = false;
    void this.#load();
    this.#repaint();
  }

  #zoom(step) {
    if (step === 0) this.#stage.zoomFit(); else this.#stage.zoomBy(step);
    this.#repaint();
  }

  // ---------- les gestes de la barre ----------

  #use(tool) {
    this.#session.finishEditing();
    this.#session.use(tool);
    this.#held = false;
    this.#stage.render();
    this.#repaint();
  }

  // « Image » et « Signature » : la phrase du pied dit ce qui se passe (lecture, refus), la séance garde le geste comme les autres.
  async #insert(kind) {
    this.#stage.cancelDrag();
    this.#held = false;
    await (kind === 'image' ? this.#inserter.image() : this.#inserter.signature());
  }

  #undo(again) {
    const session = this.#session;
    session.finishEditing();
    const before = session.at;
    if (!(again ? session.redo() : session.undo())) return;
    this.#held = false;
    if (session.at !== before) void this.#load(); else this.#stage.render();
    this.#repaint();
  }

  // Un réglage vient d'être posé : la page et les réglages se redessinent.
  #after() {
    this.#stage.render();
    this.#repaint();
  }

  // Échap : une frappe, un tracé, un outil, un choix à défaire d'abord ; la fenêtre ne se ferme que quand il n'y a plus rien de tel.
  #escape() {
    if (this.#stage.cancelDrag() || this.#session.escape()) { this.#stage.render(); this.#repaint(); return true; }
    return false;
  }

  #close() {
    this.#session.finishEditing();
    this.#stage.cancelDrag();
    this.#modal.done(null);
  }

  #cleanup() {
    this.#generation++;
    this.#colors.close();
    if (this.#job) this.#job.cancel();
    this.#stage.close();
    this.#modal = null;
  }

  // ---------- le clavier ----------

  // Ce que la fenêtre fait des touches tapées ailleurs que dans un champ : Ctrl+Z, Suppr, flèches (déplacer), + - 0 (zoom), PageHaut et PageBas (de page en
  // page), une lettre pour chaque outil. Une table [la touche est-elle celle-ci ?, ce qu'elle fait] ; `faux` rendu par le geste : il n'a rien fait, la touche
  // reste au navigateur.
  #key(event) {
    const target = event.target;
    if (target.closest && target.closest('textarea, input')) return;
    const k = { key: event.key.length === 1 ? event.key.toLowerCase() : event.key, mod: event.ctrlKey || event.metaKey, alt: event.altKey,
      shift: event.shiftKey,
      inSheet: Boolean(target.closest && target.closest('.at-ed-sheet')), onButton: Boolean(target.closest && target.closest('button')) };
    const found = this.#keys().find(([matches]) => matches(k));
    if (!found || found[1](k) === false) return;
    event.preventDefault();
    event.stopPropagation();
  }

  #keys() {
    const step = k => (k.shift ? 10 : 1);
    return [
      [k => k.mod && k.key === 'z', k => this.#undo(k.shift)],
      [k => k.mod && k.key === 'y', () => this.#undo(true)],
      [k => k.mod || k.alt, () => false],
      [k => (k.key === 'Delete' || k.key === 'Backspace') && k.inSheet, () => this.#stage.removeCurrent()],
      [k => Boolean(NUDGE[k.key]) && k.inSheet, k => this.#stage.nudge(NUDGE[k.key][0] * step(k), NUDGE[k.key][1] * step(k))],
      [k => k.key === '+' || k.key === '=', () => this.#zoom(1)],
      [k => k.key === '-', () => this.#zoom(-1)],
      [k => k.key === '0', () => this.#zoom(0)],
      [k => k.key === 'PageUp' || k.key === 'PageDown', k => this.#go(k.key === 'PageUp' ? -1 : 1)],
      [k => Boolean(SHORTCUT[k.key]) && !k.onButton, k => this.#use(SHORTCUT[k.key])],
      [k => Boolean(ACTION_KEY[k.key]) && !k.onButton, k => void this.#insert(ACTION_KEY[k.key])],
    ];
  }

  // ---------- ce qui se voit ----------

  #say(text) {
    this.#held = true;
    this.#refs.info.textContent = text;
  }

  #repaint() {
    const { t } = this.#o;
    const session = this.#session;
    const refs = this.#refs;
    if (!refs) return;
    const grey = (node, off) => { node.setAttribute('aria-disabled', String(off)); node.classList.toggle('is-off', off); };
    for (const node of refs.tools) node.setAttribute('aria-pressed', String(node.dataset.tool === session.tool));
    grey(refs.undo, !session.canUndo);
    grey(refs.redo, !session.canRedo);
    grey(refs.prev, session.at <= 0);
    grey(refs.next, session.at >= session.count - 1);
    refs.where.textContent = session.count ? t('at.ed.pageOf', { n: session.at + 1, total: session.count }) : '';
    const chars = unsupportedIn(session.edits);
    const redacts = session.edits.some(edit => edit.k === 'redact');
    refs.warn.textContent = chars.length ? t('at.ed.chars', { chars: chars.join(' ') }) : (redacts ? t('at.ed.rasterNote') :
      (this.#o.rotated(session.at) ? t('at.ed.rotated') : ''));
    if (!this.#held) refs.info.textContent = t(`at.ed.hint.${session.tool}`);
    this.#props.refresh();
  }
}

// Ouvre la fenêtre ; rend une promesse, tenue à sa fermeture.
export function openEditWindow(opts) {
  return new EditWindow(opts).open();
}

export { PREVIEW_WIDTH };

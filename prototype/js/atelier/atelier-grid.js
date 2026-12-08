// La grille de l'atelier PDF (demande du porteur du 08/12) : une ligne par PDF (ou ligne vierge), et sous son en-tête les vignettes de ses pages. Ce module
// dessine le plan sans rien
// décider : il reçoit le plan (js/atelier/atelier-plan.js) et la sélection, rend le DOM, et dit ce que la personne demande par les rappels de `on`. Le dessin
//   garde les mêmes nœuds d'un tour à l'autre (une vignette déjà dessinée n'est pas refaite) ; une page retirée du plan sort de la grille, il n'en reste rien.
//   Les gestes à la souris (sélection, glisser) sont à js/atelier/atelier-drag.js et js/atelier/atelier-window.js, qui lisent `data-uid`, `data-line` et les
//   classes ci-dessous.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { syncChildren } from '../ui/sync-children.js';
import { formatBytes } from '../weight/weight.js';
import { estimateBytes } from './atelier-plan.js';
import { partsOf } from './atelier-marks.js';

export const PAGE_CLASS = 'at-page';

// Le nombre de pages de l'en-tête et le poids estimé : « 12 pages · environ 1,2 Mo ».
const metaOf = ({ t, locale }, work, line) => `${t('at.line.pages', { n: line.pages.length })} · ${t('at.line.weight', {
  size: formatBytes(estimateBytes(work, line.pages), locale(), t) })}`;

export class Grid {
  #o;
  #root;
  #lines = new Map(); // l'identifiant d'une ligne → ses nœuds
  #pages = new Map(); // l'`uid` d'une page → ses nœuds

  // opts : { t, locale(), thumbs (js/atelier/atelier-thumbs.js), on: { final(lineId), removeLine(lineId), act(act, lineId, uid), blank(lineId) } }
  constructor(opts) {
    this.#o = opts;
    this.#root = h('div', { class: 'at-lines', role: 'group', 'aria-label': opts.t('at.lines') });
  }

  get element() { return this.#root; }

  // Les nœuds d'une page ou d'une ligne, ou null.
  pageNode = uid => (this.#pages.has(uid) ? this.#pages.get(uid).root : null);
  lineNode = id => (this.#lines.has(id) ? this.#lines.get(id).root : null);

  // Redessine : `view` = { selection (un Set d'`uid`), active (l'`uid` qui a le clavier) }.
  render(work, view) {
    const live = new Set();
    const nodes = work.lines.map(line => {
      live.add(line.id);
      const one = this.#lines.get(line.id) || this.#buildLine(line);
      this.#paintLine(one, work, line, view);
      return one.root;
    });
    for (const [id, one] of this.#lines) {
      if (live.has(id)) continue;
      for (const page of one.pageNodes) this.#dropPage(page);
      this.#lines.delete(id);
    }
    syncChildren(this.#root, nodes);
  }

  // Les textes qui changent avec la langue : un redessin les relit (les titres des boutons de vignette sont refaits à chaque tour).
  relabel(t) {
    this.#o = { ...this.#o, t };
    this.#root.setAttribute('aria-label', t('at.lines'));
  }

  focusPage(uid) {
    const node = this.pageNode(uid);
    if (node) node.focus({ preventScroll: false });
  }

  // ---------- une ligne ----------

  #buildLine(line) {
    const { t, on } = this.#o;
    const radio = h('input', { type: 'radio', name: 'at-final', value: line.id, dataset: { fk: `at-final-${line.id}` } });
    const name = h('span', { class: 'at-line-name' });
    const badge = h('span', { class: 'at-badge' }, t('at.line.final'));
    const marks = h('span', { class: 'at-badge is-soft', hidden: true });
    const meta = h('span', { class: 'at-meta' });
    const remove = h('button', { type: 'button', class: 'at-ib', dataset: { fk: `at-line-x-${line.id}` } }, icon('x'));
    const pages = h('div', { class: 'at-pages', role: 'listbox', 'aria-multiselectable': 'true', dataset: { line: line.id } });
    const empty = h('div', { class: 'at-line-empty' });
    const root = h('section', { class: 'at-line', dataset: { line: line.id } },
      h('div', { class: 'at-line-head' }, h('label', { class: 'at-final' }, radio, name), badge, marks, h('span', { class: 'at-grow' }), meta, remove), pages,
        empty);
    radio.addEventListener('change', () => on.final(line.id));
    remove.addEventListener('click', () => on.removeLine(line.id));
    const one = { root, radio, name, badge, marks, meta, remove, pages, empty, pageNodes: [] };
    this.#lines.set(line.id, one);
    return one;
  }

  #paintLine(one, work, line, view) {
    const { t } = this.#o;
    const final = work.finalId === line.id;
    one.root.classList.toggle('is-final', final);
    one.radio.checked = final;
    one.radio.title = t('at.line.makeFinal');
    one.name.textContent = line.name;
    one.badge.hidden = !final;
    const parts = partsOf(line.decor);
    one.marks.hidden = parts.length === 0;
    one.marks.textContent = t(parts.length === 1 && parts[0] === 'compress' ? 'at.line.compressed' : 'at.line.marks');
    one.marks.title = t('at.line.marksTip', { parts: parts.map(part => t(`at.mk.${part}`)).join(', ') });
    one.meta.textContent = metaOf(this.#o, work, line);
    one.remove.title = t('at.line.removeTip', { name: line.name });
    one.remove.setAttribute('aria-label', t('at.line.removeTip', { name: line.name }));
    this.#paintEmpty(one, line);
    const live = new Set();
    const nodes = line.pages.map((page, index) => {
      live.add(page.uid);
      const entry = this.#pages.get(page.uid) || this.#buildPage(page, line.id);
      this.#paintPage(entry, work, line, page, index, view);
      return entry.root;
    });
    for (const old of one.pageNodes) if (!live.has(old)) this.#dropPage(old);
    one.pageNodes = line.pages.map(page => page.uid);
    syncChildren(one.pages, nodes);
  }

  // Une ligne sans page dit quoi faire (jamais une ligne muette) : glisser des pages, ou poser une page vierge.
  #paintEmpty(one, line) {
    const { t, on } = this.#o;
    one.empty.hidden = line.pages.length > 0;
    if (one.empty.hidden || one.empty.childNodes.length) return;
    const blank = h('button', { type: 'button', class: 'btn sm', dataset: { fk: `at-blank-${line.id}` } }, icon('page-blank'), t('at.line.emptyBlank'));
    blank.addEventListener('click', () => on.blank(line.id));
    one.empty.append(h('span', null, t('at.line.empty')), blank);
  }

  // ---------- une page ----------

  #buildPage(page, lineId) {
    const { thumbs } = this.#o;
    const canvas = page.blank && !(page.edits && page.edits.length) ? null : h('canvas', { class: 'at-th' });
    const box = h('div', { class: 'at-th-box' }, canvas);
    const number = h('span', { class: 'at-n' });
    const rotate = h('button', { type: 'button', class: 'at-pb', tabindex: '-1', dataset: { act: 'rotate' } }, icon('rotate-right'));
    const remove = h('button', { type: 'button', class: 'at-pb', tabindex: '-1', dataset: { act: 'remove' } }, icon('trash'));
    const root = h('div', { class: PAGE_CLASS, role: 'option', tabindex: '-1', dataset: { uid: page.uid, line: lineId } },
      box, number, h('span', { class: 'at-acts' }, rotate, remove));
    for (const button of [rotate, remove]) {
      button.addEventListener('click', event => { event.stopPropagation(); this.#o.on.act(button.dataset.act, lineId, page.uid); });
    }
    const entry = { root, canvas, box, number, rotate, remove, thumbs };
    this.#pages.set(page.uid, entry);
    return entry;
  }

  #paintPage(entry, work, line, page, index, view) {
    const { t, thumbs } = this.#o;
    const selected = view.selection.has(page.uid);
    const label = page.blank ? t('at.pageBlank', { n: index + 1 }) : t('at.pageOf', { n: index + 1, name: line.name });
    entry.root.dataset.line = line.id;
    entry.root.setAttribute('aria-selected', String(selected));
    entry.root.setAttribute('aria-label', label);
    entry.root.classList.toggle('is-selected', selected);
    entry.root.classList.toggle('is-blank', Boolean(page.blank));
    entry.root.tabIndex = view.active === page.uid ? 0 : -1;
    entry.number.textContent = String(index + 1);
    entry.rotate.title = t('at.pageRotateTip', { n: index + 1 });
    entry.remove.title = t('at.pageRemoveTip', { n: index + 1 });
    entry.rotate.setAttribute('aria-label', entry.rotate.title);
    entry.remove.setAttribute('aria-label', entry.remove.title);
    this.#paintBox(entry, work, page);
    this.#paintCanvas(entry, page);
  }

  // Une page vierge n'a pas de vignette à dessiner, sauf quand la personne y a posé quelque chose (lot 4) ; la page qui perd tout ce qu'on y avait posé la perd
  // aussi.
  #paintCanvas(entry, page) {
    const wanted = !page.blank || Boolean(page.edits && page.edits.length);
    if (wanted && !entry.canvas) { entry.canvas = h('canvas', { class: 'at-th' }); entry.box.prepend(entry.canvas); }
    if (!wanted && entry.canvas) { entry.thumbs.release(entry.canvas); entry.canvas.remove(); entry.canvas = null; }
    if (entry.canvas) entry.thumbs.paint(entry.canvas, page);
  }

  // La boîte de la vignette a la proportion de la page avant même que la vignette soit dessinée (la grille ne saute pas quand elles arrivent) : celle du PDF
  // d'origine, ou celle de la page vierge, tournée avec la page. Une fois dessinée, la vignette donne la vraie (js/atelier/atelier-thumbs.js) ; la proportion
  // approchée ne se repose que quand la page tourne.
  #paintBox(entry, work, page) {
    if (entry.arSet && entry.rot === page.rot) return;
    const source = page.blank ? page : work.sources[page.src];
    const turned = page.rot === 90 || page.rot === 270;
    const [width, height] = turned ? [source.h, source.w] : [source.w, source.h];
    entry.box.style.setProperty('--ar', `${width} / ${height}`);
    entry.arSet = true;
    entry.rot = page.rot;
  }

  #dropPage(uid) {
    const entry = this.#pages.get(uid);
    if (!entry) return;
    if (entry.canvas) this.#o.thumbs.release(entry.canvas);
    this.#pages.delete(uid);
  }
}

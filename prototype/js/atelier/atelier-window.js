// La fenêtre de l'atelier PDF (demande du porteur du 08/12) : une fenêtre sur la base commune (js/ui/modal.js, charte) qui prend la place de la liste de
// l'explorateur à 700 × 400 : le titre, les outils et le pied restent en place, seules les lignes de PDF défilent ; Échap la ferme (jamais un clic à côté :
// charte), et le fond reste inerte. Elle ne décide
// rien : les boutons disent ce que la personne demande à `on`, qui est le contrôle (js/atelier/atelier-control.js). Un outil qui n'a rien à faire est grisé,
//   jamais masqué : son clic dit pourquoi (charte).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { mountWindow, giveBackFocus, trapTab, isCovered } from '../ui/modal.js';

// Les outils sur les pages choisies : [identifiant, icône, texte du nom, geste]. Le nom est aussi le titre du bouton (l'étroit cache le mot, jamais le titre).
const PAGE_TOOLS = Object.freeze([
  ['rotateLeft', 'rotate-left', 'at.rotateLeft', 'rotateLeft'], ['rotateRight', 'rotate-right', 'at.rotateRight', 'rotateRight'],
  ['duplicate', 'copy', 'at.duplicate', 'duplicate'], ['extract', 'extract', 'at.extract', 'extract'], ['toImages', 'picture', 'at.toImages', 'toImages'],
  ['edit', 'page-edit', 'at.edit', 'edit'], ['retext', 'text-edit', 'at.retext', 'retext'], ['form', 'form-fill', 'at.form', 'form'],
    ['remove', 'trash', 'at.remove', 'remove'],
]);
// Les outils qui ne demandent pas de page choisie.
const LINE_TOOLS = Object.freeze([['blankPage', 'page-blank', 'at.blankPage', 'blankPage'], ['reverse', 'reverse', 'at.reverse', 'reverse'],
  ['decor', 'marks', 'at.decor', 'decor'], ['compress', 'compress', 'at.compress', 'compress']]);

export class AtelierWindow {
  #o;
  #root = null;
  #refs = null;
  #mounted = null;

  // opts : { container, t, inertTargets(), on: { act(geste), add(), addBlank(), undo(), redo(), save(), discard(), close(), key(event) -> vrai quand servi,
  //   dragging() -> vrai pendant un glissement de pages (Échap l'abandonne alors) } }
  constructor(opts) { this.#o = opts; }

  get isOpen() { return this.#root !== null; }
  get element() { return this.#root; }
  get body() { return this.#refs ? this.#refs.body : null; }
  get host() { return this.#refs ? this.#refs.host : null; }

  open() {
    if (this.#root) return;
    this.#build();
    this.#mounted = mountWindow({ container: this.#o.container, root: this.#root, inertTargets: () => this.#o.inertTargets(),
      onKey: event => this.#keydown(event) });
    this.#refs.add.focus({ preventScroll: true });
  }

  close() {
    if (!this.#root) return;
    const { opener, unmount } = this.#mounted;
    unmount();
    this.#root = null;
    this.#refs = null;
    this.#mounted = null;
    giveBackFocus(opener);
  }

  // La grille des lignes prend sa place dans le corps (avant l'écran vide).
  mountGrid(element) { this.#refs.body.prepend(element); }

  focusAdd() { if (this.#refs) this.#refs.add.focus({ preventScroll: true }); }

  // ---------- le cadre ----------

  #build() {
    const { t } = this.#o;
    const button = (key, glyph, text, extra = {}) => h('button', { type: 'button', class: 'btn sm at-tool', title: t(text), 'aria-label': t(text),
      dataset: { fk: `at-${key}`, tool: key },
      ...extra }, icon(glyph), h('span', { class: 'at-tool-t' }, t(text)));
    const refs = {
      title: h('h2', { id: 'at-title' }, t('at.title')), final: h('span', { class: 'at-final-name' }),
      undo: h('button', { type: 'button', class: 'btn sm at-ib2', dataset: { fk: 'at-undo' }, title: t('at.undo'), 'aria-label': t('at.undo') }, icon('undo')),
      redo: h('button', { type: 'button', class: 'btn sm at-ib2', dataset: { fk: 'at-redo' }, title: t('at.redo'), 'aria-label': t('at.redo') }, icon('redo')),
      add: h('button', { type: 'button', class: 'btn sm at-tool at-add', dataset: { fk: 'at-add' }, title: t('at.addPdf'), 'aria-label': t('at.addPdf') },
        icon('plus'), h('span', { class: 'at-tool-t' }, t('at.addPdf'))),
      addBlank: button('addBlank', 'line-plus', 'at.addBlankLine'), count: h('span', { class: 'at-count', 'aria-live': 'polite' }),
      note: h('p', { class: 'mod-note at-foot-note', 'aria-live': 'polite' }), empty: h('div', { class: 'at-empty', hidden: true }),
      waiting: h('div', { class: 'at-waiting', role: 'status', hidden: true }, icon('refresh', 'at-spin'), h('p', { class: 'gf-empty-title' })),
      body: h('div', { class: 'mod-body at-body' }),
      discard: button('discard', 'trash', 'at.discard', { class: 'btn at-tool' }),
      close: h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-close' } }, t('at.close')),
      save: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-save' } }, t('at.save')),
    };
    refs.tools = [...PAGE_TOOLS, ...LINE_TOOLS].map(([key, glyph, text]) => button(key, glyph, text));
    refs.body.append(refs.empty, refs.waiting);
    refs.host = h('div', { class: 'at-host' });
    const section = h('section', { class: 'mod at', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-title' },
      h('header', { class: 'mod-head at-head' },
        h('div', { class: 'at-top' }, refs.title, refs.final, h('span', { class: 'at-grow' }), refs.undo, refs.redo),
        h('div', { class: 'at-tools', role: 'toolbar', 'aria-label': t('at.title') }, refs.add, refs.addBlank, h('span', { class: 'at-sep' }, ''),
          ...refs.tools,
          h('span', { class: 'at-grow' }), refs.count)),
      refs.body, h('footer', { class: 'mod-foot' }, refs.note, refs.discard, refs.close, refs.save));
    this.#root = h('div', { class: 'mod-scrim at-scrim' }, section, refs.host);
    this.#refs = refs;
    this.#root.addEventListener('click', event => this.#click(event));
  }

  #click(event) {
    const { on } = this.#o;
    const button = event.target.closest('button');
    if (!button || !this.#root.contains(button)) return;
    const refs = this.#refs;
    if (button === refs.undo) on.undo();
    else if (button === refs.redo) on.redo();
    else if (button === refs.add) on.add();
    else if (button === refs.addBlank) on.addBlank();
    else if (button === refs.save) on.save();
    else if (button === refs.discard) on.discard();
    else if (button === refs.close) on.close();
    else if (button.dataset.tool) on.act(button.dataset.tool);
  }

  // Échap ferme la fenêtre (quand rien n'est posé au-dessus d'elle, ni un menu ouvert), Tab reste dans la fenêtre ; le reste est au contrôle (flèches, Suppr…).
  #keydown(event) {
    if (!this.#root || isCovered(this.#root)) return;
    const doc = this.#root.ownerDocument;
    if (doc.activeElement && doc.activeElement.closest('[data-popover], .menu')) return;
    if (event.key === 'Escape' && this.#o.on.dragging()) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.#o.on.close(); return; }
    if (event.key === 'Tab') { trapTab(event, this.#root, this.#refs.add); return; }
    if (this.#o.on.key(event)) event.stopImmediatePropagation();
  }

  // ---------- ce qui se voit ----------

  // L'état des outils : `s` = { canUndo, canRedo, selected (le nombre de pages choisies), final (le nom du document final, ou ''), hasLines, reading (la phrase
  // d'un PDF en lecture, ou ''), saveWhy (pourquoi « Enregistrer… » n'a rien à écrire, ou '') }. Un outil qui n'a rien à faire est grisé (`aria-disabled`),
  // jamais
  // masqué : le contrôle dit pourquoi à son clic.
  paint(s) {
    const { t } = this.#o;
    const refs = this.#refs;
    if (!refs) return;
    const grey = (node, off) => node.setAttribute('aria-disabled', String(off));
    grey(refs.undo, !s.canUndo);
    grey(refs.redo, !s.canRedo);
    for (const node of refs.tools) {
      const needsPages = PAGE_TOOLS.some(tool => tool[0] === node.dataset.tool);
      grey(node, needsPages ? s.selected === 0 : !s.hasLines);
    }
    grey(refs.addBlank, false);
    grey(refs.discard, !s.hasLines);
    grey(refs.save, Boolean(s.saveWhy));
    refs.save.title = s.saveWhy;
    refs.count.textContent = s.selected ? t('at.sel', { n: s.selected }) : t('at.selNone');
    refs.final.textContent = s.final ? `· ${s.final}` : '';
    refs.final.title = s.final ? t('at.line.final') : t('at.final.none');
    // Un PDF se lit (`reading`, la phrase) : c'est elle qui se voit à la place de l'accueil (qui dirait « aucun PDF » et proposerait d'en ajouter un).
    refs.empty.hidden = s.hasLines || Boolean(s.reading);
    refs.waiting.hidden = s.hasLines || !s.reading;
    refs.waiting.querySelector('.gf-empty-title').textContent = s.reading || '';
    refs.body.classList.toggle('is-empty', !s.hasLines);
  }

  // Le décor sans ligne : de quoi commencer, par deux boutons (jamais une fenêtre vide).
  paintEmpty({ onDocument, onComputer, onImages }) {
    const { t } = this.#o;
    const refs = this.#refs;
    if (!refs || refs.empty.childNodes.length) return;
    const fromDoc = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'at-from-doc' } }, icon('pdf'), t('at.empty.fromDoc'));
    const fromComputer = h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-from-computer' } }, icon('import'), t('at.empty.fromComputer'));
    const fromImages = h('button', { type: 'button', class: 'btn', dataset: { fk: 'at-from-images' } }, icon('picture'), t('at.empty.fromImages'));
    fromDoc.addEventListener('click', onDocument);
    fromComputer.addEventListener('click', onComputer);
    fromImages.addEventListener('click', onImages);
    refs.empty.append(emptyState({ glyph: 'pdf', title: t('at.empty.title'), text: t('at.empty.text'), actions: [fromDoc, fromComputer, fromImages] }));
  }

  // La phrase du pied (ce qui vient de se passer, le poids).
  say(text) { if (this.#refs) this.#refs.note.textContent = text; }

  // Les textes de la fenêtre dans la langue qui vient de changer : la fenêtre se reconstruit à son prochain affichage ; ouverte, ses libellés sont relus.
  relabel(t) {
    this.#o = { ...this.#o, t };
    const refs = this.#refs;
    if (!refs) return;
    refs.title.textContent = t('at.title');
    refs.close.textContent = t('at.close');
    refs.save.replaceChildren(icon('check'), t('at.save'));
    for (const [node, text] of [[refs.undo, 'at.undo'], [refs.redo, 'at.redo']]) { node.title = t(text); node.setAttribute('aria-label', t(text)); }
    for (const node of [refs.add, refs.addBlank, refs.discard, ...refs.tools]) {
      const text = { add: 'at.addPdf', addBlank: 'at.addBlankLine', discard: 'at.discard' }[node.dataset.fk && node.dataset.fk.slice(3)] ||
        ([...PAGE_TOOLS, ...LINE_TOOLS].find(tool => tool[0] === node.dataset.tool) || [])[2];
      if (!text) continue;
      node.title = t(text);
      node.setAttribute('aria-label', t(text));
      const label = node.querySelector('.at-tool-t');
      if (label) label.textContent = t(text);
    }
    refs.empty.replaceChildren();
  }
}

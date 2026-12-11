// Les réglages de la fenêtre « Modifier la page » (lot 4 de l'atelier PDF) : la couleur, l'épaisseur, la taille du texte, gras et italique, la pointe de la
// flèche, du seul ajout choisi ; quand aucun n'est choisi et qu'un outil de tracé est pris, ceux que cet outil posera ensuite (retenus d'un ajout à l'autre).
// Un réglage ne change que ce qu'il dit : la séance (js/atelier/atelier-edit-session.js) le pose et le garde. Les couleurs sont celles DU PDF
// (js/atelier/atelier-edits.js), pas celles de l'interface : un bouton qui montre la couleur prise et ouvre le sélecteur de couleur de GFS
// (js/atelier/atelier-color-field.js), avec « sans contour » et « sans remplissage » pour une forme.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { WIDTHS, toolOf } from './atelier-edits.js';
import { ColorField } from './atelier-color-field.js';

const SIZE_MIN = 6;
const SIZE_MAX = 144;

export class Props {
  #o;
  #signature = '';
  #syncs = [];

  // opts : { t, session, colors (ColorMenus : le sélecteur de couleur de la fenêtre), on: { set(réglages), remove() } }
  constructor(opts) {
    this.#o = opts;
    this.element = h('div', { class: 'at-ed-props', role: 'group', 'aria-label': opts.t('at.ed.props') });
  }

  // La fenêtre a changé : les réglages se reconstruisent quand ce qu'ils règlent a changé (un autre ajout, un autre outil), sinon seuls les états se mettent à
  // jour (le champ où l'on tape ne perd pas le clavier).
  refresh() {
    const { session } = this.#o;
    const edit = session.current;
    const tool = edit ? toolOf(edit) : session.tool;
    const signature = edit ? `edit:${edit.id}:${tool}` : `tool:${tool}`;
    const values = edit || (tool === 'select' ? null : session.styleFor(tool));
    if (signature !== this.#signature) this.#build(signature, tool, Boolean(edit));
    for (const sync of this.#syncs) sync(values);
  }

  #build(signature, tool, chosen) {
    const { t, on } = this.#o;
    this.#signature = signature;
    this.#syncs = [];
    this.#o.colors.close();
    const groups = tool === 'select' ? [h('p', { class: 'mod-note' }, t('at.ed.propsNone'))] : this.#groups(tool);
    if (chosen) {
      groups.push(h('button', { type: 'button', class: 'btn sm at-ed-del', dataset: { fk: 'at-ed-delete' }, on: { click: () => on.remove() } }, icon('trash'),
        t('at.ed.delete')));
    }
    this.element.replaceChildren(...groups);
  }

  #groups(tool) {
    if (tool === 'image') return [h('p', { class: 'mod-note' }, this.#o.t('at.ed.propsImage'))];
    if (tool === 'redact') return [h('p', { class: 'mod-note' }, this.#o.t('at.ed.propsRedact'))];
    if (tool === 'text') return [this.#size(), this.#styles(), this.#color('at.ed.color', 'color')];
    if (tool === 'hilite') return [this.#color('at.ed.color', 'color')];
    if (tool === 'rect' || tool === 'ellipse') {
      return [this.#color('at.ed.stroke', 'stroke', 'at.ed.strokeNone'), this.#color('at.ed.fill', 'fill', 'at.ed.fillNone'), this.#invisible(),
        this.#widths()];
    }
    return [this.#color('at.ed.color', 'color'), this.#widths(), this.#head(tool)];
  }

  // Un réglage de couleur : le bouton qui montre la couleur prise et ouvre le sélecteur de GFS ; `none` : le texte de « sans couleur » (rien : le réglage
  // a toujours une couleur).
  #color(label, key, none = null) {
    const { t, on, colors } = this.#o;
    const field = new ColorField({ t, menus: colors, label: t(label), fk: `at-ed-${key}`, noneLabel: none ? t(none) : null,
      onChoose: color => on.set({ [key]: color }) });
    this.#syncs.push(values => field.sync(values ? values[key] : undefined));
    return field.element;
  }

  // Une forme sans contour ni remplissage ne se voit pas dans le PDF : la phrase le dit tant que c'est le cas (le choix reste permis).
  #invisible() {
    const note = h('p', { class: 'mod-note at-ed-invisible', role: 'status', hidden: true }, this.#o.t('at.ed.invisible'));
    this.#syncs.push(values => { note.hidden = !(values && values.stroke === '' && values.fill === ''); });
    return note;
  }

  #widths() {
    const { t, on } = this.#o;
    const buttons = WIDTHS.map(([name, width]) => [h('button', { type: 'button', class: 'btn sm at-ed-seg', 'aria-pressed': 'false',
      dataset: { fk: `at-ed-width-${name}` },
      title: t(`at.ed.width.${name}`), 'aria-label': t(`at.ed.width.${name}`), on: { click: () => on.set({ width }) } },
        h('span', { class: `at-ed-bar is-${name}` })), width]);
    this.#syncs.push(values => {
      for (const [button, width] of buttons) button.setAttribute('aria-pressed', String(Boolean(values) && values.width === width)); });
    return h('div', { class: 'at-ed-group', role: 'group', 'aria-label': t('at.ed.width') }, h('span', { class: 'at-ed-label' }, t('at.ed.width')),
      h('div', { class: 'at-ed-row' }, ...buttons.map(([button]) => button)));
  }

  // Le gras et l'italique : deux boutons à bascule.
  #styles() {
    return h('div', { class: 'at-ed-row' }, this.#toggle('at.ed.bold', 'bold', 'bold'), this.#toggle('at.ed.italic', 'italic', 'italic'));
  }

  // La pointe de la flèche : un bouton à bascule (sur un trait, c'est ce qui le fait flèche).
  #head(tool) {
    return tool === 'line' || tool === 'arrow' ? h('div', { class: 'at-ed-row' }, this.#toggle('at.ed.arrowHead', 'arrow', 'arrow')) : h('span');
  }

  #toggle(label, glyph, key) {
    const { t, on } = this.#o;
    const button = h('button', { type: 'button', class: 'btn sm at-ed-tg', 'aria-pressed': 'false', title: t(label), 'aria-label': t(label),
      dataset: { fk: `at-ed-${key}` } },
      icon(glyph));
    button.addEventListener('click', () => on.set({ [key]: button.getAttribute('aria-pressed') !== 'true' }));
    this.#syncs.push(values => button.setAttribute('aria-pressed', String(Boolean(values) && values[key] === true)));
    return button;
  }

  // La taille du texte : un nombre de points (de 6 à 144), tapé ou monté et descendu avec les flèches.
  #size() {
    const { t, on } = this.#o;
    const input = h('input', { type: 'number', class: 'at-dc-input at-ed-size', min: SIZE_MIN, max: SIZE_MAX, step: 1, inputmode: 'numeric',
      dataset: { fk: 'at-ed-size' },
      'aria-label': t('at.ed.size') });
    input.addEventListener('input', () => {
      const size = Number(input.value);
      if (Number.isFinite(size) && size >= SIZE_MIN && size <= SIZE_MAX) on.set({ size });
    });
    this.#syncs.push(values => { if (values && input.ownerDocument.activeElement !== input) input.value = String(values.size); });
    return h('label', { class: 'at-ed-group' }, h('span', { class: 'at-ed-label' }, t('at.ed.size')), input);
  }
}

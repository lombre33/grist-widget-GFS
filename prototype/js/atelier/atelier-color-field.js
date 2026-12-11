// Les couleurs de l'atelier PDF (retour du porteur du 11/12 : « partout pour les couleurs il faut reprendre le code de GFS ; là c'est trop limité, j'ai même
// pas de blanc ») : plus de six pastilles à soi, mais le sélecteur de couleur de GFS (js/ui/color-pick.js : la palette du kit, du noir au blanc,
// « Personnalisé… » pour n'importe quelle couleur, et un bouton « sans couleur » où une forme peut n'en avoir aucune). Un réglage de couleur est un bouton qui
// montre la couleur prise et ouvre ce menu : `ColorField`. `ColorMenus` porte ce qui est commun à tous les boutons d'une fenêtre (le sélecteur, la langue, le
// voile où le menu se pose), et n'ouvre qu'un menu à la fois. GFS ne dépend pas du sélecteur : s'il ne se charge pas, le bouton le dit au clic (jamais une
// impasse muette). Les couleurs sont celles DU PDF (js/atelier/atelier-edits.js : n'importe quel #rrggbb), pas celles de l'interface.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { loadPicker, openColorMenu } from '../ui/color-pick.js';
import { tintOrNone } from './atelier-edits.js';

export class ColorMenus {
  #o;
  #menu = null;
  #anchor = null;
  #kit;

  // opts : { lang() → 'fr' | 'en', container, inertTargets() → [élément], host() → le voile de la fenêtre qui porte le menu }
  constructor(opts) {
    this.#o = opts;
    this.#kit = loadPicker(); // chargé tout de suite : prêt au premier clic (et une seule fois pour toutes les fenêtres)
  }

  // Le menu sous `anchor`, ou fermé quand il y est déjà. Rend faux quand le sélecteur ne se charge pas.
  // opts : { label, current (#rrggbb ou '' : « sans couleur »), noneLabel (rien : pas de « sans couleur »), onChoose(#rrggbb | null) }
  async open(anchor, { label, current, noneLabel, onChoose }) {
    const kit = await this.#kit;
    if (!kit) return false;
    if (this.#menu && this.#anchor === anchor) { this.close(); return true; }
    this.close();
    const { lang, container, inertTargets, host } = this.#o;
    const state = { menu: null };
    this.#anchor = anchor;
    this.#menu = openColorMenu(kit, { anchor, host: host(), container, inertTargets, lang: lang(), label, current, noneLabel, align: 'right', onChoose,
      onClose: () => { if (this.#menu === state.menu) this.#anchor = null; } });
    state.menu = this.#menu;
    return true;
  }

  close() {
    const menu = this.#menu;
    this.#menu = null;
    this.#anchor = null;
    if (menu) menu.close();
  }
}

export class ColorField {
  #o;
  #button;
  #chip;
  #text;
  #note;
  #value = '#000000';

  // opts : { t, menus (ColorMenus), label, fk, noneLabel (rien : le réglage a toujours une couleur), onChoose(#rrggbb | '') }
  constructor(opts) {
    this.#o = opts;
    this.#chip = h('span', { class: 'at-ed-cf-chip', 'aria-hidden': 'true' });
    this.#text = h('span', { class: 'at-ed-cf-text' });
    this.#button = h('button', { type: 'button', class: 'btn sm at-ed-cf', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', dataset: { fk: opts.fk },
      on: { click: () => void this.#open() } }, this.#chip, this.#text, icon('chev-down'));
    this.#note = h('p', { class: 'mod-note at-ed-miss', role: 'status', hidden: true }, opts.t('at.ed.colorMissing'));
    this.element = h('div', { class: 'at-ed-group', role: 'group', 'aria-label': opts.label }, h('span', { class: 'at-ed-label' }, opts.label), this.#button,
      this.#note);
  }

  // La couleur prise : #rrggbb, '' (sans couleur) ou rien (aucun ajout : le réglage garde la dernière).
  sync(value) {
    if (typeof value !== 'string') return;
    const { t, label, noneLabel } = this.#o;
    this.#value = value;
    const text = value === '' ? noneLabel : value.toUpperCase();
    this.#chip.classList.toggle('is-none', value === '');
    this.#chip.style.setProperty('--sw', value || 'transparent'); // par le CSSOM : la politique de sécurité interdit l'attribut `style`
    this.#text.textContent = text;
    this.#button.title = t('at.ed.colorOf', { name: label, color: text });
    this.#button.setAttribute('aria-label', t('at.ed.colorOf', { name: label, color: text }));
  }

  async #open() {
    const { menus, label, noneLabel, onChoose } = this.#o;
    const button = this.#button;
    const ok = await menus.open(button, { label, current: this.#value, noneLabel, onChoose: color => {
      const picked = color === null ? '' : tintOrNone(String(color));
      if (picked !== null && (picked !== '' || noneLabel)) onChoose(picked);
    } });
    this.#note.hidden = ok;
  }
}

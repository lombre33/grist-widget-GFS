// Le sélecteur de couleur de GFS : celui du kit (sous-module `kit/`), posé dans les fenêtres de GFS comme le kit le prévoit (le contenu, pas la fenêtre). Deux
// endroits s'en servent : la fenêtre « Thème » (js/theme/theme-color.js, décidé le 03/11) et l'atelier PDF (js/atelier/atelier-edit-props.js et
// atelier-sign-window.js, « partout pour les couleurs », 11/12) : un seul code, donc la même palette (dix colonnes, du noir au blanc), le même
// « Personnalisé… », le même clavier. Le sélecteur ne se charge qu'à la première ouverture, et GFS ne dépend pas de lui : s'il ne se charge pas (le
// sous-module n'est pas servi), `loadPicker()` rend null et chacun dit ce qui lui manque.

import { h } from './dom.js';
import { openModal } from './modal.js';
import { openPanel } from './menu.js';

let loading = null;

// { createColorPalette, ColorEditor, translate(langue) → t }, ou null quand le kit ne se charge pas. Le navigateur garde un échec d'import jusqu'au
// rechargement de la page (mesuré, labo/run-theme.mjs) : GFS ne réessaie donc pas, ne le dit qu'une fois, et chacun dit de recharger la page.
export function loadPicker() {
  if (!loading) {
    loading = Promise.all([import('../../kit/js/color-palette.js'), import('../../kit/js/color-dialog.js'), import('../../kit/js/i18n.js')]).then(
      ([palette, dialog, strings]) => ({
      createColorPalette: palette.createColorPalette,
      ColorEditor: dialog.ColorEditor,
      translate: language => strings.createI18n({ strings: strings.KIT_STRINGS, language }).t,
    })).catch(error => {
      console.warn('GFS : le sélecteur de couleur du kit ne se charge pas', error);
      return null;
    });
  }
  return loading;
}

// La fenêtre « Couleur personnalisée » (le carré, la teinte, le code) sur la base commune des fenêtres (js/ui/modal.js). « Appliquer » rend la couleur
// (#rrggbb) ; « Annuler » et Échap ne changent rien (null) ; un clic à côté ne ferme pas la fenêtre. Rend { done(valeur), result } comme `openModal`.
// opts : { kit (loadPicker), t (celui du kit), initial (#rrggbb ou rien), container, inertTargets() → [élément] (ce que la fenêtre rend inerte) }
export function openCustomColor({ kit, t, initial, container, inertTargets }) {
  let finish = () => {};
  const apply = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'tc-apply' } }, t('kit.color.apply'));
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'tc-cancel' } }, t('kit.cancel'));
  const editor = new kit.ColorEditor({ t, initial: initial || null, onValidity: valid => { apply.disabled = !valid; }, onSubmit: () => finish() });
  const section = h('section', { class: 'mod th-edit', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tc-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'tc-title' }, t('kit.color.custom'))),
    h('div', { class: 'mod-body th-edit-body' }, editor.element),
    h('footer', { class: 'mod-foot' }, cancel, apply));
  const modal = openModal({ container, section, inertTargets, first: editor.element.querySelector('.cp-hex'), cancel: null });
  finish = () => { if (editor.valid()) modal.done(editor.color().toLowerCase()); };
  cancel.addEventListener('click', () => modal.done(null));
  apply.addEventListener('click', finish);
  editor.focus();
  return modal;
}

// Le menu de couleur du kit sous `anchor` : la palette, « Personnalisé… » (la fenêtre ci-dessus, par-dessus la fenêtre qui porte le menu) et, quand
// `noneLabel` est donné, le bouton qui retire la couleur. Choisir referme le menu, rend le clavier au bouton et appelle `onChoose(#rrggbb)` ; le bouton
// « sans couleur » appelle `onChoose(null)`. Rend { close } : ferme le menu et la fenêtre de la couleur, sans rien choisir.
// opts : { anchor, host (le voile de la fenêtre qui porte le menu), container, inertTargets() (ce que la fenêtre de la couleur rend inerte, avec `host`),
//   lang, label, current (#rrggbb ; rien : « sans couleur » est marqué), initial (où « Personnalisé… » démarre ; `current` par défaut), noneLabel, align,
//   onChoose(couleur | null), onClose() (le menu se referme) }
export function openColorMenu(kit, opts) {
  const { anchor, host, container, inertTargets, lang, label, current, noneLabel, align, onChoose, onClose } = opts;
  const initial = opts.initial === undefined ? current : opts.initial;
  const t = kit.translate(lang);
  let panel = null;
  let editor = null;
  const closePanel = () => { if (panel) { const open = panel; panel = null; open.close(); } };
  const choose = color => {
    closePanel();
    anchor.focus({ preventScroll: true });
    onChoose(color);
  };
  const custom = () => {
    closePanel();
    anchor.focus({ preventScroll: true });
    editor = openCustomColor({ kit, t, initial, container, inertTargets: () => [...inertTargets(), host] });
    void editor.result.then(color => {
      editor = null;
      if (color) choose(color);
    });
  };
  const palette = kit.createColorPalette({ t, current, noneLabel, onPick: choose, onNone: () => choose(null), onCustom: custom });
  panel = openPanel(anchor, palette.element, { host, align, label, onClose: () => { panel = null; if (onClose) onClose(); } });
  palette.focus();
  return { close() { closePanel(); if (editor) editor.done(null); } };
}

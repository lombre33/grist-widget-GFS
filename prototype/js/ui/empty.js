// L'écran vide (23/12, changement 6 de l'audit de l'interface du 22/12 : « une icône, un titre, une phrase, un bouton » ; contrats 6.4 point 54) : la seule
// forme de GFS pour une place qui n'a rien à montrer (une liste, une vue, une fenêtre), chargement et refus compris. Les classes et les mesures sont celles du
// kit (`.gf-empty`, kit/css/composants.css) ; les nœuds sont les mêmes que ceux de `Components.emptyState` (test/empty.test.mjs les compare). GFS n'importe pas
// kit/js/composants.js : il amènerait à l'ouverture les fenêtres et les textes du kit, que GFS a déjà en propre. Une section vide au milieu d'une fenêtre
// pleine (« Aucun groupe ») reste une ligne de texte discret : ce n'est pas un écran.
import { h } from './dom.js';
import { icon } from './icons.js';

// glyph : le nom de l'icône (js/ui/icons.js) ; title : ce qui se passe, sans point ; text : quoi faire, une phrase ou deux (facultatif) ; actions : un nœud,
//   une liste de nœuds, ou rien.
export function emptyState({ glyph, title, text = '', actions = [] }) {
  const buttons = [actions].flat().filter(Boolean);
  return h('div', { class: 'gf-empty' }, h('div', { class: 'gf-empty-icon', 'aria-hidden': 'true' }, icon(glyph)), h('p', { class: 'gf-empty-title' }, title),
    text ? h('p', { class: 'gf-empty-text' }, text) : null, buttons.length > 1 ? h('div', { class: 'empty-btns' }, ...buttons) : buttons[0] || null);
}

// Ce qu'une fenêtre va créer, écrit partout de la même façon (demande du porteur du 23/12 ; contrats 6.4 points 51 et 59) : une puce par table, son nom puis
// son rôle, et ce qui n'aide pas à décider replié sous « Détails ». La question « créer ? » s'en sert (js/ui/ask-window.js), comme les fenêtres qui demandent
// aussi un nom ou un choix (`tablesPlan`, js/ui/ask-tables.js).

import { h } from './dom.js';

export const paragraph = (text, attrs = {}) => (text ? [h('p', attrs, text)] : []);

// La liste des tables : le nom en gras, puis son rôle, après les deux points de la langue de la page.
export function tableList(tables, lang) {
  const colon = String(lang || 'fr').startsWith('fr') ? '\u00a0: ' : ': ';
  return h('ul', { class: 'ask-items ask-tables' }, ...tables.map(({ name, role }) => h('li', {}, h('b', {}, name), ...(role ? [`${colon}${role}`] : []))));
}

// Le détail replié : des textes, ou un texte et les tables dont il parle ({ text, tables }).
const detail = (part, lang) => (typeof part === 'string' ? [h('p', {}, part)] : [h('p', {}, part.text), tableList(part.tables, lang)]);

// Le détail qu'on vient de déplier vient à la vue : son début en haut au plus, sa fin en bas s'il tient (les boutons, eux, ne bougent pas).
function showDetails(node) {
  if (!node.open) return;
  const body = node.closest('.ask-body, .mod-body');
  const [own, frame] = [node, body].map(each => each.getBoundingClientRect());
  body.scrollTop += Math.max(0, Math.min(own.bottom - frame.bottom, own.top - frame.top));
}

// `text` : un texte, ou une liste de textes et de { text, tables }.
export function foldedDetails({ label, text }, lang) {
  const node = h('details', { class: 'ask-more' }, h('summary', {}, label), ...[text].flat().flatMap(part => detail(part, lang)));
  node.addEventListener('toggle', () => showDetails(node));
  return node;
}

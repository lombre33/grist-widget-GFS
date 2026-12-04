// Le clavier des volets de l'annuaire (module Annuaire, demande du porteur du 25/11) : la liste des personnes et la hiérarchie. Des fonctions qui lisent la
// touche et déplacent le clavier ; la fenêtre (js/annuaire/annuaire-window.js) leur donne les nœuds et ce qu'elles doivent déclencher.

import { findNode } from './annuaire-model.js';

// Ce qui se choisit dans la liste : une ligne, une carte (« Classique » : un seul bouton) ou le bouton du nom d'une carte « Vitrine » (ses pastilles sont
// d'autres boutons).
export const ROW_SELECTOR = '.an-person, .an-pcard, .an-vc-open';

// La carte « Vitrine » où va le clavier garde seule le Tab : son nom et ses pastilles (les autres sont hors du Tab, comme les lignes de la liste).
function restTab(list, card) {
  for (const node of list.querySelectorAll('.an-vcard [tabindex]')) node.tabIndex = card.contains(node) ? 0 : -1;
}

// La liste : ↑ et ↓ d'une personne à l'autre (↑ sur la première rend la recherche), ← et → d'une carte à l'autre. `ctx` : { list, view, search }.
export function listKeys(event, active, { list, view, search }) {
  const rows = [...list.querySelectorAll(ROW_SELECTOR)];
  const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  if (!move || !rows.includes(active)) return;
  if (view === 'list' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return; // ← et → ne servent pas dans une liste
  event.preventDefault();
  const next = rows[rows.indexOf(active) + move];
  if (next) {
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
    if (next.closest('.an-vcard')) restTab(list, next.closest('.an-vcard'));
  } else if (move < 0) search.focus();
}

// La recherche : ↓ va à la première personne de la liste (quand elle se voit).
export function searchKeys(event, list) {
  const first = list.querySelector(ROW_SELECTOR);
  if (event.key === 'ArrowDown' && first && !list.hidden) { event.preventDefault(); first.focus(); }
}

// La hiérarchie : ↑ et ↓ d'un nœud à l'autre, → déplie, ← replie (ou remonte au parent). `ctx` : { tree (le volet), root (l'arbre), open (Set des nœuds
// dépliés), toggle(id) }.
export function treeKeys(event, active, { tree, root, open, toggle }) {
  const buttons = [...tree.querySelectorAll('.an-tb')];
  const at = buttons.indexOf(active);
  if (at < 0) return;
  const { id } = active.dataset;
  const node = findNode(root, id);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const next = buttons[at + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) { event.preventDefault(); next.focus(); next.scrollIntoView({ block: 'nearest' }); }
  } else if (event.key === 'ArrowRight' && node && node.ch.length && !open.has(id)) {
    event.preventDefault();
    toggle(id);
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    if (open.has(id) && id) toggle(id);
    else buttons.slice(0, at).reverse().find(each => each.dataset.id !== id && id.startsWith(each.dataset.id))?.focus();
  }
}

// Une fenêtre posée au-dessus de l'annuaire (le réglage, une liste avec recherche) : le clavier est à elle, l'annuaire derrière n'écoute pas (sans cela, Échap
// dans la liste le fermait). `root` : le voile de la fenêtre de l'annuaire.
export function isCovered(root) {
  const host = root.parentElement;
  const later = node => node !== root && node.classList.contains('mod-scrim') && Boolean(root.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
  return Boolean(host) && [...host.children].some(later);
}

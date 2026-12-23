// Un menu déroulant : un seul ouvert à la fois, au clavier comme à la souris (flèches, Entrée, Échap), le dernier ouvert au-dessus. Un article « grisé » reste
// dans le menu et reste cliquable : son `run` dit pourquoi il ne fait rien (« grisé, jamais masqué »). Une liste de fichiers (la barre,
// js/explorer/opened-bar.js) y
// ajoute : un titre (`{ heading }`), l'article que l'app montre (`current` : le mot que lit un lecteur d'écran), et pour chaque article une action de retrait
//   au bout de la ligne (`drop : { label, run, greyed }` : la croix, Suppr au clavier ; → y va, ← revient à l'article). Un article qui porte `submenu` (une
//   liste d'articles, et `'-'` pour un séparateur) ouvre un sous-menu à côté de lui : par un clic, Entrée ou la flèche droite ; Échap ou la flèche gauche le
//   referme. Un article qui porte `fold` (une liste d'articles) se déplie sur place, en dessous de lui et en retrait, sans fermer le menu : un clic ou Entrée
//   le déplie et le replie, → le déplie, ← le replie (la cloche range ainsi les nouveautés d'un même fichier sous une ligne mère, js/sharing/notifications.js).
//   Un article qui porte `badge : { count, label }` montre ce nombre au bout de la ligne (dit en entier à un lecteur d'écran et au survol).
//   Un article qui porte `newTab` (une fonction) s'ouvre aussi dans un nouvel onglet du navigateur par un clic molette ou un Ctrl+clic, sans fermer le menu.

import { h } from './dom.js';
import { icon } from './icons.js';
import { Layers } from './layers.js';
import { windowStops } from './tab-stops.js';
import { isNewTabClick } from './new-tab-click.js';

let current = null;

export const closeMenu = () => { if (current) current.close(); };
export const menuIsOpen = () => current !== null;

// Le rôle d'un article : `check` le rend coché ou non ; sans autre précision il fait partie d'un choix parmi d'autres (une langue : bouton radio), avec
// `toggle` il est un interrupteur à lui seul (case à cocher).
const itemRole = item => (item.check === undefined ? 'menuitem' : (item.toggle ? 'menuitemcheckbox' : 'menuitemradio'));

// Un article qui se déplie sur place (`fold`) : la ligne mère, et ses articles en retrait, repliés jusqu'au clic. La ligne mère n'a pas d'action à elle : elle
// ouvre et ferme son détail ; chaque article du détail ferme le menu comme les autres.
function foldNode(item, close) {
  const children = h('div', { class: 'menu-children', role: 'group', hidden: '' });
  const node = h('button', { type: 'button', class: 'menu-item menu-fold', role: 'menuitem', 'aria-expanded': 'false', title: item.title || null },
    item.icon ? icon(item.icon) : h('span', { class: 'ic-sp' }), h('span', { class: 'menu-label' }, item.label),
    item.hint ? h('span', { class: 'menu-hint' }, item.hint) : null, icon('chev-right', 'sub-chev'));
  for (const child of item.fold) {
    const entry = itemNode(child, close);
    entry.classList.add('menu-child');
    children.append(entry);
  }
  node.addEventListener('click', () => {
    const opening = children.hidden;
    children.hidden = !opening;
    node.setAttribute('aria-expanded', String(opening));
  });
  return h('div', { class: 'menu-group' }, node, children);
}

// Le nombre au bout d'une ligne (`badge`), dit en entier à un lecteur d'écran et au survol.
const badgeNode = badge => (badge ? h('span', { class: 'menu-badge', title: badge.label }, h('span', { 'aria-hidden': 'true' }, badge.count),
  h('span', { class: 'sr-only' }, `, ${badge.label}`)) : null);

// `open(node, articles)` : ce que fait le clic d'un article à sous-menu.
function itemNode(item, close, open) {
  if (Array.isArray(item.fold)) return foldNode(item, close);
  const sub = Array.isArray(item.submenu);
  const node = h('button', {
    type: 'button', class: 'menu-item', role: itemRole(item),
      'aria-checked': item.check === undefined ? null : String(item.check),
    'aria-disabled': item.greyed ? 'true' : null, 'aria-haspopup': sub ? 'menu' : null, 'aria-expanded': sub ? 'false' : null, 'data-fam': item.family || null,
      title: item.title || null,
  },
  item.icon ? icon(item.icon) : h('span', { class: 'ic-sp' }),
  h('span', { class: 'menu-label' }, item.label),
  item.hint ? h('span', { class: 'menu-hint' }, item.hint) : null,
  badgeNode(item.badge),
  item.check ? icon('check', 'ck') : null,
  sub ? icon('chev-right', 'sub-chev') : null);
  node.addEventListener('click', event => {
    if (sub) { open(node, item.submenu); return; }
    if (item.newTab && isNewTabClick(event)) { item.newTab(); return; } // Ctrl+clic, ou Ctrl+Entrée : le menu reste là
    close();
    if (item.run) item.run();
  });
  if (item.newTab) newTabGesture(node, item.newTab);
  if (item.current) markCurrent(node, item.current);
  return item.drop ? dropRow(node, item.drop, close) : node;
}

// Le clic molette sur un article qui s'ouvre aussi dans un nouvel onglet du navigateur (`newTab`) : le menu reste là, comme pour un lien ; le bouton du milieu
// enfoncé est retenu pour que le navigateur n'y mette pas son défilement automatique (Windows).
function newTabGesture(node, newTab) {
  node.addEventListener('mousedown', event => { if (event.button === 1) event.preventDefault(); });
  node.addEventListener('auxclick', event => {
    if (!isNewTabClick(event)) return;
    event.preventDefault();
    newTab();
  });
}

// L'article que l'app montre : en gras avec un trait (css/explorer.css), et dit par un mot à un lecteur d'écran.
function markCurrent(node, word) {
  node.classList.add('is-current');
  node.setAttribute('aria-current', 'true');
  node.append(h('span', { class: 'sr-only' }, `, ${word}`));
}

// La ligne d'un article et de sa croix de retrait (`drop : { label, run, greyed }`). Une croix `greyed` reste là, grisée : son `run` dit pourquoi elle ne
// retire rien.
function dropRow(node, drop, close) {
  const button = h('button', {
    type: 'button', class: 'menu-item menu-drop', role: 'menuitem', title: drop.label, 'aria-label': drop.label, 'aria-disabled': drop.greyed ? 'true' : null,
  }, icon('x'));
  button.addEventListener('click', () => { close(); drop.run(); });
  return h('div', { class: 'menu-row' }, node, button);
}

// Un article du menu : un séparateur, un titre, ou un article.
const entryNode = (entry, close, open) => (entry === '-' ? h('hr') : entry.heading ? h('div', { class: 'menu-title', 'aria-hidden': 'true' }, entry.heading) :
  itemNode(entry, close, open));

// Le côté d'un menu posé à côté de son bouton : celui qu'on demande ; avec `flip` (un sous-menu), l'autre quand le menu n'y tient pas ; quand aucun côté ne
// suffit, le plus large, où le menu se rétrécit (ses mentions se coupent par « … », jamais son nom) : un sous-menu ne recouvre jamais l'article qui l'ouvre.
const NARROWEST = 160;
function sideFor(menu, a, box, side, flip) {
  const rooms = { right: box.right - a.right - 8, left: a.left - box.left - 8 };
  const other = side === 'right' ? 'left' : 'right';
  if (!flip || menu.offsetWidth <= rooms[side]) return side;
  if (menu.offsetWidth <= rooms[other]) return other;
  const widest = rooms.right >= rooms.left ? 'right' : 'left';
  menu.style.maxWidth = `${Math.max(rooms[widest], NARROWEST)}px`;
  return widest;
}

// `side` : 'below' (par défaut : au-dessous du bouton, au-dessus s'il n'y a pas la place), 'above', ou à côté de lui, 'right' ou 'left' (le menu d'une barre
//   posée sur un bord).
// `flip` : un menu posé à côté passe de l'autre côté quand il n'y a pas la place du premier, ou se rétrécit quand il n'y en a d'aucun côté (un sous-menu).
// `point` : { x, y } (coordonnées du cadre) : le menu s'ouvre sous ce point, son bord gauche à lui (le clic droit), au lieu d'être posé à côté de `anchor`.
// `clear` : l'élément que le menu ne doit pas recouvrir (la barre posée sur une app, qui tient sur deux rangées quand ses boutons grandissent) : le menu se
//   pose hors de lui,
//   à côté du bouton (`side` 'right' ou 'left') ou à son aplomb (`side` 'below' ou 'above').
function around(rect, clear, side) {
  if (!clear) return rect;
  const box = clear.getBoundingClientRect();
  if (side === 'right' || side === 'left') return { left: Math.min(rect.left, box.left), right: Math.max(rect.right, box.right), top: rect.top,
    bottom: rect.bottom };
  return { left: rect.left, right: rect.right, top: Math.min(rect.top, box.top), bottom: Math.max(rect.bottom, box.bottom) };
}

function place(menu, anchor, host, align, side, flip = false, point = null, clear = null) {
  const rect = point ? { left: point.x, right: point.x, top: point.y, bottom: point.y } : around(anchor.getBoundingClientRect(), clear, side);
  const box = host.getBoundingClientRect();
  const at = side === 'right' || side === 'left' ? sideFor(menu, rect, box, side, flip) : side;
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const fit = (value, size, room) => Math.min(Math.max(4, value), Math.max(4, room - size - 4));
  let left = align === 'right' && !point ? rect.right - box.left - width : rect.left - box.left;
  let top = rect.bottom - box.top + 4;
  if (at === 'right' || at === 'left') {
    left = at === 'right' ? rect.right - box.left + 4 : rect.left - box.left - width - 4;
    top = rect.top - box.top;
  } else if (at === 'above' || top + height > box.height - 4) {
    top = rect.top - box.top - height - 4;
  }
  menu.style.left = `${fit(left, width, box.width)}px`;
  menu.style.top = `${fit(top, height, box.height)}px`;
}

// Les flèches, Début et Fin d'un menu ou d'un sous-menu : le focus passe d'article en article, en boucle (la croix de retrait d'une ligne n'est pas un arrêt de
// plus : on y va par →).
function navigate(menu, event) {
  const buttons = [...menu.querySelectorAll('.menu-item:not(.menu-drop)')].filter(button => !button.closest('[hidden]'));
  const active = document.activeElement;
  const at = buttons.indexOf(active && active.classList.contains('menu-drop') ? active.previousElementSibling : active);
  const move = index => { event.preventDefault(); buttons[(index + buttons.length) % buttons.length].focus(); };
  if (event.key === 'ArrowDown') move(at + 1);
  else if (event.key === 'ArrowUp') move(at < 0 ? -1 : at - 1);
  else if (event.key === 'Home') move(0);
  else if (event.key === 'End') move(-1);
}

// Les touches d'une ligne mère qui se déplie et de son détail : → déplie, ← replie (depuis le détail, le focus revient à la ligne mère). Rend vrai quand la
// touche est prise.
function foldKeys(event) {
  const active = document.activeElement;
  const group = active && active.closest('.menu-group');
  const fold = group && group.querySelector('.menu-fold');
  if (!fold) return false;
  const opened = fold.getAttribute('aria-expanded') === 'true';
  if (event.key === 'ArrowRight' && active === fold && !opened) { event.preventDefault(); fold.click(); return true; }
  if (event.key !== 'ArrowLeft' || (active === fold && !opened)) return false;
  event.preventDefault();
  if (opened) fold.click();
  fold.focus({ preventScroll: true });
  return true;
}

// Les touches d'une ligne qui a une croix de retrait : Suppr retire, → va à la croix, ← revient à l'article. Rend vrai quand la touche est prise.
function rowKeys(event) {
  const active = document.activeElement;
  const row = active && active.closest('.menu-row');
  if (!row) return false;
  const [item, drop] = row.children;
  const go = node => { event.preventDefault(); node.focus(); return true; };
  if (event.key === 'Delete') { event.preventDefault(); drop.click(); return true; }
  if (event.key === 'ArrowRight' && active === item) return go(drop);
  return event.key === 'ArrowLeft' && active === drop && go(item);
}

// items : { label, icon, family, check, greyed, hint, title, current, drop, run, submenu }, '-' (séparateur) ou { heading } (un titre). `className` : une forme
//   de plus pour le menu ; `start` : le rang de l'article qui prend le clavier (sinon le coché, sinon le premier) ; `point` : { x, y } (le clic droit) : le
//   menu s'ouvre sous le pointeur, `anchor` (la liste) ne garde que le clavier à la fermeture : ni son `aria-expanded` ni son clic ne comptent ; `clear` : voir
//   `around`. Rend { close }.
export function openMenu(anchor, items, { host, align = 'left', label = '', side = 'below', className = '', start = null, point = null, clear = null } = {}) {
  closeMenu();
  const container = host || document.body;
  const menu = h('div', { class: className ? `menu ${className}` : 'menu', role: 'menu', 'aria-label': label || null });
  let closed = false;
  let sub = null; // le sous-menu ouvert : { element, parent }
  const expand = value => { if (!point) anchor.setAttribute('aria-expanded', value); };
  const closeSub = () => {
    if (!sub) return;
    sub.element.remove();
    sub.parent.setAttribute('aria-expanded', 'false');
    sub = null;
  };
  const close = () => {
    if (closed) return;
    closed = true;
    closeSub();
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('blur', close);
    menu.remove();
    expand('false');
    if (current && current.menu === menu) current = null;
  };
  const done = () => { close(); anchor.focus({ preventScroll: true }); };
  const outside = event => {
    const inside = menu.contains(event.target) || (sub && sub.element.contains(event.target)) || (!point && anchor.contains(event.target));
    if (!inside) close();
  };
  const subKeys = (event, element, parent) => {
    if (event.key === 'Escape' || event.key === 'ArrowLeft') {
      event.preventDefault(); event.stopPropagation(); closeSub(); parent.focus({ preventScroll: true }); }
    else if (event.key === 'Tab') close();
    else navigate(element, event);
  };
  const openSub = (parent, entries) => {
    closeSub();
    const element = h('div', { class: 'menu menu-sub', role: 'menu', 'aria-label': parent.querySelector('.menu-label').textContent });
    for (const entry of entries) element.append(entryNode(entry, done));
    container.append(element);
    Layers.raise(element, '--z-menu');
    place(element, parent, container, 'left', 'right', true);
    parent.setAttribute('aria-expanded', 'true');
    element.addEventListener('keydown', event => subKeys(event, element, parent));
    sub = { element, parent };
    const first = element.querySelector('.menu-item');
    if (first) first.focus({ preventScroll: true });
  };
  for (const item of items) menu.append(entryNode(item, done, openSub));
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); done(); }
    else if (event.key === 'Tab') close();
    else if (rowKeys(event) || foldKeys(event)) return;
    else if (event.key === 'ArrowRight' && document.activeElement.getAttribute('aria-haspopup')) { event.preventDefault(); document.activeElement.click(); }
    else navigate(menu, event);
  });
  menu.addEventListener('focusin', event => { if (sub && event.target !== sub.parent) closeSub(); });
  container.append(menu);
  Layers.raise(menu, '--z-menu');
  place(menu, anchor, container, align, side, false, point, clear);
  expand('true');
  document.addEventListener('pointerdown', outside, true);
  // Un clic dans le cadre d'une app, ou ailleurs dans la page de Grist, n'envoie aucun `pointerdown` à cette page : le focus la quitte, et c'est tout (`blur`
  // de la fenêtre).
  window.addEventListener('blur', close);
  const rows = menu.querySelectorAll('.menu-item:not(.menu-drop)');
  const first = (start !== null && rows[Math.min(start, rows.length - 1)]) || menu.querySelector('[aria-checked="true"]') || menu.querySelector('.menu-item');
  if (first) first.focus({ preventScroll: true });
  current = { menu, close };
  return current;
}

// Un panneau flottant sous un bouton : du contenu que l'appelant fournit (la palette de couleur du kit) au lieu d'une liste d'articles. Il se pose et passe
// au-dessus comme un menu, et se ferme comme lui : un clic dehors (sur le voile de la fenêtre qui le porte, le clic ne ferme que le panneau, pas la fenêtre),
// Échap (le clavier revient au bouton) ; Tab parcourt ses arrêts, et sort du dernier (Maj+Tab du premier) en refermant le panneau : la touche suit alors son
// cours depuis le bouton. Un seul menu ou panneau ouvert à la fois. `data-popover` dit à la fenêtre qui le porte (js/ui/modal.js) de lui laisser Échap et Tab.
// opts : { host, align, side, label, onClose }. Rend { close, element }.
export function openPanel(anchor, content, { host, align = 'left', side = 'below', label = '', onClose } = {}) {
  closeMenu();
  const container = host || document.body;
  const panel = h('div', { class: 'menu menu-panel', role: 'dialog', 'aria-label': label || null, 'data-popover': '' }, content);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('pointerdown', outside, true);
    panel.remove();
    anchor.setAttribute('aria-expanded', 'false');
    if (current && current.menu === panel) current = null;
    if (onClose) onClose();
  };
  const outside = event => {
    if (panel.contains(event.target) || anchor.contains(event.target)) return;
    if (event.target === container) event.stopPropagation();
    close();
  };
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); anchor.focus({ preventScroll: true }); return; }
    if (event.key !== 'Tab') return;
    const stops = windowStops(panel);
    const at = stops.indexOf(document.activeElement);
    if (event.shiftKey ? at <= 0 : at === stops.length - 1) { close(); anchor.focus({ preventScroll: true }); }
  });
  container.append(panel);
  Layers.raise(panel, '--z-menu');
  place(panel, anchor, container, align, side);
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside, true);
  current = { menu: panel, close };
  return { close, element: panel };
}

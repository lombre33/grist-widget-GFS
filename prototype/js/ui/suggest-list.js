// L'autocomplétion d'une ligne de saisie (23/12, « Gérer les partages » : les adresses et les postes d'un groupe) : en tapant, une liste s'ouvre sous le champ
// avec ce qui correspond (des mots dans n'importe quel ordre, accents et casse ignorés : js/ui/search.js) ; les flèches choisissent, Entrée ou un clic prend,
// Échap referme la liste (et rien d'autre : la fenêtre reste). Le clavier ne quitte jamais la ligne de saisie. Une seule liste est ouverte à la fois ; elle
// prend le style des menus (css/explorer.css) et passe au-dessus des fenêtres (`Layers`).

import { h } from './dom.js';
import { icon } from './icons.js';
import { Layers } from './layers.js';
import { matchesWords, normalize, words } from './search.js';

const SHOWN = 80;
let current = null;

// Referme la liste ouverte ; vrai quand il y en avait une (Échap la lui doit : la fenêtre qui la porte reste ouverte).
export function closeSuggest() {
  if (!current) return false;
  current.close();
  return true;
}
export const suggestIsOpen = () => current !== null;

// Une liste de plus (js/ui/suggest-multi.js) prend la place de celle qui est ouverte, et la rend en se fermant : une seule liste à la fois.
export function claimSuggest(api) {
  if (current && current !== api) current.close();
  current = api;
}
export function releaseSuggest(api) { if (current === api) current = null; }

// La liste se pose sous le champ (au-dessus quand le bas du cadre manque de place), à sa largeur au moins.
export function place(list, input, host) {
  const anchor = (input.closest('.field') || input).getBoundingClientRect();
  const box = host.getBoundingClientRect();
  list.style.minWidth = `${Math.round(anchor.width)}px`;
  list.style.maxWidth = `${Math.round(Math.max(box.width - 8, 160))}px`;
  list.style.maxHeight = '';
  const height = list.offsetHeight;
  // Sous le champ tant qu'il y reste de la place pour trois articles ; sinon au-dessus ; la liste défile dans la place qui reste, jamais hors du cadre.
  const roomBelow = box.height - (anchor.bottom - box.top) - 8;
  const roomAbove = anchor.top - box.top - 8;
  const up = roomBelow < Math.min(height, 96) && roomAbove > roomBelow;
  const room = Math.max(60, Math.floor(up ? roomAbove : roomBelow));
  if (height > room) list.style.maxHeight = `${room}px`;
  const top = up ? anchor.top - box.top - Math.min(height, room) - 2 : anchor.bottom - box.top + 2;
  list.style.left = `${Math.max(4, Math.round(anchor.left - box.left))}px`;
  list.style.top = `${Math.max(4, Math.round(top))}px`;
}

// L'article choisi (flèches) : sa classe, `aria-selected`, et `aria-activedescendant` de la ligne de saisie ; il reste dans la vue de la liste.
export function markActive(list, input, active) {
  [...list.querySelectorAll('[role="option"]')].forEach((node, at) => {
    node.classList.toggle('is-active', at === active);
    node.setAttribute('aria-selected', String(at === active));
    if (at === active) { input.setAttribute('aria-activedescendant', node.id); node.scrollIntoView({ block: 'nearest' }); }
  });
  if (active < 0) input.removeAttribute('aria-activedescendant');
}

// Un article de la liste : un clic le prend ; la souris enfoncée ne ferme pas la liste (le clavier reste à la ligne de saisie).
function optionNode(item, id, choose) {
  const node = h('div', { class: 'menu-item sug-item', role: 'option', id, 'aria-selected': 'false' },
    item.glyph ? icon(item.glyph) : h('span', { class: 'ic-sp' }),
    h('span', { class: 'menu-label' }, item.label), item.hint ? h('span', { class: 'menu-hint' }, item.hint) : null);
  node.addEventListener('mousedown', event => event.preventDefault());
  node.addEventListener('click', choose);
  return node;
}

// opts : {
//   input (la ligne de saisie), host (l'élément où la liste se pose : celui des menus),
//   items(requête) → [{ value, label, hint?, glyph? }] (tout ce qui peut être proposé ; la recherche se fait ici),
//   pick(item) (l'article choisi : le texte tapé est déjà vidé),
//   none (la phrase, ou la fonction qui la rend, quand rien ne correspond ; sans elle la liste se referme),
//   loading() → la phrase d'une liste qu'on lit encore, ou '',
//   label (le nom de la liste pour un lecteur d'écran), minChars (0 : la liste s'ouvre dès le clic),
//   first (vrai : le premier article est déjà choisi, Entrée le prend ; faux : seul un article choisi aux flèches est pris, Entrée ajoute sinon le texte tapé)
//   }.
// Rend { close(), refresh(), focusQuietly() } : `focusQuietly()` rend le clavier à la ligne de saisie sans ouvrir la liste (après un clic sur une pastille).
export function attachSuggest({ input, host, items, pick, none = '', loading = () => '', label = '', minChars = 0, first = false }) {
  const list = h('div', { class: 'menu sug', role: 'listbox', 'aria-label': label, id: `sug-${Math.random().toString(36).slice(2, 8)}` });
  let shown = [];
  let active = -1;
  let open = false;
  let quiet = false;

  const mark = () => markActive(list, input, active);
  const choose = at => {
    const item = shown[at];
    if (!item) return;
    input.value = '';
    close();
    pick(item);
  };
  function close() {
    if (!open) return;
    open = false;
    if (current === api) current = null;
    list.remove();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function draw() {
    const query = input.value;
    const wait = loading();
    const needles = words(query);
    shown = wait ? [] : items(query).filter(item => matchesWords(needles, normalize(`${item.label} ${item.hint || ''}`))).slice(0, SHOWN);
    active = first && shown.length ? 0 : -1;
    const empty = typeof none === 'function' ? none() : none;
    if (!wait && !shown.length && !empty) { close(); return; }
    const rows = wait ? [h('p', { class: 'sug-note' }, wait)] : shown.length ? shown.map((item, at) => optionNode(item, `${list.id}-${at}`, () => choose(at))) :
      [h('p', { class: 'sug-note' }, empty)];
    list.replaceChildren(...rows);
    if (!open) {
      if (current) current.close();
      open = true;
      current = api;
      host.append(list);
      Layers.raise(list, '--z-menu');
      input.setAttribute('aria-expanded', 'true');
    }
    place(list, input, host);
    mark();
  }
  function show() { if (words(input.value).length >= minChars) draw(); else close(); }
  // Rendre le clavier à la ligne de saisie après un geste de la souris (retirer une pastille) sans rouvrir la liste sur « Créer le groupe ».
  const focusQuietly = () => { quiet = true; try { input.focus({ preventScroll: true }); } finally { quiet = false; } };
  const api = { close, focusQuietly, refresh: () => { if (open) draw(); } };

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  input.addEventListener('input', show);
  input.addEventListener('focus', () => { if (minChars === 0 && !quiet) show(); });
  input.addEventListener('click', () => { if (!open && minChars === 0) show(); });
  input.addEventListener('blur', close);
  // En capture : la touche est à la liste avant la ligne de saisie (Entrée y ajoute le texte tapé quand aucun article n'est choisi).
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { draw(); return; }
      if (!shown.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = active < 0 ? (step > 0 ? 0 : shown.length - 1) : (active + step + shown.length) % shown.length;
      mark();
    } else if (open && event.key === 'Enter' && active >= 0 && shown.length) {
      event.preventDefault();
      event.stopImmediatePropagation();
      choose(active);
    } else if (open && event.key === 'Tab') close();
  }, true);
  return api;
}

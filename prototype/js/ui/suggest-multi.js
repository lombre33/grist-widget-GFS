// La liste à cocher d'une ligne de saisie (23/12, « ajouter plusieurs postes à la fois ») : comme l'autocomplétion de js/ui/suggest-list.js (la liste s'ouvre
// sous le champ, des mots dans n'importe quel ordre, le clavier ne quitte jamais la ligne de saisie), mais chaque article a une case et la liste RESTE
// ouverte : on coche autant d'articles qu'on veut, Maj + clic coche une plage, « Cocher les n … » coche tout ce que la recherche montre, « Fermer »
// (ou Échap) referme. Les articles cochés restent dans la liste (décochés d'un clic) : la personne voit ce qu'elle a déjà. Elle ne décide de rien :
// `toggle(valeurs, vrai|faux)`.

import { h } from './dom.js';
import { icon } from './icons.js';
import { Layers } from './layers.js';
import { matchesWords, normalize, words } from './search.js';
import { claimSuggest, markActive, place, releaseSuggest } from './suggest-list.js';

const SHOWN = 120;

// La case d'un article : pleine quand il est coché.
const caseOf = on => h('span', { class: `sug-cb${on ? ' is-on' : ''}`, 'aria-hidden': 'true' }, icon('check'));

function rowOf(item, id, click) {
  const node = h('div', { class: 'menu-item sug-item sug-multi-item', role: 'option', id, 'aria-selected': 'false',
    'aria-checked': String(Boolean(item.checked)), title: item.title || null },
    caseOf(item.checked), h('span', { class: 'menu-label' }, item.label), item.hint ? h('span', { class: 'menu-hint' }, item.hint) : null);
  node.addEventListener('mousedown', event => event.preventDefault());
  node.addEventListener('click', click);
  return node;
}

// Le haut de la liste : la phrase et « Fermer », puis « Cocher les n … » quand plusieurs articles sont à cocher ; la souris enfoncée ne prend pas le clavier à
// la ligne de saisie.
function topOf({ hint, done, all, unchecked, close, apply }) {
  const finish = h('button', { type: 'button', class: 'sug-multi-done', dataset: { fk: 'manage-poste-done' } }, done);
  const every = unchecked.length > 1 ? h('button', { type: 'button', class: 'sug-multi-all', dataset: { fk: 'manage-poste-all' } }, all(unchecked.length)) :
    null;
  for (const button of [finish, every].filter(Boolean)) button.addEventListener('mousedown', event => event.preventDefault());
  finish.addEventListener('click', close);
  if (every) every.addEventListener('click', apply);
  return [h('div', { class: 'sug-multi-head' }, h('span', null, hint), finish), ...(every ? [every] : [])];
}

// opts : { input, host, items() → [{ value, label, hint?, title? (l'info-bulle de la ligne), checked }] (tout ce qui peut être coché), toggle(valeurs, on),
//   label, none (la phrase d'une liste
//   sans résultat), loading() → la phrase d'une liste qu'on lit encore, ou '', hint (la phrase sous laquelle on coche), done (le bouton qui referme),
//   all(n) → le texte de « Cocher les n … » }.
// Rend { close(), refresh(), focusQuietly() }.
export function attachMulti({ input, host, items, toggle, label = '', none = '', loading = () => '', hint = '', done = '', all = () => '' }) {
  const list = h('div', { class: 'menu sug sug-multi', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': label,
    id: `sug-${Math.random().toString(36).slice(2, 8)}` });
  let shown = [];
  let active = -1;
  let anchor = -1;
  let open = false;
  let quiet = false;
  const mark = () => markActive(list, input, active);
  function close() {
    if (!open) return;
    open = false;
    releaseSuggest(api);
    list.remove();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  const choose = (at, event) => {
    const item = shown[at];
    if (!item) return;
    const on = !item.checked;
    const range = event && event.shiftKey && anchor >= 0 && anchor < shown.length ? shown.slice(Math.min(anchor, at), Math.max(anchor, at) + 1) : [item];
    anchor = at;
    active = at;
    toggle(range.map(each => each.value), on);
    draw(true);
  };
  function draw(keep = false) {
    const wait = loading();
    const needles = words(input.value);
    shown = wait ? [] : items().filter(item => matchesWords(needles, normalize(`${item.label} ${item.hint || ''}`))).slice(0, SHOWN);
    if (!keep) { active = shown.length ? 0 : -1; anchor = -1; }
    const before = list.scrollTop;
    const unchecked = shown.filter(item => !item.checked);
    const top = topOf({ hint, done, all, unchecked, close, apply: () => { toggle(unchecked.map(item => item.value), true); draw(true); } });
    const rows = wait ? [h('p', { class: 'sug-note' }, wait)] : shown.length ? shown.map((item, at) =>
      rowOf(item, `${list.id}-${at}`, event => choose(at, event))) :
      [h('p', { class: 'sug-note' }, typeof none === 'function' ? none() : none)];
    list.replaceChildren(...top, ...rows);
    if (!open) {
      claimSuggest(api);
      open = true;
      host.append(list);
      Layers.raise(list, '--z-menu');
      input.setAttribute('aria-expanded', 'true');
    }
    place(list, input, host);
    list.scrollTop = before;
    mark();
  }
  const api = { close, focusQuietly() { quiet = true; try { input.focus({ preventScroll: true }); } finally { quiet = false; } },
    refresh: () => { if (open) draw(true); } };
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  input.addEventListener('input', () => draw());
  input.addEventListener('focus', () => { if (!quiet) draw(); });
  input.addEventListener('click', () => { if (!open) draw(); });
  input.addEventListener('blur', close);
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
      choose(active, event);
    } else if (open && event.key === 'Tab') close();
  }, true);
  return api;
}

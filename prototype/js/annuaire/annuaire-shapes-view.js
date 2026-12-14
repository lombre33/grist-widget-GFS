// La fiche se lit (14/12) : les nœuds d'un texte long et d'une adresse dans une ligne de la fiche. Ce qui reconnaît ces valeurs est à
// js/annuaire/annuaire-shapes.js ; une valeur qui n'est ni l'un ni l'autre garde ses pastilles (js/annuaire/annuaire-panes.js `fieldRows`).

import { h } from '../ui/dom.js';
import { paragraphsOf, partsOf, linkOf } from './annuaire-shapes.js';

// Un lien qui s'ouvre dans un nouvel onglet, sans rien dire de la page qui l'ouvre.
const anchor = (url, label) => h('a', { class: 'an-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, label);

// Un texte long : un paragraphe par bloc, chaque adresse du texte devenue un lien.
const longNode = text => h('div', { class: 'an-long' }, ...paragraphsOf(text).map(part => h('p', { class: 'an-long-p' },
  ...partsOf(part).map(each => (each.url ? anchor(each.url, each.text) : each.text)))));

// Ce que la ligne d'un champ montre quand sa valeur se lit autrement qu'en pastilles : le texte long de la personne (`person.long`), ou ses adresses (toutes
// ses valeurs en sont une) ; null sinon. `genre` : celui du champ (`fieldGenres`).
export function shapedNode(person, field, genre) {
  const long = person.long && person.long[field.col];
  if (long && long.length) return longNode(long[0]);
  const values = genre === 'text' ? person.fields[field.col] || [] : [];
  const links = values.map(linkOf);
  return links.length && links.every(Boolean) ? h('span', { class: 'an-fr-vals' }, ...links.map(link => anchor(link.url, link.label))) : null;
}

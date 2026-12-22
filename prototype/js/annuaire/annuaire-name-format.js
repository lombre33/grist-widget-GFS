// Le format du nom tapé à la main (module Annuaire, demande du porteur du 22/12 : « laisser la personne entrer un formatage manuel, par exemple qu'elle puisse
// taper PRENOM-nom »), en plus des trois ordres prêts (« Prénom Nom », « Nom Prénom », « Nom, Prénom »). On tape « Prénom » et « Nom » dans l'ordre voulu, avec
// ses séparateurs ; la casse de chaque mot tapé dit celle du résultat : PRÉNOM en capitales, prénom en minuscules, Prénom (ou Nom) tel qu'il est écrit dans la
// table. Tout le reste (espaces, tirets, virgules, autres mots) est repris tel quel : « Dr Prénom NOM » donne « Dr Camille DURAND ». Les accents et la langue
// ne comptent pas : « prenom », « Prénom », « FIRST » ou « firstname » désignent le prénom ; « nom », « last » ou « surname » le nom de famille. Un format sans
// « Nom » ne se lit pas : il rend `null` (la fenêtre de réglage le dit, l'annuaire garde l'ordre de départ). Le tri reste par nom de famille (`nameOf`,
// js/annuaire/annuaire-model.js).

const FIRST = new Set(['prenom', 'first', 'firstname', 'given', 'givenname']);
const LAST = new Set(['nom', 'last', 'lastname', 'surname', 'family', 'familyname']);
export const NAME_FORMAT_MAX = 60;

const plain = word => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Le style d'un mot tapé : tout en capitales (deux lettres au moins : « N » seul n'est pas un format), tout en minuscules, ou tel quel.
function styleOf(word) {
  if (word.length > 1 && word === word.toLocaleUpperCase('fr')) return 'upper';
  return word === word.toLocaleLowerCase('fr') ? 'lower' : 'asis';
}

const cache = new Map();

// { parts: [{ literal } ou { part: 'first' | 'last', style }], valid } : `valid` quand le format porte au moins le nom de famille.
export function parseNameFormat(format) {
  const source = String(format ?? '').slice(0, NAME_FORMAT_MAX);
  if (cache.has(source)) return cache.get(source);
  const parts = [];
  let at = 0;
  for (const match of source.matchAll(/\p{L}+/gu)) {
    const key = plain(match[0]);
    const part = FIRST.has(key) ? 'first' : (LAST.has(key) ? 'last' : '');
    if (!part) continue;
    if (match.index > at) parts.push({ literal: source.slice(at, match.index) });
    parts.push({ part, style: styleOf(match[0]) });
    at = match.index + match[0].length;
  }
  if (at < source.length) parts.push({ literal: source.slice(at) });
  const parsed = { parts, valid: parts.some(each => each.part === 'last') };
  if (cache.size > 50) cache.clear();
  cache.set(source, parsed);
  return parsed;
}

export const isNameFormat = format => parseNameFormat(format).valid;

const styled = (value, style) => (style === 'upper' ? value.toLocaleUpperCase('fr') : (style === 'lower' ? value.toLocaleLowerCase('fr') : value));

// Le nom écrit dans ce format, ou null quand le format ne se lit pas.
export function formatName(first, last, format) {
  const { parts, valid } = parseNameFormat(format);
  if (!valid) return null;
  return parts.map(each => (each.part ? styled(each.part === 'first' ? first : last, each.style) : each.literal)).join('').trim();
}

// Le format qui donne le même nom qu'un des trois ordres prêts : ce qu'on propose à la personne qui passe à « Sur mesure » (elle le corrige au lieu de partir
// d'une case vide).
export function formatFor(order, upper = false) {
  const family = upper ? 'NOM' : 'Nom';
  return { 'last-first': `${family} Prénom`, 'last-comma': `${family}, Prénom` }[order] || `Prénom ${family}`;
}

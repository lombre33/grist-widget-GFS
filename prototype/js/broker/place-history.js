// L'historique des endroits (demande du porteur, 04/12 : « des flèches avant / après dans le bandeau qui ramènent exactement là où on était, avec un historique
// de 10 ou 20 valeurs, sans rien garder ouvert : on ne stocke que l'endroit »). Du code sans effet de bord sur la page : une liste de 20 endroits au plus et un
// curseur, comme l'historique d'un navigateur. Un « endroit » est l'enregistrement de la reprise après un rechargement (js/broker/resume-place.js : `lieu`
// 'fichier' avec `key` et `name`, ou 'explorateur' avec `view` et `path`) : aucun contenu de fichier, ni la recherche, ni le tri, ni la position dans l'app.
//
// Ce que le curseur dit : il est sur l'endroit où la personne est. Un endroit qui ne se retrouve pas (`lieu: 'app'` : « Nouveau » pas encore écrit, une page
// que l'app a choisie elle-même) n'entre pas dans la liste : le curseur passe alors après le dernier endroit (« précédent » ramène à celui-ci, « suivant » n'a
// rien). Aller quelque part de nouveau coupe ce qui était « après » le curseur, comme un navigateur ; revenir par une flèche ne dépose rien (l'endroit atteint
// est celui du curseur : `note` ne le prend pas pour un nouveau).

import { parseMemory, serializeMemory } from './resume-place.js';

export const HISTORY_LIMIT = 20;
export const HISTORY_PREFIX = 'gfs.historique.';

// Le même endroit : le même fichier, ou la même vue et le même dossier (le nom du fichier, qui change, n'en fait pas un autre).
export function samePlace(a, b) {
  if (!a || !b || a.lieu !== b.lieu) return false;
  if (a.lieu === 'fichier') return a.key === b.key;
  return a.lieu === 'explorateur' && a.view === b.view && a.path === b.path;
}

export class PlaceHistory {
  #limit;
  #entries = [];
  #cursor = 0; // l'endroit où la personne est ; `entries.length` quand elle est quelque part qui ne se retrouve pas

  constructor(limit = HISTORY_LIMIT) { this.#limit = limit; }

  get entries() { return [...this.#entries]; }

  get cursor() { return this.#cursor; }

  get canBack() { return this.#cursor > 0; }

  get canForward() { return this.#cursor + 1 < this.#entries.length; }

  // La personne est maintenant à cet endroit ; rend `true` quand la liste ou le curseur ont changé.
  note(record) {
    if (!record) return false;
    const kept = this.#entries.slice(0, this.#cursor + 1); // ce qui était « après » le curseur ne se retrouve plus
    if (record.lieu === 'app') {
      const changed = this.#cursor !== this.#entries.length;
      this.#entries = kept;
      this.#cursor = kept.length;
      return changed;
    }
    if (samePlace(this.#entries[this.#cursor], record)) {
      this.#entries[this.#cursor] = record; // le même endroit, avec son nom du moment
      return false;
    }
    const last = this.#entries.length - 1;
    if (this.#cursor > last && samePlace(this.#entries[last], record)) { // revenu à l'endroit d'avant l'endroit qui ne se retrouve pas : pas deux fois de suite
      this.#entries[last] = record;
      this.#cursor = last;
      return true;
    }
    this.#entries = [...kept, record].slice(-this.#limit);
    this.#cursor = this.#entries.length - 1;
    return true;
  }

  // L'endroit qu'une flèche atteindrait (`delta` : -1 précédent, +1 suivant) : { index, record }, ou `null`.
  peek(delta) {
    const index = this.#cursor + delta;
    return index >= 0 && index < this.#entries.length ? { index, record: this.#entries[index] } : null;
  }

  // La personne est arrivée à l'endroit de ce rang (une flèche, ou une ligne de la liste).
  moveTo(index) {
    if (index >= 0 && index < this.#entries.length) this.#cursor = index;
  }

  // L'endroit de ce rang se retrouve ailleurs (un dossier disparu ramène au dossier du dessus).
  replace(index, record) {
    if (index >= 0 && index < this.#entries.length) this.#entries[index] = record;
  }

  // L'endroit de ce rang n'existe plus : il sort de la liste, le curseur reste sur ce qu'il montrait.
  remove(index) {
    if (index < 0 || index >= this.#entries.length) return;
    this.#entries.splice(index, 1);
    if (index < this.#cursor) this.#cursor--;
  }

  // Le texte que l'onglet retient : la personne n'y est écrite qu'une fois (chaque endroit la porte, ce qui ferait vingt fois son adresse).
  serialize(who) {
    const entries = this.#entries.map(({ who: ignored, ...place }) => place);
    return JSON.stringify({ v: 1, who, cursor: this.#cursor, entries });
  }

  // Relit ce qu'un onglet a retenu ; un texte que GFS n'a pas écrit, ou d'une autre personne, est tenu pour absent. Rend `true` si quelque chose a été repris.
  restore(text, who) {
    let found;
    try { found = JSON.parse(text); } catch (error) { return false; }
    if (!found || typeof found !== 'object' || found.v !== 1 || found.who !== who || !Array.isArray(found.entries)) return false;
    const entries = found.entries.slice(-this.#limit).map(place => parseMemory(serializeMemory({ ...place, who }))).filter(place => place &&
      place.lieu !== 'app');
    if (!entries.length) return false;
    this.#entries = entries;
    this.#cursor = Number.isInteger(found.cursor) ? Math.min(Math.max(found.cursor - (found.entries.length - entries.length), 0), entries.length) :
      entries.length;
    return true;
  }
}

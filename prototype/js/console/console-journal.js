// Le journal de la console SQL (contrats 6.4 point 46) : ce que la personne a modifié d'ici, dans l'ordre, et de quoi revenir en arrière. Les lignes d'avant
// sont gardées EN MÉMOIRE, tant que la page vit : les garder sur le navigateur (5 Mo au plus) ne tiendrait pas pour cinq mille lignes, et les écrire dans une
// table du document serait créer une table sans l'accord de la personne. Ce qui reste d'un rechargement, c'est le journal sans les lignes (`sessionStorage`) :
// on lit encore ce qui a été fait, la console dit qu'elle ne peut plus l'annuler, et l'historique d'activité de Grist reste le recours.
//
// Une seule annulation est offerte à la fois : celle de la dernière modification. Annuler une plus ancienne sous une plus récente écraserait peut-être des
// lignes que celle-ci a touchées ; l'ordre est la seule façon de ne rien écraser sans le savoir.

import { keyStore } from '../shell/stored-choice.js';

export const JOURNAL_KEY = 'gfs.console.journal';
const KEPT = 50;
const STATEMENT_KEPT = 600;

export class Journal {
  #entries = []; // les plus anciennes d'abord
  #store;
  #seq = 0;

  constructor(win = window) {
    this.#store = keyStore(win, JOURNAL_KEY, 'sessionStorage');
    this.#load();
  }

  #load() {
    try {
      const saved = JSON.parse(this.#store.read() || '[]');
      for (const one of Array.isArray(saved) ? saved : []) {
        if (one && typeof one.id === 'number' && typeof one.table === 'string') this.#entries.push({ ...one, undo: null });
      }
    } catch (error) { this.#entries = []; }
    this.#seq = this.#entries.reduce((top, one) => Math.max(top, one.id), 0);
  }

  #save() {
    const lean = this.#entries.slice(-KEPT).map(({ id, at, kind, table, count, statement, state }) => ({ id, at, kind, table, count, state,
      statement: String(statement).slice(0, STATEMENT_KEPT) }));
    this.#store.write(lean.length ? JSON.stringify(lean) : null);
  }

  // Note une modification faite ; rend l'entrée, avec son numéro.
  add(entry) {
    const made = { ...entry, id: ++this.#seq };
    this.#entries.push(made);
    if (this.#entries.length > KEPT) this.#entries.shift();
    this.#save();
    return made;
  }

  // Les entrées, la plus récente d'abord.
  all() { return [...this.#entries].reverse(); }

  get size() { return this.#entries.length; }

  // L'entrée que la console sait annuler : la plus récente qui n'est pas déjà annulée, si elle a de quoi revenir.
  undoable() {
    const last = [...this.#entries].reverse().find(one => one.state === 'done');
    return last && last.undo ? last : null;
  }

  // Une entrée annulée n'est plus annulable ; ses lignes d'avant ne servent plus.
  markUndone(id) {
    const one = this.#entries.find(entry => entry.id === id);
    if (one) { one.state = 'undone'; one.undo = null; }
    this.#save();
  }
}

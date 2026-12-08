// La séance de la fenêtre « Modifier le texte » de l'atelier PDF (lot 4d), sans écran : la page montrée, ce que le moteur a lu d'elle (ses lignes), la ligne
// choisie, le texte tapé, l'alignement, « Annuler » et « Rétablir » de la séance. Elle ne garde rien elle-même : chaque changement est rendu à `change(uid,
// edits)`, qui l'écrit dans le plan et dans le brouillon du navigateur (règle absolue du porteur : un texte tapé n'est jamais perdu, il est gardé dès le
// premier caractère). Les ajouts du lot 4a, que la fenêtre ne montre pas, passent intacts : la séance ne touche que les retouches du texte
// (js/atelier/atelier-retext-model.js).

import { rewritten, reverted, entryOf, retextsOf, othersOf, joined, listable, reportOf } from './atelier-retext-model.js';

export class RetextSession {
  #o;
  #undo = [];
  #redo = [];
  #read = new Map(); // uid → ce que le moteur a lu de la page : { w, h, mismatch, lines } ; null quand la lecture a échoué
  #reports = new Map(); // uid → le rapport du moteur sur les retouches de la page
  at = 0;
  selected = null; // la clé de la ligne choisie

  // opts : { pages() -> les pages de la ligne [{ uid, edits?, blank? }] (le plan lui-même), change(uid, edits) }
  constructor(opts) { this.#o = opts; }

  get count() { return this.#o.pages().length; }
  get page() { return this.#o.pages()[this.at] || null; }
  get edits() { return this.page && this.page.edits ? this.page.edits : []; }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  get read() { return this.page ? this.#read.get(this.page.uid) : undefined; } // undefined : pas encore lu ; null : la lecture a échoué
  get lines() { return this.read ? listable(this.read.lines) : []; }
  get current() { return this.lines.find(line => line.key === this.selected) || null; }
  get entry() { return this.selected ? entryOf(this.edits, this.selected) : null; }
  get report() { return this.page ? this.#reports.get(this.page.uid) || [] : []; }
  get status() { return this.selected ? reportOf(this.report, this.selected) : null; }

  // Va à la page de rang `at` (ramené dans la ligne) ; rend vrai quand la page a changé.
  go(at) {
    const next = Math.max(0, Math.min(at, this.count - 1));
    if (next === this.at) return false;
    this.at = next;
    this.selected = null;
    return true;
  }

  setRead(uid, data) { this.#read.set(uid, data); }
  setReport(uid, report) { this.#reports.set(uid, Array.isArray(report) ? report : []); }

  // Le texte qu'une ligne montre : celui tapé, sinon celui du PDF.
  textOf(line) { const entry = entryOf(this.edits, line.key); return entry ? entry.now : line.text; }
  changed(line) { return Boolean(entryOf(this.edits, line.key)); }

  choose(key) {
    this.selected = this.lines.some(line => line.key === key) ? key : null;
    return this.selected !== null;
  }

  // Le texte tapé pour la ligne choisie ; les frappes qui se suivent ne font qu'un pas dans « Annuler ». Rend vrai quand le plan a changé.
  type(text) {
    const line = this.current;
    return Boolean(line && line.editable) && this.#write(line, rewritten(this.edits, line, text), `type:${line.key}`);
  }

  align(value) {
    const line = this.current;
    return Boolean(line && line.editable) && this.#write(line, rewritten(this.edits, line, this.textOf(line), value), null);
  }

  // La ligne choisie redevient celle du PDF d'origine.
  revert() {
    const line = this.current;
    return Boolean(line) && this.#write(line, reverted(this.edits, line.key), null);
  }

  undo() { return this.#step(this.#undo, this.#redo, 'before'); }
  redo() { return this.#step(this.#redo, this.#undo, 'after'); }

  // ---------- en dedans ----------

  #write(line, next, merge) {
    const page = this.page;
    const before = this.edits;
    if (!page || next === before) return false;
    const top = this.#undo[this.#undo.length - 1];
    if (merge && top && top.uid === page.uid && top.merge === merge) top.after = next;
    else this.#undo.push({ uid: page.uid, before, after: next, key: line.key, merge });
    this.#redo = [];
    this.#o.change(page.uid, joined(retextsOf(next), othersOf(before)));
    return true;
  }

  #step(from, to, side) {
    const entry = from.pop();
    if (!entry) return false;
    entry.merge = null;
    to.push(entry);
    const at = this.#o.pages().findIndex(page => page.uid === entry.uid);
    if (at < 0) return true;
    if (at !== this.at) this.selected = null;
    this.at = at;
    const page = this.#o.pages()[at];
    this.#o.change(entry.uid, joined(retextsOf(entry[side]), othersOf(page.edits)));
    this.selected = this.lines.some(line => line.key === entry.key) ? entry.key : null;
    return true;
  }
}

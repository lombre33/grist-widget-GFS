// La séance de la fenêtre « Modifier la page » (lot 4 de l'atelier PDF) : ce qui se passe quand la personne pose, déplace, règle et retire des ajouts sur les
// pages d'une ligne, sans écran. Elle tient la page montrée, l'outil, l'ajout choisi, l'ajout en cours de frappe, les réglages retenus d'un ajout à l'autre et
// la pile « Annuler / Rétablir » de la séance. Elle ne garde rien elle-même : chaque changement est rendu à `change(uid, edits)`, qui l'écrit dans le plan et
// dans le brouillon du navigateur (règle absolue du porteur : un texte tapé ne se perd pas, il est gardé dès le premier caractère). Les listes d'ajouts qu'elle
// rend ne sont jamais changées sur place : un point de retour du plan peut les partager.

import { newEdit, styleOf, toolOf, DEFAULTS } from './atelier-edits.js';

export const TOOLS = Object.freeze(['select', 'text', 'rect', 'ellipse', 'line', 'arrow', 'hilite', 'redact']);

// Le type d'ajout que pose chaque outil (la flèche est un trait à pointe).
const KIND = Object.freeze({ text: 'text', rect: 'rect', ellipse: 'ellipse', line: 'line', arrow: 'line', hilite: 'hilite', redact: 'redact' });

export class EditSession {
  #o;
  #undo = [];
  #redo = [];
  #styles = {};
  at = 0;
  tool = 'select';
  selected = null;
  editing = null; // l'ajout de texte en cours de frappe

  // opts : { pages() -> les pages de la ligne [{ uid, edits? }] (le plan lui-même), change(uid, edits) }
  constructor(opts) { this.#o = opts; }

  get count() { return this.#o.pages().length; }
  get page() { return this.#o.pages()[this.at] || null; }
  // les retouches du texte déjà écrit ont leur fenêtre (lot 4d)
  get edits() { return this.page && this.page.edits ? this.page.edits.filter(edit => edit.k !== 'retext' && edit.k !== 'field') : []; }
  get current() { return this.edits.find(edit => edit.id === this.selected) || null; }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }

  // Va à la page de rang `at` (le rang est ramené dans la ligne) ; rend vrai quand la page a changé.
  go(at) {
    const next = Math.max(0, Math.min(at, this.count - 1));
    if (next === this.at) return false;
    this.at = next;
    this.selected = null;
    this.editing = null;
    return true;
  }

  use(tool) {
    if (!TOOLS.includes(tool)) return;
    this.tool = tool;
    this.editing = null;
    if (tool !== 'select') this.selected = null;
  }

  choose(id) {
    this.selected = this.edits.some(edit => edit.id === id) ? id : null;
    if (this.editing !== this.selected) this.editing = null;
  }

  // Met un ajout de texte en frappe (double-clic, Entrée) ; rend faux quand l'ajout n'est pas un texte.
  startEditing(id) {
    const edit = this.edits.find(one => one.id === id);
    if (!edit || edit.k !== 'text') return false;
    this.selected = id;
    this.editing = id;
    return true;
  }

  // Les réglages d'un outil : ceux de l'ajout qui les a retenus en dernier, sinon ceux par défaut.
  styleFor(tool) {
    const base = DEFAULTS[KIND[tool]] || {};
    return { ...base, ...(tool === 'arrow' ? { arrow: true } : {}), ...this.#styles[tool] };
  }

  // Un ajout neuf de l'outil courant, avec ses réglages retenus ; `geometry` dit où et combien (js/atelier/atelier-edits.js, `dragged` et `placed`).
  make(geometry, tool = this.tool) {
    return newEdit(KIND[tool], { ...this.styleFor(tool), ...geometry });
  }

  // Pose un ajout sur la page : il devient l'ajout choisi, et l'outil revient à « Choisir » (le texte, lui, passe en frappe).
  add(edit) {
    const page = this.page;
    if (!page) return null;
    this.#write(page.uid, this.edits, [...this.edits, edit], null, edit.id);
    this.selected = edit.id;
    this.editing = edit.k === 'text' ? edit.id : null;
    this.tool = 'select';
    return edit;
  }

  // Remplace l'ajout `id` par `next`. `merge` : une clé (« text », « move ») pour que les changements qui se suivent sur le même ajout (la frappe) ne fassent
  // qu'un seul pas dans « Annuler ». Rend l'ajout, ou null quand il n'existe plus.
  update(id, next, merge = null) {
    const page = this.page;
    const before = this.edits;
    if (!page || !before.some(edit => edit.id === id)) return null;
    const after = before.map(edit => (edit.id === id ? { ...next, id } : edit));
    this.#write(page.uid, before, after, merge ? { id, merge } : null, id);
    this.#remember(next);
    return next;
  }

  // Règle une propriété de l'ajout choisi, ou, quand aucun n'est choisi, de ce que l'outil courant posera ensuite.
  set(props) {
    const edit = this.current;
    if (edit) { this.update(edit.id, { ...edit, ...props }, `set:${Object.keys(props).sort().join()}`); return; }
    if (this.tool === 'select') return;
    this.#styles[this.tool] = { ...this.#styles[this.tool], ...props };
  }

  remove(id) {
    const page = this.page;
    const before = this.edits;
    const gone = before.find(edit => edit.id === id);
    if (!page || !gone) return null;
    this.#write(page.uid, before, before.filter(edit => edit.id !== id), null, id);
    if (this.selected === id) this.selected = null;
    if (this.editing === id) this.editing = null;
    return gone;
  }

  // La frappe est finie : un texte resté vide est retiré (rien à garder), un texte tapé reste toujours.
  finishEditing() {
    const id = this.editing;
    this.editing = null;
    const edit = this.edits.find(one => one.id === id);
    if (edit && edit.text.trim() === '') this.remove(id);
  }

  // Échap : la frappe se termine, puis l'outil revient à « Choisir », puis le choix se défait. Rend vrai quand la touche a servi (sinon la fenêtre se ferme).
  escape() {
    if (this.editing) { this.finishEditing(); return true; }
    if (this.tool !== 'select') { this.tool = 'select'; return true; }
    if (this.selected) { this.selected = null; return true; }
    return false;
  }

  undo() { return this.#step(this.#undo, this.#redo, 'before'); }
  redo() { return this.#step(this.#redo, this.#undo, 'after'); }

  // ---------- en dedans ----------

  // `target` : l'ajout que le geste touche (« Annuler » et « Rétablir » le gardent choisi quand il est encore là).
  #write(uid, before, after, merge, target) {
    const top = this.#undo[this.#undo.length - 1];
    if (merge && top && top.uid === uid && top.id === merge.id && top.merge === merge.merge) top.after = after;
    else this.#undo.push({ uid, before, after, target, id: merge ? merge.id : null, merge: merge ? merge.merge : null });
    this.#redo = [];
    this.#o.change(uid, after);
  }

  // Ce qui vient d'être choisi comme réglage se retient pour le prochain ajout du même outil.
  #remember(edit) {
    this.#styles[toolOf(edit)] = styleOf(edit);
  }

  #step(from, to, side) {
    const entry = from.pop();
    if (!entry) return false;
    entry.merge = null; // ce qui se tape après n'entre pas dans un pas déjà défait ou rétabli
    to.push(entry);
    const at = this.#o.pages().findIndex(page => page.uid === entry.uid);
    if (at >= 0) { this.at = at; this.#o.change(entry.uid, entry[side]); }
    this.selected = this.edits.some(edit => edit.id === entry.target) ? entry.target : null;
    this.editing = null;
    return true;
  }
}

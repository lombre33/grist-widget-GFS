// La séance de la fenêtre « Modifier le texte » de l'atelier PDF (lot 4d), sans écran : la page montrée, ce que le moteur a lu d'elle (ses lignes), la ligne
// choisie, le texte tapé, l'alignement, « Annuler » et « Rétablir » de la séance. Elle ne garde rien elle-même : chaque changement est rendu à `change(uid,
// edits)`, qui l'écrit dans le plan et dans le brouillon du navigateur (règle absolue du porteur : un texte tapé n'est jamais perdu, il est gardé dès le
// premier caractère). Les ajouts du lot 4a, que la fenêtre ne montre pas, passent intacts : la séance ne touche que les retouches du texte
// (js/atelier/atelier-retext-model.js).
//
// Lot 4d-2 : deux façons de choisir le texte à retoucher. « Par paragraphe » (au départ) : la liste montre chaque paragraphe que le moteur a reconnu
// (atelier/retext-para.js) d'une seule pièce, et les lignes qui n'en font pas partie ; « Par ligne » : chaque ligne séparément. `lines` rend ce que la liste
// montre (des lignes, des paragraphes).
//
// Lot 4d-4 (demande du porteur du 15/12 : « drag and drop les champs de texte où je veux sur le pdf ») : un texte se déplace (`move`, `nudge`). La liste le
// montre alors à sa nouvelle place : sa boîte a glissé (`box`), `home` garde la boîte d'origine ; les lignes grisées d'un paragraphe déplacé glissent avec lui.

import { rewritten, reverted, entryOf, retextsOf, othersOf, joined, listable, reportOf, rivalsOf, shownText, touched, isPara, offsetOf, keptInside, placedAt }
  from './atelier-retext-model.js';

export const MODES = Object.freeze(['para', 'line']);
const isParaKey = key => typeof key === 'string' && key.startsWith('p/');

export class RetextSession {
  #o;
  #undo = [];
  #redo = [];
  #read = new Map(); // uid → ce que le moteur a lu de la page : { w, h, mismatch, lines } ; null quand la lecture a échoué
  #reports = new Map(); // uid → le rapport du moteur sur les retouches de la page
  #units = null; // la liste montrée, gardée tant que la lecture, les retouches et la façon de choisir ne changent pas
  at = 0;
  selected = null; // la clé de la ligne (ou du paragraphe) choisie
  mode = 'para'; // 'para' : par paragraphe ; 'line' : par ligne

  // opts : { pages() -> les pages de la ligne [{ uid, edits?, blank? }] (le plan lui-même), change(uid, edits) }
  constructor(opts) { this.#o = opts; }

  get count() { return this.#o.pages().length; }
  get page() { return this.#o.pages()[this.at] || null; }
  get edits() { return this.page && this.page.edits ? this.page.edits : []; }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  get read() { return this.page ? this.#read.get(this.page.uid) : undefined; } // undefined : pas encore lu ; null : la lecture a échoué
  get paras() { return this.read && Array.isArray(this.read.paras) ? this.read.paras : []; }
  get hasParas() { return this.paras.length > 0; }
  get lines() { return this.#shown(); }
  get current() { return this.lines.find(line => line.key === this.selected) || null; }
  get entry() { return this.selected ? entryOf(this.edits, this.selected) : null; }
  get offset() { return offsetOf(this.entry); }
  get retouched() { const unit = this.current; return Boolean(unit) && touched(this.edits, unit); }
  get changedKeys() { return this.lines.filter(unit => touched(this.edits, unit)).map(unit => unit.key); }
  get counts() { const units = this.lines; const paras = units.filter(isPara).length; return { paras, lines: units.length - paras }; }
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

  // Le texte qu'une ligne ou un paragraphe montre : celui tapé, sinon celui du PDF.
  textOf(unit) { return shownText(this.edits, unit, key => {
    const line = this.read && this.read.lines.find(one => one.key === key); return line ? line.text : ''; }); }
  changed(unit) { return touched(this.edits, unit); }

  // Passe de « Par paragraphe » à « Par ligne » (ou l'inverse) ; le choix suit quand il peut (un paragraphe choisi : sa première ligne). Rend vrai quand la
  // façon a changé.
  setMode(mode) {
    if (!MODES.includes(mode) || mode === this.mode) return false;
    const unit = this.current;
    this.mode = mode;
    this.#units = null;
    if (unit) this.selected = this.#carried(unit);
    return true;
  }

  choose(key) {
    this.selected = this.lines.some(line => line.key === key) ? key : null;
    return this.selected !== null;
  }

  // Le texte tapé pour la ligne choisie ; les frappes qui se suivent ne font qu'un pas dans « Annuler ». Rend vrai quand le plan a changé.
  type(text) {
    const line = this.current;
    return Boolean(line && line.editable) && this.#write(line, rewritten(this.edits, line, text, null, rivalsOf(line, this.paras)), `type:${line.key}`);
  }

  // Un paragraphe reste aligné à gauche (le moteur le recoupe à la largeur d'origine) : seul l'alignement d'une ligne change.
  align(value) {
    const line = this.current;
    return Boolean(line && line.editable && !isPara(line)) && this.#write(line, rewritten(this.edits, line, this.textOf(line), value), null);
  }

  // La ligne ou le paragraphe choisi se déplace : `move` { dx, dy } depuis sa place d'origine (des points dans la page vue), ramené dans la page. Les
  // déplacements qui se suivent avec la même `merge` ne font qu'un pas dans « Annuler ». Rend vrai quand le plan a changé.
  move(move, merge = null) {
    const line = this.current;
    if (!line || !line.editable || !line.box) return false;
    const read = this.read;
    const home = line.home || line.box;
    const target = read && read.w > 0 && read.h > 0 ? keptInside(home, { w: read.w, h: read.h }, move) : move;
    return this.#write(line, rewritten(this.edits, line, this.textOf(line), null, rivalsOf(line, this.paras), target), merge);
  }

  // Le texte choisi glisse de `dx`, `dy` points de plus (les flèches du clavier) ; les pas qui se suivent ne font qu'un dans « Annuler ».
  nudge(dx, dy) {
    const now = this.offset;
    const line = this.current;
    return Boolean(line) && this.move({ dx: now.dx + dx, dy: now.dy + dy }, `move:${line.key}`);
  }

  // La ligne ou le paragraphe choisi redevient celui du PDF d'origine (avec les retouches de ses lignes).
  revert() {
    const line = this.current;
    return Boolean(line) && this.#write(line, reverted(this.edits, line.key, rivalsOf(line, this.paras)), null);
  }

  undo() { return this.#step(this.#undo, this.#redo, 'before'); }
  redo() { return this.#step(this.#redo, this.#undo, 'after'); }

  // ---------- en dedans ----------

  // Ce que la liste montre. Par ligne : toutes les lignes (grisées, celles d'un paragraphe réécrit en entier : le paragraphe est remis comme il était d'abord).
  // Par
  // paragraphe : chaque paragraphe à la place de sa première ligne, et les lignes qui n'en font pas partie.
  #shown() {
    const read = this.read;
    if (!read) return [];
    const cached = this.#units;
    if (cached && cached.read === read && cached.edits === this.edits && cached.mode === this.mode) return cached.list;
    const lines = listable(read.lines);
    const paras = this.paras;
    const carried = new Map(paras.filter(para => entryOf(this.edits, para.key)).flatMap(para =>
      para.lineKeys.map(key => [key, entryOf(this.edits, para.key)])));
    let list;
    if (this.mode === 'para' && paras.length) {
      const members = new Set(paras.flatMap(para => para.lineKeys));
      const first = new Map(paras.map(para => [para.lineKeys[0], para]));
      list = lines.flatMap(line => (first.has(line.key) ? [first.get(line.key)] : (members.has(line.key) ? [] : [line])));
    } else {
      list = lines.map(line => (carried.has(line.key) ? { ...line, editable: false, reason: 'para' } : line));
    }
    list = list.map(unit => placedAt(unit, entryOf(this.edits, unit.key) || carried.get(unit.key)));
    this.#units = { read, edits: this.edits, mode: this.mode, list };
    return list;
  }

  // La clé à garder en changeant de façon de choisir : un paragraphe devient sa première ligne, une ligne d'un paragraphe devient ce paragraphe.
  #carried(unit) {
    if (isPara(unit)) return unit.lineKeys[0];
    const para = this.paras.find(one => one.lineKeys.includes(unit.key));
    return this.mode === 'para' && para ? para.key : unit.key;
  }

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
    // le geste défait se montre dans sa façon de choisir
    if (!this.lines.some(line => line.key === entry.key)) this.mode = isParaKey(entry.key) ? 'para' : 'line';
    this.selected = this.lines.some(line => line.key === entry.key) ? entry.key : null;
    return true;
  }
}

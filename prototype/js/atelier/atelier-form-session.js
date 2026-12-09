// « Remplir le formulaire » de l'atelier PDF (lot 4c) : la séance. Du code sans écran : quelle page de la ligne est montrée, ce que la personne a rempli dessus
// (le modèle : js/atelier/atelier-form-model.js), et chaque geste rendu au plan (`change`) ; la fenêtre, elle, ne décide de rien. Une page de la ligne qui
// disparaît pendant la séance n'a plus de
// champ : rien n'est inventé.

import { filled, shown, entryOf, fieldsOf } from './atelier-form-model.js';

export class FormSession {
  #o;
  at = 0;
  fields = null; // les champs de la page montrée, lus par le moteur ({ w, h, fields }), ou null tant qu'ils ne sont pas lus
  #uid = null;

  // opts : { pages() -> les pages de la ligne [{ uid, edits? }] (le plan lui-même), change(uid, edits) }
  constructor(opts) { this.#o = opts; }

  get count() { return this.#o.pages().length; }
  get page() { return this.#o.pages()[this.at] || null; }
  get edits() { return this.page && this.page.edits ? this.page.edits : []; }
  get filledCount() { return fieldsOf(this.edits).length; }

  // Va à la page de rang `at` ; faux quand elle n'existe pas ou que c'est déjà celle-ci.
  go(at) {
    if (!Number.isInteger(at) || at < 0 || at >= this.count || at === this.at) return false;
    this.at = at;
    this.fields = null;
    this.#uid = null;
    return true;
  }

  // Les champs lus pour la page `uid` : gardés tant qu'on y reste (une réponse qui arrive pour une autre page est jetée).
  setFields(uid, fields) {
    if (!this.page || this.page.uid !== uid) return false;
    this.#uid = uid;
    this.fields = fields;
    return true;
  }

  get ready() { return this.fields !== null && this.page !== null && this.page.uid === this.#uid; }

  // Ce que la personne voit dans `field` : ce qu'elle y a mis sur cette page ; à défaut ce qu'elle a mis dans le même champ sur une autre page de la ligne (un
  // champ qui revient sur plusieurs pages est un seul champ), à défaut ce que le PDF donne.
  value(field) {
    if (entryOf(this.edits, field.name)) return shown(this.edits, field);
    const other = this.#o.pages().map(page => entryOf(page.edits, field.name)).find(Boolean);
    return other ? other.value : shown([], field);
  }

  // La personne remplit `field` : vrai quand le plan a changé.
  fill(field, value) {
    const page = this.page;
    if (!page) return false;
    const next = filled(this.edits, field, value);
    if (next === this.edits) return false;
    this.#o.change(page.uid, next);
    return true;
  }

  // Le champ `field` est-il rempli (d'une autre valeur que celle du PDF) ?
  touched(field) { return Boolean(entryOf(this.edits, field.name)); }
}

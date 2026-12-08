// Les gestes des listes de diffusion (module Annuaire, demande du porteur du 08/12) : ce que la fenêtre « Listes de diffusion » reçoit de l'annuaire lu (les
// personnes, la hiérarchie, les filtres, qui peut changer les listes), l'écriture d'une liste (une seule colonne, `Config`, relue juste avant : js/annuaire/
// annuaire-store.js `updateLists`) et la fenêtre « Écrire » (js/annuaire/annuaire-mail-window.js) qui s'ouvre depuis elle. Rien n'est écrit sans le geste
// « Enregistrer la liste » d'un administrateur ; lire une liste ne demande aucun droit d'écriture. Dans la vue « Tous mes annuaires » et dans une copie
// (sous-annuaire), les listes sont grisées avec leur raison : elles appartiennent à l'annuaire d'origine.

import { keyStore } from '../shell/stored-choice.js';
import { copyText } from './annuaire-copy.js';
import { saveText } from '../apps/dependencies-export.js';
import { fieldGenres, optionsOf } from './annuaire-model.js';
import { shown as shownValue } from './annuaire-panes.js';
import { csvColumns } from './annuaire-mail.js';
import { upsertList, removeList, linesFromView } from './annuaire-lists.js';
import { listContext } from './annuaire-lists-resolve.js';
import { ListsWindow } from './annuaire-lists-window.js';
import { ListEditor } from './annuaire-lists-edit.js';
import { MailWindow } from './annuaire-mail-window.js';

const FORMAT_KEY = 'gfs.annuaire.listFormat'; // le format choisi, retenu sur le navigateur (js/shell/stored-choice.js) : un réglage de GFS, pas du document

export class ListsControl {
  #o;
  #prefs;

  // opts : { t, locale() , container, inertTargets(), ask(opts) -> Promise<boolean>, writeBlock() -> texte ou null, store (js/annuaire/annuaire-store.js) }
  constructor(opts) {
    this.#o = opts;
    this.#prefs = keyStore((opts.container.ownerDocument && opts.container.ownerDocument.defaultView) || globalThis, FORMAT_KEY);
  }

  // Qui peut changer les listes : un administrateur, sur un annuaire d'origine, quand rien ne bloque l'écriture (lecture seule…) ; sinon la raison, dite.
  #can(read) {
    const { t } = this.#o;
    if (read.merged) return { edit: false, why: t('an.ls.mergedWhy') };
    if (read.sub) return { edit: false, why: t('an.ls.subWhy') };
    if (!read.admin) return { edit: false, why: t('an.ls.adminWhy') };
    const blocked = this.#o.writeBlock();
    return blocked ? { edit: false, why: blocked } : { edit: true, why: '' };
  }

  // Les colonnes qu'un tableau ou un CSV peut garder (les mêmes que l'export de la fenêtre « Écrire »).
  #columns(read) {
    const { t } = this.#o;
    const locale = this.#o.locale();
    const genres = fieldGenres(read.config, read.annuaire.table, read.schema);
    return csvColumns(read.config, { labels: { name: t('an.col.name'), email: t('an.mail'), phone: t('an.phone'), title: t('an.fiche.post') }, genres,
      show: (value, genre) => shownValue(value, genre, { t, locale }) });
  }

  // La fenêtre « Écrire » sur ces personnes (celles d'une liste, ou les personnes affichées) ; `title` : le titre d'une liste (sinon celui de l'annuaire).
  mail(read, people, title = null) {
    const { t, container } = this.#o;
    const doc = container.ownerDocument;
    return new MailWindow({ container, inertTargets: this.#o.inertTargets, t, locale: this.#o.locale(), name: read.annuaire.name, people, title,
      options: read.config.mail, columns: this.#columns(read), copy: text => copyText(text, doc), save: (name, text, type) => saveText(doc, name, text, type),
      day: () => new Date().toISOString().slice(0, 10) }).run();
  }

  // Ouvre « Listes de diffusion » sur l'annuaire lu `read`, pour les personnes `shown` ; `view` : { node, filters } (ce que la fenêtre montre, que
  // « Enregistrer comme liste » garde). Rend { changed, open, lists }.
  async open({ read, shown, view }) {
    const { t, container } = this.#o;
    const locale = this.#o.locale();
    const doc = container.ownerDocument;
    const can = this.#can(read);
    const ctx = listContext({ people: read.people, tree: read.tree, levels: read.config.levels });
    const tags = can.edit ? optionsOf(read.people, read, read.annuaire.table, t).map(option => ({ key: option.col, label: option.label, genre: option.genre,
      values: option.values })) : [];
    const labelOf = key => (tags.find(tag => tag.key === key) || {}).label || key;
    const seed = linesFromView({ node: view.node, filters: view.filters, labelOf });
    const show = (value, genre) => shownValue(value, genre, { t, locale });
    const columns = this.#columns(read);
    const lists = read.merged ? [] : read.config.lists;
    const edit = ({ list, isNew, lists: current }) => new ListEditor({ container, inertTargets: this.#o.inertTargets, t, list, isNew, lists: current, ctx, tags,
      show,
      ask: opts => this.#o.ask(opts), save: saved => this.#o.store.updateLists(read.annuaire, upsertList(saved)),
      remove: id => this.#o.store.updateLists(read.annuaire, removeList(id)) }).run();
    return new ListsWindow({ container, inertTargets: this.#o.inertTargets, t, locale, name: read.annuaire.name, shown, ctx, lists, columns, can, seed,
      prefs: this.#prefs, copy: text => copyText(text, doc), save: (name, text, type) => saveText(doc, name, text, type),
        day: () => new Date().toISOString().slice(0, 10),
      mail: (people, title) => this.mail(read, people, title), edit }).run();
  }
}

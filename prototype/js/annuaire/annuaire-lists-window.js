// La fenêtre « Listes de diffusion » (module Annuaire, demande du porteur du 08/12, maquette, écrans 1 à 4 et 7) : à gauche, les personnes affichées puis les
// listes de l'annuaire ; à droite, la liste choisie dans le format qu'il faut (une adresse par ligne, avec séparateur, tableau à coller, CSV), à copier, à
// télécharger ou à écrire (la fenêtre « Écrire », jauge et lots gardés), et ses membres avec ce qui est vacant. Les listes se calculent à chaque ouverture
// d'après l'annuaire (js/annuaire/annuaire-lists-resolve.js) ; les créer ou les changer est réservé aux administrateurs (grisé, avec sa raison, pour les
// autres : jamais retiré). Les adresses ne quittent pas le navigateur. Les morceaux du volet de droite sont à js/annuaire/annuaire-lists-pane.js, la fenêtre de
// modification à js/annuaire/annuaire-lists-edit.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { normalize, words, matchesWords } from '../ui/search.js';
import { readFormat, formatText, pickColumns } from './annuaire-formats.js';
import { fileName } from './annuaire-mail.js';
import { blankList } from './annuaire-lists.js';
import { resolveList } from './annuaire-lists-resolve.js';
import { formatBar, optionsBar, previewBox, membersTable, actionBar, PREVIEW_ROWS } from './annuaire-lists-pane.js';

const hasMail = person => Boolean(String(person.email || '').trim());

export class ListsWindow {
  #o;
  #lists;
  #got = new Map(); // ce que chaque liste donne aujourd'hui (resolveList), par identifiant
  #prefs;
  #sel = ''; // '' : les personnes affichées ; sinon l'identifiant d'une liste
  #mode = 'addr'; // « Adresses » ou « Membres »
  #query = '';
  #changed = false;
  #refs = {};
  #done = null;
  #open = null;

  // opts : { container, inertTargets(), t, locale, name (l'annuaire), shown (les personnes affichées), ctx (listContext), lists, columns (celles de l'export :
  //   csvColumns), can: { edit, why } (« why » : pourquoi les listes ne se changent pas ici), seed (les lignes que « Enregistrer comme liste » garde),
  //   prefs: { read(), write(texte) } (le format, retenu sur le navigateur), copy(texte) -> Promise<vrai si copié>,
  //   save(nom, texte, type), day(), mail(personnes, titre) -> Promise (la fenêtre « Écrire »), edit({ list, isNew, lists }) -> Promise<{ lists, id, removed }
  //   ou
  //   null> }
  constructor(opts) {
    this.#o = opts;
    this.#lists = opts.lists;
    this.#prefs = readFormat(safeParse(opts.prefs.read()));
    this.#resolve();
  }

  // La fenêtre : rend { changed (une liste a été écrite : l'annuaire se relit), open (le numéro d'une fiche à ouvrir), lists (les listes d'alors) }, une fois
  // fermée.
  run() {
    const { t, name } = this.#o;
    const search = h('input', { type: 'search', class: 'an-ls-search', placeholder: t('an.ls.search'), 'aria-label': t('an.ls.search'), autocomplete: 'off',
      dataset: { act: 'ls-search', fk: 'ls-search' } });
    const items = h('div', { class: 'an-ls-items' });
    const refs = this.#refs = { search, items, left: h('nav', { class: 'an-chk-kinds an-ls-left', 'aria-label': t('an.ls.sources') }, search, items),
      right: h('div', { class: 'an-ls-right' }),
      note: h('p', { class: 'mod-note an-set-note', 'aria-live': 'polite' }),
      close: h('button', { type: 'button', class: 'btn', dataset: { fk: 'ls-close' } }, t('an.close')) };
    const section = h('section', { class: 'mod an-set an-ls', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-ls-title' },
      h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-ls-title' }, t('an.ls.title')), h('span', { class: 'an-ed-who' }, name)),
      h('div', { class: 'mod-body an-set-body an-chk-body an-ls-body' }, refs.left, refs.right), h('footer', { class: 'mod-foot' }, refs.note, refs.close));
    this.#paint();
    refs.note.textContent = t('an.ls.foot');
    const { done, result } = openModal({ container: this.#o.container, section, inertTargets: this.#o.inertTargets, first: refs.close, cancel: null });
    this.#done = done;
    refs.close.addEventListener('click', () => done(true));
    section.addEventListener('click', event => this.#click(event));
    section.addEventListener('input', event => this.#input(event));
    section.addEventListener('change', event => this.#change(event));
    refs.left.addEventListener('keydown', event => this.#keys(event));
    return result.then(() => ({ changed: this.#changed, open: this.#open, lists: this.#lists }));
  }

  // ---------- ce que la fenêtre sait ----------

  #resolve() {
    this.#got = new Map(this.#lists.map(list => [list.id, resolveList(list, this.#o.ctx)]));
  }

  get #list() { return this.#lists.find(list => list.id === this.#sel) || null; }

  // Les personnes de la source choisie : les personnes affichées, ou les membres de la liste.
  get #people() { return this.#list ? this.#got.get(this.#sel).members : this.#o.shown; }

  #say(text) { this.#refs.note.textContent = text; }

  // ---------- ce qui se voit ----------

  #paint() {
    const doc = this.#refs.right.ownerDocument;
    const kept = doc.activeElement && doc.activeElement.dataset ? doc.activeElement.dataset.fk : null;
    this.#paintLeft();
    this.#paintRight();
    const again = kept && [...this.#refs.items.querySelectorAll('[data-fk]'), ...this.#refs.right.querySelectorAll('[data-fk]')].find(node =>
      node.dataset.fk === kept);
    if (again) again.focus({ preventScroll: true });
  }

  #item(id, label, count, extra = null) {
    return h('button', { type: 'button', class: 'an-chk-k', 'aria-pressed': String(this.#sel === id),
      dataset: { act: 'ls-pick', id, fk: `ls-l:${id || 'shown'}` } },
      h('span', { class: 'an-chk-kt', title: label }, label), extra, h('span', { class: 'an-pill' }, String(count)));
  }

  #paintLeft() {
    const { t, can } = this.#o;
    const needles = words(this.#query);
    const found = this.#lists.filter(list => !needles.length || matchesWords(needles, normalize(list.name)));
    const mark = id => (this.#got.get(id).vacant ? h('span', { class: 'an-ls-flag', title: t('an.ls.vacantTip', { n: this.#got.get(id).vacant }) },
      icon('warning')) : null);
    const add = h('button', { type: 'button', class: 'btn sm an-ls-new', 'aria-disabled': can.edit ? null : 'true', title: can.edit ? null : can.why,
      dataset: { act: 'ls-new', fk: 'ls-new' } },
      icon('plus'),
      t('an.ls.new'));
    this.#refs.search.hidden = this.#lists.length <= 5;
    // `replaceChildren` écrit « null » pour un enfant nul (contrairement à `h`) : on ne lui passe que des nœuds.
    this.#refs.items.replaceChildren(...[this.#item('', t('an.ls.shown'), this.#o.shown.length), h('div', { class: 'an-ls-lb' }, t('an.ls.lists')),
      ...found.map(list => this.#item(list.id, list.name, this.#got.get(list.id).members.length, mark(list.id))),
      this.#lists.length ? null : h('p', { class: 'an-set-hint' }, t('an.ls.noLists')),
      this.#lists.length && !found.length ? h('p', { class: 'an-set-hint' }, t('an.noneFound')) : null, add].filter(Boolean));
  }

  #paintRight() {
    const { t } = this.#o;
    const list = this.#list;
    const members = this.#mode === 'members' && list;
    const people = this.#people;
    const head = list ? this.#listHead(list) : this.#shownHead();
    const info = this.#info(people);
    const out = this.#output(people);
    const bar = actionBar({ info, ext: out.full.ext, none: !people.length, noMail: !people.some(hasMail), why: act => this.#why(act), t });
    this.#refs.right.replaceChildren(head, ...(members ? [membersTable({ got: this.#got.get(list.id), list, ctx: this.#o.ctx, t, can: this.#o.can })] :
      [formatBar({ prefs: this.#prefs, t }), optionsBar({ prefs: this.#prefs, offered: this.#o.columns, t }),
        previewBox({ text: out.preview.text, cut: out.cut, format: this.#prefs.format, t })]), bar);
  }

  #shownHead() {
    const { t, can } = this.#o;
    return h('div', { class: 'an-ls-head' }, h('b', null, t('an.ls.shown')), h('span', { class: 'an-ls-flagtext' }, t('an.ls.unsaved')),
      h('span', { class: 'an-grow' }),
      h('button', { type: 'button', class: 'btn sm', 'aria-disabled': can.edit ? null : 'true', title: can.edit ? null : can.why,
        dataset: { act: 'ls-save-view', fk: 'ls-save-view' } },
        icon('plus'),
        t('an.ls.saveView')));
  }

  #listHead(list) {
    const { t, can } = this.#o;
    const got = this.#got.get(list.id);
    const tab = (mode, label) => h('button', { type: 'button', class: 'an-ls-seg-b', 'aria-pressed': String(this.#mode === mode),
      dataset: { act: 'ls-mode', mode, fk: `ls-m:${mode}` } }, label);
    return h('div', { class: 'an-ls-head' }, h('b', { class: 'an-ls-hname' }, list.name), h('span', { class: 'an-grow' }),
      h('span', { class: 'an-ls-seg', role: 'group', 'aria-label': t('an.ls.view') }, tab('addr', t('an.ls.addresses')),
        tab('members', t('an.ls.membersTab', { n: got.members.length + got.vacant }))),
      h('button', { type: 'button', class: 'btn sm', 'aria-disabled': can.edit ? null : 'true', title: can.edit ? null : can.why,
        dataset: { act: 'ls-edit', fk: 'ls-edit' } }, icon('edit'),
        t('an.ls.edit')));
  }

  // Ce que le format donne : le compte des adresses (et de ceux qui n'en ont pas), ou des lignes du tableau.
  #info(people) {
    const { t } = this.#o;
    if (this.#prefs.format === 'table' || this.#prefs.format === 'csv') return t('an.ls.nRows', { n: people.length });
    const missing = people.filter(person => !hasMail(person)).length;
    const n = new Set(people.filter(hasMail).map(person => person.email.trim().toLowerCase())).size;
    return [t('an.ls.nAddr', { n }), missing ? t('an.ls.nNoAddr', { n: missing }) : ''].filter(Boolean).join(' · ');
  }

  #output(people) {
    const cut = people.length > PREVIEW_ROWS;
    const full = formatText(people, this.#prefs, this.#o.columns);
    return { full, cut, preview: cut ? formatText(people.slice(0, PREVIEW_ROWS), this.#prefs, this.#o.columns) : full };
  }

  // ---------- les gestes ----------

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || button.tagName === 'INPUT') return;
    const { act } = button.dataset;
    if (button.getAttribute('aria-disabled') === 'true') { this.#say(this.#why(act)); return; }
    const simple = { 'ls-copy': () => void this.#copy(), 'ls-download': () => this.#download(), 'ls-write': () => void this.#write(),
      'ls-open': () => this.#openFiche(button),
      'ls-edit': () => void this.#edit(this.#list, false), 'ls-new': () => void this.#edit(blankList(this.#lists), true),
        'ls-save-view': () => void this.#saveView(),
      'ls-pick': () => this.#pick(button.dataset.id), 'ls-mode': () => this.#view(button.dataset.mode),
        'ls-format': () => this.#set({ format: button.dataset.format }),
      'ls-sep': () => this.#set({ sep: button.dataset.sep }) };
    if (simple[act]) simple[act]();
  }

  #view(mode) {
    this.#mode = mode;
    this.#paint();
  }

  // Le texte d'un geste grisé : sa raison (jamais un bouton muet).
  #why(act) {
    const { t, can } = this.#o;
    if (act === 'ls-write') return t(this.#list ? 'an.ls.noAddress' : 'an.mail.noAddress');
    return act === 'ls-copy' || act === 'ls-download' ? t('an.ls.nothing') : can.why;
  }

  #input(event) {
    const target = event.target;
    if (target.dataset.act === 'ls-search') { this.#query = target.value; this.#paintLeft(); }
    else if (target.dataset.act === 'ls-custom') this.#set({ custom: target.value }, false);
  }

  #change(event) {
    const target = event.target;
    const { act, key } = target.dataset;
    if (act === 'ls-names') this.#set({ names: target.checked });
    else if (act === 'ls-col') this.#columns(key, target.checked);
  }

  // Cocher ou décocher une colonne ; la dernière coche ne se retire pas (un tableau sans colonne ne dirait rien).
  #columns(key, on) {
    const kept = new Set(pickColumns(this.#o.columns, this.#prefs).map(column => column.key));
    if (on) kept.add(key); else kept.delete(key);
    if (!kept.size) { this.#paint(); return; }
    this.#set({ columns: this.#o.columns.map(column => column.key).filter(each => kept.has(each)) });
  }

  // Change un choix de format, le retient sur le navigateur et redessine (`paint` faux : la saisie du séparateur garde son clavier).
  #set(change, paint = true) {
    this.#prefs = readFormat({ ...this.#prefs, ...change });
    this.#o.prefs.write(JSON.stringify(this.#prefs));
    if (paint) this.#paint(); else this.#paintPreview();
  }

  #paintPreview() {
    const old = this.#refs.right.querySelector('.an-ls-pvw');
    if (old) old.replaceWith(previewBox({ text: this.#output(this.#people).preview.text, cut: this.#people.length > PREVIEW_ROWS, format: this.#prefs.format,
      t: this.#o.t }));
  }

  #keys(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = [...this.#refs.left.querySelectorAll('.an-chk-k')];
    const at = items.indexOf(this.#refs.left.ownerDocument.activeElement);
    if (at < 0) return;
    event.preventDefault();
    const next = items[at + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) next.focus();
  }

  #pick(id) {
    this.#sel = id;
    this.#mode = 'addr';
    this.#say(this.#o.t('an.ls.foot'));
    this.#paint();
  }

  // ---------- copier, télécharger, écrire ----------

  async #copy() {
    const { t } = this.#o;
    const out = formatText(this.#people, this.#prefs, this.#o.columns);
    const copied = await this.#o.copy(out.text.replace(/^﻿/, ''));
    const rows = this.#prefs.format === 'table' || this.#prefs.format === 'csv';
    this.#say(copied ? t(rows ? 'an.ls.copiedRows' : 'an.mail.copied', { n: out.count }) : t('an.copyFailed'));
  }

  #download() {
    const { t } = this.#o;
    const out = formatText(this.#people, this.#prefs, this.#o.columns);
    const name = fileName(this.#list ? `${this.#o.name} ${this.#list.name}` : this.#o.name, this.#o.day(), out.ext);
    this.#o.save(name, out.text, out.type);
    this.#say(t('an.mail.exported', { name, n: this.#people.length }));
  }

  async #write() {
    const { t } = this.#o;
    const title = this.#list ? t('an.ls.mailTitle', { name: this.#list.name, n: this.#people.length }) : null;
    await this.#o.mail(this.#people, title);
  }

  #openFiche(button) {
    this.#open = Number(button.dataset.row);
    this.#done(true);
  }

  // ---------- créer, modifier ----------

  async #saveView() {
    const list = { ...blankList(this.#lists), include: [...this.#o.seed] };
    await this.#edit(list, true);
  }

  async #edit(list, isNew) {
    const { t } = this.#o;
    if (!list) return;
    const result = await this.#o.edit({ list, isNew, lists: this.#lists });
    if (!result) return;
    this.#lists = result.lists;
    this.#changed = true;
    this.#resolve();
    const written = this.#lists.find(each => each.id === result.id);
    this.#sel = result.removed || !written ? '' : written.id;
    this.#mode = 'addr';
    this.#say(t(result.removed ? 'an.ls.removed' : 'an.ls.saved', { name: written ? written.name : list.name }));
    this.#paint();
  }
}

function safeParse(text) {
  try { return text ? JSON.parse(text) : null; } catch (error) { return null; }
}

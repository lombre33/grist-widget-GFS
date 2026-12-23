// La fenêtre « Modifier la liste » (module Annuaire, demande du porteur du 08/12, maquette, écran 5) : le nom de la liste, qui en fait partie (des lignes :
// structure, tag, poste, personne), qui en sort (« sauf »), et ce que cela donne aujourd'hui. Elle ne tient que la liste en cours de saisie : rien n'est écrit
// avant « Enregistrer la liste » (`save`, qui rend les listes écrites) ; renoncer avec des changements demande d'abord. Ce qui ne désigne plus personne (un
// poste vacant, une personne introuvable) reste dans la liste, grisé avec sa raison (jamais retiré en silence). Les choix de lignes sont à
// js/annuaire/annuaire-lists-pick.js, le calcul à js/annuaire/annuaire-lists-resolve.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { pickFrom } from '../ui/pick-window.js';
import { addLine, dropLine, dropWhere, toggleBelow, nameProblem, LINES_MAX, NAME_MAX } from './annuaire-lists.js';
import { holdersOf, resolveList, lineLabel, nodePath } from './annuaire-lists-resolve.js';
import { GLYPHS, pickNode, pickTag, pickPost, pickPerson } from './annuaire-lists-pick.js';

const KINDS = Object.freeze({ node: pickNode, tag: pickTag, post: pickPost, person: pickPerson });

export class ListEditor {
  #o;
  #draft;
  #first;
  #refs = {};
  #done = null;
  #busy = false;
  #shownProblem = false; // le nom refusé ne se souligne qu'après un premier « Enregistrer » (pas pendant la frappe)

  // opts : { container, inertTargets(), t, list (la liste de départ : { id, name, include, except }), isNew, lists (les listes de l'annuaire : un nom ne
  //   se prend qu'une fois), ctx (js/annuaire/annuaire-lists-resolve.js `listContext`), tags (les filtres : voir pickTag), show(valeur, genre),
  //   save(liste) -> Promise<listes écrites>, remove(id) -> Promise<listes écrites>, ask(opts) -> Promise<boolean> }
  constructor(opts) {
    this.#o = opts;
    this.#draft = { ...opts.list, include: [...opts.list.include], except: [...opts.list.except] };
    this.#first = JSON.stringify(this.#draft);
  }

  get #dirty() { return JSON.stringify(this.#draft) !== this.#first; }

  // La fenêtre : rend { lists, id, removed } quand la liste est écrite ou supprimée, null quand la personne renonce.
  run() {
    const { t, isNew } = this.#o;
    const refs = this.#refs = { name: h('input', { type: 'text', class: 'an-set-input an-ls-name', value: this.#draft.name, maxlength: NAME_MAX,
      autocomplete: 'off',
        dataset: { fk: 'ls-name' }, 'aria-label': t('an.ls.name') }),
      body: h('div', { class: 'mod-body an-set-body an-ls-ebody' }), note: h('p', { class: 'mod-note an-set-note', 'aria-live': 'polite' }),
      cancel: h('button', { type: 'button', class: 'btn', dataset: { fk: 'ls-cancel' } }, t('table.cancel')),
      save: h('button', { type: 'button', class: 'btn primary', dataset: { act: 'ls-save', fk: 'ls-save' } }, t('an.ls.saveList')),
      remove: isNew ? null : h('button', { type: 'button', class: 'btn danger', dataset: { act: 'ls-remove', fk: 'ls-remove' } }, icon('trash'),
        t('an.ls.remove')) };
    const section = h('section', { class: 'mod an-set an-ls-edit', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-ls-edit-title' },
      h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-ls-edit-title' }, t(isNew ? 'an.ls.newTitle' : 'an.ls.editTitle'))),
      refs.body, h('footer', { class: 'mod-foot' }, refs.note, refs.remove, refs.cancel, refs.save));
    this.#paint();
    const { done, result } = openModal({ container: this.#o.container, section, inertTargets: this.#o.inertTargets, first: refs.name, cancel: null,
      keepOpen: () => { if (!this.#dirty) return false; void this.#leave(); return true; } });
    this.#done = done;
    refs.name.addEventListener('input', () => { this.#draft = { ...this.#draft, name: refs.name.value }; this.#paintNote(); });
    refs.cancel.addEventListener('click', () => void this.#leave());
    section.addEventListener('click', event => this.#click(event));
    return result;
  }

  // ---------- ce qui se voit ----------

  #paint() {
    const doc = this.#refs.body.ownerDocument;
    const kept = doc.activeElement && this.#refs.body.contains(doc.activeElement) ? doc.activeElement.dataset.fk : null;
    const { t } = this.#o;
    const label = text => h('div', { class: 'an-ls-sec' }, text);
    this.#refs.body.replaceChildren(h('label', { class: 'an-ls-field' }, h('b', null, t('an.ls.name')), this.#refs.name), label(t('an.ls.members')),
      ...this.#rows('include'), this.#addBar(), label(t('an.ls.except')), ...this.#rows('except'), this.#exceptBar());
    const again = kept && [...this.#refs.body.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === kept);
    if (again) again.focus({ preventScroll: true });
    this.#paintNote();
  }

  // Le pied : ce que la liste donne aujourd'hui, ou la raison qui empêche d'enregistrer.
  #paintNote() {
    const { t } = this.#o;
    const problem = this.#problem();
    const got = resolveList(this.#draft, this.#o.ctx);
    this.#refs.note.textContent = this.#shownProblem && problem ? t(problem) : t(got.vacant ? 'an.ls.sumVacant' : 'an.ls.sum',
      { n: got.addresses.length, v: got.vacant });
    this.#refs.name.setAttribute('aria-invalid', String(this.#shownProblem && Boolean(nameProblem(this.#draft.name, this.#o.lists, this.#draft.id))));
  }

  // Ce qui empêche d'enregistrer : la clé du texte, ou ''.
  #problem() {
    const name = nameProblem(this.#draft.name, this.#o.lists, this.#draft.id);
    if (name) return `an.ls.name.${name}`;
    return this.#draft.include.length ? '' : 'an.ls.noLines';
  }

  #rows(section) {
    const lines = this.#draft[section];
    if (!lines.length) return [h('p', { class: 'an-set-hint an-ls-none' }, this.#o.t(section === 'include' ? 'an.ls.noLines' : 'an.ls.noExcept'))];
    return lines.map((line, at) => this.#row(line, at, section));
  }

  // Une ligne : l'icône de son genre, le genre, ce qu'elle désigne et ce que cela donne aujourd'hui (gris quand elle ne désigne personne).
  #row(line, at, section) {
    const { t, ctx } = this.#o;
    const found = holdersOf(line, ctx);
    const off = !found.people.length;
    const detail = this.#detail(line, found);
    const chips = this.#chips(line, at, section);
    const below = line.kind === 'node' ? h('button', { type: 'button', class: 'btn sm', 'aria-pressed': String(line.below),
      dataset: { act: 'ls-below', section, at: String(at),
      fk: `ls-below:${section}:${at}` } }, t(line.below ? 'an.ls.belowOn' : 'an.ls.belowOff')) : null;
    return h('div', { class: `an-ls-kd${off ? ' is-off' : ''}` }, h('span', { class: 'an-ls-i', 'aria-hidden': 'true' }, icon(GLYPHS[line.kind])),
      h('span', { class: 'an-ls-k' }, t(`an.ls.kind.${line.kind}`)),
      h('span', { class: 'an-ls-v' }, h('span', { class: 'an-ls-vt' }, line.kind === 'node' ? nodePath(line.node, ctx.tree.name) : lineLabel(line, ctx)),
        ...chips, h('small', null, detail)), below,
      h('button', { type: 'button', class: 'btn sm', dataset: { act: 'ls-drop', section, at: String(at), fk: `ls-drop:${section}:${at}` } }, t('an.ls.drop')));
  }

  // Ce qu'on peut retirer d'une ligne sans la retirer : une valeur d'un tag qui en a plusieurs, un tag qui restreint une structure.
  #chips(line, at, section) {
    const { t } = this.#o;
    const chip = (text, data, fk) => h('button', { type: 'button', class: 'an-ls-chip', title: t('an.ls.dropValue', { v: text }),
      'aria-label': t('an.ls.dropValue', { v: text }),
      dataset: { section, at: String(at), ...data, fk } }, text, icon('x'));
    if (line.kind === 'tag' && line.values.length > 1) return line.values.map(value =>
      chip(value, { act: 'ls-drop', value }, `ls-v:${section}:${at}:${value}`));
    return (line.where || []).flatMap(tag => tag.values.map(value => chip(`${tag.label || tag.key} : ${value}`, { act: 'ls-drop-where', key: tag.key, value },
      `ls-w:${section}:${at}:${tag.key}:${value}`)));
  }

  #detail(line, found) {
    const { t } = this.#o;
    const issue = { vacant: 'an.ls.vacantText', gone: 'an.ls.goneText', empty: 'an.ls.emptyText' }[found.issue];
    if (issue) return t(issue);
    const names = found.people.slice(0, 3).map(person => person.name).join(', ');
    const more = found.people.length > 3 ? `, …` : '';
    return line.kind === 'person' ? t('an.ls.personText') : `${t('an.count', { n: found.people.length })} · ${names}${more}`;
  }

  #addBar() {
    const { t } = this.#o;
    const full = this.#draft.include.length >= LINES_MAX;
    const button = kind => h('button', { type: 'button', class: 'btn sm', 'aria-disabled': full ? 'true' : null,
      title: full ? t('an.ls.full', { n: LINES_MAX }) : null,
      dataset: { act: 'ls-add', kind, section: 'include',
      fk: `ls-add:${kind}` } }, icon(GLYPHS[kind]), t(`an.ls.add.${kind}`));
    return h('div', { class: 'an-ls-add' }, h('span', { class: 'an-ls-addl' }, t('an.ls.addLabel')), ...Object.keys(KINDS).map(button));
  }

  #exceptBar() {
    const { t } = this.#o;
    return h('div', { class: 'an-ls-add' }, h('button', { type: 'button', class: 'btn sm', dataset: { act: 'ls-except', fk: 'ls-except' } }, icon('minus'),
      t('an.ls.exceptButton')));
  }

  // ---------- les gestes ----------

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || this.#busy) return;
    const { act, section, kind } = button.dataset;
    const at = Number(button.dataset.at);
    if (button.getAttribute('aria-disabled') === 'true') { this.#refs.note.textContent = this.#o.t('an.ls.full', { n: LINES_MAX }); return; }
    if (act === 'ls-add') void this.#add(kind, section);
    else if (act === 'ls-except') void this.#exceptKind();
    else if (act === 'ls-drop') this.#change(section, dropLine(this.#draft[section], at, button.dataset.value ?? null));
    else if (act === 'ls-drop-where') this.#change(section, dropWhere(this.#draft[section], at, button.dataset.key, button.dataset.value));
    else if (act === 'ls-below') this.#change(section, toggleBelow(this.#draft[section], at));
    else if (act === 'ls-save') void this.#save();
    else if (act === 'ls-remove') void this.#remove();
  }

  #change(section, lines) {
    this.#draft = { ...this.#draft, [section]: lines };
    this.#paint();
  }

  #base() {
    const { container, inertTargets, t, ctx, tags, show } = this.#o;
    return { container, inertTargets, t, ctx, tags, show, listName: this.#draft.name.trim() };
  }

  async #add(kind, section) {
    const line = await KINDS[kind](this.#base());
    if (!line) return;
    this.#change(section, addLine(this.#draft[section], line));
    this.#focus(`ls-add:${kind}`);
  }

  // « Sauf… » : le genre de ligne d'abord (les mêmes choix qu'en haut), puis le choix lui-même.
  async #exceptKind() {
    const { t } = this.#o;
    const kinds = Object.keys(KINDS).map(kind => ({ value: kind, label: t(`an.ls.add.${kind}`), glyph: GLYPHS[kind] }));
    const kind = await pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, title: t('an.ls.exceptTitle'), items: kinds,
      none: t('an.noneFound') });
    if (kind) await this.#add(kind, 'except');
  }

  #focus(fk) {
    const node = [...this.#refs.body.querySelectorAll('[data-fk]')].find(each => each.dataset.fk === fk);
    if (node) node.focus({ preventScroll: true });
  }

  async #save() {
    const { t } = this.#o;
    const problem = this.#problem();
    this.#shownProblem = true;
    if (problem) { this.#paintNote(); this.#refs.name.focus(); return; }
    const list = { ...this.#draft, name: this.#draft.name.replace(/\s+/g, ' ').trim() };
    await this.#write(() => this.#o.save(list), lists => ({ lists, id: list.id }), t('an.ls.saveFailed'));
  }

  async #remove() {
    const { t } = this.#o;
    const yes = await this.#o.ask({ title: t('an.ls.removeTitle'), message: t('an.ls.removeText', { name: this.#draft.name }), confirmLabel: t('an.ls.remove'),
      cancelLabel: t('table.cancel') });
    if (yes) await this.#write(() => this.#o.remove(this.#draft.id), lists => ({ lists, id: this.#draft.id, removed: true }), t('an.ls.saveFailed'));
  }

  // Une écriture : les boutons se grisent le temps qu'elle dure ; si Grist la refuse, sa raison est dite telle quelle et la liste reste en saisie.
  async #write(task, result, failed) {
    this.#busy = true;
    this.#refs.save.setAttribute('aria-disabled', 'true');
    try { this.#done(result(await task())); } catch (error) {
      this.#busy = false;
      this.#refs.save.removeAttribute('aria-disabled');
      this.#refs.note.textContent = `${failed} ${String((error && error.message) || '')}`.trim();
    }
  }

  async #leave() {
    if (this.#busy) return;
    const { t } = this.#o;
    if (this.#dirty && !(await this.#o.ask({ title: t('an.ls.leaveTitle'), message: t('an.ls.leaveText'), confirmLabel: t('an.ls.leave'),
      cancelLabel: t('an.ls.stay'), safeFirst: true }))) return; // le clavier sur « Continuer » : un Entrée distrait ne perd rien
    this.#done(null);
  }
}

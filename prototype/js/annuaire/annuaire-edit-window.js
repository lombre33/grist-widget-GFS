// La fenêtre « Modifier » d'une fiche (module Annuaire, demande du porteur du 25/11) : le formulaire de la personne (ses colonnes directes, par groupes), puis
// la relecture (ce qui change, avant et après), puis l'écriture : trois temps, le dernier seulement sur le geste « Enregistrer ». Une fenêtre du widget sur la
// base commune (js/ui/modal.js, charte) ; chaque choix passe par la liste avec recherche (js/ui/pick-window.js). Elle ne parle pas à Grist : l'écriture est
// `save`, que le contrôle lui donne (js/annuaire/annuaire-control.js) ; une réponse de Grist qui refuse (ses règles d'accès) est dite telle quelle, la fenêtre
// reste ouverte. Rend vrai quand la fiche a été écrite, faux quand la personne renonce. Grisé, jamais masqué : les valeurs qu'une autre table porte restent
// dans la fenêtre, avec leur raison.
//
// La même fenêtre ajoute des personnes (`opts.add`, choix du porteur, 27/11 : « Plusieurs à la suite, un seul ajout ») : les fiches se préparent l'une après
// l'autre, à vide, chacune une pastille ; une seule relecture ; une seule écriture (`BulkAddRecord`). La logique est à js/annuaire/annuaire-add.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { pickFrom } from '../ui/pick-window.js';
import { GROUPS, PHOTO, changesOf, problemOf, updateOf, refOptions, choiceOptions } from './annuaire-edit.js';
import { controlOf, lockedRow, say, labelsOf } from './annuaire-edit-controls.js';
import { GROUP_TITLES, cardModel, headOf, topBlock, paintLive, markChanged, reviewCard } from './annuaire-edit-card.js';
import { formRow } from './annuaire-setup-shared.js';
import { draftName, duplicatesOf, firstProblem, bulkAddOf } from './annuaire-add.js';
import { draftsRow, addReviewNodes } from './annuaire-add-view.js';
import { initials } from './annuaire-items.js';
import { prepareImage, uploadImage, rememberImage, IMAGE_MAX } from './annuaire-images.js';
import { applyTyping } from './annuaire-phone.js';

const BLANK_PHOTO = Object.freeze({ id: 0, pick: 0, name: '' });
const NONE = '__none';
// Les phrases du bouton, du titre et du pied : celles de « Modifier », ou celles de « Ajouter ».
const EDIT_WORDS = Object.freeze({ title: 'an.edit.title', reviewTitle: 'an.edit.reviewTitle', review: 'an.edit.review', save: 'an.edit.save',
  back: 'an.edit.backCard', count: 'an.edit.count',
  nothing: 'an.edit.nothing', saving: 'an.edit.saving', refused: 'an.edit.refused' });
const ADD_WORDS = Object.freeze({ title: 'an.add.title', reviewTitle: 'an.add.reviewTitle', review: 'an.add.review', save: 'an.add.go', back: 'an.edit.back',
  count: 'an.add.count',
  nothing: 'an.add.nothing', saving: 'an.add.saving', refused: 'an.add.refused' });

export class EditWindow {
  #o;
  #drafts; // les fiches : [{ before, values }] ; « Modifier » n'en a qu'une, « Ajouter » autant que la personne en prépare
  #at = 0;
  #added = [];
  #refs = {};
  #mode = 'edit';
  #labels;
  #busy = false;
  #done = null;
  #guard = null;
  #picks = new Map(); // les images choisies dans la fenêtre, pas encore envoyées : numéro du choix -> { file, name, url } (js/annuaire/annuaire-images.js)
  #photoOf = null; // le champ dont la personne choisit l'image

  // opts : { container, inertTargets(), t, locale, person ({ row, name }), table, fields, locked, values (ce que la fiche a : { clé: valeur }),
  //   lockedText(entrée) ->
  //   texte, options ({ data, people, table }: de quoi proposer les personnes et les lignes liées), save(action) -> Promise (l'`UpdateRecord`),
  //   add (pour ajouter des personnes : { who (l'annuaire), config, people (celles qui y sont déjà) } ; `person.row` vaut alors 0 et `values` est la fiche
  //   vide) }
  constructor(opts) {
    this.#o = opts;
    this.#drafts = [this.#blank()];
    this.#labels = labelsOf(opts.fields, opts.options);
  }

  get #host() {
    return { t: this.#o.t, locale: this.#o.locale, labels: this.#labels, initials: initials(this.#nameOf(this.#values)),
      previews: new Map([...this.#picks].map(([number, pick]) => [number, pick.url])) };
  }
  get #adding() { return Boolean(this.#o.add); }

  // Le nom que la fiche porte pour ces valeurs : comme l'annuaire le compose (`opts.nameOf`), sinon celui de la personne (elle n'a pas changé de nom).
  #nameOf(values) {
    if (this.#o.nameOf) return this.#o.nameOf(values);
    return this.#adding ? draftName(values, this.#o.add.config) : this.#o.person.name;
  }

  // L'en-tête de la fiche (le nom et le poste) pour les valeurs du moment.
  #head(values = this.#values) {
    const { fields, locked, lockedText } = this.#o;
    return headOf({ fields, locked, lockedText, values, nameOf: each => this.#nameOf(each) });
  }

  // Le champ a-t-il changé depuis la fiche d'avant ? (« Ajouter » n'a rien d'avant : jamais de marque.)
  #isChanged(field) {
    return !this.#adding && changesOf([field], this.#drafts[this.#at].before, this.#values).length > 0;
  }
  get #words() { return this.#adding ? ADD_WORDS : EDIT_WORDS; }
  get #values() { return this.#drafts[this.#at].values; }

  // Les noms des personnes que la fenêtre a ajoutées (vide tant qu'elle n'a rien écrit, et pour « Modifier »).
  get added() { return this.#added; }

  #blank() { return { before: this.#o.values, values: structuredClone(this.#o.values) }; }

  // La fenêtre : rend une promesse (vrai quand la fiche est écrite).
  run() {
    const refs = this.#refs = { body: h('div', { class: 'mod-body an-set-body an-ed-body' }),
      note: h('p', { class: 'mod-note an-set-note', 'aria-live': 'polite' }),
      file: h('input', { type: 'file', accept: 'image/*', hidden: true, tabindex: '-1', 'aria-hidden': 'true', dataset: { fk: 'ed-file-input' } }),
      title: h('h2', { id: 'an-ed-title' }), cancel: h('button', { type: 'button', class: 'btn', dataset: { fk: 'ed-cancel' } }),
      next: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'ed-next' } }) };
    const section = h('section', { class: 'mod an-set an-edit', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-ed-title' },
      h('header', { class: 'mod-head an-ed-head' }, refs.title, h('span', { class: 'an-ed-who' }, this.#adding ? this.#o.add.who : this.#o.person.name)),
        refs.body,
      h('footer', { class: 'mod-foot' }, refs.file, refs.note, refs.cancel, refs.next));
    this.#paint();
    const first = refs.body.querySelector('input:not([disabled]), button[data-fk^="ef:"]') || refs.next;
    // Ce qui est saisi ne se perd pas sans le dire : Échap et « Annuler » posent la question quand une fiche a changé (js/ui/leave-guard.js).
    const guard = this.#guard = leaveGuard({ container: this.#o.container, inertTargets: this.#o.inertTargets, t: this.#o.t, dirty: () => this.#count() > 0,
      busy: () => this.#busy });
    const { done, result } = openModal({ container: this.#o.container, section, inertTargets: this.#o.inertTargets, first, cancel: false,
      keepOpen: () => guard.hold(() => done(false)) });
    this.#done = done;
    refs.cancel.addEventListener('click', () => this.#cancel());
    refs.next.addEventListener('click', () => void this.#next());
    refs.body.addEventListener('click', event => this.#click(event));
    refs.body.addEventListener('input', event => this.#input(event));
    refs.file.addEventListener('change', () => void this.#picked());
    return result.then(Boolean);
  }

  // ---------- ce qui se voit ----------

  #changes(draft = this.#drafts[this.#at]) { return changesOf(this.#o.fields, draft.before, draft.values); }

  // Ce que le pied compte : les champs changés de la fiche, ou les fiches préparées (celles qui ne sont pas vides).
  #count() { return this.#adding ? this.#drafts.filter(draft => this.#changes(draft).length).length : this.#changes().length; }

  #draftNames() { return this.#drafts.map(draft => draftName(draft.values, this.#o.add.config)); }

  #say(text, warn = false) {
    this.#refs.note.textContent = text;
    this.#refs.note.classList.toggle('is-warn', warn);
  }

  // Redessine la fenêtre dans son temps (le formulaire ou la relecture), en gardant le clavier et le défilement.
  #paint() {
    const { body, title, cancel, next } = this.#refs;
    const doc = body.ownerDocument;
    const kept = doc.activeElement && body.contains(doc.activeElement) ? doc.activeElement.dataset.fk : null;
    const top = body.scrollTop;
    const t = this.#o.t;
    const review = this.#mode === 'review';
    const words = this.#words;
    title.textContent = t(review ? words.reviewTitle : words.title);
    cancel.textContent = t(review ? words.back : 'an.set.cancel');
    next.textContent = review ? t(words.save, { n: this.#count() }) : t(words.review);
    body.replaceChildren(...(review ? this.#reviewNodes() : this.#formNodes()));
    body.scrollTop = top;
    const again = kept && [...body.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === kept);
    if (again) again.focus({ preventScroll: true });
    this.#paintFoot();
  }

  // Le pied : combien de champs ont changé, ou de fiches sont prêtes (le bouton se grise tant que rien n'a changé).
  #paintFoot() {
    const n = this.#count();
    const review = this.#mode === 'review';
    this.#refs.next.setAttribute('aria-disabled', !review && n === 0 ? 'true' : 'false');
    if (this.#busy) return;
    const note = review ? '' : this.#o.t(n ? this.#words.count : this.#words.nothing, { n });
    this.#refs.next.title = review || n ? '' : note;
    this.#say(note, false);
  }

  // La rangée des fiches préparées, redessinée seule (le nom de la pastille suit la frappe sans toucher au formulaire).
  #paintDrafts() {
    const row = this.#refs.body.querySelector('.an-ed-drafts');
    if (row) row.replaceWith(this.#draftsNode());
  }

  #draftsNode() { return draftsRow({ drafts: this.#drafts, at: this.#at, names: this.#draftNames(), t: this.#o.t }); }

  #formNodes() {
    const { fields, locked, t } = this.#o;
    const host = this.#host;
    const control = field => controlOf(field, this.#values[field.key], host);
    const row = field => {
      const node = formRow(field.label, control(field));
      markChanged(node, this.#isChanged(field), t);
      return node;
    };
    const rows = group => [...fields.filter(field => field.group === group && field.key !== PHOTO).map(row),
      ...locked.filter(entry => entry.group === group).map(entry => lockedRow(entry, this.#o.lockedText(entry), t))];
    return [...(this.#adding ? [this.#draftsNode()] : []), this.#topNode(host, control), ...GROUPS.map(group => {
      const list = rows(group);
      return list.length ? h('section', { class: 'an-sec an-ed-sec' }, h('h3', null, t(GROUP_TITLES[group])), ...list) : null;
    }).filter(Boolean)];
  }

  // Le haut du formulaire : la photo (quand l'annuaire en a une), le nom et le poste qui suivent la frappe.
  #topNode(host, control) {
    const { fields, t } = this.#o;
    const field = fields.find(each => each.key === PHOTO);
    const head = this.#head();
    const node = topBlock({ photo: field ? control(field) : null, name: head.name, title: head.title, host,
      empty: t(this.#adding ? 'an.add.draft' : 'an.edit.noName') });
    if (field) markChanged(node, this.#isChanged(field), t, { label: '.an-ed-photo-body', text: 'an.edit.photoChanged' });
    return node;
  }

  // La relecture : la fiche telle qu'elle sera, chaque champ changé montrant sa valeur d'avant (barrée) et celle d'après.
  #reviewNodes() {
    if (this.#adding) return this.#addReview();
    const { t, locale, table, fields, locked, lockedText } = this.#o;
    const labels = this.#labels;
    const changes = this.#changes();
    const draft = this.#drafts[this.#at];
    const model = cardModel({ fields, locked, lockedText, before: draft.before, after: draft.values, changes,
      speak: (field, value) => say(field, value, { t, locale, labels }) });
    return [h('p', { class: 'an-set-help an-ed-intro' }, t('an.edit.reviewText', { n: changes.length, table })),
      h('p', { class: 'an-set-hint an-ed-legend' }, t('an.edit.cardLegend')),
      reviewCard({ model, head: this.#head(), photo: draft.values[PHOTO] || BLANK_PHOTO, host: this.#host, t })];
  }

  // La relecture des ajouts : une carte par fiche préparée (les fiches vides sont ignorées), avec le nom déjà pris que la fiche porte peut-être.
  #addReview() {
    const { t, locale, table } = this.#o;
    const { config, people } = this.#o.add;
    const labels = this.#labels;
    const cards = this.#drafts.map((draft, at) => ({ draft, at, changes: this.#changes(draft) })).filter(card => card.changes.length).map(
      ({ draft, at, changes }) => {
      const same = duplicatesOf(this.#drafts, at, people, config).name;
      return { name: draftName(draft.values, config), rows: changes.filter(({ field }) => field.key !== 'name' && field.key !== 'first')
          .map(({ field, after }) => [field.label, say(field, after, { t, locale, labels })]),
        warns: same ? [t(same.kind === 'directory' ? 'an.add.dupNameDir' : 'an.add.dupNameDraft', { name: same.name })] : [] };
    });
    return addReviewNodes({ t, table, cards });
  }

  // ---------- les gestes ----------

  #cancel() {
    if (this.#busy) return;
    if (this.#mode === 'review') { this.#mode = 'edit'; this.#paint(); this.#focus('ed-next'); return; }
    this.#guard.request(() => this.#done(false));
  }

  // Le premier de ces repères (`data-fk`) qui existe prend le clavier.
  #focus(...keys) {
    const nodes = [...this.#refs.body.querySelectorAll('[data-fk]'), ...[this.#refs.next, this.#refs.cancel]];
    for (const key of keys) {
      const node = nodes.find(each => each.dataset.fk === key);
      if (node) { node.focus({ preventScroll: false }); return; }
    }
  }

  // Le bouton du pied : du formulaire à la relecture (après avoir vérifié chaque valeur), puis de la relecture à l'écriture.
  async #next() {
    if (this.#busy || this.#refs.next.getAttribute('aria-disabled') === 'true') {
      if (this.#mode === 'edit') this.#say(this.#o.t('an.edit.nothing'));
      return;
    }
    if (this.#mode === 'edit') {
      const bad = this.#blocker();
      if (bad) { this.#problem(bad); return; }
      this.#mode = 'review';
      this.#paint();
      this.#focus('ed-next');
      return;
    }
    await this.#write();
  }

  // Ce qui empêche de passer à la relecture : { key (le champ à montrer), phrase, vars, at (la fiche en cause, pour l'ajout) }, ou null.
  #blocker() {
    const { fields, add } = this.#o;
    if (add) return firstProblem(this.#drafts, fields, add.people, add.config);
    const field = fields.find(each => problemOf(each, this.#values[each.key]));
    return field ? { key: field.key, phrase: problemOf(field, this.#values[field.key]), vars: { what: field.label } } : null;
  }

  // Dit ce qui empêche, ouvre la fiche en cause et marque son champ.
  #problem({ key, phrase, vars, at = this.#at }) {
    if (at !== this.#at) { this.#at = at; this.#paint(); }
    this.#say(this.#o.t(phrase, vars), true);
    this.#focus(`ef:${key}`);
    const node = [...this.#refs.body.querySelectorAll('[data-fk]')].find(each => each.dataset.fk === `ef:${key}`);
    if (node) node.setAttribute('aria-invalid', 'true');
  }

  async #write() {
    const t = this.#o.t;
    this.#busy = true;
    this.#refs.next.setAttribute('aria-disabled', 'true');
    this.#say(t(this.#words.saving));
    try {
      if (!(await this.#sendImages())) { this.#busy = false; this.#refs.next.setAttribute('aria-disabled', 'false'); return; }
      await this.#o.save(this.#action());
      this.#busy = false;
      this.#done(true);
    } catch (error) {
      this.#busy = false;
      this.#refs.next.setAttribute('aria-disabled', 'false');
      this.#say(t(this.#words.refused, { reason: String(error && error.message ? error.message : error) }), true);
    }
  }

  // Envoie les images choisies dans la fenêtre (une photo par fiche au plus) : la valeur du champ cite alors la pièce jointe que Grist a créée, et la photo
  // réduite est gardée en mémoire sous ce numéro. Rend faux (le pied dit pourquoi) quand Grist ou le cadre d'envoi refuse : rien n'est écrit, la fenêtre reste.
  async #sendImages() {
    for (const draft of this.#drafts) {
      for (const field of this.#o.fields.filter(each => each.genre === 'file')) {
        const value = draft.values[field.key];
        const pick = value.pick ? this.#picks.get(value.pick) : null;
        if (!pick) continue;
        try {
          const id = await uploadImage(pick);
          draft.values[field.key] = { id, pick: 0, name: '' };
          rememberImage('avatar', id, pick.url);
        } catch (error) {
          this.#say(this.#o.t('an.img.uploadFailed', { name: pick.name, reason: String(error && error.message ? error.message : error) }), true);
          return false;
        }
      }
    }
    return true;
  }

  // L'action de Grist que le bouton « Enregistrer » ou « Ajouter » envoie : une ligne changée, ou toutes les fiches préparées en un lot.
  #action() {
    const { table, fields, person } = this.#o;
    if (!this.#adding) return updateOf(table, person.row, this.#changes());
    this.#added = this.#drafts.filter(draft => this.#changes(draft).length).map(draft => draftName(draft.values, this.#o.add.config));
    return bulkAddOf(table, this.#drafts, fields, this.#o.add.extra);
  }

  #input(event) {
    const input = event.target.closest('[data-input]');
    if (!input) return;
    const field = this.#o.fields.find(each => each.key === input.dataset.input);
    if (field && field.phone) applyTyping(input, event, field.phone, this.#values[field.key]); // le numéro se met au format réglé à chaque caractère
    this.#values[input.dataset.input] = input.value;
    input.removeAttribute('aria-invalid');
    if (this.#adding) this.#paintDrafts();
    this.#paintLive(input);
    this.#paintFoot();
  }

  // Ce que la frappe change sans redessiner le formulaire : le nom et le poste du haut, la marque « Modifié » de la ligne.
  #paintLive(input) {
    const field = this.#o.fields.find(each => each.key === input.dataset.input);
    paintLive(this.#refs.body, this.#head(), this.#o.t(this.#adding ? 'an.add.draft' : 'an.edit.noName'));
    if (field && !this.#adding) markChanged(input.closest('.an-set-row'), this.#isChanged(field), this.#o.t);
  }

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || button.getAttribute('aria-disabled') === 'true' || this.#mode !== 'edit') return;
    const { act, key, value } = button.dataset;
    if (this.#adding && this.#clickDraft(act, Number(value))) return;
    const field = this.#o.fields.find(each => each.key === key);
    if (!field) return;
    if (act === 'ed-bool') this.#set(field, !this.#values[key]);
    else if (act === 'ed-chip') this.#set(field, this.#toggled(this.#values[key], value));
    else if (act === 'ed-remove') this.#set(field, this.#values[key].filter(id => String(id) !== value));
    else if (act === 'ed-file') { this.#photoOf = field; this.#refs.file.value = ''; this.#refs.file.click(); }
    else if (act === 'ed-unfile') this.#set(field, { id: 0, pick: 0, name: '' });
    else if (act === 'ed-choice') void this.#choose(field);
    else if (act === 'ed-ref' || act === 'ed-add') void this.#chooseRef(field);
  }

  // Les gestes des fiches préparées : en choisir une, en retirer une, en préparer une autre. Rend vrai quand le geste en est un.
  #clickDraft(act, index) {
    if (act === 'ed-draft') this.#openDraft(index);
    else if (act === 'ed-draft-remove') this.#removeDraft(index);
    else if (act === 'ed-draft-add') { this.#drafts.push(this.#blank()); this.#openDraft(this.#drafts.length - 1); }
    else return false;
    return true;
  }

  #openDraft(index) {
    this.#at = index;
    this.#paint();
    const first = this.#refs.body.querySelector('input:not([disabled]), button[data-fk^="ef:"]');
    if (first) first.focus({ preventScroll: false });
  }

  #removeDraft(index) {
    this.#drafts.splice(index, 1);
    this.#at = Math.max(0, Math.min(this.#at > index ? this.#at - 1 : this.#at, this.#drafts.length - 1));
    this.#paint();
    this.#focus(`ed-draft:${this.#at}`);
  }

  // Une image vient d'être choisie : jugée et réduite (js/annuaire/annuaire-images.js), puis posée dans la fenêtre ; elle ne part vers Grist qu'au bouton
  // « Enregistrer ». Un fichier que le navigateur ne lit pas, ou trop lourd, est dit tel quel dans le pied.
  async #picked() {
    const file = this.#refs.file.files && this.#refs.file.files[0];
    const field = this.#photoOf;
    const t = this.#o.t;
    if (!file || !field || this.#busy) return;
    if (file.size > IMAGE_MAX) { this.#say(t('an.img.tooBig', { max: Math.round(IMAGE_MAX / 1048576) }), true); return; }
    const prepared = await prepareImage(file, 'avatar');
    if (!prepared) { this.#say(t('an.img.unreadable', { name: file.name }), true); return; }
    const number = (this.#picks.size ? Math.max(...this.#picks.keys()) : 0) + 1;
    this.#picks.set(number, prepared);
    this.#set(field, { id: this.#values[field.key].id, pick: number, name: prepared.name });
    this.#focus(`ef:${field.key}`);
  }

  #toggled(list, value) {
    return list.includes(value) ? list.filter(each => each !== value) : [...list, value];
  }

  #set(field, value) {
    this.#values[field.key] = value;
    this.#paint();
  }

  // Une liste avec recherche : le choix (ou null).
  #list(opts) {
    return pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t: this.#o.t, none: this.#o.t('an.noneFound'), ...opts });
  }

  async #choose(field) {
    const t = this.#o.t;
    const items = [{ value: NONE, label: t('an.edit.none'), glyph: 'x', pinned: true },
      ...choiceOptions(field, this.#values[field.key]).map(each => ({ value: each, label: each, glyph: 'check' }))];
    const chosen = await this.#list({ title: field.label, items, current: this.#values[field.key] || NONE });
    if (chosen !== null) this.#set(field, chosen === NONE ? '' : chosen);
    this.#focus(`ef:${field.key}`);
  }

  async #chooseRef(field) {
    const t = this.#o.t;
    const many = field.genre === 'reflist';
    const taken = many ? this.#values[field.key] : [];
    // une personne ne se choisit pas elle-même (son responsable, son assistant·e…)
    const options = refOptions(field, this.#o.options).filter(option => !taken.includes(option.id) &&
      !(field.ref === this.#o.table && option.id === this.#o.person.row));
    const items = [...(many ? [] : [{ value: NONE, label: t('an.edit.none'), glyph: 'x', pinned: true }]),
      ...options.map(option => ({ value: String(option.id), label: option.label, glyph: field.ref === this.#o.table ? 'user' : 'check' }))];
    const chosen = await this.#list({ title: field.label, items, current: many ? null : String(this.#values[field.key] || NONE) });
    if (chosen !== null) this.#set(field, many ? [...taken, Number(chosen)] : (chosen === NONE ? 0 : Number(chosen)));
    this.#focus(many ? `ea:${field.key}` : `ef:${field.key}`, `ef:${field.key}`);
  }
}

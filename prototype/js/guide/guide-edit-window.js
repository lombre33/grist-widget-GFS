// L'éditeur d'une démarche (module Guide, demande du porteur du 27/11 : « toute une interface pour créer les démarches », puis du 30/11 : dans la fenêtre du
// guide, pas dans une fenêtre par-dessus) : à gauche le contenu (titre, type, champs du type, mots-clés, étapes, détails), à droite la place (mère, statut) et
// un choix par rôle (qui contacter ; vide, la démarche prend celui de sa mère). Il ne parle pas à Grist : il rend ce que la personne a saisi, et
// js/guide/guide-control.js l'écrit. La fenêtre du guide lui prête son corps (`nodes()`) et son pied (`footer()`). Les choix passent par la liste avec
// recherche (charte). Échap ou « Annuler » quittent ; des changements non enregistrés demandent confirmation.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { pickFrom } from '../ui/pick-window.js';
import { formRow, chooser } from '../annuaire/annuaire-setup-shared.js';
import { ancestors } from './guide-model.js';
import { mothersFor, valuesFrom, problemOf, choicesFor, visibleFields } from './guide-write.js';
import { typeLabel, fieldLabel } from './guide-types.js';
import { fill } from './guide-fill.js';

const TEXT_FIELDS = Object.freeze([['title', 'gd.proc.f.title', 'input'], ['keywords', 'gd.proc.f.keywords', 'input'], ['steps', 'gd.proc.f.steps', 'area'],
  ['details', 'gd.proc.f.details', 'area']]);
const HINTS = Object.freeze({ keywords: 'gd.proc.h.keywords', steps: 'gd.proc.h.steps', details: 'gd.proc.h.details' });

export class GuideEdit {
  #o;
  #values;
  #start;
  #refs = null;
  #resolve = null;

  // opts : { container, inertTargets(), t, fields (js/guide/guide-write.js `fieldsOf`), read (la lecture du guide : procs, index, data), directory, proc (la
  //   démarche
  //   écrite, ou null pour une neuve), parent (la mère proposée à une neuve), writeBlock() -> texte ou null }
  constructor(opts) {
    this.#o = opts;
    this.#values = valuesFrom(opts.proc, opts.parent ?? null);
    this.#start = JSON.stringify(this.#values);
    this.#build();
  }

  // Des saisies que la personne n'a pas enregistrées.
  get dirty() { return JSON.stringify(this.#values) !== this.#start; }

  // Attend le geste de la personne : { values, before, fields } (à enregistrer), { remove: true } (à retirer) ou null (quitter). Peut s'attendre de nouveau
  // après un enregistrement qui a échoué : la saisie reste là.
  wait() { return new Promise(resolve => { this.#resolve = resolve; }); }

  #done(value) { const resolve = this.#resolve; this.#resolve = null; if (resolve) resolve(value); }

  // Quitter sans écrire : demande confirmation si des saisies seraient perdues. `force` (la fenêtre se ferme) ne demande rien.
  async cancel(force = false) {
    const { t, ask } = this.#o;
    if (!force && this.dirty && ask) {
      // `safeFirst` : le clavier est sur « Continuer la saisie », un Entrée distrait ne perd rien.
      const leave = await ask({ title: t('gd.edit.leave.title'), message: t('gd.edit.leave.text'), confirmLabel: t('gd.edit.leave.yes'),
        cancelLabel: t('gd.edit.leave.no'), safeFirst: true });
      if (!leave) return false;
    }
    this.#done(null);
    return true;
  }

  relocalize(t) {
    this.#o = { ...this.#o, t };
    this.#labels();
    this.#paint();
  }

  nodes() { return [this.#refs.main, this.#refs.side]; }

  footer() { return [this.#refs.remove, this.#refs.note, this.#refs.cancel, this.#refs.save].filter(Boolean); }

  focusFirst() { const first = this.#refs.main.querySelector('input'); if (first) first.focus({ preventScroll: true }); }

  get #fields() { return this.#o.fields; }

  get #ctx() { return { directory: this.#o.directory, data: this.#o.read.data }; }

  #field(key) { return this.#fields.find(item => item.key === key); }

  get #config() { return this.#o.read.config; }

  // Les champs que le formulaire montre pour le type choisi.
  #visible() { return visibleFields(this.#fields, this.#config, this.#values.kind); }

  // Ce que dit un champ qu'on ne sait pas écrire (colonne absente ou d'un type que GFS n'écrit pas) : grisé, avec sa raison.
  #why(item) { return item.mode ? '' : this.#o.t(item.column ? 'gd.proc.noWrite' : 'gd.proc.noCol', { col: item.col }); }

  #labelOf(item) {
    const { read } = this.#o;
    if (item.key === 'parent') { const mother = this.#values.parent && read.index.byRow.get(this.#values.parent); return mother ? mother.title : ''; }
    const own = this.#values.roles[item.col];
    if (!own || !own.id) return '';
    const found = choicesFor(item, this.#ctx).find(choice => choice.value === own.id);
    return found ? found.label : own.text;
  }

  // ---------- les choix ----------

  async #pickMother() {
    const { t, read, proc, container, inertTargets } = this.#o;
    const items = [{ value: '', label: t('gd.proc.noMother'), glyph: 'x', hint: t('gd.proc.noMotherHint') },
      ...mothersFor(read.procs, read.index, proc ? proc.row : null).map(each => ({ value: String(each.row), label: each.title, glyph: 'guide',
        hint: ancestors(read.index, each.row).map(mother => mother.title).join(' › ') }))];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('gd.proc.f.parent'), items, current: String(this.#values.parent || ''),
      none: t('an.noneFound') });
    if (chosen !== null) { this.#values.parent = chosen ? Number(chosen) : null; this.#paint(); }
  }

  async #pickRole(item) {
    const { t, container, inertTargets } = this.#o;
    const items = [{ value: '', label: t('gd.proc.noRole'), glyph: 'x', hint: t('gd.proc.noRoleHint') },
      ...choicesFor(item, this.#ctx).map(choice => ({ value: String(choice.value), label: choice.label, glyph: item.kind === 'person' ? 'user' : 'building',
        hint: choice.hint }))];
    const own = this.#values.roles[item.col];
    const chosen = await pickFrom({ container, inertTargets, t, title: item.role.label, items, current: own && own.id ? String(own.id) : '',
      none: t('an.noneFound') });
    if (chosen === null) return;
    this.#values.roles[item.col] = { id: chosen ? Number(chosen) : null, text: '' };
    this.#paint();
  }

  async #pickKind() {
    const { t, container, inertTargets } = this.#o;
    const config = this.#config;
    const items = [{ value: '', label: t('gd.proc.noKind'), glyph: 'x', hint: t('gd.proc.noKindHint') },
      ...config.types.map(type => ({ value: type.id, label: typeLabel(type, t), glyph: type.glyph,
        hint: type.fields.map(id => config.fields.find(field => field.id === id))
        .filter(Boolean).map(field => fieldLabel(field, t)).join(' · ') }))];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('gd.proc.f.kind'), items, current: this.#values.kind || '', none: t('an.noneFound') });
    if (chosen !== null) { this.#values.kind = chosen; this.#paint(); }
  }

  // ---------- la fenêtre ----------

  #textRow(key, labelKey, shape) {
    const { t } = this.#o;
    const item = this.#field(key);
    if (!item) return null;
    const why = this.#why(item);
    const control = h(shape === 'area' ? 'textarea' : 'input', { class: shape === 'area' ? 'an-set-input gd-area' : 'an-set-input', autocomplete: 'off',
      rows: shape === 'area' ? '3' : null, placeholder: HINTS[key] ? t(HINTS[key]) : null,
      type: shape === 'area' ? null : 'text', 'aria-label': t(labelKey), 'aria-disabled': why ? 'true' : null, readonly: why ? '' : null, title: why || null,
      dataset: { fk: `pf:${key}` } });
    control.value = this.#values[key] ?? '';
    return formRow(key === 'title' ? `${t(labelKey)} *` : t(labelKey), control, why);
  }

  // Un champ du type : une ligne, un paragraphe, une liste ou une adresse, selon sa forme.
  #extraRow(item) {
    const { t } = this.#o;
    const { extra } = item;
    const why = this.#why(item);
    const long = extra.shape === 'long';
    const control = h(long ? 'textarea' : 'input', { class: long ? 'an-set-input gd-area' : 'an-set-input', autocomplete: 'off', rows: long ? '3' : null,
      type: long ? null : 'text',
      'aria-label': fieldLabel(extra, t), readonly: why ? '' : null, title: why || null, dataset: { fk: `pf:${item.key}` } });
    control.value = this.#values.extra[extra.id] ?? '';
    return formRow(fieldLabel(extra, t), control, why || (extra.shape === 'list' ? t('gd.proc.h.list') : extra.shape === 'link' ? t('gd.proc.h.link') : ''));
  }

  #roleRow(item) {
    const { t } = this.#o;
    const why = this.#why(item);
    if (item.mode === 'text') {
      const control = h('input', { type: 'text', class: 'an-set-input', autocomplete: 'off', 'aria-label': item.role.label,
        dataset: { fk: `pr:${item.col}` } });
      control.value = (this.#values.roles[item.col] || { text: '' }).text;
      return formRow(item.role.label, control, t('gd.proc.h.post'));
    }
    const label = this.#labelOf(item);
    return formRow(item.role.label, chooser(t, `pr:${item.col}`, label, { act: 'role', col: item.col }, { disabled: !item.mode, title: why }),
      why || t(label ? 'gd.proc.h.own' : 'gd.proc.h.inherit'));
  }

  #paint() {
    const { t } = this.#o;
    const { main, side } = this.#refs;
    const parent = this.#field('parent');
    const kind = this.#field('kind');
    const draft = this.#field('draft');
    const roles = this.#fields.filter(item => item.key.startsWith('role:'));
    const type = this.#config.types.find(each => each.id === this.#values.kind);
    const keep = main.ownerDocument.activeElement;
    const kept = keep && keep.dataset ? keep.dataset.fk : null;
    fill(main, h('h3', { class: 'gd-edit-t' }, t(this.#o.proc ? 'gd.proc.titleEdit' : 'gd.proc.titleNew')), this.#textRow('title', 'gd.proc.f.title', 'input'),
      kind ? formRow(t('gd.proc.f.kind'), chooser(t, 'pf:kind', type ? typeLabel(type, t) : '', { act: 'kind' },
        { disabled: !kind.mode, title: this.#why(kind) }),
        t('gd.proc.h.kind')) : null,
      h('h3', { class: 'gd-set-h' }, t('gd.proc.content')),
      ...this.#visible().filter(item => item.key.startsWith('x:')).map(item => this.#extraRow(item)),
      ...TEXT_FIELDS.slice(1).map(([key, label, shape]) => this.#textRow(key, label, shape)));
    fill(side, h('h3', { class: 'gd-edit-t' }, t('gd.proc.place')),
      parent ? formRow(t('gd.proc.f.parent'), chooser(t, 'pf:parent', this.#labelOf(parent) || t('gd.proc.noMother'), { act: 'mother' }),
        t('gd.proc.h.parent')) : null,
      draft ? formRow(t('gd.proc.f.status'), chooser(t, 'pf:draft', t(this.#values.draft ? 'gd.status.draft' : 'gd.status.published'), { act: 'draft' },
        { disabled: !draft.mode, title: this.#why(draft) }), t(this.#values.draft ? 'gd.proc.h.draft' : 'gd.proc.h.published')) : null,
      roles.length ? h('h3', { class: 'gd-set-h' }, t('gd.proc.contacts')) : null,
      ...roles.map(item => this.#roleRow(item)));
    const again = kept && [...main.querySelectorAll('[data-fk]'), ...side.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === kept);
    if (again) again.focus({ preventScroll: true });
    this.#status();
  }

  // Le pied : ce qui empêche d'enregistrer (ou rien), et le bouton « Enregistrer » grisé en conséquence.
  #status() {
    const { note, save } = this.#refs;
    const problem = this.#problem();
    note.textContent = problem;
    note.classList.toggle('is-warn', Boolean(problem));
    save.setAttribute('aria-disabled', problem ? 'true' : 'false');
  }

  #problem() {
    const { t, writeBlock } = this.#o;
    const blocked = writeBlock && writeBlock();
    if (blocked) return blocked;
    const key = problemOf(this.#visible(), this.#values);
    return key ? t(key) : '';
  }

  // La saisie : le champ qui change met à jour la valeur sans redessiner (le clavier reste où il est).
  #input(event) {
    const fk = event.target.dataset ? event.target.dataset.fk : '';
    if (fk && fk.startsWith('pf:x:')) this.#values.extra[fk.slice(5)] = event.target.value;
    else if (fk && fk.startsWith('pf:') && fk !== 'pf:parent' && fk !== 'pf:kind' && fk !== 'pf:draft') this.#values[fk.slice(3)] = event.target.value;
    else if (fk && fk.startsWith('pr:')) this.#values.roles[fk.slice(3)] = { id: null, text: event.target.value };
    this.#status();
  }

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    if (button.dataset.act === 'mother') void this.#pickMother();
    else if (button.dataset.act === 'kind') void this.#pickKind();
    else if (button.dataset.act === 'draft') { this.#values.draft = !this.#values.draft; this.#paint(); }
    else if (button.dataset.act === 'role') void this.#pickRole(this.#field(`role:${button.dataset.col}`));
  }

  // Les textes des boutons du pied (ils changent avec la langue).
  #labels() {
    const { t, proc } = this.#o;
    const { save, cancel, remove } = this.#refs;
    save.textContent = t(proc ? 'gd.proc.save' : 'gd.proc.create');
    cancel.textContent = t('an.set.cancel');
    if (remove) remove.replaceChildren(icon('trash'), t('gd.proc.remove'));
  }

  #build() {
    const { proc } = this.#o;
    const refs = this.#refs = { main: h('div', { class: 'gd-card gd-edit gd-set-body' }), side: h('div', { class: 'gd-card gd-edit gd-edit-side gd-set-body' }),
      note: h('p', { class: 'mod-note an-set-note', 'aria-live': 'polite' }) };
    refs.save = h('button', { type: 'button', class: 'btn primary', 'aria-disabled': 'true', dataset: { fk: 'pe-save' } });
    refs.cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'pe-cancel' } });
    const blocked = this.#o.writeBlock && this.#o.writeBlock();
    refs.remove = proc ? h('button', { type: 'button', class: 'btn danger gd-remove', 'aria-disabled': blocked ? 'true' : null, title: blocked || null,
      dataset: { fk: 'pe-remove' } }) : null;
    this.#labels();
    this.#paint();
    for (const card of [refs.main, refs.side]) {
      card.addEventListener('click', event => this.#click(event));
      card.addEventListener('input', event => this.#input(event));
      card.addEventListener('keydown', event => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && refs.save.getAttribute('aria-disabled') !== 'true') {
          event.preventDefault(); refs.save.click(); }
      });
    }
    refs.save.addEventListener('click', () => {
      if (refs.save.getAttribute('aria-disabled') !== 'true') this.#done({ values: this.#values, before: proc ? valuesFrom(proc, null) : null,
        fields: this.#visible() }); });
    if (refs.remove) refs.remove.addEventListener('click', () => { if (refs.remove.getAttribute('aria-disabled') !== 'true') this.#done({ remove: true }); });
    refs.cancel.addEventListener('click', () => void this.cancel());
  }
}

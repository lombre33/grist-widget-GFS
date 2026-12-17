// La fenêtre « Nouveau > Répertoire… » (14/12, première version du répertoire ; retours du porteur : « les champs d'abord, avec une vue en direct, le vrai
// écran »). Deux étapes, une seule fenêtre : « Contenu » (ce qu'on répertorie, le nom, d'où l'on part), puis « Champs de la fiche » (les champs à gauche,
// l'aperçu à droite : la vraie fenêtre de l'annuaire, devant quatre fiches inventées, js/annuaire/repertoire-preview.js). Rien ne s'écrit avant « Créer le
// répertoire », qui vaut accord et dit mot pour mot ce que GFS ajoute au document (la même règle que la fenêtre « Créer la table »,
// js/annuaire/annuaire-setup-table.js).
//
// Trois des quatre choix (des personnes, des lieux, des démarches) se règlent dans la fenêtre qu'ils ont déjà : la fenêtre se ferme et le dit à celui qui l'a
// ouverte (`{ kind }`). « Autre chose » va jusqu'au bout ici : `host.make(brouillon)` écrit, dans la fenêtre (une erreur s'y lit sans rien perdre de ce qui est
// tapé).
//
// host : { t, locale(), container, inertTargets(), taken(nom) (vrai si un répertoire porte déjà ce nom), tableName(brouillon) (le nom de la table qu'on crée),
//   make(brouillon) -> Promise (ce que la création rend) }

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { icon } from '../ui/icons.js';
import { formRow } from './annuaire-setup-shared.js';
import { fieldsPane } from './repertoire-fields.js';
import { createPreview } from './repertoire-preview.js';
import { MODEL_IDS, draftOf, modelName, newField, problemOf, renumber, reshape, toggleRank, describe, canFilter } from './repertoire-spec.js';

const KINDS = Object.freeze([['people', 'users'], ['places', 'building'], ['guide', 'guide'], ['other', 'stack']]);

export class RepertoireWindow {
  #h;
  #state = { step: 0, kind: 'other', model: 'blank', name: '', named: false, draft: null, open: 'f2', view: 'cards', busy: false, error: '' };
  #preview = null;
  #guard = null;
  #start = '';
  #section;
  #body;
  #foot;
  #tabs;
  #done = () => {};

  constructor(host) { this.#h = host; this.#state.name = modelName('blank', this.#lang); }

  // la langue de l'écran (les noms des modèles de champs s'écrivent dans les deux) : un texte qui la dit, plutôt que la culture (la date, les nombres)
  get #lang() { return this.#h.t('rp.lang') === 'en' ? 'en' : 'fr'; }

  // Ouvre la fenêtre ; rend `null` (Échap, « Annuler »), `{ kind }` (un des trois choix qui se règlent ailleurs) ou `{ kind: 'other', created }`.
  run() {
    const { t } = this.#h;
    this.#tabs = h('div', { class: 'an-tabs', role: 'tablist' });
    this.#body = h('div', { class: 'mod-body rp-body' });
    this.#foot = h('footer', { class: 'mod-foot rp-foot' });
    this.#section = h('section', { class: 'mod an rp-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rp-title' },
      h('header', { class: 'mod-head' }, h('h2', { id: 'rp-title' }, t('rp.title'))), this.#tabs, this.#body, this.#foot);
    const guard = this.#guard = leaveGuard({ container: this.#h.container, inertTargets: this.#h.inertTargets, t, dirty: () => this.#dirty,
      busy: () => this.#state.busy });
    const { done, result } = openModal({ container: this.#h.container, section: this.#section, inertTargets: this.#h.inertTargets, cancel: null,
      first: this.#section, keepOpen: () => guard.hold(() => this.#done(null)) });
    this.#done = value => { this.#leave(); done(value); };
    this.#section.addEventListener('click', event => this.#onClick(event));
    this.#section.addEventListener('input', event => this.#onInput(event));
    this.#paint();
    return result.finally(() => this.#leave());
  }

  get #fields() { return this.#state.step === 1; }

  // Ce que la personne a posé : un nom tapé, un autre modèle, un champ de la fiche changé (le brouillon de départ est gardé à sa première lecture).
  get #dirty() {
    const { named, model, draft } = this.#state;
    return named || model !== 'blank' || Boolean(draft && this.#start && JSON.stringify(draft) !== this.#start);
  }

  // L'aperçu s'éteint avec la fenêtre (ou quand on revient à la première étape).
  #leave() {
    if (this.#preview) { this.#preview.destroy(); this.#preview = null; }
  }

  // ---------- le dessin ----------

  #paint() {
    const { t } = this.#h;
    this.#leave();
    this.#tabs.replaceChildren(...['content', 'fields'].map((id, at) => h('button',
      { type: 'button', role: 'tab', class: 'an-tab', 'aria-selected': String(this.#state.step === at),
      'aria-disabled': at === 1 && this.#state.kind !== 'other' ? 'true' : null, dataset: { act: 'tab', step: String(at), fk: `rp-tab:${id}` } },
        t(`rp.step.${id}`))));
    this.#body.classList.toggle('is-fields', this.#fields);
    if (this.#fields) this.#paintFields(); else this.#paintContent();
    this.#paintFoot();
  }

  // Première étape : ce qu'on répertorie, puis (« Autre chose ») le nom et le point de départ.
  #paintContent() {
    const { t } = this.#h;
    const { kind, model, name } = this.#state;
    const tile = (id, glyph, text, sub, pressed, act) => h('button', { type: 'button', class: 'rp-tile', 'aria-pressed': String(pressed),
      dataset: { act, id, fk: `rp-${act}:${id}` } }, icon(glyph), h('span', { class: 'rp-tile-t' }, h('b', null, text), h('small', null, sub)));
    const nameInput = h('input', { type: 'text', class: 'an-set-input', autocomplete: 'off', value: name, 'aria-label': t('rp.name'),
      dataset: { act: 'title', fk: 'rp-title-in' } });
    this.#body.replaceChildren(h('p', { class: 'rp-q' }, t('rp.kind.q')),
      h('div', { class: 'rp-tiles' }, ...KINDS.map(([id, glyph]) => tile(id, glyph, t(`rp.kind.${id}`), t(`rp.kind.${id}Sub`), kind === id, 'kind'))),
      kind === 'other' ? h('div', { class: 'rp-other' }, formRow(`${t('rp.name')} *`, nameInput), h('p', { class: 'rp-q' }, t('rp.model.q')),
        h('div', { class: 'rp-tiles rp-models' }, ...MODEL_IDS.map(id => tile(id, 'table', t(`rp.model.${id}`), t(`rp.model.${id}Sub`), model === id,
          'model')))) :
        h('p', { class: 'an-set-hint' }, t(`rp.go.${kind}`)));
  }

  // Seconde étape : les champs à gauche, l'aperçu en direct à droite.
  #paintFields() {
    const { t } = this.#h;
    const pane = h('div', { class: 'rp-left' });
    const views = h('div', { class: 'rp-views', role: 'group', 'aria-label': t('rp.pv.view') });
    const host = h('div', { class: 'rp-pv-host' });
    this.#body.replaceChildren(pane, h('div', { class: 'rp-right' }, h('div', { class: 'rp-pv-head' }, h('b', null, t('rp.pv.title')),
      h('small', null, t('rp.pv.live')), views), host, h('p', { class: 'an-set-hint' }, t('rp.pv.note'))));
    this.#preview = createPreview(host, { t, locale: this.#h.locale, words: () =>
      ({ value: t('rp.sample.value'), long: t('rp.sample.long'), title: t('rp.sample.title') }) });
    this.#repaintFields();
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.#fit(host)).observe(host);
    this.#fit(host);
  }

  #fit(host) {
    if (this.#preview) this.#preview.scale(host.clientWidth || 340);
  }

  // La liste des champs et l'aperçu se redessinent (un changement de forme, un interrupteur…). Un nom ou des valeurs qu'on tape ne passent pas ici : seul
  // l'aperçu les suit.
  #repaintFields() {
    const { t } = this.#h;
    const { draft, open } = this.#state;
    const left = this.#body.querySelector('.rp-left');
    if (!left) return;
    left.replaceChildren(fieldsPane({ t, draft, open }));
    this.#paintViews();
    this.#refresh();
  }

  #paintViews() {
    const { t } = this.#h;
    const views = this.#body.querySelector('.rp-views');
    if (!views) return;
    const ranked = this.#state.draft.fields.some(field => field.rank > 0);
    if (!ranked && this.#state.view === 'org') this.#state.view = 'cards';
    views.replaceChildren(...[['cards', t('rp.pv.cards'), true], ['org', t('rp.pv.org'), ranked]].map(([id, text, possible]) =>
      h('button', { type: 'button', class: 'rp-view',
      'aria-pressed': String(this.#state.view === id), 'aria-disabled': possible ? null : 'true', title: possible ? null : t('rp.pv.orgWhy'),
      dataset: { act: 'view', id, fk: `rp-view:${id}` } }, text)));
  }

  // L'aperçu d'après le brouillon, puis le pied (le problème ou ce que « Créer » écrit).
  #refresh() {
    if (this.#preview) { this.#preview.show(this.#state.draft); this.#preview.view(this.#state.view); }
    this.#paintFoot();
  }

  // Le pied : ce qui manque (en alerte) ou ce que « Créer » écrit, les boutons.
  #paintFoot() {
    const { t } = this.#h;
    const { step, kind, name, draft, busy } = this.#state;
    const problem = this.#fields ? this.#problem() : (kind === 'other' && !name.trim() ? 'rp.err.name' : '');
    const note = h('span', { class: `mod-note${problem || this.#state.error ? ' is-warn' : ''}`, 'aria-live': 'polite' });
    note.textContent = this.#state.error || (problem ? t(problem) : (this.#fields ? t('rp.consent', this.#consent(draft)) : ''));
    const button = (text, act, extra = {}) => h('button', { type: 'button', class: `btn${extra.primary ? ' primary' : ''}`,
      'aria-disabled': extra.off ? 'true' : null,
      dataset: { act, fk: `rp-${act}` } }, text);
    const last = this.#fields ? button(t('rp.create'), 'create', { primary: true, off: Boolean(problem) || busy }) :
      button(t('rp.next'), 'next', { primary: true, off: Boolean(problem) });
    this.#foot.replaceChildren(...[note, button(t('rp.cancel'), 'cancel'), step === 1 ? button(t('rp.prev'), 'prev') : null, last].filter(Boolean));
  }

  // Ce qui empêche de créer : un nom, un champ sans nom, deux noms pareils, un répertoire qui porte déjà ce nom.
  #problem() {
    const { draft } = this.#state;
    return problemOf(draft) || (this.#h.taken(draft.name) ? 'rp.err.taken' : '');
  }

  // Les mots du consentement : le nom de la table qu'on crée et le nombre de colonnes.
  #consent(draft) {
    const info = describe(draft);
    return { table: this.#h.tableName(draft), n: info.count };
  }

  // ---------- les gestes ----------

  #onClick(event) {
    const node = event.target.closest('[data-act]');
    if (!node || !this.#section.contains(node) || node.getAttribute('aria-disabled') === 'true') return;
    const { act, id, shape, step } = node.dataset;
    if (act === 'cancel') this.#guard.request(() => this.#done(null));
    else if (act === 'next') this.#next();
    else if (act === 'prev') this.#go(0);
    else if (act === 'tab') this.#tab(Number(step));
    else if (act === 'create') void this.#create();
    else if (act === 'kind') { this.#state.kind = id; this.#paint(); }
    else if (act === 'model') this.#pickModel(id);
    else if (act === 'view') { this.#state.view = id; this.#paintViews(); this.#refresh(); }
    else if (this.#state.draft) this.#edit(act, id, shape);
  }

  #onInput(event) {
    const node = event.target.closest('[data-act]');
    if (!node) return;
    const { act, id } = node.dataset;
    if (act === 'title') { this.#state.name = node.value; this.#state.named = true; this.#paintFoot(); return; }
    const field = this.#state.draft && this.#state.draft.fields.find(each => each.id === id);
    if (!field) return;
    if (act === 'name') {
      field.label = node.value;
      const shown = this.#body.querySelector(`[data-name="${id}"]`);
      if (shown) shown.textContent = node.value || this.#h.t('rp.f.new');
    } else if (act === 'values') {
      field.values = node.value.split(',').map(each => each.trim()).filter(Boolean);
    } else return;
    this.#refresh();
  }

  // Les changements d'un champ du brouillon.
  #edit(act, id, shape) {
    const state = this.#state;
    const at = state.draft.fields.findIndex(field => field.id === id);
    if (act === 'add') {
      const field = newField(state.draft, '');
      state.draft = { ...state.draft, fields: [...state.draft.fields, field] };
      state.open = field.id;
    } else if (at < 0) return;
    else if (act === 'open') state.open = state.open === id ? null : id;
    else if (act === 'shape') state.draft = reshape(state.draft, id, shape);
    else if (act === 'rank') state.draft = toggleRank(state.draft, id);
    else if (act === 'remove') this.#remove(at);
    else if (act === 'up' || act === 'down') this.#move(at, act === 'up' ? -1 : 1);
    else this.#toggle(act, at);
    this.#repaintFields();
    const back = this.#body.querySelector(`[data-fk="${act === 'add' ? `rp-name:${state.open}` : `rp-${act}:${id}`}"]`);
    if (back && back.getAttribute('aria-disabled') !== 'true') back.focus();
  }

  // Un interrupteur « Filtre » ou « Sur la carte » : seul `filter` dépend de la forme.
  #toggle(act, at) {
    if (act !== 'filter' && act !== 'card') return;
    const fields = this.#state.draft.fields.map((field, i) => (i !== at ? field : act === 'card' ? { ...field, card: !field.card } :
      { ...field, filter: canFilter(field) && !field.rank && !field.filter }));
    this.#state.draft = { ...this.#state.draft, fields };
  }

  #remove(at) {
    if (at === 0) return;
    const fields = this.#state.draft.fields.filter((_, i) => i !== at);
    this.#state.draft = renumber({ ...this.#state.draft, fields });
    this.#state.open = fields[Math.min(at, fields.length - 1)].id;
  }

  // Monte ou descend un champ (le titre reste le premier).
  #move(at, by) {
    const fields = [...this.#state.draft.fields];
    const to = at + by;
    if (to < 1 || to >= fields.length) return;
    [fields[at], fields[to]] = [fields[to], fields[at]];
    this.#state.draft = { ...this.#state.draft, fields };
  }

  // Choisit le point de départ : le nom proposé suit, tant que la personne n'a pas écrit le sien.
  #pickModel(id) {
    const state = this.#state;
    state.model = id;
    state.draft = null;
    if (!state.named) state.name = modelName(id, this.#lang);
    this.#paint();
  }

  // ---------- les étapes ----------

  #tab(step) {
    if (step === this.#state.step) return;
    if (step === 0) this.#go(0); else this.#next();
  }

  #next() {
    const state = this.#state;
    if (state.kind !== 'other') { this.#done({ kind: state.kind }); return; }
    if (!state.name.trim()) return;
    if (!state.draft) {
      state.draft = draftOf(state.model, state.name.trim(), this.#lang); state.open = state.draft.fields[1] ? state.draft.fields[1].id :
        state.draft.fields[0].id; }
    state.draft = { ...state.draft, name: state.name.trim() };
    if (!this.#start) this.#start = JSON.stringify(state.draft);
    this.#go(1);
  }

  #go(step) {
    if (step === 0 && this.#state.draft) this.#state.name = this.#state.draft.name;
    this.#state.step = step;
    this.#state.error = '';
    this.#paint();
  }

  // « Créer le répertoire » : l'écriture se fait ici, pour qu'une erreur se lise sans rien perdre de ce qui est tapé.
  async #create() {
    const state = this.#state;
    if (this.#problem()) return;
    state.busy = true;
    state.error = '';
    this.#paintFoot();
    try {
      this.#done({ kind: 'other', created: await this.#h.make(state.draft) });
    } catch (error) {
      state.busy = false;
      state.error = this.#h.t('rp.failed', { reason: String(error && error.message ? error.message : error) });
      this.#paintFoot();
    }
  }
}

// Ouvre la fenêtre : voir `RepertoireWindow.run`.
export const repertoireWindow = host => new RepertoireWindow(host).run();

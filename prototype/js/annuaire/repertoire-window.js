// Les champs d'un nouveau répertoire, « Réglage avancé… » de la fenêtre courte (js/annuaire/repertoire-wizard.js ; 14/12, première version du répertoire ;
// retours du porteur : « les champs d'abord, avec une vue en direct, le vrai écran » ; 23/12, un seul parcours pour créer : le nom et le point de départ sont
// dans la fenêtre courte) : les champs à gauche, l'aperçu à droite (la vraie fenêtre de l'annuaire, devant quatre fiches inventées,
// js/annuaire/repertoire-preview.js). Rien ne s'écrit avant « Créer le répertoire », qui vaut accord et dit ce que GFS ajoute au document :
// `host.make(brouillon)` écrit, dans la fenêtre (une erreur s'y lit sans rien perdre de ce qui est tapé).
//
// host : { t, locale(), container, inertTargets(), taken(nom) (vrai si un répertoire porte déjà ce nom), tableName(brouillon) (le nom de la table qu'on crée),
//   definitions (vrai : `GFS_Directories` est déjà là), make(brouillon) -> Promise (ce que la création rend), draft (le brouillon de départ),
//   typed (vrai : la personne a déjà écrit ou choisi quelque chose dans la fenêtre courte) }

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { fieldsPane } from './repertoire-fields.js';
import { createPreview } from './repertoire-preview.js';
import { newField, problemOf, renumber, reshape, toggleRank, describe, canFilter } from './repertoire-spec.js';

export class RepertoireWindow {
  #h;
  #state = { draft: null, open: 'f2', view: 'cards', busy: false, error: '' };
  #preview = null;
  #guard = null;
  #section;
  #body;
  #foot;
  #done = () => {};

  constructor(host) {
    this.#h = host;
    const { draft } = host;
    Object.assign(this.#state, { draft, open: (draft.fields[1] || draft.fields[0]).id });
  }

  // Ouvre la fenêtre ; rend `null` (Échap, « Annuler »), `{ back: brouillon }` (« Précédent » : la fenêtre courte reprend ce qui est réglé) ou `{ made }`.
  run() {
    const { t } = this.#h;
    this.#body = h('div', { class: 'mod-body rp-body' });
    this.#foot = h('footer', { class: 'mod-foot rp-foot' });
    this.#section = h('section', { class: 'mod an rp-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rp-title' },
      h('header', { class: 'mod-head' }, h('h2', { id: 'rp-title' }, t('rp.fields.title', { name: this.#state.draft.name }))),
      this.#body, this.#foot);
    const start = JSON.stringify(this.#state.draft);
    const guard = this.#guard = leaveGuard({ container: this.#h.container, inertTargets: this.#h.inertTargets, t,
      dirty: () => Boolean(this.#h.typed) || JSON.stringify(this.#state.draft) !== start,
      busy: () => this.#state.busy });
    const { done, result } = openModal({ container: this.#h.container, section: this.#section, inertTargets: this.#h.inertTargets, cancel: null,
      first: this.#section, keepOpen: () => guard.hold(() => this.#done(null)) });
    this.#done = value => { this.#leave(); done(value); };
    this.#section.addEventListener('click', event => this.#onClick(event));
    this.#section.addEventListener('input', event => this.#onInput(event));
    this.#paint();
    return result.finally(() => this.#leave());
  }

  // L'aperçu s'éteint avec la fenêtre.
  #leave() {
    if (this.#preview) { this.#preview.destroy(); this.#preview = null; }
  }

  // ---------- le dessin ----------

  #paint() {
    this.#paintFields();
    this.#paintFoot();
  }

  // Les champs à gauche, l'aperçu en direct à droite.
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
    const { t, definitions } = this.#h;
    const { draft, busy, error } = this.#state;
    const problem = this.#problem();
    const note = h('span', { class: `mod-note${problem || error ? ' is-warn' : ''}`, 'aria-live': 'polite' });
    note.textContent = error || t(problem || (definitions ? 'rp.consentOne' : 'rp.consent'), this.#consent(draft));
    const button = (text, act, extra = {}) => h('button', { type: 'button', class: `btn${extra.primary ? ' primary' : ''}`,
      'aria-disabled': extra.off ? 'true' : null, dataset: { act, fk: `rp-${act}` } }, text);
    this.#foot.replaceChildren(button(t('rp.prev'), 'prev', { off: busy }), note, button(t('rp.cancel'), 'cancel'),
      button(t('rp.create'), 'create', { primary: true, off: Boolean(problem) || busy }));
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
    const { act, id, shape } = node.dataset;
    if (act === 'cancel') this.#guard.request(() => this.#done(null));
    else if (act === 'prev') this.#done({ back: this.#state.draft });
    else if (act === 'create') void this.#create();
    else if (act === 'view') { this.#state.view = id; this.#paintViews(); this.#refresh(); }
    else this.#edit(act, id, shape);
  }

  #onInput(event) {
    const node = event.target.closest('[data-act]');
    if (!node) return;
    const { act, id } = node.dataset;
    const field = this.#state.draft.fields.find(each => each.id === id);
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

  // « Créer le répertoire » : l'écriture se fait ici, pour qu'une erreur se lise sans rien perdre de ce qui est tapé.
  async #create() {
    const state = this.#state;
    if (this.#problem()) return;
    state.busy = true;
    state.error = '';
    this.#paintFoot();
    try {
      this.#done({ made: await this.#h.make(state.draft) });
    } catch (error) {
      state.busy = false;
      state.error = this.#h.t('rp.failed', { reason: String(error && error.message ? error.message : error) });
      this.#paintFoot();
    }
  }
}

// Ouvre la fenêtre : voir `RepertoireWindow.run`.
export const repertoireWindow = host => new RepertoireWindow(host).run();

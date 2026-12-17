// La fenêtre « Groupes des valeurs » (module Annuaire ; retour du porteur, 14/12 : « des menus déroulants à n niveaux », réglés dans « Modifier le champ »,
// rien écrit dans Grist) : les groupes d'un champ à gauche de la page (un nom, un sous-groupe, monter, descendre, retirer ; quatre niveaux au plus), et,
// dessous, chaque valeur de la colonne avec le groupe qui la range (la liste avec recherche). La logique est à js/annuaire/annuaire-value-groups-edit.js ; ce
// que le filtre en fait, à js/annuaire/annuaire-filter-panel.js. `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { pickFrom } from '../ui/pick-window.js';
import { iconButton, chooser, formRow } from './annuaire-setup-shared.js';
import { stateFrom, locate, flatten, addGroup, canNest, renameGroup, removeGroup, moveGroup, assignValue, valueList, problem,
  groupsFrom } from './annuaire-value-groups-edit.js';

class GroupsWindow {
  #host;
  #o;
  #state;
  #refs = {};
  #done = () => {};
  #start = '';

  // `o` : { name (le champ), values (celles de la colonne), groups (ceux de la définition) }
  constructor(host, o) {
    this.#host = host;
    this.#o = o;
    this.#state = stateFrom(o.groups);
  }

  // Rend les groupes pour la définition quand la personne enregistre, ou null quand elle renonce.
  run() {
    const { t } = this.#host;
    const refs = this.#refs;
    refs.tree = h('div', { class: 'an-vg-tree' });
    refs.values = h('div', { class: 'an-vg-values' });
    refs.note = h('span', { class: 'mod-note', 'aria-live': 'polite' });
    refs.cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'vg-cancel' } }, t('an.set.cancel'));
    refs.ok = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'vg-ok' } }, t('an.vg.save'));
    const section = refs.section = h('section', { class: 'mod an-nl an-vg', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-vg-title' },
      h('header', { class: 'mod-head' }, h('h2', { id: 'an-vg-title' }, t('an.vg.title', { name: this.#o.name }))),
      h('div', { class: 'mod-body an-set-body' }, h('p', { class: 'an-set-help' }, t('an.vg.help')), h('p', { class: 'an-fw-head' }, t('an.vg.groups')),
        refs.tree,
        h('p', { class: 'an-fw-head' }, t('an.vg.values')), refs.values),
      h('footer', { class: 'mod-foot' }, refs.note, refs.cancel, refs.ok));
    this.#paint();
    this.#start = this.#shape();
    const guard = leaveGuard({ container: this.#host.container, inertTargets: this.#host.inertTargets, t, dirty: () => this.#shape() !== this.#start });
    const { done, result } = openModal({ container: this.#host.container, section, inertTargets: this.#host.inertTargets,
      first: section.querySelector('[data-fk]'), cancel: null, keepOpen: () => guard.hold(() => done(false)) });
    this.#done = done;
    refs.cancel.addEventListener('click', () => guard.request(() => done(false)));
    refs.ok.addEventListener('click', () => this.#save());
    section.addEventListener('click', event => this.#click(event));
    section.addEventListener('input', event => this.#typed(event));
    return result.then(saved => (saved ? groupsFrom(this.#state, valueList(this.#o.values, this.#state)) : null));
  }

  // Ce que la personne a fait des groupes (noms, rangement, valeurs), pour dire s'il y a de la saisie quand elle quitte la fenêtre.
  #shape() {
    return JSON.stringify(groupsFrom(this.#state, valueList(this.#o.values, this.#state)));
  }

  #say(text) {
    this.#refs.note.textContent = text;
    this.#refs.note.classList.toggle('is-warn', Boolean(text));
  }

  #focus(key) {
    const node = [...this.#refs.section.querySelectorAll('[data-fk]')].find(each => each.dataset.fk === key);
    if (node) node.focus();
  }

  #paint() {
    this.#paintTree();
    this.#paintValues();
  }

  // Les groupes : une ligne par groupe, plus à droite à chaque niveau, puis « Ajouter un groupe ».
  #paintTree() {
    const { t } = this.#host;
    const rows = flatten(this.#state).map(each => this.#row(each));
    const add = h('button', { type: 'button', class: 'btn sm an-vg-add', dataset: { act: 'vg-add', fk: 'vg-add' } }, icon('plus'), t('an.vg.add'));
    this.#refs.tree.replaceChildren(...rows, add);
  }

  #row({ id, depth }) {
    const { t } = this.#host;
    const { node, list, at } = locate(this.#state, id);
    const input = h('input', { type: 'text', class: 'an-set-input an-vg-name', autocomplete: 'off', value: node.name, placeholder: t('an.vg.namePh'),
      'aria-label': t('an.vg.name', { level: depth }), dataset: { id, fk: `vg-n:${id}` } });
    return h('div', { class: 'an-vg-row', dataset: { depth: String(depth) } }, input,
      iconButton(t, { glyph: 'plus', label: t('an.vg.addChild'), fk: `vg-c:${id}`, data: { act: 'vg-child', id }, disabled: !canNest(this.#state, id) }),
      iconButton(t, { glyph: 'chev-up', label: t('an.vg.up'), fk: `vg-u:${id}`, data: { act: 'vg-up', id }, disabled: at === 0 }),
      iconButton(t, { glyph: 'chev-down', label: t('an.vg.down'), fk: `vg-d:${id}`, data: { act: 'vg-down', id }, disabled: at === list.length - 1 }),
      iconButton(t, { glyph: 'trash', label: t('an.vg.remove'), fk: `vg-x:${id}`, data: { act: 'vg-del', id } }));
  }

  // Les valeurs, chacune avec son groupe ; grisées, avec leur raison, tant qu'aucun groupe n'existe (jamais masquées).
  #paintValues() {
    const { t } = this.#host;
    const none = !this.#state.tree.length;
    const values = valueList(this.#o.values, this.#state);
    const label = value => {
      const at = this.#state.assign.get(value);
      return (at && (flatten(this.#state).find(each => each.id === at) || {}).label) || t('an.vg.noGroup');
    };
    this.#refs.values.replaceChildren(...(values.length ? values.map((value, index) =>
      h('div', { class: 'an-vg-val' }, h('span', { class: 'an-vg-vt', title: value }, value),
      chooser(t, `vg-v:${index}`, label(value), { act: 'vg-pick', value }, { disabled: none, title: none ? t('an.vg.needGroup') : '' }))) :
      [formRow(t('an.vg.valuesNone'), h('span', { class: 'an-set-hint' }, t('an.vg.valuesNoneHint')))]));
  }

  // Ce qu'on tape dans le nom d'un groupe : l'état suit, les valeurs redisent le nom ; les groupes ne se redessinent pas (le clavier garde son champ).
  #typed(event) {
    const input = event.target.closest && event.target.closest('.an-vg-name');
    if (!input) return;
    renameGroup(this.#state, input.dataset.id, input.value);
    this.#say('');
    this.#paintValues();
  }

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || button.getAttribute('aria-disabled') === 'true') {
      if (button && button.dataset.act === 'vg-pick') this.#say(this.#host.t('an.vg.needGroup')); return; }
    const { act, id, value } = button.dataset;
    const state = this.#state;
    this.#say('');
    if (act === 'vg-pick') { void this.#pick(value, button.dataset.fk); return; }
    const made = act === 'vg-add' ? addGroup(state, null) : (act === 'vg-child' ? addGroup(state, id) : '');
    if (act === 'vg-up' || act === 'vg-down') moveGroup(state, id, act === 'vg-up' ? -1 : 1);
    if (act === 'vg-del') removeGroup(state, id);
    this.#paint();
    this.#focus(made ? `vg-n:${made}` : (act === 'vg-del' || act === 'vg-add' ? 'vg-add' : button.dataset.fk));
  }

  // Le groupe d'une valeur : la liste avec recherche (« Aucun groupe » en tête).
  async #pick(value, fk) {
    const { t } = this.#host;
    const items = [{ value: '', label: t('an.vg.noGroup'), pinned: true }, ...flatten(this.#state).map(each => ({ value: each.id, label: each.label }))];
    const chosen = await pickFrom({ container: this.#host.container, inertTargets: this.#host.inertTargets, t, title: t('an.vg.pick', { value }), items,
      current: this.#state.assign.get(value) || '', none: t('an.vg.noneFound') });
    if (chosen !== null) { assignValue(this.#state, value, chosen); this.#paintValues(); }
    this.#focus(fk);
  }

  #save() {
    const why = problem(this.#state);
    if (why) { this.#say(this.#host.t(why)); return; }
    this.#done(true);
  }
}

// Ouvre la fenêtre des groupes ; rend les groupes à enregistrer dans le champ, ou null quand la personne renonce.
export const editValueGroups = (host, o) => new GroupsWindow(host, o).run();

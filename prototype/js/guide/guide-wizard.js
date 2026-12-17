// L'assistant « Nouveau guide » (module Guide, retour du porteur du 30/11 : « la partie démarche a encore des trucs pas fous sur l'interface et l'UX » ;
// choix : « Les deux » chantiers, dont créer le premier guide sans passer par un long formulaire). Une page : le nom du guide, l'annuaire d'où viennent les
// contacts ; tout le reste est posé par défaut (une table de démarches neuve, une colonne « Contact »), et la page dit mot pour mot ce que GFS ajoute au
// document : le bouton « Créer le guide » EST l'accord de la personne. Elle ne parle pas à Grist : elle rend { name, directory } (ou { advanced: true, name }
// pour passer au réglage complet, ou null quand la personne renonce) ; js/guide/guide-control.js écrit.

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { pickFrom } from '../ui/pick-window.js';
import { normalize } from '../ui/search.js';
import { fill } from './guide-fill.js';
import { chooser, formRow } from '../annuaire/annuaire-setup-shared.js';

export class GuideWizard {
  #o;
  #name;
  #directory;
  #start = '';
  #refs = {};

  // opts : { container, inertTargets(), t, taken: [noms déjà pris], directories: [{ row, name, table }], table (le nom de la table que GFS créerait),
  //   guidesExist
  //   (vrai : `GFS_Guides` est déjà là), writeBlock() -> texte ou null, directory (la ligne de l'annuaire proposé d'avance, facultatif) }
  constructor(opts) {
    this.#o = opts;
    this.#name = opts.t('gd.wiz.defaultName');
    // L'annuaire proposé d'avance (« Créer un guide… » depuis la fiche d'une personne), sinon le premier.
    const asked = opts.directories.find(each => String(each.row) === String(opts.directory));
    this.#directory = asked ? String(asked.row) : (opts.directories.length ? String(opts.directories[0].row) : '');
    let n = 2;
    while (opts.taken.some(each => normalize(each) === normalize(this.#name))) this.#name = `${opts.t('gd.wiz.defaultName')} ${n++}`;
  }

  // Ce que la personne a posé : le nom et l'annuaire (la question « Abandonner la saisie ? » ne vient que s'ils ont changé depuis l'ouverture).
  #snapshot() { return JSON.stringify([this.#name, this.#directory]); }

  #directoryOf() { return this.#o.directories.find(each => String(each.row) === this.#directory) || null; }

  async #chooseDirectory() {
    const { t, directories, container, inertTargets } = this.#o;
    const items = [{ value: '', label: t('gd.set.noDirectory'), glyph: 'x', hint: t('gd.set.noDirectoryHint') },
      ...directories.map(each => ({ value: String(each.row), label: each.name, glyph: 'annuaire', hint: each.table }))];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('gd.wiz.directory'), items, none: t('an.noneFound'), current: this.#directory });
    if (chosen !== null) { this.#directory = chosen; this.#paint(); }
  }

  // Ce que GFS ajoutera, dit mot pour mot.
  #plan() {
    const { t, table, guidesExist } = this.#o;
    const lines = [t('gd.wiz.doTable', { table }), t(this.#directory ? 'gd.wiz.doContactDirectory' : 'gd.wiz.doContactText'), t('gd.wiz.doTypes'),
      t('gd.wiz.doStarter')];
    if (!guidesExist) lines.push(t('gd.wiz.doGuides'));
    return h('div', { class: 'an-set-why gd-wiz-plan' }, h('div', null, h('p', { class: 'gd-wiz-lead' }, t('gd.wiz.willDo')),
      h('ul', { class: 'gd-wiz-list' }, ...lines.map(line => h('li', null, line))), h('p', { class: 'an-set-hint' }, t('gd.wiz.keep'))));
  }

  #problem() {
    const { t, taken, writeBlock } = this.#o;
    if (writeBlock && writeBlock()) return writeBlock();
    if (!this.#name.trim()) return t('gd.set.errName');
    return taken.some(each => normalize(each) === normalize(this.#name)) ? t('gd.set.errTaken') : '';
  }

  #paintState() {
    const problem = this.#problem();
    this.#refs.note.textContent = problem;
    this.#refs.note.classList.toggle('is-warn', Boolean(problem));
    this.#refs.save.setAttribute('aria-disabled', problem ? 'true' : 'false');
  }

  #paint() {
    const { t } = this.#o;
    const directory = this.#directoryOf();
    const kept = this.#refs.body.ownerDocument.activeElement;
    fill(this.#refs.body,
      formRow(`${t('gd.wiz.name')} *`, h('input', { type: 'text', class: 'an-set-input', value: this.#name, autocomplete: 'off', 'aria-label': t('gd.wiz.name'),
        dataset: { fk: 'wz-name' } })),
      formRow(t('gd.wiz.directory'), chooser(t, 'wz-directory', directory ? directory.name : '', { act: 'directory' }),
        t(this.#o.directories.length ? 'gd.wiz.directoryHint' : 'gd.wiz.directoryNone')),
      this.#plan());
    if (kept && kept.dataset && kept.dataset.fk) this.#refs.body.querySelector(`[data-fk="${kept.dataset.fk}"]`)?.focus({ preventScroll: true });
    this.#paintState();
  }

  // La fenêtre : rend { name, directory }, { advanced: true, name } ou null.
  run() {
    const { t } = this.#o;
    const refs = this.#refs = { body: h('div', { class: 'mod-body an-set-body gd-set-body' }),
      note: h('p', { class: 'mod-note an-set-note', 'aria-live': 'polite' }) };
    refs.save = h('button', { type: 'button', class: 'btn primary', 'aria-disabled': 'true', dataset: { fk: 'wz-create' } }, t('gd.wiz.create'));
    const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'wz-cancel' } }, t('an.set.cancel'));
    const advanced = h('button', { type: 'button', class: 'btn gd-wiz-adv', title: t('gd.wiz.advancedHint'), dataset: { fk: 'wz-advanced' } },
      t('gd.wiz.advanced'));
    const section = h('section', { class: 'mod an-set gd-set gd-wiz', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gd-wiz-title' },
      h('header', { class: 'mod-head' }, h('h2', { id: 'gd-wiz-title' }, t('gd.wiz.title'))), refs.body,
      h('footer', { class: 'mod-foot' }, advanced, refs.note, cancel, refs.save));
    this.#paint();
    this.#start = this.#snapshot();
    const guard = leaveGuard({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, dirty: () => this.#snapshot() !== this.#start });
    const { done, result } = openModal({ container: this.#o.container, section, inertTargets: this.#o.inertTargets, first: refs.body.querySelector('input'),
      cancel: null, keepOpen: () => guard.hold(() => done(null)) });
    refs.body.addEventListener('click', event => { if (event.target.closest('[data-act="directory"]')) void this.#chooseDirectory(); });
    refs.body.addEventListener('input', event => { if (event.target.dataset.fk === 'wz-name') { this.#name = event.target.value; this.#paintState(); } });
    const create = () => { if (refs.save.getAttribute('aria-disabled') !== 'true') done({ name: this.#name.trim(), directory: this.#directory }); };
    refs.save.addEventListener('click', create);
    section.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.dataset && event.target.dataset.fk === 'wz-name') { event.preventDefault(); create(); } });
    advanced.addEventListener('click', () => done({ advanced: true, name: this.#name.trim() }));
    cancel.addEventListener('click', () => guard.request(() => done(null)));
    return result;
  }
}

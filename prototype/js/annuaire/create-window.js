// La fenêtre courte qui crée un annuaire, un guide ou un répertoire (23/12, changement 11 de l'audit de l'interface : « un seul parcours », sur le modèle de
// « Nouveau guide » ; contrats 6.4, point 61) : un nom, un choix, la liste de ce qui sera créé, « Créer ». Tout le reste est derrière « Réglage avancé… ».
// « Créer » EST l'accord de la personne : ce qui s'ajoute au document est écrit au-dessus, une puce par table (`tablesPlan`, js/ui/ask-tables.js). Ici, ce que
// les trois ont en commun (le nom, le pied, le clavier, la question « Abandonner la saisie ? ») ; chacun dit ses lignes et son geste.

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { normalize } from '../ui/search.js';
import { formRow } from './annuaire-setup-shared.js';

// Le nom proposé, puis « … 2 », « … 3 » tant qu'il est pris.
export function freeName(base, taken) {
  const names = taken.map(each => normalize(each));
  let name = base;
  for (let n = 2; names.includes(normalize(name)); n += 1) name = `${base} ${n}`;
  return name;
}

// o : { container, inertTargets(), t, cls (la classe de la fenêtre), title, create (le mot du bouton), advancedHint, writeBlock() -> texte ou null,
//   name: { label, value (le nom proposé), empty, taken (les deux phrases d'un nom refusé), names: [les noms déjà pris] },
//   rows(win) -> les lignes sous le nom et la liste de ce qui sera créé, acts: { geste: (win) => … } (les boutons `data-act` des lignes),
//   problem() -> ce qui manque encore ('' quand rien), mark() -> ce que la personne a choisi, en texte (la question « Abandonner la saisie ? »),
//   touched (vrai : elle a déjà changé quelque chose avant d'arriver ici ; facultatif),
//   submit(nom) -> Promise (facultatif : l'écriture se fait dans la fenêtre, une erreur s'y lit sans rien perdre), failed(erreur) -> la phrase }
// Rend { name } ({ name, made } avec `submit`), { advanced: true, name, typed (vrai quand la personne a déjà écrit ou choisi quelque chose : le réglage complet
//   ne se ferme pas non plus sans le demander) }, ce que `win.leave` a donné, ou null quand la personne renonce.
export class CreateWindow {
  #o;
  #name;
  #typed = false;
  #busy = false;
  #error = '';
  #start = '';
  #refs = {};
  #guard;
  #done;

  constructor(o) { this.#o = o; this.#name = o.name.value; }

  get name() { return this.#name.trim(); }

  // Un autre nom proposé (le modèle a changé) : seulement tant que la personne n'a pas écrit le sien.
  suggest(name) {
    if (this.#typed) return;
    this.#name = name;
    this.#refs.input.value = name;
  }

  // La personne prend un choix qui s'ouvre dans une autre fenêtre : celle-ci se ferme avec `value` (la question d'abord, si un nom est tapé).
  leave(value) { this.#guard.request(() => this.#done(value)); }

  repaint() {
    const kept = this.#refs.rows.ownerDocument.activeElement;
    const key = kept && kept.dataset ? kept.dataset.fk : '';
    this.#refs.rows.replaceChildren(...this.#o.rows(this).filter(Boolean));
    if (key) this.#refs.rows.querySelector(`[data-fk="${key}"]`)?.focus({ preventScroll: true });
    this.#error = '';
    this.#paintState();
  }

  #snapshot() { return JSON.stringify([this.#name, this.#o.mark ? this.#o.mark() : '']); }

  get #touched() { return Boolean(this.#o.touched) || this.#snapshot() !== this.#start; }

  #problem() {
    const { name, problem, writeBlock } = this.#o;
    const blocked = writeBlock ? writeBlock() : '';
    if (blocked) return blocked;
    if (!this.name) return name.empty;
    if (name.names.some(each => normalize(each) === normalize(this.#name))) return name.taken;
    return problem ? problem() : '';
  }

  #paintState() {
    const problem = this.#problem();
    const { note, save } = this.#refs;
    note.textContent = this.#error || problem;
    note.classList.toggle('is-warn', Boolean(this.#error || problem));
    save.setAttribute('aria-disabled', problem || this.#busy ? 'true' : 'false');
  }

  async #create() {
    const { submit, failed } = this.#o;
    if (this.#problem() || this.#busy) return;
    if (!submit) { this.#done({ name: this.name }); return; }
    this.#busy = true;
    this.#error = '';
    this.#paintState();
    try {
      const made = await submit(this.name);
      this.#done({ name: this.name, made });
    } catch (error) {
      this.#busy = false;
      this.#error = failed(error);
      this.#paintState();
    }
  }

  #build() {
    const { t, cls, title, create, advancedHint, name } = this.#o;
    const button = (kind, fk, label, more = {}) => h('button', { type: 'button', class: kind, dataset: { fk }, ...more }, label);
    const input = h('input', { type: 'text', class: 'an-set-input', value: this.#name, autocomplete: 'off', 'aria-label': name.label,
      dataset: { fk: 'wz-name' } });
    const refs = this.#refs = { input, rows: h('div', { class: 'an-new-rows' }), note: h('p', { class: 'mod-note an-set-note', 'aria-live': 'polite' }),
      save: button('btn primary', 'wz-create', create), cancel: button('btn', 'wz-cancel', t('an.set.cancel')),
      advanced: button('btn an-new-adv', 'wz-advanced', t('new.advanced'), { title: advancedHint }) };
    return h('section', { class: `mod an-set an-new ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-new-title' },
      h('header', { class: 'mod-head' }, h('h2', { id: 'an-new-title' }, title)),
      h('div', { class: 'mod-body an-set-body' }, formRow(`${name.label} *`, input), refs.rows),
      h('footer', { class: 'mod-foot' }, refs.advanced, refs.note, refs.cancel, refs.save));
  }

  run() {
    const { container, inertTargets, t, acts = {} } = this.#o;
    const section = this.#build();
    const { input, rows, save, cancel, advanced } = this.#refs;
    this.repaint();
    this.#start = this.#snapshot();
    this.#guard = leaveGuard({ container, inertTargets, t, dirty: () => this.#touched, busy: () => this.#busy });
    const { done, result } = openModal({ container, section, inertTargets, first: input, cancel: null, keepOpen: () => this.#guard.hold(() => done(null)) });
    this.#done = done;
    rows.addEventListener('click', event => {
      const act = event.target.closest('[data-act]')?.dataset.act;
      if (act && acts[act] && !this.#busy) void acts[act](this);
    });
    input.addEventListener('input', () => { this.#name = input.value; this.#typed = true; this.#error = ''; this.repaint(); });
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); void this.#create(); } });
    save.addEventListener('click', () => void this.#create());
    advanced.addEventListener('click', () => { if (!this.#busy) done({ advanced: true, name: this.name, typed: this.#touched }); });
    cancel.addEventListener('click', () => this.#guard.request(() => done(null)));
    return result;
  }
}

export const createWindow = o => new CreateWindow(o).run();

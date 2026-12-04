// Les flèches « précédent / suivant » (demande du porteur, 04/12 ; contrats 5.2, point 7 et 6.4, point 18) : ce qui relie l'historique des endroits
// (js/broker/place-history.js) au reste de GFS. Il apprend où la personne est par `note` (la reprise après un rechargement le lui dit à chaque changement :
// js/broker/resume.js), la garde sur l'onglet (`sessionStorage`, jamais dans le document, tant que « Rouvrir au rechargement » est allumé), et la ramène
// à un endroit par `back`, `forward` ou `goTo`, avec ce que la reprise sait déjà faire : rouvrir le fichier (un fichier disparu, caché par une règle ou dont
// l'app n'est plus là est dit, comme au rechargement) ou montrer l'explorateur au même endroit (un dossier disparu ramène au dossier du dessus).
//
// `hold()` : une ouverture de fichier passe par des états de passage (l'explorateur qui se ferme alors que l'app montre encore l'ancien fichier) : tant qu'une
// ouverture ou une flèche est en route, rien ne s'ajoute ; à la fin, l'endroit où la personne est se note une fois (`sync`).
//
// `c` : le contrôleur (js/controller.js), qui donne `identity`, `locale`, `explorer`, `lockOf`, `refreshFiles`, `openings.openFile`, `showExplorer`,
// `notice`, `t`. `sync` : de quoi relire où la personne est (`Resume.sync`).

import { PlaceHistory, HISTORY_PREFIX } from './place-history.js';
import { MEMORY_PREFIX, decide } from './resume-place.js';

// La clé de l'historique sur l'onglet, d'après celle du souvenir de la reprise (même document, même table).
export const historyKeyOf = memoryKey => (memoryKey ? `${HISTORY_PREFIX}${memoryKey.slice(MEMORY_PREFIX.length)}` : null);

export class PlaceMoves {
  #c;
  #sync;
  #history = new PlaceHistory();
  #store = null; // { read(), write(texte | null) } sur l'onglet, ou null (rien ne se garde)
  #last = null; // le texte écrit : un changement qui n'en est pas un n'écrit rien
  #held = 0;
  #busy = false;
  #listeners = [];

  constructor(c, sync = () => {}) {
    this.#c = c;
    this.#sync = sync;
  }

  get canBack() { return this.#history.canBack; }

  get canForward() { return this.#history.canForward; }

  // Une flèche est en route : la personne attend que l'endroit s'affiche.
  get busy() { return this.#busy; }

  // listener() : appelé quand une flèche change d'état (la liste, le curseur, ou une flèche en route) ; rend de quoi s'en désabonner.
  onChange(listener) {
    this.#listeners.push(listener);
    return () => { this.#listeners = this.#listeners.filter(known => known !== listener); };
  }

  #emit() { for (const listener of [...this.#listeners]) listener(); }

  // Où l'historique se garde : `store` (sur l'onglet), ou `null` (le choix « Rouvrir au rechargement » est coupé : ce qui était gardé est effacé, la liste vit
  // dans la page seulement).
  keep(store) {
    if (this.#store && this.#store !== store) this.#store.write(null);
    this.#store = store;
    this.#last = null;
    this.#save();
  }

  // Au démarrage, une fois l'arrivée faite : reprend la liste gardée par l'onglet (celle de la même personne seulement).
  restore() {
    const text = this.#store ? this.#store.read() : null;
    if (text && this.#history.restore(text, this.#who)) this.#emit();
  }

  get #who() { return this.#c.identity || ''; }

  // Sans endroit, rien n'est écrit (et ce qu'un onglet gardait n'est pas écrasé avant d'être repris : `restore`).
  #save() {
    if (!this.#store) return;
    const text = this.#history.entries.length ? this.#history.serialize(this.#who) : null;
    if (text === this.#last) return;
    this.#last = text;
    this.#store.write(text);
  }

  // La personne est à cet endroit (l'enregistrement de la reprise) : il s'ajoute s'il est nouveau. Rien tant qu'une ouverture ou une flèche est en route.
  note(record) {
    if (this.#held) return;
    if (this.#history.note(record)) { this.#save(); this.#emit(); }
  }

  // Une ouverture commence : rend ce qui la termine (`release()`, une fois) ; à la dernière, l'endroit où la personne est se note.
  hold() {
    this.#held++;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.#held--;
      if (!this.#held) this.#sync();
    };
  }

  // Les endroits, du plus récent au plus ancien : [{ index, record, current }] (`current` : celui où la personne est).
  list() {
    const { entries, cursor } = this.#history;
    return entries.map((record, index) => ({ index, record, current: index === cursor })).reverse();
  }

  back() { return this.#step(-1); }

  forward() { return this.#step(1); }

  #step(delta) {
    const next = this.#history.peek(delta);
    return next ? this.goTo(next.index) : Promise.resolve(false);
  }

  // Rend la promesse de `true` quand la personne est arrivée à l'endroit de ce rang. Une flèche à la fois : une seconde, pendant qu'une première est en route,
  // ne fait rien.
  async goTo(index) {
    const record = this.#history.entries[index];
    if (this.#busy || !record) return false;
    this.#busy = true;
    this.#emit();
    const release = this.hold();
    try {
      return await this.#arrive(index, record);
    } finally {
      release();
      this.#busy = false;
      this.#save();
      this.#emit();
    }
  }

  async #arrive(index, record) {
    const c = this.#c;
    // Un fichier se vérifie dans la liste du moment (une app lancée sur un numéro qui n'existe plus ouvre une page blanche) ; un dossier, dans la liste qu'on a
    // déjà, sauf si la page n'en a encore rien lu.
    if (record.lieu === 'fichier' || c.explorer.files.length === 0) await c.refreshFiles({ quiet: true });
    const outcome = decide(record, { who: this.#who, files: c.explorer.files, folders: c.explorer.folders, locale: c.locale, lockOf: file => c.lockOf(file) });
    if (outcome.kind === 'file') {
      if (!(await c.openings.openFile(outcome.file))) return false; // refusé, ou annulé dans l'app : la personne reste où elle était
      this.#history.moveTo(index);
      return true;
    }
    if (outcome.kind === 'place') {
      c.explorer.goTo(outcome.place);
      c.showExplorer();
      this.#history.replace(index, { ...record, ...outcome.place });
      this.#history.moveTo(index);
      return true;
    }
    if (outcome.kind === 'missing') {
      c.notice(c.t(`resume.${outcome.why}`, { name: outcome.name || c.t('ex.untitled') }));
      if (outcome.why === 'gone') this.#history.remove(index);
      return false;
    }
    c.notice(c.t('pl.unavailable'));
    return false;
  }
}

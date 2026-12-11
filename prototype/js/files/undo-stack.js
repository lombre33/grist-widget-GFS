// La pile d'annulation de l'explorateur (demande du porteur, 04/11 : « Ctrl+Z doit aussi faire revenir un fichier supprimé, et plus globalement toutes les
// modifications : renommage, déplacement, etc. » ; puis, à sa carte du même jour, « Oui, au clavier seulement » : Ctrl+Y et Ctrl+Maj+Z rétablissent). Chaque
// geste de l'explorateur qui a abouti dépose ici de quoi se défaire (`push`) ; Ctrl+Z (ou ⌘+Z) défait le dernier, puis l'avant-dernier : un geste par appui,
// dans l'ordre inverse. Défaire écrit comme le geste d'origine (le rangement, le nom, la corbeille) ; ce que l'annulation écrit dépose à son tour de quoi la
// défaire, mais **dans la pile du rétablissement** : Ctrl+Y (ou Ctrl+Maj+Z) refait le geste qu'on vient de défaire, et ce que le rétablissement écrit retourne
// dans la pile des annulations (Ctrl+Z, Ctrl+Y, Ctrl+Z ne tournent pas en rond : chaque appui avance d'un cran). **Un geste neuf vide la pile du
// rétablissement** (ce qu'on avait défait ne se refait plus : l'état a changé). Les gestes qui ne s'annulent pas (supprimer pour de bon, vider la corbeille :
// la fenêtre le dit avant) n'y déposent rien. Les piles vivent autant que la page (elles survivent à la fermeture de l'explorateur : on peut revenir de l'app
// et défaire) ; chaque annulation ou rétablissement relit l'état d'aujourd'hui et le dit quand le fichier n'est plus là ou a changé entre-temps, au lieu
// d'écrire à l'aveugle.

const LIMIT = 50; // les gestes gardés, dans chaque pile : les plus anciens s'oublient
const REASON_MAX = 120;

const keep = (list, entry) => { list.push(entry); if (list.length > LIMIT) list.shift(); };

export class UndoStack {
  #opts;
  #done = []; // les gestes à défaire (Ctrl+Z), le dernier en dernier
  #undone = []; // les gestes défaits, à refaire (Ctrl+Y)
  #mode = null; // 'undo' ou 'redo' pendant qu'une annulation ou un rétablissement écrit, sinon null
  #waiting = false; // une annulation ou un rétablissement attend les écritures en route
  #collect = null; // un geste sur plusieurs fichiers est en cours (`grouped`) : { mode, parts, outer }, ce qui se dépose y est rangé au lieu de la pile

  // opts : { t, notice(texte), settle?() -> Promise } ; `settle` : rendue quand les écritures parties sont finies (un geste affiché d'avance ne dépose de quoi
  //   se défaire qu'une fois écrit : Ctrl+Z, juste après lui, l'attend)
  constructor(opts) { this.#opts = opts; }

  get size() { return this.#done.length; }

  get redoSize() { return this.#undone.length; }

  // Dépose de quoi défaire le geste qui vient d'aboutir : `entry.run()` rend la phrase qui dit ce qui est revenu (déjà traduite), ou rien quand le geste l'a
  // dite lui-même (la corbeille), ou `{ said, again: true }` quand rien n'a pu se faire mais que cela pourra plus tard (l'app qui doit être ouverte : la phrase
  // le dit, et le geste reste à défaire). Pendant une annulation, ce qui est déposé est de quoi la refaire (pile du rétablissement) ; pendant un
  // rétablissement, de quoi le défaire de nouveau ; un geste neuf vide la pile du rétablissement.
  push(entry) { this.#put(entry, this.#mode); }

  // Où ira ce qui se dépose à cet instant, pour un geste qui dépose plus tard (une écriture qui s'affiche d'avance) : la pile aura peut-être changé de mode
  // quand il aboutira. Rend la fonction qui dépose.
  later() {
    const mode = this.#mode;
    return entry => this.#put(entry, mode);
  }

  #put(entry, mode) {
    if (this.#collect && this.#collect.mode === mode) { this.#collect.parts.push(entry); return; }
    if (mode === 'undo') { keep(this.#undone, entry); return; }
    keep(this.#done, entry);
    if (mode === null) this.#undone = [];
  }

  clear() { this.#done = []; this.#undone = []; }

  // Un geste sur plusieurs fichiers (demande du porteur, 08/12 : choisir plusieurs fichiers) : `run` les fait, et tout ce que chaque fichier dépose pour se
  // défaire, pendant `run` et jusqu'à ce que les écritures parties soient finies (`settle` : un geste affiché d'avance ne dépose qu'une fois écrit), se range
  // en UNE entrée. Un seul Ctrl+Z défait tout le geste, un seul Ctrl+Y le refait. Un fichier qui n'a rien déposé (refus, geste qui ne s'annule pas) n'est pas
  // dans l'entrée ; sans aucun dépôt, la pile ne bouge pas. Un seul dépôt : l'entrée est celle-là même.
  async grouped(run) {
    const group = this.#openGroup();
    try {
      return await run();
    } finally {
      try { if (this.#opts.settle) await this.#opts.settle(); } catch (error) { /* une écriture qui échoue l'a dit : les dépôts arrivés suffisent */ }
      this.#closeGroup(group);
    }
  }

  #openGroup() {
    const group = { mode: this.#mode, parts: [], outer: this.#collect };
    this.#collect = group;
    return group;
  }

  #closeGroup(group) {
    this.#collect = group.outer;
    if (group.parts.length) this.#put(this.#compose(group.parts), group.mode);
  }

  // Une entrée qui rejoue les parties l'une après l'autre. Ce que chaque partie dépose en se jouant se range à son tour en une entrée (le rétablissement du
  // geste entier) ; une partie qui doit attendre (`again`) reste dans l'entrée, que la pile garde ; une erreur n'arrête pas les autres, elle est relevée à la
  // fin.
  #compose(parts) {
    if (parts.length === 1) return parts[0];
    const entry = {
      parts,
      run: async () => {
        const group = this.#openGroup();
        const said = [];
        const later = [];
        let failure = null;
        try {
          for (const part of entry.parts) {
            try {
              const done = await part.run();
              if (done && done.again) later.push(part);
              const text = done && typeof done === 'object' ? done.said : done;
              if (text) said.push(text);
            } catch (error) {
              failure = failure || error;
            }
          }
        } finally {
          // les parties qui rejouent un geste affiché d'avance (la corbeille) déposent une fois leur écriture finie : l'entrée les attend, comme `grouped`
          try { if (this.#opts.settle) await this.#opts.settle(); } catch (error) { /* une écriture qui échoue l'a dit : les dépôts arrivés suffisent */ }
          this.#closeGroup(group);
        }
        entry.parts = later;
        if (failure) throw failure;
        const sentence = said.join(' ');
        return later.length ? { said: sentence, again: true } : (sentence || undefined);
      },
    };
    return entry;
  }

  // Ctrl+Z : défait le dernier geste. Un seul à la fois (un second appui pendant l'écriture est ignoré). Rend true quand il y avait quelque chose à défaire.
  undo() { return this.#replay('undo'); }

  // Ctrl+Y ou Ctrl+Maj+Z : refait le dernier geste défait.
  redo() { return this.#replay('redo'); }

  async #replay(kind) {
    const { t, notice, settle } = this.#opts;
    if (this.#mode || this.#waiting) return false;
    if (settle) {
      this.#waiting = true;
      try { await settle(); } finally { this.#waiting = false; }
    }
    const from = kind === 'undo' ? this.#done : this.#undone;
    const entry = from.pop();
    if (!entry) { notice(t(`${kind}.nothing`)); return false; }
    this.#mode = kind;
    try {
      await this.#play(kind, entry, from);
    } finally {
      this.#mode = null;
    }
    return true;
  }

  // Joue le geste : ce qu'il dit se dit ; un geste à refaire en plusieurs fois (`again`) reste sur sa pile ; un échec se dit avec sa raison (et s'écrit, sauf
  // un échec prévu).
  async #play(kind, entry, from) {
    const { t, notice } = this.#opts;
    try {
      const done = await entry.run();
      const said = done && typeof done === 'object' ? done.said : done;
      if (done && done.again) keep(from, entry);
      if (said) notice(said);
    } catch (error) {
      if (!(error && error.expected)) console.warn(`GFS : ${kind === 'undo' ? 'l’annulation' : 'le rétablissement'} a échoué`, error);
      notice(t(`${kind}.failed`, { reason: String((error && error.message) || error).slice(0, REASON_MAX) }));
    }
  }
}

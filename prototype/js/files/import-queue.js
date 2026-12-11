// La liste d'import (demande du porteur, 30/11 : « bien liste d'import comme sur Gdrive, et ça upload au fur et à mesure ») : les fichiers déposés dans
// l'explorateur (js/explorer/explorer-drop.js) attendent leur tour et partent un par un, dans l'ordre du dépôt. Chacun passe par « en attente », « envoi » puis
// « importé », « ignoré » (la personne renonce au nom pris) ou « échec » (la phrase dit pourquoi) ; un fichier refusé dès le dépôt (un dossier, un format que
// personne ne reçoit) y entre déjà en échec, pour que la liste dise tout. La file ne sait rien d'un PDF : le travail est celui que `run` fait, et la liste de
// l'explorateur (js/explorer/import-list.js) ne fait que la montrer. Elle ne dépend pas de l'explorateur ouvert : fermé, l'envoi continue.

export class ImportQueue {
  #run;
  #items = [];
  #listeners = new Set();
  #next = 1;
  #running = false;
  #batch = {};
  #now;

  // opts : { run(item, batch, report) -> Promise<{ state: 'done' | 'skipped' | 'failed', how?, name?, text?, warning? }> (js/explorer/import-work.js) ; `batch`
  //   est le même objet pour tout le lot : la réponse retenue à « Faire pareil pour les suivants » y reste, et `more` dit si d'autres fichiers attendent ;
  //   `report({ key, vars?, percent? })` dit où en est le fichier (la phrase `key` de la liste, et `percent` de 0 à 100 quand l'envoi se mesure : sans lui,
  //   la barre de la liste tourne sans dire de nombre) ; now() -> millisecondes (l'heure du départ de chaque fichier) }
  constructor({ run, now = () => Date.now() }) {
    this.#run = run;
    this.#now = now;
  }

  // La liste, copiée : { id, name, folder, state: 'waiting' | 'sending' | 'done' | 'skipped' | 'failed', since (l'heure du départ, tant que le fichier part),
  // step ({ key, vars } : l'étape que `run` a dite, tant que le fichier part), percent (0 à 100, ou null quand l'étape ne se mesure pas), how ('added',
  // 'replaced', 'copied' ; 'cancelled' pour un fichier qui n'est pas parti), finalName (le nom gardé), text (pourquoi un fichier a échoué), help (le bouton
  // d'un échec : { label (la clé du mot), accept (les extensions d'un autre fichier) ou entry (l'article « Importer » à ouvrir) }, « Jamais d'impasse »),
  // warning (le rangement qui a échoué) } pour chaque fichier.
  get items() { return this.#items.map(({ file, entry, legacy, ...shown }) => shown); }

  // Un fichier est en attente ou part.
  get busy() { return this.#items.some(item => item.state === 'waiting' || item.state === 'sending'); }

  // La liste change (un fichier de plus, un envoi qui part ou finit) : `listener()`. Rend de quoi cesser d'écouter.
  onChange(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  // Des fichiers déposés dans `folder` : `planned` : [{ file, entry, reason, help, legacy }], `reason` (et son bouton `help`) quand le fichier est refusé
  // d'avance, `legacy` quand son nom annonce un ancien format d'Office dont `run` lit les premiers octets (js/files/legacy-formats.js). Une nouvelle liste
  // commence quand la précédente est finie (les fichiers finis disparaissent) ; sinon les fichiers s'ajoutent à la suite.
  add(planned, folder) {
    if (!this.busy) this.#items = [];
    for (const { file, entry, reason, help, legacy } of planned) {
      this.#items.push({ id: this.#next++, name: file.name, folder, file, entry, legacy, state: reason ? 'failed' : 'waiting', text: reason || '',
        ...(help ? { help } : {}) });
    }
    this.#emit();
    void this.#pump();
  }

  // Les fichiers qui attendent encore ne partiront pas ; celui qui part finit. Rend le nombre de fichiers retirés de la file.
  cancelWaiting() {
    const waiting = this.#items.filter(item => item.state === 'waiting');
    for (const item of waiting) { item.state = 'skipped'; item.how = 'cancelled'; }
    if (waiting.length) this.#emit();
    return waiting.length;
  }

  // La personne ferme la liste : seuls les fichiers finis s'oublient.
  clear() {
    if (this.busy) return;
    this.#items = [];
    this.#emit();
  }

  async #pump() {
    if (this.#running) return;
    this.#running = true;
    try {
      for (let item = this.#waiting(); item; item = this.#waiting()) {
        Object.assign(item, { state: 'sending', since: this.#now(), step: null, percent: null });
        this.#batch.more = this.#items.some(other => other.state === 'waiting');
        this.#emit();
        await this.#work(item);
        this.#emit();
      }
    } finally {
      this.#running = false;
      this.#batch = {};
    }
  }

  #waiting() { return this.#items.find(item => item.state === 'waiting') || null; }

  // Ce que `run` dit de l'étape d'un fichier qui part ; une étape dite après la fin du fichier (une app qui répond tard) n'est pas gardée. La liste n'est
  // redessinée que si ce qu'elle montre change.
  #report(item, { key, vars = {}, percent = null }) {
    if (item.state !== 'sending' || typeof key !== 'string') return;
    const value = Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent))) : null;
    const seen = item.step;
    if (seen && seen.key === key && item.percent === value && JSON.stringify(seen.vars) === JSON.stringify(vars)) return;
    Object.assign(item, { step: { key, vars }, percent: value });
    this.#emit();
  }

  async #work(item) {
    try {
      const done = await this.#run(item, this.#batch, update => this.#report(item, update || {}));
      Object.assign(item, { state: done.state, how: done.how, finalName: done.name, text: done.state === 'failed' ? done.text : '', warning: done.warning ||
        '', ...(done.state === 'failed' && done.help ? { help: done.help } : {}) });
    } catch (error) {
      console.warn('GFS : un fichier de la liste d’import n’a pas pu être traité', error);
      Object.assign(item, { state: 'failed', text: String((error && error.message) || error).slice(0, 120) });
    }
    item.file = null; // le fichier lu n'a plus à être gardé en mémoire
    for (const key of ['since', 'step', 'percent']) delete item[key];
  }

  #emit() { for (const listener of this.#listeners) listener(); }
}

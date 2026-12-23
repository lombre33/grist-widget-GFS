// La console Python (lot 2, contrats 6.4 point 52) : le moteur dans son cadre isolé (js/console/python-frame.js), ce que le script lit
// (js/console/python-read.js) et ce qu'il propose (js/console/console-python-plan.js). Un script LIT les tables et PROPOSE ; rien n'est écrit avant le clic
// « Appliquer » de la personne (décision du porteur du 23/12 : « seulement sur ton geste »), après un aperçu, sous un plafond de lignes, avec un journal et un
// retour en arrière. Le moteur ne se charge qu'à la première ouverture du volet (Pyodide pèse une dizaine de Mo, mis en cache ensuite par le navigateur) ;
// « Arrêter » le détruit, le lancement suivant en bâtit un neuf. Aucune table n'est créée, rien ne reste que le texte du script, sur l'onglet
// (`sessionStorage`).

import { PythonFrame, PythonError, FRAME_PAGE } from './python-frame.js';
import { readTable, schemaText } from './python-read.js';
import { previewPython, applyPython, parseChanges } from './console-python-plan.js';
import { readSchema } from './console-schema.js';

const FRAME_URL = new URL(FRAME_PAGE, import.meta.url).href;

export class PythonConsole {
  #o;
  #frame = null;
  #runs = 0; // le numéro du dernier lancement : un plus ancien qui finit après ne montre rien
  #pending = null; // l'aperçu que la personne regarde : { text, code, plan }

  // opts : { pane() -> le volet (ou rien quand la fenêtre est fermée), t, lang() -> 'fr' | 'en', doc (la page), container (où le cadre se pose), port ({ doc
  //   }),
  //   sql, denied, apply, now, writeOpts() -> ce qu'il faut pour lire et écrire sans passer par la page, journal (js/console/console-journal.js),
  //   frame? (fabrique de cadre, pour les essais) }
  constructor(opts) { this.#o = opts; }

  get busy() { return this.#frame !== null && this.#frame.busy; }

  // Le volet s'ouvre : le moteur commence à charger (sans rien lancer), pour que le premier script n'attende pas.
  warm() { this.#engine().ready.catch(() => {}); }

  #engine() {
    if (this.#frame) return this.#frame;
    const frame = this.#o.frame ? this.#o.frame(FRAME_URL) : new PythonFrame({ doc: this.#o.doc, url: FRAME_URL });
    frame.onStatus(phase => this.#phase(frame, phase));
    this.#frame = frame;
    this.#o.container.append(frame.element);
    this.#phase(frame, frame.phase || 'script');
    frame.ready.then(() => { if (this.#frame === frame && this.#pane) this.#pane.setState('idle'); }, () => {});
    return frame;
  }

  get #pane() { return this.#o.pane(); }

  #phase(frame, phase) {
    if (this.#frame !== frame || !this.#pane) return;
    if (!frame.busy) this.#pane.setState(phase === 'ready' ? 'idle' : 'loading', phase);
  }

  #drop() {
    if (!this.#frame) return;
    this.#frame.close();
    this.#frame = null;
  }

  // « Arrêter » : le moteur est détruit (un script qui boucle ne s'interrompt pas autrement) ; le prochain « Lancer » en recharge un.
  stop() {
    const pane = this.#pane;
    this.#runs += 1;
    this.#drop();
    this.#pending = null;
    if (pane) { pane.setState('idle'); pane.setStatus(this.#o.t('cs.py.stopped')); pane.showResult({ state: 'idle' }); }
  }

  // La fenêtre se ferme : un script qui tourne s'arrête, le moteur s'en va. Le texte du script est déjà gardé (chaque caractère part au contrôleur).
  close() {
    this.#runs += 1;
    this.#drop();
    this.#pending = null;
  }

  // « Lancer » : le script part dans le moteur avec les tables du document ; ce qu'il écrit se montre au fil de l'eau ; ce qu'il propose se contrôle, se relit
  // dans le document tel qu'il est maintenant, et se montre en aperçu.
  async run(code) {
    const pane = this.#pane;
    if (!pane || this.busy) return;
    const { t } = this.#o;
    if (code.trim() === '') { pane.showResult({ ok: false, problem: 'empty', detail: '' }); return; }
    const run = ++this.#runs;
    this.#pending = null;
    pane.clearOutput();
    const frame = this.#engine();
    let schema;
    try {
      schema = (await readSchema(this.#o.port.doc)).filter(table => table.columns.length);
      await frame.ready;
    } catch (error) {
      this.#failed(run, error);
      return;
    }
    if (run !== this.#runs || !this.#pane) return;
    pane.setState('running');
    const started = (this.#o.now || Date.now)();
    try {
      const reply = await frame.run({ code, schema: schemaText(schema), lang: this.#o.lang(), onOutput: line => this.#pane &&
        this.#pane.addOutput(line.stream, line.text),
        read: table => readTable(table, { ...this.#o.writeOpts(), schema: async () => schema, t }) });
      if (run !== this.#runs || !this.#pane) return;
      this.#pane.setState('idle');
      await this.#finish(reply, run, code, ((this.#o.now || Date.now)() - started) / 1000);
    } catch (error) {
      this.#failed(run, error);
    }
  }

  #failed(run, error) {
    if (run !== this.#runs || !this.#pane) return;
    const pane = this.#pane;
    pane.setState('idle');
    if (error instanceof PythonError && error.kind === 'closed') return;
    if (error instanceof PythonError) {
      this.#drop();
      pane.showResult({ ok: false, problem: error.kind === 'busy' ? 'busy' : 'library', detail: error.which, python: true });
      return;
    }
    console.warn('GFS : le script Python n\'a pas pu partir', error && error.message);
    pane.showResult({ ok: false, problem: 'failed', detail: String((error && error.message) || error).slice(0, 200) });
  }

  // Le script a fini : une erreur de Python se lit sous sa sortie ; ce qu'il propose devient un aperçu.
  async #finish(reply, run, code, seconds) {
    const pane = this.#pane;
    const { t } = this.#o;
    if (!reply.ok) {
      pane.addOutput('stderr', reply.error || t('cs.py.failedrun'));
      pane.setStatus(t('cs.py.failedrun'));
      return;
    }
    const parsed = parseChanges(reply.changes);
    if (parsed.ok && parsed.changes.length === 0) { pane.setStatus(`${t('cs.py.done', { s: seconds.toFixed(1) })} ${t('cs.py.nochange')}`); return; }
    pane.setStatus(t('cs.py.done', { s: seconds.toFixed(1) }));
    pane.showResult({ state: 'running' });
    const result = await previewPython(reply.changes, this.#o.writeOpts());
    if (run !== this.#runs || !this.#pane) return;
    if (result.ok) this.#pending = { text: reply.changes, code, plan: result.plan };
    this.#show(result.ok ? { state: 'preview', plan: result.plan } : { ...result, python: true });
  }

  // Ce que le volet montre ; le pied de la fenêtre dit sa phrase.
  #show(result) {
    const note = this.#pane.showResult(result);
    this.#o.say(note);
  }

  // « Appliquer » : les lignes se relisent, se comparent à l'aperçu, puis UN envoi à Grist.
  async apply() {
    const pending = this.#pending;
    if (!pending || !this.#pane) return;
    const run = ++this.#runs;
    this.#pending = null;
    this.#pane.showResult({ state: 'running' });
    const result = await applyPython(pending.text, pending.code, pending.plan, this.#o.writeOpts());
    if (run !== this.#runs || !this.#pane) return;
    this.#show(result.ok ? { state: 'applied', entry: this.#o.journal.add(result.entry) } : { ...result, python: true });
  }

  // Le journal prend la place de l'aperçu : il n'y a plus de bouton « Appliquer », rien ne reste à appliquer.
  forget() { this.#pending = null; }

  discard() {
    this.#pending = null;
    this.#runs += 1;
    if (this.#pane) this.#pane.showResult({ state: 'idle' });
    this.#o.say('');
  }
}

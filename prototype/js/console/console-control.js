// La console de GFS (demande du porteur du 23/12 : « une console Python et pareil en SQL » ; décision du porteur le même jour : « interne à GFS », sans nouveau
// dépôt). Lot 1 : la console SQL en lecture. Elle tient la fenêtre (js/console/console-window.js), la lecture des tables du document
// (js/console/console-schema.js) et l'exécution d'une requête (js/console/console-sql.js : la garde, puis `GET /sql` avec le jeton que la page a déjà appris).
// Le module ne se charge qu'au premier clic sur son bouton (js/shell/console-entry.js) : GFS ne paie rien tant que la personne n'ouvre pas la console. Elle ne
// crée aucune table, n'écrit rien dans le document, ne garde rien que le texte de la requête, sur l'onglet (`sessionStorage`) : aucun texte tapé ne se perd,
// même quand la fenêtre se ferme ou que la page se recharge.

import { ConsoleWindow } from './console-window.js';
import { readSchema } from './console-schema.js';
import { runStatement } from './console-sql.js';
import { isWrite } from './console-guard.js';
import { previewWrite, applyWrite, undoWrite } from './console-write.js';
import { Journal } from './console-journal.js';
import { tsvOf, csvOfResult } from './console-export.js';
import { copyText } from '../annuaire/annuaire-copy.js';
import { saveText } from '../apps/dependencies-export.js';
import { keyStore } from '../shell/stored-choice.js';

export const DRAFT_KEY = 'gfs.console.sql';

export class ConsoleControl {
  #o;
  #window;
  #store;
  #draft;
  #last = null; // le dernier résultat réussi : « Copier » et « CSV » le prennent
  #runs = 0; // le numéro de la dernière exécution lancée : une plus ancienne qui finit après ne montre rien
  #reads = 0;
  #pending = null; // l'aperçu que la personne regarde : { text, plan }, avant qu'elle clique « Appliquer »
  #journal;

  // opts : { port ({ doc }), container, t, inertTargets(), sql(statement, writable), denied(), apply(actions), notice(texte), win?, now? }
  constructor(opts) {
    this.#o = opts;
    this.#store = keyStore(opts.win || window, DRAFT_KEY, 'sessionStorage');
    this.#draft = this.#store.read() || '';
    this.#journal = new Journal(opts.win || window);
    this.#window = new ConsoleWindow({ container: opts.container, t: opts.t, inertTargets: opts.inertTargets, draft: () => this.#draft,
      onDraft: text => this.#keep(text),
      onRun: text => void this.#run(text), onApply: () => void this.#apply(), onDiscard: () => this.#discard(), onUndo: id => void this.#undo(id),
      onJournal: () => this.#showJournal(), onCopy: () => void this.#copy(), onCsv: () => this.#save(), onClose: () => {} });
  }

  get window() { return this.#window; }

  relocalize() { this.#window.relocalize({ t: this.#o.t }); }

  // Ouvre la console ; les tables se relisent à chaque ouverture (elles ont pu changer depuis).
  async open() {
    if (!this.#window.isOpen) this.#window.open();
    await this.#readSchema();
  }

  // Chaque caractère est gardé : en mémoire d'abord, sur l'onglet si le navigateur le veut bien.
  #keep(text) {
    this.#draft = text;
    this.#store.write(text === '' ? null : text);
  }

  async #readSchema() {
    const reading = ++this.#reads;
    this.#window.showSchema({ state: 'loading', tables: [] });
    try {
      const tables = await readSchema(this.#o.port.doc);
      if (reading === this.#reads) this.#window.showSchema({ state: tables.length ? 'ready' : 'none', tables });
    } catch (error) {
      console.warn('GFS : la console ne lit pas les tables du document', error && error.message);
      if (reading === this.#reads) this.#window.showSchema({ state: 'failed', tables: [] });
    }
  }

  // Ce qu'il faut pour lire et écrire sans passer par la page : les tables de Grist, `GET /sql`, les actions.
  #writeOpts() {
    const { port, sql, denied, apply, now } = this.#o;
    return { schema: () => readSchema(port.doc), sql, denied, apply, now };
  }

  async #run(text) {
    const run = ++this.#runs;
    this.#last = null;
    this.#pending = null;
    this.#window.showResult({ state: 'running' });
    if (isWrite(text)) { await this.#preview(text, run); return; }
    const result = await runStatement(text, { sql: this.#o.sql, denied: this.#o.denied, now: this.#o.now });
    if (run !== this.#runs || !this.#window.isOpen) return;
    if (result.ok) this.#last = result;
    this.#window.showResult(result);
  }

  // Un `INSERT`, `UPDATE` ou `DELETE` : l'aperçu seulement. Rien n'est écrit avant « Appliquer » (js/console/console-write.js).
  async #preview(text, run) {
    const result = await previewWrite(text, this.#writeOpts());
    if (run !== this.#runs || !this.#window.isOpen) return;
    if (result.ok) this.#pending = { text, plan: result.plan };
    this.#window.showResult(result.ok ? { state: 'preview', plan: result.plan } : result);
  }

  async #apply() {
    const pending = this.#pending;
    if (!pending) return;
    const run = ++this.#runs;
    this.#pending = null;
    this.#window.showResult({ state: 'running' });
    const result = await applyWrite(pending.text, pending.plan, this.#writeOpts());
    if (run !== this.#runs || !this.#window.isOpen) return;
    this.#window.showResult(result.ok ? { state: 'applied', entry: this.#journal.add(result.entry) } : result);
  }

  #discard() {
    this.#pending = null;
    this.#runs += 1;
    this.#window.showResult({ state: 'idle' });
  }

  #showJournal() {
    const undoable = this.#journal.undoable();
    this.#pending = null;
    this.#window.showResult({ state: 'journal', entries: this.#journal.all(), undoableId: undoable ? undoable.id : 0 });
  }

  async #undo(id) {
    const entry = this.#journal.undoable();
    if (!entry || entry.id !== id) return;
    const run = ++this.#runs;
    this.#window.showResult({ state: 'running' });
    const result = await undoWrite(entry, this.#writeOpts());
    if (run !== this.#runs || !this.#window.isOpen) return;
    if (!result.ok) { this.#window.showResult(result); return; }
    this.#journal.markUndone(id);
    this.#showJournal();
    this.#window.say(this.#o.t('cs.w.undone', { n: result.count, table: entry.table }));
  }

  async #copy() {
    if (!this.#last) return;
    const done = await copyText(tsvOf(this.#last.columns, this.#last.rows), this.#o.container.ownerDocument);
    this.#window.say(this.#o.t(done ? 'cs.copied' : 'cs.copyFailed'));
  }

  #save() {
    if (!this.#last) return;
    const day = new Date((this.#o.now || Date.now)()).toISOString().slice(0, 10);
    const name = this.#o.t('cs.csv.name', { day });
    saveText(this.#o.container.ownerDocument, name, csvOfResult(this.#last.columns, this.#last.rows), 'text/csv;charset=utf-8');
    this.#window.say(this.#o.t('cs.csv.saved', { name }));
  }
}

export function createConsole(c) {
  return new ConsoleControl({ port: c.port, container: c.$('stage'), t: c.t, inertTargets: c.inertTargets, notice: text => c.notice(text),
    sql: (statement, writable) => c.transfer.sql(statement, { writable }), denied: () => c.sqlGate.denied(),
      apply: actions => c.port.doc.applyUserActions(actions) });
}

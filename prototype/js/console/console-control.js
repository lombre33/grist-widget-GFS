// La console de GFS (demande du porteur du 23/12 : « une console Python et pareil en SQL » ; décision du porteur le même jour : « interne à GFS », sans nouveau
// dépôt). Lot 1 : la console SQL en lecture. Elle tient la fenêtre (js/console/console-window.js), la lecture des tables du document
// (js/console/console-schema.js) et l'exécution d'une requête (js/console/console-sql.js : la garde, puis `GET /sql` avec le jeton que la page a déjà appris).
// Le module ne se charge qu'au premier clic sur son bouton (js/shell/console-entry.js) : GFS ne paie rien tant que la personne n'ouvre pas la console. Elle ne
// crée aucune table, n'écrit rien dans le document, ne garde rien que le texte de la requête, sur l'onglet (`sessionStorage`) : aucun texte tapé ne se perd,
// même quand la fenêtre se ferme ou que la page se recharge.

import { ConsoleWindow } from './console-window.js';
import { ConsoleDock } from './console-dock.js';
import { PythonConsole } from './console-python.js';
import { followDoor, setMode, readMode, writeMode, FOLLOW_DEFAULT } from './shell-follow.js';
import { readSchema } from './console-schema.js';
import { runStatement } from './console-sql.js';
import { isWrite } from './console-guard.js';
import { previewWrite, applyWrite, undoWrite } from './console-write.js';
import { Journal } from './console-journal.js';
import { runLine } from './shell-commands.js';
import { showPath, makeTree } from './shell-paths.js';
import { complete } from './shell-complete.js';
import { tsvOf, csvOfResult } from './console-export.js';
import { copyText } from '../annuaire/annuaire-copy.js';
import { saveText } from '../apps/dependencies-export.js';
import { keyStore } from '../shell/stored-choice.js';
import { buildDoor } from '../explorer/explorer-door.js';
import { askName } from '../explorer/filing-window.js';
import { tablesAsk } from '../ui/ask-tables.js';
import { ScriptStore } from './script-store.js';
import { ScriptSession } from './script-session.js';
import { SCRIPTS_APP, SCRIPTS_TABLE } from '../files/script-files.js';

export const DRAFT_KEY = 'gfs.console.sql';
export const TAB_KEY = 'gfs.console.tab';
export const SHELL_KEY = 'gfs.console.files'; // la ligne de commande tapée et pas encore partie
export const PYTHON_KEY = 'gfs.console.python'; // le script tapé
export const SCRIPT_KEY = 'gfs.console.script'; // le fichier que le script est : { row, name }
export const FOLLOW_KEY = 'gfs.console.follow'; // le commutateur du dossier : rien = la console suit l'explorateur, '0' = désactivé, 'explorer'
export const HISTORY_KEY = 'gfs.console.history'; // les lignes de commande d'avant (une ligne chacune)
const HISTORY_MAX = 100;
const LOG_MAX = 400;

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
  #shell = { log: [], previous: '', busy: false }; // les commandes de fichiers : le journal (en mémoire), le dossier d'avant (`cd -`), une commande en cours
  #stores;
  #tab = 'sql'; // le volet où la personne était : gardé en mémoire d'abord (le navigateur peut refuser le stockage), sur l'onglet ensuite
  #typed = ''; // la ligne de commande tapée
  #script = ''; // le script Python tapé
  #python; // la console Python (js/console/console-python.js)
  #session; // le script et le fichier qu'il est (js/console/script-session.js)
  #history = [];
  #place = { mode: FOLLOW_DEFAULT, own: '', seen: null }; // le dossier de la console et la position du commutateur (js/console/shell-follow.js)
  #door; // la porte de l'explorateur vue par les commandes (`cwd` et `goTo` suivent le réglage)
  #dock = null; // la console fixée en bas de GFS (js/console/console-dock.js), ou rien
  #seen = null; // le dossier que l'invite montre devant le champ
  #unwatch = null;

  // opts : { port ({ doc }), container, t, lang() -> 'fr' | 'en', inertTargets(), sql(statement, writable), denied(), apply(actions), notice(texte), door
  //   (js/explorer/explorer-door.js), ask(opts) (une question), name(opts) (le nom d'un script), writeBlock(), fullAccess(), place(ligne) (range un script
  //   neuf),
  //   refresh() (relit la liste de l'explorateur),
  //   win?, now? }
  constructor(opts) {
    this.#o = opts;
    this.#store = keyStore(opts.win || window, DRAFT_KEY, 'sessionStorage');
    this.#draft = this.#store.read() || '';
    this.#journal = new Journal(opts.win || window);
    this.#stores = { tab: keyStore(opts.win || window, TAB_KEY, 'sessionStorage'), shell: keyStore(opts.win || window, SHELL_KEY, 'sessionStorage'),
      history: keyStore(opts.win || window, HISTORY_KEY, 'sessionStorage'), python: keyStore(opts.win || window, PYTHON_KEY, 'sessionStorage') };
    this.#script = this.#stores.python.read() || '';
    this.#typed = this.#stores.shell.read() || '';
    const saved = this.#stores.tab.read();
    this.#tab = saved === 'files' || saved === 'python' ? saved : 'sql';
    this.#stores.follow = keyStore(opts.win || window, FOLLOW_KEY, 'sessionStorage');
    this.#place.mode = readMode(this.#stores.follow.read());
    this.#door = followDoor(opts.door, this.#place);
    this.#history = String(this.#stores.history.read() || '').split('\n').filter(Boolean).slice(-HISTORY_MAX);
    this.#python = new PythonConsole({ pane: () => this.#window.python, t: opts.t, lang: opts.lang || (() => 'fr'), doc: opts.container.ownerDocument,
      container: opts.container, port: opts.port, writeOpts: () => this.#writeOpts(), journal: this.#journal, say: text => this.#window.say(text),
        now: opts.now,
      frame: opts.frame });
    this.#window = new ConsoleWindow({ tab: () => this.#tab, onTab: tab => this.#chooseTab(tab), shell: this.#shellOpts(),
      python: { draft: () => this.#script, onDraft: text => this.#keepScript(text), onRun: code => void this.#python.run(code),
        onStop: () => this.#python.stop(), onSave: () => void this.#session.save(), onNew: () => void this.#session.create() },
      follow: () => this.#place.mode, onFollow: mode => this.#setMode(mode), onDock: () => this.#dockNow(),
        container: opts.container, t: opts.t, inertTargets: opts.inertTargets, draft: () => this.#draft,
      onDraft: text => this.#keep(text),
      onRun: text => void this.#run(text), onApply: () => (this.#onPython ? void this.#python.apply() : void this.#apply()),
      onDiscard: () => (this.#onPython ? this.#python.discard() : this.#discard()), onUndo: id => void this.#undo(id),
      onJournal: () => this.#showJournal(), onCopy: () => void this.#copy(), onCsv: () => this.#save(), onClose: () => this.#python.close() });
    this.#session = this.#buildSession();
  }

  // Le script Python et son fichier (lot 3, js/console/script-session.js) : ce que la session demande à la console tient en quelques lignes.
  #buildSession() {
    const o = this.#o;
    const t = (...args) => this.#o.t(...args);
    const consent = () => (o.ask ? o.ask(tablesAsk(t, { title: t('cs.script.table.title'), tables: [SCRIPTS_TABLE], note: t('cs.script.table.note'),
      details: t('cs.script.table.details') })) : Promise.resolve(false));
    return new ScriptSession({ store: new ScriptStore({ port: o.port, consent, now: o.now }), t, code: () => this.#script,
      setCode: text => this.#setScript(text),
      paint: state => { if (this.#window.python) this.#window.python.setScript(state); }, ask: opts => (o.ask ? o.ask(opts) : Promise.resolve(false)),
      name: opts => (o.name ? o.name(opts) : Promise.resolve(null)), notice: text => (o.notice ? o.notice(text) : undefined),
        writeBlock: () => (o.writeBlock ? o.writeBlock() : null),
      fullAccess: () => (o.fullAccess ? o.fullAccess() : true), place: row => (o.place ? o.place(row) : Promise.resolve()),
      refresh: () => (o.refresh ? o.refresh() : Promise.resolve()), show: () => { if (this.#window.python) this.#window.python.focus(); },
      keep: keyStore(o.win || window, SCRIPT_KEY, 'sessionStorage') });
  }

  // Le texte d'un script ouvert ou neuf prend la place de celui de l'éditeur ; il est gardé comme chaque caractère tapé.
  #setScript(text) {
    this.#keepScript(text);
    if (this.#window.python) this.#window.python.setCode(text);
  }

  // « Ouvrir » un script de l'explorateur (double-clic, Entrée) : la console s'ouvre sur « Python » (fixée en bas, elle revient en fenêtre : le volet Python
  // n'est que dans la fenêtre), puis le script prend la place de l'éditeur (js/console/script-session.js).
  async openScript(row) {
    await this.#showPython();
    return this.#session.open(row);
  }

  // « Nouveau > Script Python » de l'explorateur : un fichier vide, nommé, que l'éditeur montre.
  async newScript() {
    await this.#showPython();
    return this.#session.create();
  }

  async #showPython() {
    if (this.#dock && this.#dock.isOpen) { this.#dock.close(); this.#unwatchPlace(); }
    this.#tab = 'python';
    this.#stores.tab.write('python');
    await this.open();
  }

  get window() { return this.#window; }

  get dock() { return this.#dock; }

  relocalize() {
    this.#window.relocalize({ t: this.#o.t });
    if (this.#dock) this.#dock.relocalize({ t: this.#o.t });
  }

  // Ouvre la console ; les tables se relisent à chaque ouverture (elles ont pu changer depuis). Fixée en bas, elle y reste : le bouton lui rend le clavier.
  async open() {
    if (this.#dock && this.#dock.isOpen) { this.#dock.pane.focus(); return; }
    if (!this.#window.isOpen) this.#window.open();
    if (this.#window.tab === 'files') this.#showShell();
    if (this.#window.tab === 'python') { this.#python.warm(); void this.#session.restore(); }
    this.#session.paint();
    await this.#readSchema();
  }

  // Le volet « Fichiers » : la fenêtre et le panneau fixé le tiennent de la même façon.
  #shellOpts() {
    return { draft: () => this.#typed, onDraft: text => this.#keepTyped(text), onRun: text => void this.#runShell(text), history: () => this.#history,
      onComplete: (line, caret) => this.#complete(line, caret) };
  }

  // Le volet qui se voit : celui du panneau fixé, sinon celui de la fenêtre.
  get #pane() { return this.#dock && this.#dock.isOpen ? this.#dock.pane : this.#window.shell; }

  // ---------- fixée en bas, et le dossier de la console (retours du porteur du 23/12) ----------

  // « Fixer en bas » : la fenêtre se ferme, le panneau prend la suite (même journal, même ligne tapée, même dossier).
  #dockNow() {
    this.#window.close();
    this.#dock ??= new ConsoleDock({ stage: this.#o.container, t: this.#o.t, shell: this.#shellOpts(), follow: this.#place.mode,
      onFollow: mode => this.#setMode(mode),
      onWindow: () => void this.#undock(), onClose: () => this.#unwatchPlace(), win: this.#o.win });
    this.#dock.open();
    this.#dock.setFollow(this.#place.mode);
    this.#seen = null;
    this.#unwatchPlace();
    this.#unwatch = this.#o.door.watch(() => this.#placeMoved());
    this.#showShell();
    this.#dock.pane.focus();
  }

  // « Dans une fenêtre » : le panneau se retire, la fenêtre s'ouvre sur « Fichiers ».
  async #undock() {
    this.#dock.close();
    this.#tab = 'files';
    this.#stores.tab.write('files');
    await this.open();
  }

  #unwatchPlace() {
    if (this.#unwatch) this.#unwatch();
    this.#unwatch = null;
  }

  // L'explorateur a dessiné : quand le dossier de la console a changé (la console suit l'explorateur et il a bougé), l'invite le dit (sans toucher à ce qui est
  // tapé).
  #placeMoved() {
    if (!this.#pane) return;
    const now = this.#door.cwd();
    if (now === this.#seen) return;
    this.#seen = now;
    this.#pane.setPrompt(showPath(now));
  }

  // Le commutateur du dossier change de position (js/console/shell-follow.js : `setMode` dit ce qui bouge) ; la position est gardée sur l'onglet.
  #setMode(mode) {
    setMode(this.#place, this.#o.door, mode);
    this.#stores.follow.write(writeMode(this.#place.mode));
    this.#window.setFollow();
    if (this.#dock) this.#dock.setFollow(this.#place.mode);
    this.#showShell();
  }

  // ---------- les commandes de fichiers (lot 4) ----------

  // Chaque caractère de la ligne de commande est gardé, comme la requête : en mémoire d'abord, sur l'onglet si le navigateur le veut bien.
  #keepTyped(text) {
    this.#typed = text;
    this.#stores.shell.write(text === '' ? null : text);
  }

  #chooseTab(tab) {
    this.#tab = tab;
    this.#stores.tab.write(tab);
    if (tab === 'files') this.#showShell();
    if (tab === 'python') { this.#python.warm(); void this.#session.restore(); }
  }

  get #onPython() { return this.#window.tab === 'python'; }

  // Chaque caractère du script est gardé : en mémoire d'abord, sur l'onglet si le navigateur le veut bien.
  #keepScript(text) {
    this.#script = text;
    this.#stores.python.write(text === '' ? null : text);
    if (this.#session) this.#session.paint();
  }

  // Le volet « Fichiers » se montre : le dossier de l'explorateur devant le champ, le journal de la session. La liste des fichiers se relit d'abord si elle est
  // vieille.
  #showShell() {
    const pane = this.#pane;
    if (!pane) return;
    this.#seen = this.#door.cwd();
    pane.setPrompt(showPath(this.#seen));
    pane.paint(this.#shell.log);
    pane.setBusy(this.#shell.busy);
  }

  // Tab dans la ligne de commande : le nom commencé se complète d'après la liste que l'explorateur tient. Quand plusieurs noms restent et que rien de plus ne
  // s'écrit, ils se listent dans le journal, sous la ligne telle qu'elle est (comme un terminal).
  #complete(line, caret) {
    const door = this.#door;
    const result = complete(line, caret, { tree: makeTree(door.files(), door.folders(), door.locale()), cwd: door.cwd() });
    if (result.options.length) {
      this.#shell.log.push({ kind: 'in', text: `${showPath(door.cwd())} $ ${line}` }, { kind: 'note', text: result.options.join('  ') });
      this.#showShell();
    }
    return result;
  }

  #remember(line) {
    if (this.#history[this.#history.length - 1] !== line) this.#history = [...this.#history, line].slice(-HISTORY_MAX);
    this.#stores.history.write(this.#history.join('\n'));
  }

  // Une ligne part : elle est gardée dans l'historique avant tout (rien de tapé ne se perd), puis exécutée ; le journal se redessine à chaque étape.
  async #runShell(text) {
    const line = text.trim();
    const shell = this.#shell;
    if (!line || shell.busy) return;
    const { t } = this.#o;
    const door = this.#door;
    this.#remember(line);
    shell.log.push({ kind: 'in', text: `${showPath(door.cwd())} $ ${line}` });
    shell.busy = true;
    if (this.#pane) this.#pane.clearInput();
    this.#showShell();
    try {
      const result = await runLine(line, { door, t, cwd: door.cwd(), previous: shell.previous });
      if (result.clear) shell.log.length = 0; else shell.log.push(...result.out);
      shell.previous = result.previous;
    } catch (error) {
      console.warn('GFS : la commande de la console a échoué', error);
      shell.log.push({ kind: 'err', text: t('cs.sh.failed', { reason: String((error && error.message) || error).slice(0, 200) }) });
    }
    shell.busy = false;
    if (shell.log.length > LOG_MAX) shell.log.splice(0, shell.log.length - LOG_MAX);
    this.#showShell();
    if (this.#pane) this.#pane.focus();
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
    this.#python.forget();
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
  return new ConsoleControl({ port: c.port, container: c.$('stage'), t: c.t, lang: () => c.lang, inertTargets: c.inertTargets, notice: text => c.notice(text),
    sql: (statement, writable) => c.transfer.sql(statement, { writable }), denied: () => c.sqlGate.denied(),
      apply: actions => c.port.doc.applyUserActions(actions), door: buildDoor(c), ask: opts => c.ask(opts), writeBlock: () => c.writeBlock(),
      fullAccess: () => c.fullAccess, refresh: () => c.refreshFiles({ quiet: true }),
      name: opts => askNameAbove(c, opts),
      place: row => placeScript(c, row) });
}

// Le nom d'un script, demandé par-dessus la console : les fenêtres déjà ouvertes (relevées AVANT que la question monte, sinon la question deviendrait inerte
// elle aussi) ne reçoivent plus ni clic ni touche pendant qu'on la remplit.
function askNameAbove(c, opts) {
  const above = [...c.$('stage').querySelectorAll('.mod-scrim')];
  return askName({ ...opts, t: c.t, container: c.$('stage'), inertTargets: () => [c.explorer.root, c.$('frames'), c.$('floaters'), ...above] });
}

// Un script neuf se range dans le dossier où la personne est (rien n'est écrit à la racine : le fichier y est déjà), puis la liste de l'explorateur le montre.
async function placeScript(c, row) {
  const here = c.explorer && c.explorer.state && c.explorer.state.view === 'folder' ? c.explorer.state.path : '';
  if (here) await c.filing.rangeNew([{ app: SCRIPTS_APP, file: String(row), pinned: false, folder: here }]);
  await c.refreshFiles({ quiet: true });
}

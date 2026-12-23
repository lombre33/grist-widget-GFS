// Le moteur Python de la console dans la page (lot 2, demande du porteur du 23/12 : « une console Python »). Pyodide ne se charge jamais dans la page de GFS
// (sa politique de sécurité n'accepte aucune adresse de bibliothèque : le courtier reste sans bibliothèque) : il tourne dans un cadre de GFS
// (python/index.html),
// isolé : `sandbox` sans `allow-same-origin`, donc une origine opaque, et sa propre politique, écrite dans sa page (aucune connexion hors du dossier exact de
//   Pyodide sur le CDN : un script ne peut rien envoyer ailleurs). Le cadre est invisible et ne parle qu'à GFS, par un canal privé (`MessageChannel`) remis à
//   chaque
// chargement : aucun message de la page ne le traverse, le routeur de GFS n'en voit aucun. Comme le cadre de l'Atelier PDF (js/atelier/atelier-frame.js).
//
// Ce que GFS lui demande : lancer un script (`run`). Ce que le cadre rend : ce que le script écrit (`out`), les tables qu'il lit (`read` : GFS seul parle à
// Grist, le cadre ne voit jamais le jeton) et, à la fin, ce que le script PROPOSE de modifier (`changes`, un texte JSON). Le cadre n'écrit rien : ce qu'il rend
// est contrôlé ici (js/console/console-python-plan.js), jamais pris tel quel. Arrêter un script, c'est détruire le cadre : un script qui boucle ne se
// laisse pas interrompre autrement, et le suivant repart d'un cadre neuf.

export const FRAME_PAGE = '../../python/index.html';
const READY_TIMEOUT_MS = 90 * 1000; // Pyodide et ses fichiers viennent du CDN : au-delà, ils ne viendront pas
export const OUTPUT_MAX = 200000; // les caractères qu'un script peut écrire en une course (le cadre s'arrête au même chiffre)
const LINE_MAX = 2000;
const CHANGES_MAX = 30 * 1000 * 1000;
const PHASES = new Set(['script', 'core', 'ready']);

// Une demande que le moteur n'a pas pu servir : `kind` : 'library' (Pyodide ne vient pas ; `which` dit pourquoi quand le cadre le sait), 'frame' (le cadre ne
// répond pas), 'closed' (la console s'est fermée ou le script a été arrêté), 'busy' (un script tourne déjà).
export class PythonError extends Error {
  constructor(kind, which = '') {
    super(`python : ${kind}${which ? ` (${which})` : ''}`);
    this.name = 'PythonError';
    this.kind = kind;
    this.which = which;
  }
}

// Le cadre dans la page : un `iframe` hors de vue, isolé, sans rien d'autre que `allow-scripts`.
export function buildFrame(doc, url) {
  const frame = doc.createElement('iframe');
  frame.className = 'at-frame';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.src = url;
  return frame;
}

export class PythonFrame {
  #frame;
  #channel;
  #port = null;
  #open = false;
  #ready;
  #settle = null;
  #timer = null;
  #listeners = [];
  #phase = '';
  #serial = 0;
  #run = null; // le script en cours : { req, opts, resolve, reject, size }

  // opts : { doc, url (l'adresse de la page du cadre), channel() -> MessageChannel, timeout (ms) }
  constructor({ doc = globalThis.document, url, channel = () => new MessageChannel(), timeout = READY_TIMEOUT_MS }) {
    this.#channel = channel;
    this.#ready = new Promise((resolve, reject) => { this.#settle = { resolve, reject }; });
    this.#ready.catch(() => {}); // une promesse que personne n'attend (encore) ne doit pas se plaindre
    this.#frame = buildFrame(doc, url);
    this.#frame.addEventListener('load', () => this.#connect());
    this.#timer = setTimeout(() => this.#fail(new PythonError('frame')), timeout);
  }

  get element() { return this.#frame; }

  // Pyodide est chargé (ou la promesse refuse avec un `PythonError`).
  get ready() { return this.#ready; }

  // Où en est le chargement : '' puis 'script', 'core', 'ready'.
  get phase() { return this.#phase; }

  get busy() { return this.#run !== null; }

  // `listener(phase)` : à chaque étape du chargement.
  onStatus(listener) { this.#listeners.push(listener); }

  // Lance un script. opts : { code, schema (le texte JSON des tables et colonnes), lang ('fr' | 'en'), read(table) -> le texte JSON de la table (promesse ;
  // elle refuse quand la lecture est refusée), onOutput({ stream: 'stdout' | 'stderr', text }) }. Rend { ok, error (la trace de Python), changes (ce que le
  // script propose, le texte JSON non contrôlé) } ; refuse avec un `PythonError`.
  async run(opts) {
    if (this.#run) throw new PythonError('busy');
    await this.#ready;
    if (!this.#open || this.#run) throw new PythonError(this.#open ? 'busy' : 'closed');
    return new Promise((resolve, reject) => {
      const req = ++this.#serial;
      this.#run = { req, opts, resolve, reject, size: 0 };
      this.#port.postMessage({ type: 'run', req, code: String(opts.code), schema: String(opts.schema), lang: opts.lang === 'fr' ? 'fr' : 'en' });
    });
  }

  // Détruit le cadre : le script en cours s'arrête, le moteur ne se rouvre pas (la console en bâtit un neuf).
  close() {
    this.#fail(new PythonError('closed'));
    if (this.#port) { this.#port.onmessage = null; try { this.#port.close(); } catch (error) { /* déjà fermé */ } }
    this.#port = null;
    this.#frame.remove();
  }

  #connect() {
    if (this.#port) return;
    const { port1, port2 } = this.#channel();
    port1.onmessage = event => this.#receive(event.data);
    this.#port = port1;
    try { this.#frame.contentWindow.postMessage({ gfs: 'python' }, '*', [port2]); } catch (error) { this.#fail(new PythonError('frame')); }
  }

  #fail(error) {
    clearTimeout(this.#timer);
    this.#open = false;
    this.#settle.reject(error);
    const run = this.#run;
    this.#run = null;
    if (run) run.reject(error);
  }

  #receive(message) {
    if (!message || typeof message !== 'object') return;
    const handlers = { status: () => this.#status(message), ready: () => this.#opened(), fail: () => this.#failed(message), out: () => this.#out(message),
      read: () => this.#reading(message), done: () => this.#done(message) };
    if (Object.hasOwn(handlers, message.type)) handlers[message.type]();
  }

  #status(message) {
    if (!PHASES.has(message.phase)) return;
    this.#phase = message.phase;
    for (const listener of this.#listeners) listener(message.phase);
  }

  #opened() {
    clearTimeout(this.#timer);
    this.#open = true;
    this.#phase = 'ready';
    this.#settle.resolve();
  }

  #failed(message) {
    if (typeof message.detail === 'string') console.warn('GFS : le moteur Python ne démarre pas', message.which, message.detail.slice(0, 120));
    this.#fail(new PythonError('library', typeof message.which === 'string' ? message.which.slice(0, 80) : ''));
  }

  #out(message) {
    const run = this.#run;
    if (!run || message.req !== run.req || typeof message.text !== 'string' || typeof run.opts.onOutput !== 'function') return;
    const text = message.text.slice(0, LINE_MAX);
    run.size += text.length;
    if (run.size > OUTPUT_MAX + LINE_MAX) return;
    run.opts.onOutput({ stream: message.stream === 'stderr' ? 'stderr' : 'stdout', text });
  }

  // Le script lit une table : GFS la lit (seul à parler à Grist) et la rend, ou dit pourquoi pas.
  async #reading(message) {
    const run = this.#run;
    if (!run || !Number.isInteger(message.id) || typeof message.table !== 'string' || message.table.length > 200) return;
    let reply;
    try {
      reply = { type: 'data', id: message.id, ok: true, json: String(await run.opts.read(message.table)) };
    } catch (error) {
      reply = { type: 'data', id: message.id, ok: false, error: String((error && error.message) || error).slice(0, 300) };
    }
    if (this.#run === run && this.#port) this.#port.postMessage(reply);
  }

  #done(message) {
    const run = this.#run;
    if (!run || message.req !== run.req) return;
    this.#run = null;
    const changes = typeof message.changes === 'string' && message.changes.length <= CHANGES_MAX ? message.changes : '[]';
    if (message.error === 'library') { run.reject(new PythonError('library')); return; }
    run.resolve({ ok: message.ok === true, error: typeof message.error === 'string' ? message.error.slice(0, 4000) : '',
      changes: message.ok === true ? changes : '[]' });
  }
}

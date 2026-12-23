// Le volet « Python » de la console (lot 2, contrats 6.4 point 52) : le script, « Lancer » (Ctrl+Entrée) et « Arrêter », ce que le script écrit, puis ce qu'il
// propose de modifier (l'aperçu, « Appliquer » : les mêmes que ceux du SQL qui modifie, js/console/console-write-view.js). Ce module dessine et relaie : il ne
// lit ni n'écrit rien. Le moteur et ce qu'il propose sont à js/console/console-python.js. Chaque caractère du script est gardé (`onDraft`) : rien de tapé ne se
// perd, même quand la fenêtre se ferme, que le script plante ou qu'il est arrêté. Lot 3 (23/12) : le script est aussi un fichier de l'explorateur : une ligne
// dit lequel (ou « sans nom »), si le texte a changé depuis son enregistrement, et « Enregistrer » (Ctrl+S) et « Nouveau » le gardent
// (js/console/script-session.js).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { resultView } from './console-result.js';
import { tabEdit, enterEdit } from './python-edit.js';

const LOG_MAX_LINES = 2000;

export class PythonPane {
  #o;
  #refs;
  #state = 'idle'; // 'idle' | 'loading' | 'running'
  #status = '';
  #phase = '';
  #result = { state: 'idle' };
  #lines = 0;
  #script = { name: '', dirty: false, busy: false }; // le fichier que le script est (js/console/script-session.js)

  // opts : { t, draft() -> le script gardé, onDraft(texte), onRun(texte), onStop(), onSave(), onNew() }
  constructor(opts) {
    this.#o = opts;
    this.#build();
  }

  get node() { return this.#refs.main; }

  get editor() { return this.#refs.editor; }

  get code() { return this.#refs.editor.value; }

  set hidden(value) { this.#refs.main.hidden = value; }

  focus() { this.#refs.editor.focus({ preventScroll: true }); }

  relocalize({ t }) {
    this.#o = { ...this.#o, t };
    this.#paint();
  }

  #build() {
    const o = this.#o;
    const editor = h('textarea', { class: 'cs-editor cs-py-editor', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', rows: '3', wrap: 'off',
      dataset: { fk: 'py-editor' } });
    editor.value = o.draft();
    const run = h('button', { type: 'button', class: 'btn primary', dataset: { pyact: 'run', fk: 'py-run' } }, icon('play'), h('span', { class: 'cs-label' }));
    const stop = h('button', { type: 'button', class: 'btn', dataset: { pyact: 'stop', fk: 'py-stop' } }, icon('x'), h('span', { class: 'cs-label' }));
    const save = h('button', { type: 'button', class: 'btn sm', dataset: { pyact: 'save', fk: 'py-save' } }, icon('save'), h('span', { class: 'cs-label' }));
    const fresh = h('button', { type: 'button', class: 'btn sm', dataset: { pyact: 'new', fk: 'py-new' } }, icon('plus'), h('span', { class: 'cs-label' }));
    const journal = h('button', { type: 'button', class: 'btn', dataset: { act: 'journal', fk: 'py-journal' } }, icon('clock'),
      h('span', { class: 'cs-label' }));
    const fileName = h('span', { class: 'cs-py-name' });
    const fileMark = h('span', { class: 'cs-py-mark' });
    const file = h('div', { class: 'cs-py-file', dataset: { fk: 'py-file' } }, icon('terminal', 'cs-py-fic'), fileName, fileMark,
      h('span', { class: 'cs-grow' }), save, fresh);
    const status = h('p', { class: 'cs-hint cs-py-status', 'aria-live': 'polite' });
    const log = h('pre', { class: 'cs-py-log', hidden: true });
    const answer = h('div', { class: 'cs-py-result' });
    const out = h('div', { class: 'cs-out cs-py-out', 'aria-live': 'polite' }, log, answer);
    const main = h('div', { class: 'cs-main cs-py', hidden: true }, file, editor, h('div', { class: 'cs-bar' }, run, stop, status, journal),
      out);
    this.#refs = { main, editor, run, stop, save, fresh, journal, status, log, answer, out, file, fileName, fileMark };
    editor.addEventListener('input', () => o.onDraft(editor.value));
    editor.addEventListener('keydown', event => this.#key(event));
    main.addEventListener('click', event => this.#click(event));
    this.#paint();
  }

  // ---------- ce qui se voit ----------

  #paint() {
    const { t } = this.#o;
    const r = this.#refs;
    r.editor.placeholder = t('cs.py.placeholder');
    r.editor.setAttribute('aria-label', t('cs.py.label'));
    r.editor.title = t('cs.py.tab');
    for (const [button, label, tip] of [[r.run, 'cs.py.run', 'cs.py.run.tip'], [r.stop, 'cs.py.stop', 'cs.py.stop.tip'],
      [r.save, 'cs.script.save', 'cs.script.save.tip'], [r.fresh, 'cs.script.new', 'cs.script.new.tip'], [r.journal, 'cs.journal', 'cs.journal.tip']]) {
      button.querySelector('.cs-label').textContent = t(label);
      button.title = t(tip);
    }
    this.#paintState();
    this.#paintResult();
    this.#paintScript();
  }

  // Le fichier que le script est : son nom (ou « sans nom »), et un mot quand le texte n'est pas encore gardé (jamais une couleur seule). « Enregistrer » se
  // grise quand rien n'a changé ou pendant un enregistrement : la raison est dans l'info-bulle (grisé, jamais caché).
  setScript(next) {
    this.#script = next;
    this.#paintScript();
  }

  #paintScript() {
    const { t } = this.#o;
    const r = this.#refs;
    const { name, dirty, busy } = this.#script;
    r.fileName.textContent = name || t('cs.script.untitled');
    r.fileName.classList.toggle('cs-py-none', !name);
    r.fileMark.textContent = dirty ? t(name ? 'cs.script.changed' : 'cs.script.notKept') : '';
    r.file.title = name ? t('cs.script.file.tip', { name }) : t('cs.script.untitled.tip');
    const idle = !dirty || busy;
    r.save.setAttribute('aria-disabled', String(idle));
    r.save.title = busy ? t('cs.script.save.busy') : (dirty ? t('cs.script.save.tip') : t('cs.script.save.none'));
    r.fresh.setAttribute('aria-disabled', String(busy));
    r.fresh.title = t('cs.script.new.tip');
  }

  // Met `text` dans l'éditeur et le garde (le script que la personne vient d'ouvrir, ou un script neuf).
  setCode(text) {
    this.#refs.editor.value = text;
    this.#o.onDraft(text);
  }

  // « Lancer » se grise pendant que le moteur charge ou qu'un script tourne ; « Arrêter » ne s'allume que pendant : grisés, jamais cachés (la raison est dans
  // l'info-bulle).
  #paintState() {
    const { t } = this.#o;
    const r = this.#refs;
    const busy = this.#state !== 'idle';
    r.run.setAttribute('aria-disabled', String(busy));
    r.stop.setAttribute('aria-disabled', String(!busy));
    r.run.title = busy ? t('cs.py.run.busy') : t('cs.py.run.tip');
    r.stop.title = busy ? t('cs.py.stop.tip') : t('cs.py.stop.none');
    const phase = this.#phase && this.#state === 'loading' ? t(`cs.py.phase.${this.#phase}`) : '';
    r.status.textContent = this.#state === 'running' ? t('cs.py.running') : (phase || this.#status);
    r.status.title = r.status.textContent;
  }

  // `state` : 'idle', 'loading' (Python se charge ; `phase` : 'script', 'core' ou 'ready') ou 'running' (le script tourne).
  setState(state, phase = '') {
    this.#state = state;
    this.#phase = phase;
    if (state !== 'idle') this.#status = '';
    this.#paintState();
  }

  // Une phrase qui reste sous les boutons (fin d'un script, arrêt, refus) jusqu'au prochain lancement.
  setStatus(text) {
    this.#status = text;
    this.#paintState();
  }

  // ---------- ce que le script écrit ----------

  clearOutput() {
    this.#refs.log.replaceChildren();
    this.#refs.log.hidden = true;
    this.#lines = 0;
    this.#status = '';
    this.showResult({ state: 'idle' });
  }

  // Une ligne de plus, ajoutée sur place (jamais un redessin : un script qui écrit mille lignes ne ralentit pas la fenêtre). Au-delà de deux mille lignes, les
  // plus anciennes s'en vont.
  addOutput(stream, text) {
    const log = this.#refs.log;
    log.hidden = false;
    log.append(h('span', { class: stream === 'stderr' ? 'cs-py-err' : null }, `${text}\n`));
    this.#lines += 1;
    if (this.#lines > LOG_MAX_LINES) { log.firstChild.remove(); this.#lines -= 1; }
    log.scrollTop = log.scrollHeight;
  }

  get output() { return this.#refs.log.textContent; }

  // `result` : { state: 'idle' } | { state: 'running' } | { state: 'preview' | 'applied' | 'journal', … } | { ok: false, problem, detail }
  //   (js/console/console-result.js). Rend la phrase du pied (`note`).
  showResult(result) {
    this.#result = result;
    return this.#paintResult();
  }

  #paintResult() {
    const { t } = this.#o;
    const quiet = this.#result.state === 'idle' || this.#result.state === 'running';
    const view = quiet ? { node: null, note: '' } : resultView({ ...this.#result, python: true }, t);
    this.#refs.answer.replaceChildren(...(view.node ? [view.node] : []));
    // devant un aperçu, le bouton plein est « Appliquer » : un seul bleu par écran (contrats 6.4 point 46)
    this.#refs.run.classList.toggle('primary', this.#result.state !== 'preview');
    return view.note;
  }

  get hasResult() { return this.#result.state !== 'idle' && this.#result.state !== 'running'; }

  // ---------- ce que la personne fait ----------

  #click(event) {
    const button = event.target.closest('[data-pyact]');
    if (!button || !this.#refs.main.contains(button) || button.getAttribute('aria-disabled') === 'true') return;
    const act = button.dataset.pyact;
    if (act === 'run') this.#o.onRun(this.#refs.editor.value);
    else if (act === 'save') this.#o.onSave();
    else if (act === 'new') this.#o.onNew();
    else this.#o.onStop();
  }

  // Ce que l'éditeur sait faire d'Entrée (js/console/python-edit.js) ; une touche qu'il laisse reste ce qu'elle est.
  #key(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const editor = this.#refs.editor;
    this.#apply(event, enterEdit(editor.value, editor.selectionStart, editor.selectionEnd));
  }

  // Tab (et Maj+Tab) décale le texte dans le retrait d'une ligne ou sur plusieurs lignes choisies ; vrai quand il l'a fait. Ailleurs il reste ce qu'il est : le
  // clavier ne reste jamais enfermé dans le champ (la fenêtre l'envoie alors au bouton suivant).
  tabKey(event) {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return false;
    const editor = this.#refs.editor;
    return this.#apply(event, tabEdit(editor.value, editor.selectionStart, editor.selectionEnd, event.shiftKey));
  }

  #apply(event, edit) {
    if (!edit) return false;
    const editor = this.#refs.editor;
    event.preventDefault();
    editor.value = edit.value;
    editor.setSelectionRange(edit.start, edit.end);
    this.#o.onDraft(editor.value);
    return true;
  }

  // Écrit `text` dans le script, là où est le curseur (ou à la place de ce qui est choisi).
  insert(text) {
    const editor = this.#refs.editor;
    editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
    editor.focus({ preventScroll: true });
    this.#o.onDraft(editor.value);
  }
}

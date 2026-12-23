// La fenêtre de la console (demande du porteur du 23/12 : « une console Python et pareil en SQL »), lot 1 : la console SQL en lecture. Une fenêtre sur la base
// commune (js/ui/modal.js, charte) : le titre et le pied restent en place, seuls les volets défilent ; Échap la ferme, un clic à côté ne ferme rien. À gauche,
// les tables et colonnes du document (une recherche, un clic écrit le nom dans la requête) ; à droite, la requête, « Exécuter » (Ctrl+Entrée), « Copier » et
// « CSV », et le résultat. L'onglet Python est là, grisé, avec sa raison (jamais masqué). Elle ne lit ni n'écrit rien : la lecture et l'exécution sont à
// js/console/console-control.js, qui lui donne ce qu'elle montre et reçoit ce que la personne demande. La requête tapée n'est jamais perdue : chaque caractère
// part au contrôleur (`onDraft`), qui la garde même quand la fenêtre se ferme.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { followSwitch } from './follow-switch.js';
import { mountWindow, giveBackFocus, trapTab, listKeys, isCovered } from '../ui/modal.js';
import { filterSchema } from './console-schema.js';
import { resultView } from './console-result.js';
import { ShellPane } from './console-shell-pane.js';
import { PythonPane } from './console-python-pane.js';
import { completeSql } from './sql-complete.js';

// Les mots que SQL réserve et qu'un nom de colonne peut porter (« Order », « Group », « Index ») : écrits entre guillemets dans la requête.
const RESERVED = new Set(['abort', 'action', 'add', 'all', 'alter', 'and', 'as', 'asc', 'between', 'by', 'case', 'check', 'collate', 'column', 'commit',
  'constraint',
  'create', 'cross', 'current', 'default', 'delete', 'desc', 'distinct', 'drop', 'else', 'end', 'escape', 'except', 'exists', 'filter', 'following', 'for',
    'foreign',
  'from', 'full', 'glob', 'group', 'having', 'if', 'in', 'index', 'inner', 'insert', 'intersect', 'into', 'is', 'join', 'key', 'left', 'like', 'limit', 'match',
    'natural',
  'no', 'not', 'null', 'of', 'offset', 'on', 'or', 'order', 'outer', 'over', 'partition', 'primary', 'range', 'references', 'right', 'row', 'rows', 'select',
    'set', 'table',
  'then', 'to', 'union', 'unique', 'update', 'using', 'values', 'view', 'when', 'where', 'window', 'with']);

// Un nom prêt à être écrit dans une requête : nu quand SQL le lit sans guillemets, sinon entre guillemets doubles.
export function sqlName(name) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !RESERVED.has(name.toLowerCase()) ? name : `"${name.replace(/"/g, '""')}"`;
}

// Un nom prêt à être écrit dans un script : un texte entre apostrophes (`gfs.read('Personnes')`, `df['Nom']`).
export const pyName = name => `'${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const stateKey = state => (state === 'ready' ? '' : `cs.schema.${state}`);

export class ConsoleWindow {
  #o;
  #root = null;
  #refs = null;
  #mounted = null;
  #schema = { state: 'loading', tables: [] };
  #query = '';
  #open = new Set(); // les tables dont la liste montre les colonnes
  #result = { state: 'idle' };
  #note = '';
  #tab = 'sql'; // 'sql', 'python' ou 'files' : le volet que la fenêtre montre
  #shell = null; // le volet « Fichiers » (js/console/console-shell-pane.js), bâti avec la fenêtre
  #py = null; // le volet « Python » (js/console/console-python-pane.js)
  #follow = null; // le commutateur du dossier (js/console/follow-switch.js), bâti avec la fenêtre

  // opts : { container, t, inertTargets(), follow() -> la position du commutateur du dossier ('off' | 'console' | 'explorer'), onFollow(position), onDock()
  //   (« Fixer en
  //   bas »), draft() -> le texte gardé, onDraft(texte), onRun(texte), onApply(), onDiscard(), onUndo(numéro), onJournal(),
  //   onCopy(), onCsv(), onClose(), tab() -> le volet gardé ('sql' | 'python' | 'files'), onTab(volet), shell: { draft(), onDraft(texte), onRun(texte),
  //   history(),
  //   onComplete(ligne, curseur) }, python: { draft(), onDraft(texte), onRun(texte), onStop(), onSave(), onNew() } }
  constructor(opts) { this.#o = opts; }

  get isOpen() { return this.#root !== null; }

  open() {
    if (this.#root) return;
    this.#build();
    this.#mounted = mountWindow({ container: this.#o.container, root: this.#root, inertTargets: () => this.#o.inertTargets(),
      onKey: event => this.#keydown(event) });
    this.#refs.editor.value = this.#o.draft();
    this.#tab = ['files', 'python'].includes(this.#o.tab()) ? this.#o.tab() : 'sql';
    this.#paint();
    this.#focusTab();
  }

  close() {
    if (!this.#root) return;
    const { opener, unmount } = this.#mounted;
    unmount();
    this.#root = null;
    this.#refs = null;
    this.#shell = null;
    this.#py = null;
    this.#follow = null;
    this.#mounted = null;
    giveBackFocus(opener);
    this.#o.onClose();
  }

  // La langue de GFS a changé : une fenêtre ouverte réécrit ses textes.
  relocalize({ t }) {
    this.#o = { ...this.#o, t };
    if (this.#shell) this.#shell.relocalize({ t });
    if (this.#py) this.#py.relocalize({ t });
    if (this.#follow) this.#follow.relocalize({ t });
    this.#paint();
  }

  // Le volet « Fichiers » : son journal et le dossier où l'on est (js/console/console-control.js, `#shellView`).
  get shell() { return this.#shell; }

  // Le volet « Python » : le script, sa sortie, l'aperçu de ce qu'il propose.
  get python() { return this.#py; }

  get tab() { return this.#tab; }

  // { state: 'loading' | 'ready' | 'failed' | 'none', tables } : les tables du document.
  showSchema(next) {
    this.#schema = next;
    this.#paintSchema();
  }

  // Le résultat de la dernière exécution (js/console/console-result.js), ou `{ state: 'running' }`.
  showResult(next) {
    if (this.#tab === 'python' && this.#py) { this.#say(this.#py.showResult(next)); return; }
    this.#result = next;
    this.#note = '';
    this.#paintResult();
  }

  get query() { return this.#refs ? this.#refs.editor.value : this.#o.draft(); }

  // ---------- ce qui se bâtit ----------

  #button(act, glyph, extra = {}) {
    return h('button', { type: 'button', class: 'btn', dataset: { act, fk: act }, ...extra }, icon(glyph), h('span', { class: 'cs-label' }));
  }

  #build() {
    this.#follow = followSwitch({ t: this.#o.t, win: this.#o.container.ownerDocument.defaultView, onPick: mode => this.#o.onFollow(mode),
      onGated: text => this.#say(text) });
    const refs = {
      title: h('h2', { id: 'cs-title' }),
      sql: h('button', { type: 'button', class: 'cs-seg-b', 'aria-pressed': 'true', dataset: { act: 'sql', fk: 'tab-sql' } }, icon('table'),
        h('span', { class: 'cs-seg-t' })),
      python: h('button', { type: 'button', class: 'cs-seg-b', 'aria-pressed': 'false', dataset: { act: 'python', fk: 'tab-python' } }, icon('terminal'),
        h('span', { class: 'cs-seg-t' })),
      files: h('button', { type: 'button', class: 'cs-seg-b', 'aria-pressed': 'false', dataset: { act: 'files', fk: 'tab-files' } }, icon('folder'),
        h('span', { class: 'cs-seg-t' })),
      search: h('input', { type: 'search', autocomplete: 'off', dataset: { fk: 'search' } }),
      tables: h('ul', { class: 'cs-tables' }),
      editor: h('textarea', { class: 'cs-editor', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', rows: '3', dataset: { fk: 'editor' } }),
      hint: h('p', { class: 'cs-hint', hidden: true, 'aria-live': 'polite' }),
      out: h('div', { class: 'cs-out', 'aria-live': 'polite' }),
      note: h('p', { class: 'mod-note cs-note', 'aria-live': 'polite' }),
      close: h('button', { type: 'button', class: 'btn', dataset: { act: 'close', fk: 'close' } }),
      follow: this.#follow.node,
      dock: h('button', { type: 'button', class: 'btn cs-foot-btn', dataset: { act: 'dock', fk: 'dock' } }, icon('dock-bottom'),
        h('span', { class: 'cs-label' })),
    };
    refs.run = this.#button('run', 'play', { class: 'btn primary' });
    refs.journal = this.#button('journal', 'clock');
    refs.copy = this.#button('copy', 'copy');
    refs.csv = this.#button('csv', 'download');
    this.#refs = refs;
    this.#shell = new ShellPane({ t: this.#o.t, ...this.#o.shell });
    this.#py = new PythonPane({ t: this.#o.t, ...this.#o.python });
    const side = h('aside', { class: 'cs-side' }, h('label', { class: 'inp-search cs-search' }, icon('search'), refs.search), refs.tables);
    refs.sideBox = side;
    const main = h('div', { class: 'cs-main' }, refs.editor, refs.hint, h('div', { class: 'cs-bar' }, refs.run, h('span', { class: 'cs-grow' }), refs.journal,
      refs.copy,
      refs.csv),
      refs.out);
    refs.main = main;
    const section = h('section', { class: 'mod cs', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cs-title' },
      h('header', { class: 'mod-head cs-head' }, h('div', { class: 'cs-top' }, icon('terminal', 'cs-logo'), refs.title,
        h('span', { class: 'cs-seg', role: 'group' }, refs.sql, refs.python, refs.files))),
      h('div', { class: 'mod-body cs-body' }, side, main, this.#py.node, this.#shell.node),
        h('footer', { class: 'mod-foot' }, refs.note, refs.follow, refs.dock, refs.close));
    this.#root = h('div', { class: 'mod-scrim cs-scrim' }, section);
    refs.search.addEventListener('input', () => { this.#query = refs.search.value; this.#paintSchema(); });
    refs.editor.addEventListener('input', () => { refs.hint.hidden = true; this.#o.onDraft(refs.editor.value); });
    this.#root.addEventListener('click', event => this.#click(event));
  }

  // ---------- ce qui se voit ----------

  #paint() {
    if (!this.#root) return;
    const { t } = this.#o;
    const r = this.#refs;
    r.title.textContent = t('cs.title');
    r.sql.querySelector('.cs-seg-t').textContent = t('cs.tab.sql');
    r.python.querySelector('.cs-seg-t').textContent = t('cs.tab.python');
    r.python.title = t('cs.tab.python.tip');
    r.files.querySelector('.cs-seg-t').textContent = t('cs.tab.files');
    r.files.title = t('cs.tab.files.tip');
    r.search.placeholder = t('cs.schema.search');
    r.search.setAttribute('aria-label', t('cs.schema.search'));
    r.editor.placeholder = t('cs.editor.placeholder');
    r.editor.setAttribute('aria-label', t('cs.editor.label'));
    r.editor.title = t('cs.editor.tab');
    for (const [button, label, tip] of [[r.run, 'cs.run', 'cs.run.tip'], [r.journal, 'cs.journal', 'cs.journal.tip'], [r.copy, 'cs.copy', 'cs.copy.tip'],
      [r.csv, 'cs.csv', 'cs.csv.tip']]) {
      button.querySelector('.cs-label').textContent = t(label);
      button.title = t(tip);
    }
    r.close.textContent = t('cs.close');
    for (const [button, label, tip] of [[r.dock, 'cs.dock', 'cs.dock.tip']]) {
      button.querySelector('.cs-label').textContent = t(label);
      button.title = t(tip);
    }
    this.#paintSchema();
    this.#paintResult();
    this.#paintTab();
  }

  // Le volet qui se voit : les tables avec la requête ou avec le script, ou le journal des commandes de fichiers.
  #paintTab() {
    const files = this.#tab === 'files';
    const r = this.#refs;
    for (const tab of ['sql', 'python', 'files']) r[tab].setAttribute('aria-pressed', String(this.#tab === tab));
    r.sideBox.hidden = files;
    r.main.hidden = this.#tab !== 'sql';
    this.#py.hidden = this.#tab !== 'python';
    this.#shell.hidden = !files;
    // les deux réglages de la console de fichiers : grisés (jamais cachés) devant la requête, avec la raison en info-bulle
    r.dock.setAttribute('aria-disabled', String(!files));
    this.#follow.paint({ mode: this.#o.follow(), disabled: !files, why: this.#o.t('cs.files.only') });
    r.dock.title = files ? this.#o.t('cs.dock.tip') : this.#o.t('cs.files.only');
  }

  // Le réglage « Suivre l'explorateur » a changé (ici ou dans le panneau fixé) : le bouton le dit.
  setFollow() {
    if (this.#refs) this.#follow.paint({ mode: this.#o.follow() });
  }

  #focusTab() {
    if (this.#tab === 'files') this.#shell.focus();
    else if (this.#tab === 'python') this.#py.focus();
    else this.#refs.editor.focus({ preventScroll: true });
  }

  // Un onglet choisi : le volet change, le clavier le suit, le choix est gardé.
  #select(tab) {
    if (this.#tab === tab) return;
    this.#tab = tab;
    this.#paintTab();
    this.#focusTab();
    this.#o.onTab(tab);
  }

  #paintSchema() {
    if (!this.#root) return;
    const { t } = this.#o;
    const { state, tables } = this.#schema;
    const list = this.#refs.tables;
    list.replaceChildren();
    if (state !== 'ready') { list.append(h('li', { class: 'cs-note-li' }, t(stateKey(state)))); return; }
    const shown = filterSchema(tables, this.#query);
    if (!shown.length) { list.append(h('li', { class: 'cs-note-li' }, t(this.#query.trim() ? 'cs.schema.empty' : 'cs.schema.none'))); return; }
    for (const found of shown) list.append(this.#tableRow(found));
  }

  #tableRow({ table, shown, open }) {
    const { t } = this.#o;
    const opened = open || this.#open.has(table.name);
    const row = h('li', { class: 'cs-table' }, h('div', { class: 'cs-trow' },
      h('button', { type: 'button', class: 'cs-tg', 'aria-expanded': String(opened), title: t('cs.schema.toggle', { name: table.name }),
        'aria-label': t('cs.schema.toggle', { name: table.name }), dataset: { act: 'toggle', table: table.name, fk: `tg-${table.name}` } },
          icon(opened ? 'chev-down' : 'chev-right')),
      h('button', { type: 'button', class: 'cs-tn', title: t('cs.schema.table', { name: table.name }),
        dataset: { act: 'table', table: table.name, fk: `tn-${table.name}` } },
        h('span', { class: 'cs-name' }, table.name), h('span', { class: 'cs-count' }, String(table.columns.length)))));
    if (opened) {
      row.append(h('ul', { class: 'cs-cols' }, shown.map(column => h('li', null,
        h('button', { type: 'button', class: 'cs-col', title: t('cs.schema.column', { name: column.name }),
        dataset: { act: 'column', column: column.name, fk: `tc-${table.name}-${column.name}` } }, h('span', { class: 'cs-name' }, column.name),
        h('span', { class: 'cs-type', title: column.formula ? t('cs.schema.formula') : null }, column.formula ? `${column.type} ƒ` : column.type))))));
    }
    return row;
  }

  #paintResult() {
    if (!this.#root) return;
    const { t } = this.#o;
    const view = resultView(this.#result, t);
    this.#refs.out.replaceChildren(view.node);
    this.#note = view.note;
    this.#refs.note.textContent = this.#note;
    const running = this.#result.state === 'running';
    const has = Boolean(this.#result.ok && this.#result.columns.length);
    this.#refs.run.setAttribute('aria-disabled', String(running));
    // devant un aperçu, le bouton plein est « Appliquer » : un seul bleu par écran
    this.#refs.run.classList.toggle('primary', this.#result.state !== 'preview');
    for (const button of [this.#refs.copy, this.#refs.csv]) button.setAttribute('aria-disabled', String(!has));
  }

  // ---------- ce que la personne fait ----------

  // Écrit `text` dans la requête, là où est le curseur (ou à la place de ce qui est choisi), avec une espace avant et après quand le mot voisin en a besoin.
  #insert(text) {
    const editor = this.#refs.editor;
    const { selectionStart: from, selectionEnd: to, value } = editor;
    const before = from > 0 && !/(?:\s|[(,.])$/.test(value.slice(0, from)) ? ' ' : '';
    const after = to < value.length && !/^[\s),.;]/.test(value.slice(to)) ? ' ' : '';
    editor.setRangeText(`${before}${text}${after}`, from, to, 'end');
    editor.focus({ preventScroll: true });
    this.#o.onDraft(editor.value);
  }

  // Un nom de table ou de colonne dans le champ qui se voit : écrit comme une requête le lit (`sqlName`), ou comme un script le lit (`pyName`).
  #name(name, sql) {
    if (this.#tab === 'python') this.#py.insert(pyName(name)); else this.#insert(sql(name));
  }

  // Ouvre ou ferme les colonnes d'une table ; le clavier revient sur le bouton d'où il est parti (`from` : `tg` la flèche, `tn` le nom).
  #toggle(name, from = 'tg') {
    if (this.#open.has(name)) this.#open.delete(name); else this.#open.add(name);
    this.#paintSchema();
    const back = [...this.#refs.tables.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === `${from}-${name}`);
    if (back) back.focus({ preventScroll: true });
  }

  // Un geste de la console de fichiers : grisé devant la requête, il dit pourquoi au lieu de se taire.
  #gated(button, run) {
    if (button.getAttribute('aria-disabled') === 'true') this.#say(button.title);
    else run();
  }

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || !this.#root.contains(button)) return;
    const { act, table, column } = button.dataset;
    const o = this.#o;
    const free = { close: () => this.close(), dock: () => this.#gated(button, () => o.onDock()), python: () => this.#select('python'),
      sql: () => this.#select('sql'),
      files: () => this.#select('files'), toggle: () => this.#toggle(table),
      table: () => this.#name(table, sqlName), column: () => this.#name(column, sqlName), journal: () => o.onJournal(), discard: () => o.onDiscard() };
    const gated = { run: () => o.onRun(this.#refs.editor.value), apply: () => o.onApply(), undo: () => o.onUndo(Number(button.dataset.entry)),
      copy: () => o.onCopy(),
      csv: () => o.onCsv() };
    if (act in free) free[act]();
    else if (act in gated && button.getAttribute('aria-disabled') !== 'true') gated[act]();
    else if ((act === 'apply' || act === 'undo') && button.title) this.#say(button.title); // un geste grisé dit pourquoi
  }

  // Une phrase au pied de la fenêtre (la raison d'un geste grisé, le retour d'une copie) ; le prochain résultat la remplace.
  say(text) { this.#say(text); }

  #say(text) {
    if (this.#refs) this.#refs.note.textContent = text;
  }

  #keydown(event) {
    if (isCovered(this.#root)) return;
    const doc = this.#root.ownerDocument;
    const active = doc.activeElement;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.close(); return; }
    if (event.key === 'Tab') {
      if (!this.#tabKey(event, active)) trapTab(event, this.#root, this.#firstField());
      return;
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && this.#runKey(event, active)) return;
    if (this.#saveKey(event, active)) return;
    if (active && active.closest && active.closest('.cs-side')) this.#sideKeys(event, active);
  }

  // Ctrl+S dans le volet « Python » enregistre le script (le navigateur n'enregistre pas la page : la touche est à la console) ; vrai quand la touche a servi.
  #saveKey(event, active) {
    const ctrl = event.ctrlKey || event.metaKey;
    if (event.key.toLowerCase() !== 's' || !ctrl || event.altKey || this.#tab !== 'python' || !this.#root.contains(active)) return false;
    event.preventDefault();
    this.#o.python.onSave();
    return true;
  }

  // Ctrl+Entrée dans le script ou dans la requête la lance ; vrai quand la touche a servi.
  #runKey(event, active) {
    if (active !== this.#py.editor && active !== this.#refs.editor) return false;
    event.preventDefault();
    if (active === this.#py.editor) this.#o.python.onRun(this.#py.code);
    else if (this.#result.state !== 'running') this.#o.onRun(this.#refs.editor.value);
    return true;
  }

  // Le champ où le clavier revient quand Tab fait le tour de la fenêtre : la ligne de commande, le script ou la requête.
  #firstField() {
    if (this.#tab === 'files') return this.#shell.input;
    return this.#tab === 'python' ? this.#py.editor : this.#refs.editor;
  }

  // Tab complète dans la ligne de commande (onglet « Fichiers »), dans la requête (onglet « SQL ») et décale le script (onglet « Python ») ; vrai quand il a
  // fait quelque chose.
  #tabKey(event, active) {
    if (this.#tab === 'files') return active === this.#shell.input && this.#shell.completeKey(event);
    if (this.#tab === 'python') return active === this.#py.editor && this.#py.tabKey(event);
    return active === this.#refs.editor && this.#completeSql(event);
  }

  // Tab dans la requête : le mot que le curseur touche se complète d'après les tables et colonnes du document (js/console/sql-complete.js). Vrai quand Tab a
  // fait quelque chose ; sinon il reste ce qu'il est (le clavier passe au bouton suivant). Les noms qui restent se lisent sous la requête.
  #completeSql(event) {
    const editor = this.#refs.editor;
    if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing || editor.selectionStart !== editor.selectionEnd) return false;
    const result = completeSql(editor.value, editor.selectionStart, this.#schema.state === 'ready' ? this.#schema.tables : [], sqlName);
    if (!result.changed && !result.options.length) return false;
    event.preventDefault();
    const hint = this.#refs.hint;
    hint.hidden = !result.options.length;
    hint.textContent = result.options.slice(0, 12).join('  ·  ') + (result.options.length > 12 ? '  …' : '');
    hint.title = result.options.join('\n');
    if (result.changed) {
      editor.value = result.text;
      editor.setSelectionRange(result.caret, result.caret);
      this.#o.onDraft(editor.value);
    }
    return true;
  }

  // Le clavier de la liste des tables : les flèches vont de la recherche aux noms et aux colonnes, → ouvre les colonnes d'une table et ← les referme.
  #sideKeys(event, active) {
    const items = [...this.#refs.tables.querySelectorAll('.cs-tn, .cs-col')];
    if (active.classList.contains('cs-tn') && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      const name = active.dataset.table;
      if (this.#open.has(name) !== (event.key === 'ArrowRight')) { event.preventDefault(); this.#toggle(name, 'tn'); }
      return;
    }
    if (active === this.#refs.search || items.includes(active)) listKeys(event, { search: this.#refs.search, items });
  }
}

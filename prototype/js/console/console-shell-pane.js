// Le volet « Fichiers » de la console (lot 4, demande du porteur du 23/12 : « les commandes de Linux permettant de travailler dans des fichiers »). Un journal
// de ce qui a été tapé et de ce que les commandes ont répondu, et en dessous l'invite : le dossier où l'on est, le champ de la ligne, « Exécuter ». Entrée
// exécute, ↑ et ↓ rappellent les lignes d'avant, Tab complète le nom commencé (`onComplete`, js/console/shell-complete.js). La ligne tapée est gardée à chaque
// caractère (`onDraft`) : aucun texte tapé ne se perd. Le volet ne sait pas exécuter une commande : le contrôleur (js/console/console-control.js) le fait et
// lui rend le journal.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const SHOWN = 400; // les lignes du journal qui se dessinent ; le contrôleur en garde autant

export class ShellPane {
  #o;
  #refs;
  #recall = -1; // la ligne rappelée par ↑ (son rang dans l'historique, du plus récent), -1 : celle qu'on tape
  #typed = ''; // ce qui était tapé avant de rappeler une ligne d'avant

  // opts : { t, primary? (faux : « Exécuter » n'est pas le bouton plein : dans le panneau fixé il y a déjà celui de l'explorateur), draft() -> la ligne gardée,
  //   onDraft(texte), onRun(texte), history() -> les lignes d'avant (la plus récente en dernier), onComplete(ligne,
  //   curseur) ->
  //   { line, caret, changed } }
  constructor(opts) {
    this.#o = opts;
    const refs = {
      log: h('div', { class: 'cs-log', role: 'log', 'aria-live': 'polite', tabindex: '0', dataset: { fk: 'shell-log' } }),
      prompt: h('span', { class: 'cs-ps1' }),
      input: h('input', { type: 'text', class: 'cs-cmd', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', dataset: { fk: 'shell-cmd' } }),
      run: h('button', { type: 'button', class: opts.primary === false ? 'btn' : 'btn primary', dataset: { fk: 'shell-run' } }, icon('play'),
        h('span', { class: 'cs-label' })),
    };
    this.#refs = refs;
    this.node = h('div', { class: 'cs-shell', hidden: true }, refs.log, h('div', { class: 'cs-promptbar' }, refs.prompt, refs.input, refs.run));
    refs.input.value = opts.draft();
    refs.input.addEventListener('input', () => { this.#recall = -1; opts.onDraft(refs.input.value); });
    refs.input.addEventListener('keydown', event => this.#key(event));
    refs.run.addEventListener('click', () => this.#run());
    this.relocalize({ t: opts.t });
  }

  get input() { return this.#refs.input; }

  get hidden() { return this.node.hidden; }

  set hidden(value) { this.node.hidden = value; }

  relocalize({ t }) {
    this.#o = { ...this.#o, t };
    const { run, input } = this.#refs;
    run.querySelector('.cs-label').textContent = t('cs.sh.run');
    run.title = t('cs.sh.run.tip');
    input.placeholder = t('cs.sh.placeholder');
    input.setAttribute('aria-label', t('cs.sh.label'));
  }

  // Le dossier où l'on est, devant le champ (« /Factures $ »).
  setPrompt(text) {
    this.#refs.prompt.textContent = `${text} $`;
    this.#refs.prompt.title = text; // un chemin long se coupe à l'écran : le chemin entier est en bulle
  }

  // Dessine le journal : `lines` = [{ kind: 'in' | 'out' | 'ok' | 'err' | 'note', text }] ; le dessin reste au bas, là où la dernière réponse s'écrit. Un
  // journal vide dit à quoi sert le volet.
  paint(lines) {
    const { log } = this.#refs;
    log.replaceChildren();
    if (!lines.length) { log.append(h('p', { class: 'cs-state' }, this.#o.t('cs.sh.intro'))); return; }
    for (const line of lines.slice(-SHOWN)) {
      // une ligne en morceaux (`runs`) : ceux qui ont une famille de couleur la portent (`data-fam`, les jetons de l'explorateur)
      const content = Array.isArray(line.runs) ? line.runs.map(run => (run.fam ? h('span', { dataset: { fam: run.fam } }, run.text) : run.text)) : line.text;
      log.append(h('div', { class: `cs-line cs-line-${line.kind}` }, content));
    }
    log.scrollTop = log.scrollHeight;
  }

  // Vide le champ une fois la ligne partie.
  clearInput() {
    this.#refs.input.value = '';
    this.#recall = -1;
    this.#o.onDraft('');
  }

  focus() { this.#refs.input.focus({ preventScroll: true }); }

  // Ce que la personne a tapé et qui n'est pas parti (la fenêtre se ferme, la langue change).
  get value() { return this.#refs.input.value; }

  setBusy(busy) {
    this.#refs.run.setAttribute('aria-disabled', String(busy));
    this.#refs.input.readOnly = busy;
  }

  #run() {
    const { run, input } = this.#refs;
    if (run.getAttribute('aria-disabled') === 'true') return;
    this.#o.onRun(input.value);
  }

  // Tab de la ligne de commande : complète (vrai) ou laisse le clavier à la fenêtre (faux), qui garde le piège du clavier. Tab complète quand la ligne a du
  // texte ; sur une ligne vide, avec Maj ou sans nom à écrire, il reste ce qu'il est (le clavier passe au bouton suivant, jamais enfermé).
  completeKey(event) {
    if (event.isComposing || !this.#wantsTab(event) || !this.#complete()) return false;
    event.preventDefault();
    return true;
  }

  #wantsTab(event) { return !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && this.#refs.input.value.trim() !== ''; }

  // Vrai quand Tab a fait quelque chose (un nom écrit, ou des noms listés) ; sinon Tab reste ce qu'il est.
  #complete() {
    const { input } = this.#refs;
    const result = this.#o.onComplete(input.value, input.selectionStart === null ? input.value.length : input.selectionStart);
    if (!result || !(result.changed || result.options.length)) return false;
    if (result.changed) {
      input.value = result.line;
      input.setSelectionRange(result.caret, result.caret);
      this.#recall = -1;
      this.#o.onDraft(input.value);
    }
    return true;
  }

  #key(event) {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); this.#run(); return; }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const past = this.#o.history();
    if (!past.length) return;
    event.preventDefault();
    const { input } = this.#refs;
    if (this.#recall === -1) this.#typed = input.value;
    const next = this.#recall + (event.key === 'ArrowUp' ? 1 : -1);
    if (next < -1 || next >= past.length) return;
    this.#recall = next;
    input.value = next === -1 ? this.#typed : past[past.length - 1 - next];
    this.#o.onDraft(input.value);
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

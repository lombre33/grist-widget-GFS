// « Remplir le formulaire » de l'atelier PDF (lot 4c, demande du porteur : « formulaire » parmi les modifications du lot 4). Ce module relie la fenêtre
// (js/atelier/atelier-form-window.js) au travail : la séance lit les pages de la ligne dans le plan et lui rend chaque geste (`plan.setEdits`), le contrôle le
// garde aussitôt dans le brouillon du navigateur (règle absolue du porteur : un texte tapé n'est jamais perdu, dès le premier caractère) ; toute la séance ne
// fait qu'un point de retour, que « Annuler » de l'atelier défait d'un coup. Rien n'est fabriqué ici : les champs se lisent dans le moteur (atelier/forms.js)
// et se remplissent, puis s'aplatissent, à l'enregistrement ; les vignettes de la grille montrent déjà le résultat.

import { openFormWindow, PREVIEW_WIDTH } from './atelier-form-window.js';
import { FormSession } from './atelier-form-session.js';
import * as plan from './atelier-plan.js';

const REPAINT_MS = 300; // la grille derrière ne se redessine pas à chaque lettre

export class PageForm {
  #o;
  #busy = false;
  #timer = null;

  // opts : { S() -> l'état de l'atelier, engine() -> AtelierFrame | null, t, container, inertTargets(), notice(texte),
  //   apply(ligne, page, ajouts, premier) -> vrai quand le plan a changé (le contrôle pose les ajouts, le point de retour, le brouillon),
  //   repaint() (le contrôle redessine la grille), askForm?(opts) (la fenêtre, que les essais remplacent) }
  constructor(opts) { this.#o = { askForm: openFormWindow, ...opts }; }

  // Rend 'edit' quand la personne a demandé à modifier la page à la place (le contrôle ouvre alors « Modifier la page »), sinon null.
  async run() {
    if (this.#busy) return null;
    this.#busy = true;
    try { return await this.#start(); } finally { this.#busy = false; }
  }

  #firstPage(state, line) {
    const chosen = line.pages.filter(page => state.selection.has(page.uid));
    return chosen.find(page => page.uid === state.active) || chosen[0] || line.pages[0];
  }

  async #start() {
    const { S, engine, t, container, inertTargets, notice, askForm } = this.#o;
    const state = S();
    const line = state.selLine && state.selection.size ? plan.lineOf(state.work, state.selLine) : null;
    if (!line || !line.pages.length) { notice(t('at.needSel')); return null; }
    const pages = () => { const now = plan.lineOf(S().work, line.id); return now ? now.pages : []; };
    let committed = false;
    const session = new FormSession({ pages, change: (uid, edits) => {
      if (this.#o.apply(line, uid, edits, !committed)) committed = true;
      this.#later();
    } });
    const first = this.#firstPage(state, line);
    session.go(Math.max(0, line.pages.findIndex(page => page === first)));
    const none = { promise: Promise.resolve(null), cancel() {} };
    const next = await askForm({ container, inertTargets, t, name: line.name, session,
      read: async at => {
        const page = pages()[at];
        const frame = engine();
        const spec = page && !page.blank ? plan.specsOf([page])[0] : null;
        return spec && frame ? frame.fields(spec.src, spec.page) : null;
      },
      base: at => {
        const page = pages()[at];
        const frame = engine();
        if (!page || !frame || page.blank) return none;
        // la page droite, avec tout ce qui y est posé SAUF le formulaire rempli : les champs de la fenêtre le portent
        const spec = { ...plan.specsOf([page])[0], rot: 0, edits: (page.edits || []).filter(edit => edit.k !== 'field') };
        if (!spec.edits.length) delete spec.edits;
        return frame.preview(spec, null, null, 0, 1, PREVIEW_WIDTH);
      } });
    this.#now();
    if (committed && this.#o.S()) this.#o.notice(t('at.step.form'));
    return next === 'edit' ? 'edit' : null;
  }

  #later() {
    if (this.#timer !== null) return;
    this.#timer = setTimeout(() => this.#now(), REPAINT_MS);
  }

  #now() {
    if (this.#timer !== null) { clearTimeout(this.#timer); this.#timer = null; }
    this.#o.repaint();
  }
}

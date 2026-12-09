// « Modifier le texte » de l'atelier PDF (lot 4d, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu déjà présent »). Ce
// module relie la fenêtre (js/atelier/atelier-retext-window.js) au travail : la séance lit les pages de la ligne dans le plan et lui rend chaque geste
// (`plan.setEdits`), le contrôle le garde aussitôt dans le brouillon du navigateur (règle absolue du porteur : un texte tapé n'est jamais perdu, dès le premier
// caractère) ; toute la séance ne fait qu'un point de retour, que « Annuler » de l'atelier défait d'un coup. Rien n'est fabriqué ici : les lignes se lisent
// dans le moteur (atelier/retext-lines.js) et se réécrivent à l'enregistrement (atelier/retext-write.js) ; les vignettes de la grille montrent déjà le
// résultat.

import { openRetextWindow, PREVIEW_WIDTH } from './atelier-retext-window.js';
import { RetextSession } from './atelier-retext-session.js';
import { retextsOf } from './atelier-retext-model.js';
import * as plan from './atelier-plan.js';

const REPAINT_MS = 300; // la grille derrière ne se redessine pas à chaque lettre

export class PageRetext {
  #o;
  #busy = false;
  #timer = null;

  // opts : { S() -> l'état de l'atelier, engine() -> AtelierFrame | null, t, container, inertTargets(), notice(texte),
  //   apply(ligne, page, ajouts, premier) -> vrai quand le plan a changé (le contrôle pose les ajouts, le point de retour, le brouillon),
  //   repaint() (le contrôle redessine la grille), askRetext?(opts) (la fenêtre, que les essais remplacent) }
  constructor(opts) { this.#o = { askRetext: openRetextWindow, ...opts }; }

  // Rend 'edit' quand la personne a demandé à ajouter du texte à la place (le contrôle ouvre alors « Modifier la page »), sinon null.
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
    const { S, engine, t, container, inertTargets, notice, askRetext } = this.#o;
    const state = S();
    const line = state.selLine && state.selection.size ? plan.lineOf(state.work, state.selLine) : null;
    if (!line || !line.pages.length) { notice(t('at.needSel')); return null; }
    const pages = () => { const now = plan.lineOf(S().work, line.id); return now ? now.pages : []; };
    let committed = false;
    const session = new RetextSession({ pages, change: (uid, edits) => {
      if (this.#o.apply(line, uid, edits, !committed)) committed = true;
      this.#later();
    } });
    const first = this.#firstPage(state, line);
    session.go(Math.max(0, line.pages.findIndex(page => page === first)));
    const none = { promise: Promise.resolve(null), cancel() {} };
    const next = await askRetext({ container, inertTargets, t, name: line.name, session, rotated: at => Boolean(pages()[at] && pages()[at].rot),
      read: async at => {
        const page = pages()[at];
        const frame = engine();
        const spec = page && !page.blank ? plan.specsOf([page])[0] : null;
        return spec && frame ? frame.lines(spec.src, spec.page) : null;
      },
      base: (at, retexts) => {
        const page = pages()[at];
        const frame = engine();
        if (!page || !frame || page.blank) return none;
        // la page droite, retouches faites (ou `retexts`, quand la fenêtre en demande d'autres), SANS les ajouts : ils ont leur fenêtre
        const spec = { ...plan.specsOf([page])[0], rot: 0, edits: retexts || retextsOf(page.edits) };
        if (!spec.edits.length) delete spec.edits;
        return frame.preview(spec, null, null, 0, 1, PREVIEW_WIDTH);
      } });
    this.#now();
    if (committed && this.#o.S()) this.#o.notice(t('at.step.retext'));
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

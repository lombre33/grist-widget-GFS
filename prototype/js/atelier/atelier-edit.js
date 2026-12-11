// « Modifier la page » de l'atelier PDF (lot 4, demande du porteur du 08/12 : « modifier les PDF ») : le texte, les formes, les traits et le surlignage qu'on
// pose sur une page. Ce module relie la fenêtre (js/atelier/atelier-edit-window.js) au travail : la séance lit les pages de la ligne dans le plan et lui rend
// chaque geste (`plan.setEdits`), le contrôle le garde aussitôt dans le brouillon du navigateur (règle absolue du porteur : un texte tapé n'est jamais perdu,
// dès le premier caractère) ; toute la séance ne fait qu'un point de retour, que « Annuler » de l'atelier défait d'un coup. Rien n'est fabriqué ici : les
// ajouts se dessinent dans le PDF à l'enregistrement (atelier/edits.js), et les vignettes de la grille les montrent déjà.

import { openEditWindow, PREVIEW_WIDTH } from './atelier-edit-window.js';
import { EditSession } from './atelier-edit-session.js';
import { keptOf } from './atelier-form-model.js';
import * as plan from './atelier-plan.js';

const REPAINT_MS = 300; // la grille derrière ne se redessine pas à chaque lettre

export class PageEditing {
  #o;
  #busy = false;
  #timer = null;

  // opts : { S() -> l'état de l'atelier, engine() -> AtelierFrame | null, pictures() -> la réserve d'images posées (js/atelier/atelier-pictures.js), t,
  //   lang() -> 'fr' | 'en' (le sélecteur de couleur),
  //   container,
  //   inertTargets(), notice(texte),
  //   apply(ligne, page, ajouts, premier) -> vrai quand le plan a changé (le contrôle pose les ajouts, le point de retour, le brouillon),
  //   repaint() (le contrôle redessine la grille), askEdit?(opts) (la fenêtre, que les essais remplacent) }
  constructor(opts) { this.#o = { askEdit: openEditWindow, pictures: () => null, ...opts }; }

  async run() {
    if (this.#busy) return;
    this.#busy = true;
    try { await this.#start(); } finally { this.#busy = false; }
  }

  // La page à montrer : celle qui a le clavier si elle est choisie, sinon la première des pages choisies de la ligne.
  #firstPage(state, line) {
    const chosen = line.pages.filter(page => state.selection.has(page.uid));
    return chosen.find(page => page.uid === state.active) || chosen[0] || line.pages[0];
  }

  async #start() {
    const { S, engine, t, lang, container, inertTargets, notice, askEdit } = this.#o;
    const state = S();
    const line = state.selLine && state.selection.size ? plan.lineOf(state.work, state.selLine) : null;
    if (!line || !line.pages.length) { notice(t('at.needSel')); return; }
    const pages = () => { const now = plan.lineOf(S().work, line.id); return now ? now.pages : []; };
    let committed = false;
    const session = new EditSession({ pages, change: (uid, edits) => {
      const page = pages().find(one => one.uid === uid);
      // les retouches du texte déjà écrit passent intactes
      if (this.#o.apply(line, uid, [...keptOf(page && page.edits), ...edits], !committed)) committed = true;
      this.#later();
    } });
    const first = this.#firstPage(state, line);
    session.go(Math.max(0, line.pages.findIndex(page => page === first)));
    const none = { promise: Promise.resolve(null), cancel() {} };
    await askEdit({ container, inertTargets, t, lang, name: line.name, session, pictures: this.#o.pictures(),
      rotated: at => Boolean(pages()[at] && pages()[at].rot),
      base: at => {
        const page = pages()[at];
        const frame = engine();
        if (!page || !frame) return none;
        // la page droite, ses retouches du texte faites, SANS ses ajouts : ils se dessinent par-dessus
        const spec = { ...plan.specsOf([page])[0], rot: 0, edits: keptOf(page.edits) };
        if (!spec.edits.length) delete spec.edits;
        return frame.preview(spec, null, null, 0, 1, PREVIEW_WIDTH);
      } });
    this.#now();
    if (committed && this.#o.S()) this.#o.notice(t('at.step.edit'));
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

// « Compresser » de l'atelier PDF (lot 3, demande du porteur du 08/12) : la compression du document final. Le geste ne fabrique rien : la fenêtre
// (js/atelier/atelier-compress-window.js) fait mesurer au moteur le poids de chaque niveau, et le choix se pose sur la ligne finale (`decor.compress`,
// js/atelier/atelier-marks.js) comme un repère : un point de retour, le brouillon du navigateur, une version de « Tout conserver ». Le PDF compressé est
// fabriqué par l'enregistrement (js/atelier/atelier-save.js), jamais avant.

import { openCompressWindow } from './atelier-compress-window.js';
import { cleanDecor, marksOf, tokensOf } from './atelier-marks.js';
import { baseOf } from './atelier-save-jobs.js';
import * as plan from './atelier-plan.js';

export class Compression {
  #o;
  #busy = false;

  // opts : { S() -> l'état de l'atelier, engine() -> AtelierFrame | null, t, locale(), container, inertTargets(), notice(texte), apply(ligne, decor, vars)
  //   (pose le décor :
  //   js/atelier/atelier-control.js), askCompress?(opts) (la fenêtre, que les essais remplacent) }
  constructor(opts) { this.#o = { askCompress: openCompressWindow, ...opts }; }

  async run() {
    if (this.#busy) return;
    this.#busy = true;
    try { await this.#start(); } finally { this.#busy = false; }
  }

  async #start() {
    const { t, S, engine, locale, container, inertTargets, notice } = this.#o;
    const { work } = S();
    const line = plan.finalLine(work);
    if (!line) { notice(t('at.decor.none')); return; }
    if (!line.pages.length) { notice(t('at.cp.noPages')); return; }
    const frame = engine();
    const specs = plan.specsOf(line.pages);
    const marks = marksOf(line.decor);
    const tokens = tokensOf(line.decor, { title: baseOf(line.name), locale: locale() });
    const choice = await this.#o.askCompress({ container, inertTargets, t, locale: locale(), name: line.name, level: line.decor ? line.decor.compress : '',
      measure: onLevel => (frame ? frame.measure(specs, marks, tokens, onLevel) : { promise: Promise.resolve('failed'), cancel() {} }) });
    if (!choice) return;
    const now = plan.lineOf(S().work, line.id);
    if (!now || ((now.decor && now.decor.compress) || '') === choice.level) return;
    this.#o.apply(now, cleanDecor({ ...(now.decor || {}), compress: choice.level, compressRatio: choice.ratio }), choice.level);
    notice(choice.level ? t('at.cp.applied', { level: t(`at.cp.${choice.level}`) }) : t('at.cp.removed'));
  }
}

// « Enregistrer en images » de l'atelier PDF (lot 2b, demande du porteur du 08/12) : les pages choisies d'une ligne deviennent des images (PNG ou JPEG) qui se
// téléchargent, sans rien écrire dans le document : une image seule telle quelle, plusieurs rangées dans un ZIP (js/files/zip-store.js). Chaque page est
// dessinée par le moteur (js/atelier/atelier-frame.js, `render`) : rotation de la page comprise, et numéros, filigrane, en-tête et pied quand la ligne est le
// document final et qu'elle en porte (ce qu'on voit dans l'aperçu est ce qui s'écrit). Tout se dessine avant le premier téléchargement : un échec ne laisse
// rien de coupé en deux, et propose de réessayer.

import { saveText } from '../apps/dependencies-export.js';
import { AtelierError } from './atelier-frame.js';
import { openExportWindow } from './atelier-export-window.js';
import { imageNames } from './atelier-images.js';
import { marksOf, tokensOf } from './atelier-marks.js';
import { baseOf } from './atelier-save-jobs.js';
import { makeZip } from '../files/zip-store.js';
import * as plan from './atelier-plan.js';

export class ImageExport {
  #o;
  #busy = false;

  // opts : { S() -> l'état de l'atelier, engine() -> AtelierFrame | null (le moteur, prêt), t, locale(), container, inertTargets(), doc, notice(texte),
  //   ask(opts),
  //   askImages?(opts) (la fenêtre, que les essais remplacent), saveFile?(doc, nom, octets, type) (le téléchargement) }
  constructor(opts) { this.#o = { askImages: openExportWindow, saveFile: saveText, ...opts }; }

  async run() {
    if (this.#busy) return;
    this.#busy = true;
    try { await this.#start(); } finally { this.#busy = false; }
  }

  async #start() {
    const { t, S, container, inertTargets, notice } = this.#o;
    const state = S();
    const line = state.selLine ? plan.lineOf(state.work, state.selLine) : null;
    const ranks = line ? line.pages.map((page, rank) => (state.selection.has(page.uid) ? rank : -1)).filter(rank => rank >= 0) : [];
    if (!line || !ranks.length) { notice(t('at.needSel')); return; }
    const final = state.work.finalId === line.id;
    const marks = final ? marksOf(line.decor) : null;
    const choice = await this.#o.askImages({ container, inertTargets, t, count: ranks.length, withMarks: Boolean(marks) });
    if (!choice) return;
    await this.#render({ line, ranks, choice, final });
  }

  // Les images, une à une ; un échec (le moteur, une page) propose de réessayer.
  async #render(job) {
    const { t, ask, notice } = this.#o;
    try {
      this.#deliver(await this.#draw(job));
    } catch (error) {
      console.warn('GFS : l’atelier n’a pas pu faire les images', error);
      const again = await ask({ title: t('at.img.failTitle'), message: t('at.img.failText'), confirmLabel: t('at.engine.retry'), cancelLabel: t('at.close') });
      if (again) await this.#render(job);
      else notice(t('at.img.failed'));
    }
  }

  async #draw({ line, ranks, choice, final }) {
    const { t, engine, locale, notice } = this.#o;
    const frame = engine();
    if (!frame) throw new AtelierError('closed');
    const decor = final ? line.decor || null : null;
    const marks = marksOf(decor);
    const tokens = tokensOf(decor, { title: baseOf(line.name), locale: locale() });
    const names = imageNames({ base: baseOf(line.name), ranks, total: line.pages.length, format: choice.format, zipWord: t('at.img.zipWord'),
      pageWord: t('at.img.pageWord') });
    const files = [];
    for (const [i, rank] of ranks.entries()) {
      notice(t('at.img.progress', { k: i + 1, n: ranks.length }));
      const made = await frame.render(plan.specsOf([line.pages[rank]])[0], marks, tokens, rank, line.pages.length, choice.dpi, choice.format);
      files.push({ name: names.names[i], bytes: new Uint8Array(made.bytes), mime: made.mime });
    }
    return { files, names };
  }

  #deliver({ files, names }) {
    const { t, doc, notice, saveFile } = this.#o;
    if (names.single) {
      saveFile(doc, files[0].name, files[0].bytes, files[0].mime);
      notice(t('at.img.doneOne', { name: files[0].name }));
      return;
    }
    saveFile(doc, names.zip, makeZip(files.map(file => ({ name: file.name, bytes: file.bytes }))), 'application/zip');
    notice(t('at.img.doneMany', { n: files.length, name: names.zip }));
  }
}

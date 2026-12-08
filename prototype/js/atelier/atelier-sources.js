// Les PDF que l'atelier lit (demande du porteur du 08/12) : un PDF de ce document (que GFS garde, `kept.load` va le chercher dans Grist) ou un PDF de
// l'ordinateur de la personne. Les octets passent au moteur (js/atelier/atelier-frame.js), qui dit combien de pages il a et à quelle taille ; le plan en fait
// une ligne (js/atelier/atelier-plan.js). Tout ce qui peut échouer se dit avec un bouton (jamais d'impasse) : un PDF protégé ou abîmé propose d'en choisir un
// autre, un moteur qui ne démarre pas propose de réessayer.

import { pickFrom } from '../ui/pick-window.js';
import { pickFile } from '../files/import-file.js';
import { looksLikePdf, PDF_EXTENSION } from '../files/gfs-files.js';
import { formatBytes } from '../weight/weight.js';
import { AtelierError } from './atelier-frame.js';
import { reserveSource, addSource } from './atelier-plan.js';

const COMPUTER = '__computer__';
const REFUSED = Object.freeze({ password: 'at.refused.password', damaged: 'at.refused.damaged', big: 'at.refused.big' });

export class Sources {
  #o;

  // opts : { work() -> le plan, frame() -> Promise<AtelierFrame> (le moteur, prêt), kept (js/files/kept-files.js), files() -> les fichiers de l'explorateur, t,
  //   locale(), container,
  //   inertTargets(), ask(opts) -> Promise<boolean>, notice(texte), doc, onRead(id, blob) (un PDF lu : le brouillon en garde les octets) }
  constructor(opts) { this.#o = opts; }

  // Les PDF du document que l'atelier peut lire : ceux que GFS garde, hors corbeille, par nom.
  documentPdfs() {
    const { files, kept } = this.#o;
    return files().filter(file => !file.shortcut && !file.trashed && kept.has(file)).sort((a, b) => a.name.localeCompare(b.name, this.#o.locale()));
  }

  // La liste « Ajouter un PDF » : les PDF du document, et « Un PDF de mon ordinateur… » toujours là. Rend le PDF lu { src, name } (le plan sait le nommer), ou
  // null (renoncé, ou
  // refusé : la phrase a été dite). `only` : 'document' ou 'computer' saute la liste.
  async choose(only = null) {
    const { t, locale, container, inertTargets } = this.#o;
    if (only === 'computer') return this.#computer();
    const pdfs = this.documentPdfs();
    if (only === 'document' && !pdfs.length) return this.#computer();
    const items = [...pdfs.map(file => ({ value: file.key, label: file.name, glyph: 'pdf', hint: formatBytes(file.weight, locale(), t) })),
      { value: COMPUTER, label: t('at.pick.computer'), glyph: 'import', hint: t('at.pick.computerHint'), pinned: true }];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('at.pick.title'), text: pdfs.length ? t('at.pick.text') : t('at.pick.noPdf'), items,
      none: t('at.pick.none'), quick: false });
    if (chosen === null) return null;
    if (chosen === COMPUTER) return this.#computer();
    const file = pdfs.find(each => each.key === chosen);
    return file ? this.fromDocument(file) : null;
  }

  async fromDocument(file) {
    const blob = await this.#o.kept.load(file);
    if (!blob) return null;
    return this.#read(blob, file.name, { kind: 'kept', file });
  }

  async #computer() {
    const { doc } = this.#o;
    const file = await pickFile(doc, `${PDF_EXTENSION},application/pdf`);
    return file ? this.fromComputer(file) : null;
  }

  async fromComputer(file) {
    const { t, notice } = this.#o;
    const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    if (file.size === 0 || !looksLikePdf(head)) { notice(t('at.notPdf', { name: file.name })); return null; }
    return this.#read(file, file.name, { kind: 'computer', blob: file });
  }

  // Le PDF au moteur ; le plan l'apprend (`addSource`). Rend { src, name, pages } ou null.
  async #read(blob, name, origin) {
    const { t, notice, work } = this.#o;
    const plan = work();
    const id = reserveSource(plan);
    notice(t('at.reading', { name }));
    try {
      const frame = await this.#o.frame();
      const info = await frame.open(id, await blob.arrayBuffer());
      addSource(plan, { id, name, pages: info.pages, w: info.w, h: info.h, size: blob.size, origin });
      if (this.#o.onRead) this.#o.onRead(id, blob);
      return { src: id, name, pages: info.pages };
    } catch (error) {
      return this.#failed(error, name, () => this.#read(blob, name, origin));
    }
  }

  // Ce qui n'a pas marché, dit avec son bouton : un PDF refusé propose d'en choisir un autre ; un moteur qui ne démarre pas, de réessayer.
  async #failed(error, name, retry) {
    const { t, ask } = this.#o;
    if (!(error instanceof AtelierError)) {
      console.warn('GFS : l’atelier n’a pas pu lire le PDF', error);
      this.#o.notice(t('at.readFailed', { name, reason: String((error && error.message) || error).slice(0, 120) }));
      return null;
    }
    if (REFUSED[error.kind]) {
      const other = await ask({ title: t('at.refused.title'), message: t(REFUSED[error.kind], { name }), confirmLabel: t('at.refused.other'),
        cancelLabel: t('at.close') });
      return other ? this.choose() : null;
    }
    const again = await ask({ title: t('at.engine.title'), message: error.kind === 'library' ? t('at.engine.library', { which: error.which || 'pdf' }) :
      t('at.engine.frame'),
      confirmLabel: t('at.engine.retry'), cancelLabel: t('at.close') });
    return again ? retry() : null;
  }
}

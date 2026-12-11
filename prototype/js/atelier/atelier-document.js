// « Ouvrir comme document dans Publipostage+ » (lot 1, demande du porteur du 11/12 : « ouvrir un PDF en mode document dans PP+ via une conversion qui
// conserverait un maximum de la mise en page » ; choix : « Oui, par petits lots »). Le moteur de l'atelier (atelier/docconv.js, dans son cadre isolé) lit le
// PDF et en écrit un fichier Word ; l'app le reçoit comme n'importe quel fichier Word qu'on lui donne (« Importer », contrats 5.4, point 1) et l'ouvre comme
// document (Publipostage+ le range d'elle-même sous le nom du fichier : mesuré, faits vérifiés 309). GFS n'écrit rien dans le document Grist.
//
// Deux classes : `DocumentConverter` garde un moteur à part (le même cadre que l'atelier, mais indépendant de sa fenêtre : le geste marche atelier fermé) et le
// ferme après une minute sans demande ; `DocumentGesture` est le geste : prendre les octets du PDF, le convertir, dire ce qui se perd quand il y a de quoi (la
// personne ouvre quand même, ou renonce), puis le donner à l'app. Tout ce qui peut échouer se dit avec un bouton (jamais d'impasse).

import { AtelierFrame, AtelierError, FRAME_PAGE } from './atelier-frame.js';
import { cleanReport, lossy, reportItems } from './atelier-document-report.js';
import { looksLikePdf } from '../files/gfs-files.js';
import { downloadReason } from '../files/download-reason.js';

const FRAME_URL = new URL(FRAME_PAGE, import.meta.url).href;
const IDLE_MS = 60 * 1000; // le moteur se ferme après une minute sans demande
const SOURCE_BASE = 900000000; // les numéros de PDF de ce moteur (le sien seul : ils ne croisent pas ceux de l'atelier)
const TICK_MS = 3000; // la phrase « Conversion de … » se redit tant que la conversion dure (elle s'efface seule au bout de quelques secondes)
export const WORD_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Le nom du fichier Word : celui du PDF, sans son extension.
export const wordNameOf = name => `${String(name || 'document').replace(/\.pdf$/i, '') || 'document'}.docx`;

export class DocumentConverter {
  #o;
  #frame = null; // la promesse du moteur
  #engine = null;
  #serial = 0;
  #busy = 0;
  #timer = null;

  // o : { doc, container }
  constructor(o) { this.#o = o; }

  #ensure() {
    if (!this.#frame) {
      const frame = new AtelierFrame({ doc: this.#o.doc, url: FRAME_URL });
      this.#engine = frame;
      this.#o.container.append(frame.element);
      this.#frame = frame.ready.then(() => frame, error => { this.#drop(); throw error; });
    }
    return this.#frame;
  }

  #drop() {
    if (this.#engine) this.#engine.close();
    this.#engine = null;
    this.#frame = null;
  }

  #rest() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => { if (!this.#busy) this.#drop(); }, IDLE_MS);
  }

  // Le PDF (`buffer` : un ArrayBuffer, transféré) en fichier Word : { buffer, report } ou { failed: true, reason, images }. Refuse avec un `AtelierError`
  // ('password', 'damaged',
  // 'big' : le PDF est refusé ; 'library', 'frame' : le moteur ne démarre pas ; 'closed').
  async convert(buffer) {
    this.#busy += 1;
    clearTimeout(this.#timer);
    let frame = null;
    const src = SOURCE_BASE + (++this.#serial);
    try {
      frame = await this.#ensure();
      await frame.open(src, buffer);
      return await frame.document(src);
    } finally {
      if (frame) frame.forget(src);
      this.#busy -= 1;
      this.#rest();
    }
  }

  close() {
    clearTimeout(this.#timer);
    this.#drop();
  }
}

const REFUSED = Object.freeze({ password: 'at.refused.password', damaged: 'at.refused.damaged', big: 'at.refused.big' });

export class DocumentGesture {
  #o;

  // o : { converter, kept (js/files/kept-files.js), attachments (js/atelier/atelier-attachments.js), t, ask(opts), notice(text), hideNotice(), appName(id),
  //   open(file) -> Promise<bool>
  //   (donne le fichier Word à l'app), app() -> l'identifiant de l'app qui le reçoit, atelier(file) (ouvre ce PDF dans l'Atelier PDF) }
  constructor(o) { this.#o = o; }

  // Les octets du PDF, ou null (la phrase a été dite). `file` : un PDF que GFS garde, ou une pièce jointe de Grist (`file.pj`).
  async #bytes(file) {
    const { kept, attachments, t, ask } = this.#o;
    if (!file.pj) {
      const blob = await kept.load(file);
      return blob ? blob.arrayBuffer() : null;
    }
    let blob;
    try { blob = await attachments.download({ table: file.pj.table, column: file.pj.column, row: file.pj.row, attachment: file.pj.attachment }); }
      catch (error) {
      console.warn('GFS : la pièce jointe ne se télécharge pas', error);
      await ask({ title: t('pdoc.fail.title'), message: t('pdoc.fail.download', { name: file.name, reason: downloadReason(error, t) }),
        confirmLabel: t('at.close') });
      return null;
    }
    if (blob.size === 0 || !looksLikePdf(new Uint8Array(await blob.slice(0, 1024).arrayBuffer()))) {
      await ask({ title: t('pdoc.fail.title'), message: t('at.notPdf', { name: file.name }), confirmLabel: t('at.close') });
      return null;
    }
    return blob.arrayBuffer();
  }

  // Une panne qui se dit avec son bouton : `again` (une conversion qu'un nouvel essai peut réussir) propose « Réessayer », sinon l'Atelier PDF, où le PDF reste
  // lisible.
  async #fail(file, message, again) {
    const { t, ask, atelier } = this.#o;
    const yes = await ask({ title: t('pdoc.fail.title'), message, confirmLabel: t(again ? 'pdoc.fail.retry' : 'pdoc.fail.atelier'),
      cancelLabel: t('at.close') });
    if (!yes) return false;
    if (again) return this.run(file);
    atelier(file);
    return false;
  }

  async #convert(file, buffer) {
    const { converter, t, notice, hideNotice } = this.#o;
    const say = () => notice(t('pdoc.converting', { name: file.name }));
    say();
    const tick = setInterval(say, TICK_MS);
    try { return await converter.convert(buffer); } finally { clearInterval(tick); hideNotice(); }
  }

  // Les mots d'une panne du moteur : { message, again }.
  #why(error, file) {
    const { t } = this.#o;
    if (error instanceof AtelierError && REFUSED[error.kind]) return { message: t(REFUSED[error.kind], { name: file.name }), again: false };
    return { message: t('pdoc.fail.library'), again: true };
  }

  // Rend vrai quand le document s'est ouvert dans l'app.
  async run(file) {
    const { t, ask, appName, open } = this.#o;
    const buffer = await this.#bytes(file);
    if (!buffer) return false;
    let done;
    try { done = await this.#convert(file, buffer); } catch (error) {
      if (error instanceof AtelierError && error.kind === 'closed') return false;
      const why = this.#why(error, file);
      return this.#fail(file, why.message, why.again);
    }
    if (done.failed) return this.#fail(file, t(`pdoc.fail.${done.reason}`, { name: file.name }), done.reason === 'library');
    const report = cleanReport(done.report);
    if (lossy(report)) {
      const go = await ask({ title: t('pdoc.report.title', { name: file.name }), message: t('pdoc.report.intro'), items: reportItems(report, t),
        note: t('pdoc.report.note', { app: appName(this.#o.app()) }), confirmLabel: t('pdoc.report.open'), cancelLabel: t('at.cancel') });
      if (!go) return false;
    }
    return open(new File([done.buffer], wordNameOf(file.name), { type: WORD_TYPE }));
  }
}

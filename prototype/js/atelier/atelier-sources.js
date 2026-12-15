// Les PDF que l'atelier lit (demande du porteur du 08/12) : un PDF de ce document (que GFS garde, `kept.load` va le chercher dans Grist) ou un PDF de
// l'ordinateur de la personne. Les octets passent au moteur (js/atelier/atelier-frame.js), qui dit combien de pages il a et à quelle taille ; le plan en fait
// une ligne (js/atelier/atelier-plan.js). Tout ce qui peut échouer se dit avec un bouton (jamais d'impasse) : un PDF protégé ou abîmé propose d'en choisir un
// autre, un moteur qui ne démarre pas propose de réessayer.

import { pickFrom } from '../ui/pick-window.js';
import { pickFile, pickFiles } from '../files/import-file.js';
import { looksLikePdf, PDF_EXTENSION, PDF_MIME } from '../files/gfs-files.js';
import { formatBytes } from '../weight/weight.js';
import { AtelierError } from './atelier-frame.js';
import { downloadReason } from '../files/download-reason.js';
import { reserveSource, addSource } from './atelier-plan.js';
import { IMAGE_ACCEPT, pdfNameOf } from './atelier-images.js';

const COMPUTER = '__computer__';
const ATTACHMENTS = '__attachments__';
const IMAGES = '__images__';
const REFUSED = Object.freeze({ password: 'at.refused.password', damaged: 'at.refused.damaged', big: 'at.refused.big' });

export class Sources {
  #o;

  // opts : { work() -> le plan, frame() -> Promise<AtelierFrame> (le moteur, prêt), kept (js/files/kept-files.js), files() -> les fichiers de l'explorateur, t,
  //   locale(), container,
  //   inertTargets(), ask(opts) -> Promise<boolean>, notice(texte), doc, onRead(id, blob) (un PDF lu : le brouillon en garde les octets),
  //   attachments (js/atelier/atelier-attachments.js : les PDF des colonnes « Pièces jointes » ; sans lui, l'article n'est pas offert),
  //   reading?(phrase | null) (un PDF se lit, ou n'en lit plus : l'atelier le dit à la place de son accueil tant qu'il n'a aucune ligne) }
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
    if (only === 'images') return this.#images();
    const pdfs = this.documentPdfs();
    if (only === 'document' && !pdfs.length) return this.#computer();
    const items = [...pdfs.map(file => ({ value: file.key, label: file.name, glyph: 'pdf', hint: formatBytes(file.weight, locale(), t) })),
      ...(this.#o.attachments ? [{ value: ATTACHMENTS, label: t('at.pick.attachments'), glyph: 'paperclip', hint: t('at.pick.attachmentsHint'),
        pinned: true }] : []),
      { value: COMPUTER, label: t('at.pick.computer'), glyph: 'import', hint: t('at.pick.computerHint'), pinned: true },
      { value: IMAGES, label: t('at.pick.images'), glyph: 'picture', hint: t('at.pick.imagesHint'), pinned: true }];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('at.pick.title'), text: pdfs.length ? t('at.pick.text') : t('at.pick.noPdf'), items,
      none: t('at.pick.none'), quick: false });
    if (chosen === null) return null;
    if (chosen === COMPUTER) return this.#computer();
    if (chosen === IMAGES) return this.#images();
    if (chosen === ATTACHMENTS) return this.#fromColumns();
    const file = pdfs.find(each => each.key === chosen);
    return file ? this.fromDocument(file) : null;
  }

  async fromDocument(file, lenient = false) {
    return this.#waiting(this.#o.t('at.waiting', { name: file.name }), async () => {
      const blob = await this.#o.kept.load(file);
      return blob ? this.#read(blob, file.name, { kind: 'kept', file }, lenient) : null;
    });
  }

  // Pendant qu'un PDF se télécharge puis passe au moteur, l'atelier dit « Ouverture de X… » (jamais son accueil, qui dirait qu'il n'y a aucun PDF) ; la phrase
  // part quand la lecture finit, réussie ou non.
  async #waiting(text, read) {
    if (this.#o.reading) this.#o.reading(text);
    try { return await read(); } finally { if (this.#o.reading) this.#o.reading(null); }
  }

  // Plusieurs PDF choisis dans l'explorateur, lus l'un après l'autre dans l'ordre de la liste (`items` : { pdf } pour un PDF que GFS garde, { piece } pour une
  // pièce jointe de Grist). Rend { got: [{ src, name, pages }], failed: [noms] }. Un PDF que le moteur refuse (protégé, abîmé) ne pose pas sa question ici :
  // elle arrêterait les autres ; son nom est rendu et le geste continue. Un PDF déjà ouvert dans l'atelier n'est pas relu : c'est le même.
  async fromMany(items) {
    const got = [];
    const failed = [];
    for (const item of items) {
      const file = item.pdf || item.piece;
      const { table, column, row, attachment } = item.piece ? item.piece.pj : {};
      const one = (item.pdf && this.opened(item.pdf)) || await (item.pdf ? this.fromDocument(item.pdf, true) :
        this.fromAttachment({ table, column, row, attachment }, file.name, true));
      if (one) got.push(one); else failed.push(file.name);
    }
    return { got, failed };
  }

  // Le PDF que GFS garde, s'il est déjà une source du plan : { src, name, pages }, sinon null (le plan le sait même quand plus aucune de ses pages n'y est :
  // `reopenSource`, js/atelier/atelier-plan.js).
  opened(file) {
    const source = Object.values(this.#o.work().sources).find(each => each.origin.kind === 'kept' && each.origin.file.key === file.key);
    return source ? { src: source.id, name: source.name, pages: source.pages } : null;
  }

  // Les PDF des colonnes « Pièces jointes » du document : la liste vient des cellules que la personne peut lire, rien n'est copié avant le choix. Une liste
  // vide, ou une lecture que Grist refuse, dit pourquoi et propose le PDF de l'ordinateur (jamais d'impasse).
  async #fromColumns() {
    const { t, ask, notice, container, inertTargets, attachments } = this.#o;
    let list = [];
    let failure = false;
    notice(t('at.pj.reading'));
    try { list = await attachments.list(); } catch (error) { failure = true; console.warn('GFS : les pièces jointes du document ne se lisent pas', error); }
    if (!list.length) {
      const other = await ask({ title: t('at.pj.noneTitle'), message: t(failure ? 'at.pj.failed' : 'at.pj.none'), confirmLabel: t('at.pick.computer'),
        cancelLabel: t('at.close') });
      return other ? this.#computer() : null;
    }
    const named = item => item.name || t('at.pj.unnamedFile', { n: item.attachment });
    const items = list.map(item => ({ value: item.key, label: named(item), glyph: 'pdf',
      hint: `${item.table} › ${item.column} · ${item.rowName}${item.size ? ` · ${formatBytes(item.size, this.#o.locale(), t)}` : ''}` }));
    const chosen = await pickFrom({ container, inertTargets, t, title: t('at.pj.title'), text: t('at.pj.text'), items, none: t('at.pick.none'), quick: false });
    const item = list.find(each => each.key === chosen);
    return item ? this.fromAttachment(item, named(item)) : null;
  }

  // Un PDF d'une colonne « Pièces jointes » : téléchargé (le serveur refuse ce que la personne ne peut pas lire), jugé sur son contenu, puis lu. L'original
  // reste dans sa cellule : « Tout conserver » ne le copie pas.
  async fromAttachment(item, name, lenient = false) {
    return this.#waiting(this.#o.t('at.waiting', { name }), () => this.#attachment(item, name, lenient));
  }

  async #attachment(item, name, lenient) {
    const { t, notice, attachments } = this.#o;
    notice(t('at.reading', { name }));
    let blob;
    try { blob = await attachments.download(item); } catch (error) {
      console.warn('GFS : la pièce jointe ne se télécharge pas', error);
      notice(t('at.pj.downloadFailed', { name, reason: downloadReason(error, t) }));
      return null;
    }
    const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
    if (blob.size === 0 || !looksLikePdf(head)) { notice(t('at.notPdf', { name })); return null; }
    const fileName = /\.pdf$/i.test(name) ? name : `${name}${PDF_EXTENSION}`;
    return this.#read(blob, fileName, { kind: 'attachment', table: item.table, column: item.column, row: item.row, attachment: item.attachment }, lenient);
  }

  async #computer() {
    const { doc } = this.#o;
    const file = await pickFile(doc, `${PDF_EXTENSION},application/pdf`);
    return file ? this.fromComputer(file) : null;
  }

  async #images() {
    const files = await pickFiles(this.#o.doc, IMAGE_ACCEPT);
    return files.length ? this.fromImages(files) : null;
  }

  // Des images de l'ordinateur : le moteur en fait un PDF (une page par image, dans l'ordre), lu ensuite comme n'importe quel PDF de l'ordinateur ; ce PDF est
  // `generated` : il n'a pas d'original, « Tout conserver » ne le garde pas à part. Une image que le moteur ne lit pas est nommée, avec un bouton pour en
  //   choisir d'autres.
  async fromImages(files) {
    return this.#waiting(this.#o.t('at.waiting.images', { n: files.length }), () => this.#imageFiles(files));
  }

  async #imageFiles(files) {
    const { t, notice } = this.#o;
    notice(t('at.images.reading', { n: files.length }));
    let pdf;
    try {
      const frame = await this.#o.frame();
      pdf = await frame.images(await Promise.all(files.map(file => file.arrayBuffer())));
    } catch (error) {
      return this.#imageFailed(error, files);
    }
    const blob = new Blob([pdf], { type: PDF_MIME });
    return this.#read(blob, pdfNameOf(files, t('at.images.name')), { kind: 'computer', blob, generated: true });
  }

  async #imageFailed(error, files) {
    const { t, ask } = this.#o;
    if (!(error instanceof AtelierError) || error.kind !== 'image') return this.#failed(error, t('at.images.name'), () => this.fromImages(files));
    const at = Number(error.which);
    const other = await ask({ title: t('at.images.failTitle'), message: t('at.images.fail', { name: files[at] ? files[at].name : t('at.images.name') }),
      confirmLabel: t('at.images.other'), cancelLabel: t('at.close') });
    return other ? this.#images() : null;
  }

  async fromComputer(file) {
    return this.#waiting(this.#o.t('at.waiting', { name: file.name }), async () => {
      const { t, notice } = this.#o;
      const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
      if (file.size === 0 || !looksLikePdf(head)) { notice(t('at.notPdf', { name: file.name })); return null; }
      return this.#read(file, file.name, { kind: 'computer', blob: file });
    });
  }

  // Le PDF au moteur ; le plan l'apprend (`addSource`). Rend { src, name, pages } ou null.
  async #read(blob, name, origin, lenient = false) {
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
      return this.#failed(error, name, () => this.#read(blob, name, origin, lenient), lenient);
    }
  }

  // Ce qui n'a pas marché, dit avec son bouton : un PDF refusé propose d'en choisir un autre ; un moteur qui ne démarre pas, de réessayer.
  // `lenient` : un PDF parmi d'autres choisis ensemble : un PDF refusé se rend sans question (le geste continue avec les autres).
  async #failed(error, name, retry, lenient = false) {
    const { t, ask } = this.#o;
    if (!(error instanceof AtelierError)) {
      console.warn('GFS : l’atelier n’a pas pu lire le PDF', error);
      this.#o.notice(t('at.readFailed', { name, reason: String((error && error.message) || error).slice(0, 120) }));
      return null;
    }
    if (REFUSED[error.kind] && lenient) return null;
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

// L'enregistrement de l'atelier PDF (demande du porteur du 08/12) : le seul geste de l'atelier qui écrit dans le document. Il vérifie d'abord qu'il y a quelque
// chose à écrire (un document final, des pages, un changement) et qu'on peut écrire, et dit sinon pourquoi, avec un bouton (jamais d'impasse : annuler le
// dernier geste, continuer le travail, télécharger une copie) ; puis la fenêtre « Enregistrer le PDF » (js/atelier/atelier-save-window.js) demande le nom et ce
// que GFS garde. Le moteur fabrique tous les PDF avant que le premier ne parte (un échec de fabrication n'écrit rien) ; ils sont rangés par
// js/files/kept-files.js, comme n'importe quel PDF que GFS garde : le nom pris passe par sa fenêtre (remplacer, garder les deux, renoncer), un fichier nouveau
// va dans le dossier ouvert. Un original qui porte le nom de la version finale prend « Nom (avant).pdf » ; si la version finale n'est finalement pas écrite, il
// retrouve son nom.

import { AtelierError } from './atelier-frame.js';
import { saveBlob } from '../files/kept-files.js';
import { PDF_MIME, cleanName, sameName } from '../files/gfs-files.js';
import { formatBytes } from '../weight/weight.js';
import { openSaveWindow } from './atelier-save-window.js';
import { jobsOf, summaryOf, baseOf, KEEP } from './atelier-save-jobs.js';
import { marksOf, metaOf, tokensOf, compressOf } from './atelier-marks.js';
import * as plan from './atelier-plan.js';
import { redactedPages } from './atelier-edits.js';
import { filledFields } from './atelier-form-model.js';

export const SAVE_ORIGIN = 'atelier'; // la valeur de la colonne « Origine » d'un PDF que l'atelier a fabriqué

const sentence = text => (/[.!?…]$/.test(text) ? text : `${text}.`);

export class AtelierSave {
  #o;
  #busy = false;

  // opts : { S() -> l'état de l'atelier, frame() -> Promise<AtelierFrame>, done() (le travail est enregistré), undo() (annuler le dernier geste), t, locale(),
  //   container, inertTargets(),
  //   ask(opts) -> Promise<boolean>, notice(texte), kept (js/files/kept-files.js), files() -> les fichiers de l'explorateur, readonly(), fullAccess(),
  //   writeBlock() -> pourquoi rien
  //   ne s'écrit (ou null), folder() -> le dossier ouvert ('' : aucun), producer() -> le nom de la suite, doc,
  //   askSave?(opts), saveFile?(doc, blob, name) : la fenêtre « Enregistrer le PDF » et le téléchargement, que les essais remplacent }
  constructor(opts) { this.#o = { askSave: openSaveWindow, saveFile: saveBlob, ...opts }; }

  async open() {
    if (this.#busy) return;
    this.#busy = true;
    try { await this.#start(); } finally { this.#busy = false; }
  }

  async #start() {
    const { t, ask } = this.#o;
    const work = this.#o.S().work;
    const line = plan.finalLine(work);
    if (!line) { this.#o.notice(t('at.final.none')); return; }
    if (!line.pages.length) {
      if (await ask({ title: t('at.zero.title'), message: t('at.zero.text'), confirmLabel: t('at.zero.undo'), cancelLabel: t('at.close') })) this.#o.undo();
      return;
    }
    if (plan.isUnchanged(work)) {
      await ask({ title: t('at.unchanged.title'), message: t('at.unchanged.text'), confirmLabel: t('at.unchanged.continue') }); return; }
    const block = this.#block();
    if (block) { await this.#blocked(block, line); return; }
    const outcome = await this.#window(work, line);
    if (outcome === 'saved') this.#o.done();
  }

  // Pourquoi rien ne peut s'écrire, ou null : le document en lecture seule, l'accès complet que GFS n'a pas, ou ce que dit le contrôleur (document d'avant, GFS
  // plus ancien).
  #block() {
    const { t, readonly, fullAccess, writeBlock } = this.#o;
    if (readonly()) return t('at.readonly.text');
    if (!fullAccess()) return t('gfs.needsFullAccess');
    return writeBlock();
  }

  // Rien ne s'écrit ici, mais la personne n'est pas laissée là : une copie du document final se télécharge.
  async #blocked(block, line) {
    const { t, ask, notice } = this.#o;
    const yes = await ask({ title: t('at.readonly.title'), message: `${block} ${t('at.readonly.keep')}`, confirmLabel: t('at.save.download'),
      cancelLabel: t('at.close') });
    if (!yes) return;
    const outcome = await this.#copy({ name: cleanName(line.name), progress: text => notice(text) });
    if (!outcome.ok) notice(outcome.text);
  }

  #window(work, line) {
    const { t, container, inertTargets, locale, files, kept } = this.#o;
    const taken = (name, keep) => {
      const wanted = cleanName(name);
      const { rename } = jobsOf(work, { name, keep, t });
      return Boolean(wanted) && files().some(file => !file.shortcut && !file.trashed && kept.has(file) && sameName(file.name, wanted) &&
        !(rename && rename.file.key === file.key));
    };
    const summary = (name, keep) => summaryOf(work, jobsOf(work, { name, keep, t }), t);
    const redacted = redactedPages(plan.finalLine(work).pages); // les pages caviardées deviennent des images : la fenêtre le dit
    const filled = filledFields(plan.finalLine(work).pages); // un formulaire rempli est aplati dans la copie : la fenêtre le dit
    return this.#o.askSave({ container, inertTargets, t, locale: locale(), name: cleanName(line.name), taken, summary, redacted, filled,
      run: request => this.#run(request) });
  }

  // Ce que la fenêtre demande : enregistrer (`copy` faux) ou télécharger une copie. Rend { ok, text, retry } ; un échec n'écrit pas de fichier de plus qu'il
  // n'en a écrit.
  async #run(request) {
    try {
      return request.copy ? await this.#copy(request) : await this.#store(request);
    } catch (error) {
      console.warn('GFS : l’atelier n’a pas pu enregistrer', error);
      return { ok: false, retry: true, text: this.#failure(error) };
    }
  }

  #failure(error) {
    const { t } = this.#o;
    const reason = error instanceof AtelierError ? t(error.kind === 'build' ? 'at.save.buildFailed' : 'at.save.engineFailed') :
      sentence(String((error && error.message) || error).slice(0, 120));
    return t('at.save.failed', { reason });
  }

  // Le PDF des `pages` ; `name` : son nom de fichier ; `title` : son titre (écrit dans le PDF avec le nom de la suite, sans rien d'autre sur la personne, sauf
  // ce que la personne a écrit dans « Informations ») ; `decor` : ses repères, ses informations et sa compression (js/atelier/atelier-marks.js), ou null.
  async #build(pages, name, title, decor = null) {
    const frame = await this.#o.frame();
    const meta = { ...metaOf(decor, title), producer: this.#o.producer() };
    const tokens = tokensOf(decor, { title, locale: this.#o.locale() });
    const bytes = await frame.build(plan.specsOf(pages), meta, marksOf(decor), tokens, compressOf(decor));
    return new File([bytes], name, { type: PDF_MIME });
  }

  // « Télécharger une copie » : le document final tel qu'il est, sans rien écrire dans le document.
  async #copy({ name, progress }) {
    const { t, doc } = this.#o;
    const line = plan.finalLine(this.#o.S().work);
    const final = cleanName(name);
    progress(t('at.save.progress', { k: 1, n: 1 }));
    const file = await this.#build(line.pages, final, baseOf(final), line.decor || null);
    this.#o.saveFile(doc, file, final);
    this.#o.notice(t('at.save.downloaded', { name: final }));
    return { ok: true, text: '' };
  }

  // « Enregistrer » : tout se fabrique d'abord, puis s'écrit : le renommage de l'original, la version finale (si la personne renonce au nom pris, rien d'autre
  // ne bouge), puis l'original venu de l'ordinateur et les versions (un nom pris y prend un numéro, sans question).
  async #store({ name, keep, progress }) {
    const { t, kept, locale } = this.#o;
    const work = this.#o.S().work;
    const jobs = jobsOf(work, { name, keep, t });
    const base = baseOf(jobs.final.name);
    const total = 1 + jobs.steps.length;
    let done = 0;
    const make = job => { progress(t('at.save.progress', { k: ++done, n: total })); return this.#build(job.pages, job.name, base, job.decor); };
    const finalFile = await make(jobs.final);
    const stepFiles = [];
    for (const step of jobs.steps) stepFiles.push(await make(step));
    progress(t('at.save.sending', { name: jobs.final.name }));
    const renamed = jobs.rename ? await kept.rename(jobs.rename.file, jobs.rename.name) : null;
    const saved = await this.#putFinal(finalFile, jobs, renamed);
    if (!saved) return { ok: false, retry: false, text: t('at.save.skipped') };
    const rest = await this.#putRest(jobs, stepFiles);
    const size = formatBytes(finalFile.size, locale(), t);
    const versions = rest.saved + (renamed ? 1 : 0);
    this.#o.notice(keep === KEEP.all ? t('at.save.doneAll', { name: saved.name, n: versions }) : t('at.save.done', { name: saved.name, size }));
    if (rest.failed.length) this.#o.notice(t('at.save.versionFailed', { names: rest.failed.join(', ') }));
    return { ok: true, text: '' };
  }

  // La version finale : rendue { name } ; `null` quand la personne renonce au nom pris. Un échec, ou un renoncement, rend son nom à l'original (si on peut)
  // avant de remonter.
  async #putFinal(file, jobs, renamed) {
    let saved;
    try {
      saved = await this.#deposit(file, {});
    } catch (error) {
      await this.#undoRename(jobs, renamed);
      throw error;
    }
    if (saved.status !== 'skipped') return saved;
    await this.#undoRename(jobs, renamed);
    return null;
  }

  #undoRename(jobs, renamed) {
    return renamed ? this.#o.kept.rename(jobs.rename.file, jobs.rename.file.name).catch(() => null) : Promise.resolve();
  }

  // L'original de l'ordinateur et les versions : { saved (le nombre de PDF gardés), failed (les noms de ceux qui n'ont pas pu partir) }.
  async #putRest(jobs, stepFiles) {
    const rest = { saved: 0, failed: [] };
    const put = async (file, label) => {
      try { await this.#deposit(file, { choice: 'both' }); rest.saved += 1; } catch (error) {
        console.warn('GFS : une version n’a pas pu être gardée', error); rest.failed.push(label); }
    };
    if (jobs.original) await put(new File([jobs.original.blob], jobs.original.name, { type: PDF_MIME }), jobs.original.name);
    for (const [i, file] of stepFiles.entries()) await put(file, jobs.steps[i].name);
    return rest;
  }

  // Un PDF au document (js/files/kept-files.js `deposit`) : le nom pris passe par sa fenêtre sauf si `batch.choice` répond d'avance.
  #deposit(file, batch) {
    return this.#o.kept.deposit({ file, name: file.name, app: SAVE_ORIGIN, appName: '', folder: this.#o.folder(), repeat: false, batch });
  }
}

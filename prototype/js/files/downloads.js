// Le téléchargement en ZIP d'un dossier ou d'un choix de fichiers (demande du porteur du 10/12), côté tâche : les fichiers se lisent un par un (comme les
// imports : jamais deux à la fois), la tâche dit où elle en est, et la personne peut l'annuler. Un fichier qui ne se lit pas ne fait pas perdre les autres : la
// tâche attend la personne, qui télécharge ce qui est prêt, réessaie ce qui a échoué, ou renonce (« Jamais d'impasse »). Le ZIP se fait dans le navigateur,
// sans rien écrire dans le document (js/files/zip-store.js) : un ZIP d'au plus 2 Gio, plusieurs au-delà. La tâche ne sait rien d'un PDF ni d'une pièce jointe :
// ce qu'on lit est `read`, et ce qui part est `deliver`. L'écran (js/explorer/download-panel.js) ne fait que montrer son état ; elle continue explorateur
// fermé.
//
// Un seul document (« Télécharger » du menu d'un fichier d'app, décidé le 11/12 : un fichier = un fichier) suit le même chemin, sans ZIP : `single` ; le
// document part tel que son app l'a fabriqué. Un document que son app rend en plusieurs formats (23/12, Board+ : le `.json` et le PDF) fait plusieurs éléments
// du plan, un par format (`item.format`) : chacun se lit à part, sous le même nom, et le « Télécharger » de son menu fait alors un petit ZIP, jamais `single`.
//
// opts : { read(file, item) -> Promise<{ blob, extension? }> (lit un fichier, dans le format de `item.format` quand il en a un : une erreur dit pourquoi ;
//   `extension` :
//   à ajouter au nom d'une pièce qui n'en a pas),
//   deliver(name, blob, type) (offre le ZIP, ou le document seul, au navigateur ; `type` : celui du blob), t(clé, variables),
//   notice(texte), reason(error) -> la phrase d'un échec de lecture, size(octets) -> « 2,2 Mo », now() -> Date }

import { zipBlob, planParts, ZipLimitError } from './zip-store.js';

const PHASES = ['idle', 'reading', 'partial', 'failed', 'building', 'buildFailed'];

// Ce qui désigne un élément du plan dans ce que la tâche a lu : son chemin, et son format quand son document en a plusieurs.
const keyOf = item => (item.format ? `${item.path}.${item.format}` : item.path);

export class Downloads {
  #o;
  #listeners = new Set();
  #phase = 'idle';
  #run = 0; // le numéro de la tâche : une réponse qui arrive après un « Annuler » est ignorée
  #job = null; // { plan, name, got: Map(chemin -> blob), extensions: Map(chemin -> extension), failed: [{ item, text }], done, current }

  constructor(opts) { this.#o = opts; }

  get busy() { return this.#phase !== 'idle'; }

  // Ce que l'écran montre : { phase, name, single, total, done, current, failed: [{ path, text }], ready, left, error }, ou null quand rien n'est en cours.
  get state() {
    const job = this.#job;
    if (!job) return null;
    return { phase: this.#phase, name: job.name, single: job.single, total: job.plan.items.length, done: job.done, current: job.current, ready: job.got.size,
      left: job.plan.left,
      failed: job.failed.map(({ item, text }) => ({ path: item.format ? keyOf(item) : item.path, text })), error: job.buildError || '' };
  }

  onChange(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit() { for (const listener of this.#listeners) listener(); }

  #phaseIs(phase) {
    if (!PHASES.includes(phase)) throw new Error(`Phase inconnue : ${phase}`);
    this.#phase = phase;
    this.#emit();
  }

  // Une tâche à la fois. Rend faux quand une autre est en cours (rien ne démarre) ; sinon la promesse finit avec la tâche (ou quand elle attend la personne).
  async start(plan, name, { single = false } = {}) {
    if (this.busy || !plan.items.length) return false;
    const run = ++this.#run;
    this.#job = { plan, name, single, got: new Map(), extensions: new Map(), failed: [], done: 0, current: '' };
    await this.#readAll(plan.items, run);
    return true;
  }

  async #readAll(items, run) {
    const job = this.#job;
    this.#phaseIs('reading');
    for (const item of items) {
      job.current = item.file.name;
      this.#emit();
      try {
        const { blob, extension } = await this.#o.read(item.file, item);
        if (run !== this.#run) return;
        job.got.set(keyOf(item), blob);
        if (extension) job.extensions.set(keyOf(item), extension);
      } catch (error) {
        if (run !== this.#run) return;
        console.warn('GFS : un fichier du ZIP ne se lit pas', error);
        job.failed.push({ item, text: this.#o.reason(error) });
      }
      job.done += 1;
      this.#emit();
    }
    job.current = '';
    if (!job.failed.length) await (job.single ? this.#deliverOne(run) : this.#build(run));
    else this.#phaseIs(job.got.size ? 'partial' : 'failed');
  }

  // La personne renonce : plus rien n'est lu, ce qui avait été lu est oublié.
  cancel() {
    if (!this.busy) return;
    const single = Boolean(this.#job && this.#job.single);
    this.#run += 1;
    this.#job = null;
    this.#phase = 'idle';
    this.#emit();
    this.#o.notice(this.#o.t(single ? 'zip.one.cancelled' : 'zip.cancelled'));
  }

  // Ferme l'écran d'une tâche qui n'a plus rien à dire (un échec que la personne a lu).
  dismiss() { this.cancel(); }

  // Relit seulement ce qui a échoué ; ce qui était prêt reste prêt.
  async retry() {
    const job = this.#job;
    if (!job || !['partial', 'failed'].includes(this.#phase)) return;
    const items = job.failed.map(({ item }) => item);
    job.failed = [];
    job.done -= items.length;
    await this.#readAll(items, this.#run);
  }

  // Le ZIP de ce qui est prêt, sans ce qui n'a pas pu être lu.
  async deliverReady() {
    if (this.#job && this.#phase === 'partial') await this.#build(this.#run);
  }

  // « Réessayer » après un ZIP qui n'a pas pu se faire.
  async rebuild() {
    if (this.#job && this.#phase === 'buildFailed') await this.#build(this.#run);
  }

  // Un seul document : il part tel quel, sous son nom (et l'extension du format que son app a fabriqué).
  async #deliverOne(run) {
    const job = this.#job;
    const [item] = job.plan.items;
    const blob = job.got.get(keyOf(item));
    const name = item.path + (job.extensions.has(keyOf(item)) ? `.${job.extensions.get(keyOf(item))}` : '');
    if (run !== this.#run) return;
    this.#o.deliver(name, blob, blob.type || 'application/octet-stream');
    this.#o.notice(this.#o.t('zip.one.done', { name, size: this.#o.size(blob.size) }));
    this.#job = null;
    this.#phase = 'idle';
    this.#emit();
  }

  // Les ZIP, une partie après l'autre, offerts au navigateur.
  async #build(run) {
    const job = this.#job;
    const { t, notice } = this.#o;
    this.#phaseIs('building');
    try {
      const entries = [...job.plan.items.filter(item => job.got.has(keyOf(item))).map(item => ({ name: item.path + (job.extensions.has(keyOf(item)) ?
        `.${job.extensions.get(keyOf(item))}` : ''), blob: job.got.get(keyOf(item)), date: item.date, size: item.size })),
          ...job.plan.dirs.map(path => ({ name: path, dir: true,
        size: 0 }))];
      const parts = planParts(entries);
      for (const [at, part] of parts.entries()) {
        const blob = await zipBlob(part, this.#o.now());
        if (run !== this.#run) return;
        this.#o.deliver(parts.length === 1 ? `${job.name}.zip` : t('zip.partName', { name: job.name, k: at + 1, n: parts.length }), blob);
      }
      const missing = job.failed.length;
      const size = [...job.got.values()].reduce((sum, blob) => sum + blob.size, 0);
      const done = parts.length === 1 ? t('zip.done', { name: `${job.name}.zip`, n: job.got.size, size: this.#o.size(size) }) :
        t('zip.doneParts', { name: job.name, parts: parts.length, n: job.got.size, size: this.#o.size(size) });
      notice([done, missing ? t('zip.missing', { n: missing }) : '', this.#leftSentence(job.plan.left)].filter(Boolean).join(' '));
      this.#job = null;
      this.#phase = 'idle';
      this.#emit();
    } catch (error) {
      if (run !== this.#run) return;
      console.warn('GFS : le ZIP n’a pas pu être fait', error);
      job.buildError = error instanceof ZipLimitError ? t('zip.err.limit') : String((error && error.message) || error).slice(0, 120);
      this.#phaseIs('buildFailed');
    }
  }

  // La phrase de ce qui est resté dehors : des documents d'apps, des raccourcis (chaque compte non nul dit sa part).
  #leftSentence(left) {
    const { t } = this.#o;
    return [left.apps > 0 ? t('zip.left.apps', { n: left.apps }) : '', left.shortcuts > 0 ? t('zip.left.shortcuts', { n: left.shortcuts }) :
      ''].filter(Boolean).join(' ');
  }
}

// Le module Atelier PDF de GFS (demande du porteur du 08/12) : un PDF du document, ou plusieurs, s'ouvrent en vignettes ; on déplace, tourne, copie d'une ligne
// à l'autre, extrait et supprime des pages, puis on enregistre. Le module ne se charge qu'au premier clic sur son bouton (js/shell/atelier-entry.js) : GFS ne
// paie rien tant que la personne n'ouvre pas l'atelier. Ce contrôle tient le travail (le plan : js/atelier/atelier-plan.js, jamais un PDF intermédiaire), le
// moteur dans son cadre isolé (js/atelier/atelier-frame.js) et la fenêtre (js/atelier/atelier-window.js), et relie les gestes (js/atelier/atelier-gestures.js)
// à l'écran. Fermer l'atelier garde le travail : le rouvrir le reprend, tant que GFS reste chargé. Lire ne crée rien ; seul l'enregistrement
// (js/atelier/atelier-save.js) écrit dans le document.

import { AtelierFrame, AtelierError, FRAME_PAGE } from './atelier-frame.js';
import { DraftStore } from './atelier-draft.js';
import { idbBackend } from './atelier-draft-idb.js';
import { Thumbs } from './atelier-thumbs.js';
import { Grid } from './atelier-grid.js';
import { PageDrag } from './atelier-drag.js';
import { FileDrop } from './atelier-drop.js';
import { AtelierWindow } from './atelier-window.js';
import { Sources } from './atelier-sources.js';
import { Pictures } from './atelier-pictures.js';
import { keepPictures } from './atelier-draft.js';
import { attachmentsOf } from './atelier-attachments.js';
import { AtelierSave } from './atelier-save.js';
import { openDecorWindow } from './atelier-decor.js';
import { ImageExport } from './atelier-export.js';
import { Compression } from './atelier-compress.js';
import { PageEditing } from './atelier-edit.js';
import { PageRetext } from './atelier-retext.js';
import { PageForm } from './atelier-form.js';
import { mergeNote } from './atelier-merge.js';
import { isImageFile } from './atelier-images.js';
import { marksOf, tokensOf } from './atelier-marks.js';
import { atelierKeys } from './atelier-keys.js';
import * as plan from './atelier-plan.js';
import * as gestures from './atelier-gestures.js';

const FRAME_URL = new URL(FRAME_PAGE, import.meta.url).href;
const PREVIEW_WIDTH = 380; // des pixels : le double de la place de l'aperçu, pour une écriture nette sur un écran dense

export class AtelierControl {
  #o;
  #S = null; // l'état du travail : { work, selection, selLine, active } (js/atelier/atelier-gestures.js)
  #frame = null; // la promesse du moteur, gardée tant que le travail l'est
  #engine = null; // le moteur lui-même (pour le fermer)
  #parts = null; // ce qui n'existe que fenêtre ouverte : { thumbs, grid, drag, win }
  #sources;
  #saver;
  #exporter; // « Enregistrer en images » (js/atelier/atelier-export.js)
  #compression; // « Compresser » (js/atelier/atelier-compress.js)
  #editing; // « Modifier la page » (js/atelier/atelier-edit.js)
  #retexting; // « Modifier le texte » (js/atelier/atelier-retext.js)
  #forming; // « Remplir le formulaire » (js/atelier/atelier-form.js)
  #draft; // le brouillon gardé sur le navigateur (js/atelier/atelier-draft.js)
  #pictures; // les images posées sur les pages (js/atelier/atelier-pictures.js), une réserve par travail
  #loading = null; // la reprise du brouillon, tant qu'elle dure
  #reading = ''; // la phrase d'un PDF en cours de lecture (« Ouverture de X… »), dite à la place de l'accueil quand l'atelier n'a encore aucune ligne

  // opts : { doc, container (la scène), t, lang() -> 'fr' | 'en', locale(), inertTargets(), ask(opts), notice(texte), kept, files() -> les fichiers de
  //   l'explorateur, readonly(),
  //   fullAccess(),
  //   writeBlock() -> pourquoi rien ne s'écrit (ou null), folder() -> le dossier ouvert ('' : aucun), producer() -> le nom de la suite (écrit dans le PDF),
  //   refresh() (l'explorateur relit sa liste), askDecor?(opts) (la fenêtre des repères : les essais la remplacent), docId() -> Promise<string> (le brouillon
  //   se garde par document), draft (une doublure du brouillon, pour les
  //   essais) }
  constructor(opts) {
    this.#o = opts;
    this.#draft = opts.draft || new DraftStore({ backend: idbBackend(opts.doc.defaultView), docKey: opts.docId, onState: state => this.#draftState(state) });
    if (!opts.draft) this.#draft.watch(opts.doc);
    this.#pictures = this.#newPictures();
    this.#sources = new Sources({ ...opts, work: () => this.#S.work, frame: () => this.#ensureFrame(), onRead: (id, blob) => this.#draft.hold(id, blob),
      reading: text => { this.#reading = text || ''; this.#paint(); } });
    this.#exporter = new ImageExport({ ...opts, S: () => this.#S, engine: () => this.#engine });
    this.#compression = new Compression({ ...opts, S: () => this.#S, engine: () => this.#engine,
      apply: (line, decor, level) => this.#compress(line, decor, level) });
    this.#editing = new PageEditing({ ...opts, S: () => this.#S, engine: () => this.#engine, repaint: () => this.#paint(), pictures: () => this.#pictures,
      apply: (line, uid, edits, first) => this.#editApply(line, uid, edits, first) });
    this.#retexting = new PageRetext({ ...opts, S: () => this.#S, engine: () => this.#engine, repaint: () => this.#paint(),
      apply: (line, uid, edits, first) => this.#editApply(line, uid, edits, first, 'at.step.retext') });
    this.#forming = new PageForm({ ...opts, S: () => this.#S, engine: () => this.#engine, repaint: () => this.#paint(),
      apply: (line, uid, edits, first) => this.#editApply(line, uid, edits, first, 'at.step.form') });
    this.#saver = new AtelierSave({ ...opts, S: () => this.#S, frame: () => this.#ensureFrame(), done: () => this.#saved(),
      undo: () => this.#history('undo') });
  }

  get isOpen() { return Boolean(this.#parts); }
  get hasWork() { return Boolean(this.#S && this.#S.work.lines.length); }

  // Ouvre l'atelier ; `file` (un PDF de l'explorateur) y entre comme une ligne s'il n'y est pas déjà ; sans fichier, l'atelier reprend le travail gardé, ou
  // s'ouvre vide (avec de quoi commencer).
  // `piece` : une pièce jointe de Grist choisie dans l'explorateur (js/explorer/pj-folder.js), qui y entre comme celle qu'on choisit dans « Ajouter un PDF ».
  async open(file = null, piece = null) {
    if (!(await this.#ready())) return;
    if (file) await this.#bring(file);
    if (piece) await this.#enter(await this.#sources.fromAttachment({ table: piece.pj.table, column: piece.pj.column, row: piece.pj.row,
      attachment: piece.pj.attachment },
      piece.name));
  }

  // La fenêtre est montée et le travail prêt (repris du brouillon, ou vide). Rend faux quand la personne renonce à reprendre son travail.
  async #ready() {
    if (!this.#S) {
      this.#loading ??= this.#resume().finally(() => { this.#loading = null; });
      if (!(await this.#loading)) return false;
    }
    if (!this.#S) this.#S = gestures.newState(plan.newWork());
    if (this.#parts) this.#parts.win.focusAdd();
    else { this.#mount(); this.#paint(); }
    return true;
  }

  // Plusieurs PDF choisis dans l'explorateur (`items` : { pdf } ou { piece }, dans l'ordre de la liste ; `skipped` : ceux qui ne sont pas des PDF et restent de
  // côté) : ils s'assemblent en UNE ligne, toutes les pages du premier puis du deuxième…, un seul geste à annuler. Le document final est cette ligne quand
  // l'atelier n'avait encore rien ; sinon la ligne s'ajoute à son travail sans lui prendre le document final. Les PDF d'origine ne sont pas touchés.
  async assemble(items, skipped = 0) {
    if (!(await this.#ready())) return;
    const { t, notice } = this.#o;
    const { got, failed } = await this.#sources.fromMany(items);
    if (!this.#S) return;
    const { work } = this.#S;
    let said = '';
    if (got.length === 1) { await this.#enter(got[0], false); said = t('at.added', { name: got[0].name, n: got[0].pages }); }
    if (got.length > 1) {
      const line = plan.addMergedLine(work, t('at.line.mergedName'), got.map(one => one.src), { final: work.finalId === null });
      plan.commit(work, { key: 'at.step.merge', vars: { n: got.length } });
      gestures.select(this.#S, line.id, [], null);
      this.#persist();
      said = t('at.merged', { n: got.length, pages: line.pages.length, line: line.name });
    }
    const text = mergeNote(t, said, skipped, failed);
    if (text) notice(text);
    this.#paint();
  }

  // Le travail gardé sur le navigateur, repris quand GFS vient de se recharger : les PDF rouverts dans le moteur, le plan remis comme il était. Rend faux quand
  // la personne renonce après un échec (le brouillon reste gardé : rien n'est écrit sur lui tant qu'il n'est pas repris).
  async #resume() {
    const { t, notice, ask, files } = this.#o;
    const saved = await this.#draft.load(files());
    if (!saved) return true;
    notice(t('at.resuming'));
    let lost = [];
    for (;;) {
      try { lost = await this.#reopen(saved); break; } catch (error) {
        this.#dropEngine();
        const again = await ask({ title: t('at.resume.failTitle'), message: t('at.resume.failText'), confirmLabel: t('at.engine.retry'),
          cancelLabel: t('at.close') });
        if (!again) return false;
      }
    }
    const names = plan.dropSources(saved.work, [...saved.missing, ...lost]);
    const gone = saved.gone;
    this.#S = gestures.newState(saved.work);
    if (names.length || gone) { plan.commit(saved.work, null); this.#persist(); }
    notice(`${names.length ? t('at.resume.lost', { names: names.join(', ') }) : t('at.resumed')}${gone ? ` ${t('at.resume.lostPics', { n: gone })}` : ''}`);
    return true;
  }

  // Les images posées que le brouillon avait gardées, relues par le moteur ; rend le nombre de celles qui ne reviennent pas (leurs modifications sont retirées
  // du
  // plan : jamais une image qui ne se dessinerait pas).
  async #restorePictures(saved) {
    const list = Object.entries(saved.pics).map(([ref, one]) => ({ ref, blob: one.blob, meta: one.meta }));
    const lost = list.length ? await this.#pictures.restore(list) : [];
    if (lost.length) saved.work = keepPictures(saved.work, new Set(list.map(one => one.ref).filter(ref => !lost.includes(ref))));
    return saved.lostPictures + lost.length;
  }

  #newPictures() {
    return new Pictures({ frame: () => this.#ensureFrame(), hold: (ref, blob, meta) => this.#draft.holdPicture(ref, blob, meta) });
  }

  // Rouvre dans le moteur les PDF du brouillon, sous leur numéro. Rend les numéros que le moteur refuse (un PDF qui ne s'ouvre plus) ; un moteur qui ne démarre
  // pas fait échouer l'appel (on réessaie).
  async #reopen(saved) {
    const frame = await this.#ensureFrame();
    const lost = [];
    for (const source of Object.values(saved.work.sources)) {
      if (saved.missing.includes(source.id)) continue;
      try { await frame.open(source.id, await saved.blobs[source.id].arrayBuffer()); } catch (error) {
        if (!(error instanceof AtelierError) || ['library', 'frame', 'closed'].includes(error.kind)) throw error;
        lost.push(source.id);
      }
    }
    saved.gone = await this.#restorePictures(saved); // un moteur qui ne répond pas fait échouer l'appel, comme pour les PDF : on réessaie
    return lost;
  }

  // Le brouillon s'écrit à chaque geste ; quand il n'y a plus rien à garder (le PDF d'origine tel quel, ou rien), il s'efface.
  #persist() {
    if (this.#kept()) this.#draft.save(this.#S.work); else void this.#draft.clear();
  }

  // Le navigateur ne garde pas le brouillon : la personne le sait tout de suite (jamais un travail perdu sans qu'elle le sache).
  #draftState(state) {
    if (state !== 'ok') this.#o.notice(this.#o.t('at.draft.off'));
  }

  // Le PDF de l'explorateur demandé à l'atelier : il s'y montre avec ses pages. Lu s'il ne l'était pas ; déjà dans le plan avec des pages, il n'y entre pas
  // deux fois (l'atelier le montre déjà) ; déjà lu mais sans plus aucune page dans le plan (le travail gardé l'avait vidé de ses pages, ou sa ligne retirée :
  // retour du porteur du 15/12, « j'ouvre un PDF d'une page et elle a disparu »), il revient avec toutes ses pages, un geste qu'« Annuler » défait.
  async #bring(file) {
    const known = this.#sources.opened(file);
    if (!known) { await this.#enter(await this.#sources.fromDocument(file)); return; }
    const { work } = this.#S;
    if (plan.showsSource(work, known.src)) return;
    plan.reopenSource(work, known.src);
    plan.commit(work, { key: 'at.step.addLine', vars: { name: known.name } });
    this.#persist();
    this.#o.notice(this.#o.t('at.added', { name: known.name, n: known.pages }));
    this.#paint();
  }

  // Le moteur, créé au premier besoin et gardé avec le travail ; un moteur qui n'a pas démarré se recrée à l'essai suivant.
  #ensureFrame() {
    if (!this.#frame) {
      const frame = new AtelierFrame({ doc: this.#o.doc, url: FRAME_URL });
      frame.usePictures(ref => this.#pictures.provide(ref));
      this.#engine = frame;
      this.#o.container.append(frame.element);
      this.#frame = frame.ready.then(() => frame, error => { this.#dropEngine(); throw error; });
    }
    return this.#frame;
  }

  #dropEngine() {
    if (this.#engine) this.#engine.close();
    this.#engine = null;
    this.#frame = null;
  }

  // ---------- la fenêtre ----------

  #mount() {
    const { t, locale, container, inertTargets } = this.#o;
    const win = new AtelierWindow({ container, t, inertTargets, on: this.#windowEvents() });
    win.open();
    const none = { promise: Promise.resolve(null), cancel() {} };
    const thumbs = new Thumbs({ frame: { thumb: (...args) => (this.#engine ? this.#engine.thumb(...args) : none),
      preview: (...args) => (this.#engine ? this.#engine.preview(...args) : none) }, root: win.body });
    const grid = new Grid({ t, locale, thumbs, on: { final: id => this.#apply(gestures.makeFinal(this.#S, id)),
      removeLine: id => this.#apply(gestures.dropLine(this.#S, id)),
      act: (act, lineId, uid) => this.#pageAct(act, lineId, uid), blank: id => this.#blankIn(id) } });
    win.mountGrid(grid.element);
    const drag = new PageDrag({ root: grid.element, scroller: win.body, host: win.host, selection: () => this.#S.selection, t,
      select: uid => this.#select(grid, uid), on: { drop: move => this.#apply(gestures.drop(this.#S, move)), cancel: () => this.#paint() } });
    grid.element.addEventListener('click', event => this.#gridClick(event));
    grid.element.addEventListener('dblclick', event => this.#gridDouble(event));
    const drop = new FileDrop({ root: win.element, body: win.body, grid: grid.element, t, say: text => win.say(text),
      lineName: id => (plan.lineOf(this.#S.work, id) || { name: '' }).name, on: { files: (files, target) => void this.#dropFiles(files, target) } });
    this.#parts = { thumbs, grid, drag, win, drop };
  }

  #windowEvents() {
    return { act: tool => this.#tool(tool), add: () => void this.addPdf(), addBlank: () => this.#addBlankLine(), undo: () => this.#history('undo'),
      redo: () => this.#history('redo'),
      save: () => void this.#saver.open(), discard: () => void this.#discard(), close: () => this.close(),
        dragging: () => Boolean(this.#parts && this.#parts.drag.dragging),
        key: event => atelierKeys(event, this.#keysContext()) };
  }

  #keysContext() {
    return { S: this.#S, grid: this.#parts.grid, tool: tool => this.#tool(tool), nudge: delta => this.#apply(gestures.nudge(this.#S, delta)),
      undo: () => this.#history('undo'),
      redo: () => this.#history('redo'), paint: () => this.#paint(), copy: () => this.#copy(), paste: () => this.#paste() };
  }

  close() {
    if (!this.#parts) return;
    const { thumbs, drag, win, drop } = this.#parts;
    drag.close();
    drop.close();
    thumbs.close();
    win.close();
    this.#parts = null;
    if (this.#kept()) { this.#o.notice(this.#o.t(this.#draft.state === 'ok' ? 'at.kept' : 'at.keptTemp')); void this.#draft.flush(); } else this.#dispose();
  }

  // Du travail à garder : plus d'une ligne, ou un PDF que les gestes ont changé.
  #kept() {
    const { work } = this.#S;
    return work.lines.length > 1 || (work.lines.length === 1 && !plan.isUnchanged(work));
  }

  #dispose() {
    this.#S = null;
    this.#pictures = this.#newPictures();
    this.#dropEngine();
    void this.#draft.clear();
    this.#draft.release();
  }

  // Le travail est enregistré : l'atelier se ferme sans rien garder (le moteur est rendu) et l'explorateur relit sa liste.
  #saved() {
    this.#S = gestures.newState(plan.newWork());
    this.close();
    this.#o.refresh();
  }

  // La langue de GFS a changé : la fenêtre ouverte relit ses textes ; fermée, elle prendra les nouveaux à son ouverture.
  relocalize() {
    if (!this.#parts) return;
    this.#parts.win.relabel(this.#o.t);
    this.#parts.grid.relabel(this.#o.t);
    this.#parts.drop.relabel(this.#o.t);
    this.#paint();
  }

  // ---------- ce que la personne demande ----------

  // « Abandonner ce travail » : après accord, les lignes, l'historique et le brouillon du navigateur s'effacent (les PDF du document ne sont pas touchés).
  async #discard() {
    const { t, ask, notice } = this.#o;
    if (!this.#S.work.lines.length) { notice(t('at.discard.none')); return; }
    if (!await ask({ title: t('at.discard.title'), message: t('at.discard.text'), confirmLabel: t('at.discard.confirm'), cancelLabel: t('at.cancel'),
      safeFirst: true })) return;
    this.#S = gestures.newState(plan.newWork());
    this.#pictures = this.#newPictures();
    this.#dropEngine();
    void this.#draft.clear();
    this.#draft.release();
    this.#paint();
    notice(t('at.discard.done'));
  }

  async addPdf(only = null) {
    await this.#enter(await this.#sources.choose(only));
  }

  async #enter(got, say = true) {
    if (!got || !this.#S) return;
    plan.addFileLine(this.#S.work, got.src);
    plan.commit(this.#S.work, { key: 'at.step.addLine', vars: { name: got.name } });
    this.#persist();
    if (say) this.#o.notice(this.#o.t('at.added', { name: got.name, n: got.pages }));
    this.#paint();
  }

  // Des fichiers déposés dans la fenêtre : un PDF à la fois, les images ensemble (une page chacune, dans une seule ligne). Sur une ligne ils s'insèrent à
  // l'intervalle visé (l'un après l'autre), ailleurs ils font chacun une ligne de plus.
  async #dropFiles(files, target) {
    const images = files.filter(isImageFile);
    const reads = [...files.filter(file => !isImageFile(file)).map(file => () => this.#sources.fromComputer(file)),
      ...(images.length ? [() => this.#sources.fromImages(images)] : [])];
    let at = target.at;
    for (const read of reads) {
      const got = await read();
      if (!got || !this.#S) continue;
      if (target.kind === 'line' && plan.lineOf(this.#S.work, target.line)) { this.#insertInto(got, target.line, at); at += got.pages; }
      else await this.#enter(got);
    }
  }

  #insertInto(got, lineId, at) {
    const { work } = this.#S;
    const uids = plan.insertSource(work, lineId, got.src, at);
    plan.commit(work, { key: 'at.step.insertPdf', vars: { name: got.name } });
    this.#persist();
    gestures.select(this.#S, lineId, uids);
    this.#o.notice(this.#o.t('at.inserted', { name: got.name, line: plan.lineOf(work, lineId).name, n: got.pages }));
    this.#paint();
  }

  #addBlankLine() {
    const line = plan.addBlankLine(this.#S.work, this.#o.t('at.line.blankName'), { final: this.#S.work.lines.length === 0 });
    plan.commit(this.#S.work, { key: 'at.step.blankLine', vars: {} });
    this.#persist();
    gestures.select(this.#S, line.id, [], null);
    this.#paint();
  }

  #blankIn(lineId) {
    const uid = plan.insertBlank(this.#S.work, lineId, 0);
    this.#apply(uid ? { label: { key: 'at.step.blank', vars: {} }, select: [uid], line: lineId } : null);
  }

  #tool(name) {
    if (name === 'decor') { void this.#decor(); return; }
    if (name === 'toImages') { void this.#exporter.run(); return; }
    if (name === 'compress') { void this.#compression.run(); return; }
    if (name === 'edit') { this.#edit(); return; }
    if (name === 'retext') { void this.#retext(); return; }
    if (name === 'form') { void this.#form(); return; }
    const tool = gestures.TOOLS[name];
    if (!tool) return;
    if (tool.needsPages && !this.#S.selection.size) { this.#o.notice(this.#o.t('at.needSel')); return; }
    this.#apply(tool.run(this.#S, this.#o.t));
  }

  // « Modifier la page » : la page choisie s'ouvre dans la fenêtre des ajouts (js/atelier/atelier-edit.js), sur celles de sa ligne.
  #edit() {
    if (!this.#S.selection.size) { this.#o.notice(this.#o.t('at.needSel')); return; }
    void this.#editing.run();
  }

  // « Modifier le texte » : le texte déjà écrit dans la page choisie se réécrit dans sa fenêtre (js/atelier/atelier-retext.js) ; sur une page sans texte, la
  // fenêtre propose d'ajouter du texte à la place (« Modifier la page »).
  async #retext() {
    if (!this.#S.selection.size) { this.#o.notice(this.#o.t('at.needSel')); return; }
    if (await this.#retexting.run() === 'edit') this.#edit();
  }

  // « Remplir le formulaire » : les champs de la page choisie se remplissent dans leur fenêtre (js/atelier/atelier-form.js) ; sur une page sans champ, la
  // fenêtre propose « Modifier la page » à la place.
  async #form() {
    if (!this.#S.selection.size) { this.#o.notice(this.#o.t('at.needSel')); return; }
    if (await this.#forming.run() === 'edit') this.#edit();
  }

  // Les ajouts de la fenêtre se gardent à chaque geste : le plan, avec un seul point de retour pour la séance (le premier geste le pose, les suivants le
  // mettent à jour), et le brouillon du navigateur. Rend vrai quand le plan a changé.
  #editApply(line, uid, edits, first, step = 'at.step.edit') {
    const { work } = this.#S;
    if (!plan.setEdits(work, line.id, uid, edits)) return false;
    if (first) plan.commit(work, { key: step, vars: {} }); else plan.amend(work);
    this.#persist();
    return true;
  }

  // Le niveau de compression choisi se pose sur la ligne finale, avec un point de retour (js/atelier/atelier-compress.js).
  #compress(line, decor, level) {
    const { work } = this.#S;
    if (!plan.setDecor(work, line.id, decor)) return;
    plan.commit(work, { key: level ? 'at.step.compress' : 'at.step.compressOff', vars: {} });
    this.#persist();
    this.#paint();
  }

  // « Numéros, filigrane, infos » : la fenêtre des repères du document final (js/atelier/atelier-decor.js). Chaque réglage se garde tout de suite (brouillon du
  // navigateur compris) ; toute la séance ne fait qu'un point de retour, « Annuler » la défait d'un coup.
  async #decor() {
    const { t, locale, container, inertTargets, askDecor = openDecorWindow } = this.#o;
    const { work } = this.#S;
    const line = plan.finalLine(work);
    if (!line) { this.#o.notice(t('at.decor.none')); return; }
    let committed = false;
    const none = { promise: Promise.resolve(null), cancel() {} };
    const now = () => plan.lineOf(work, line.id);
    await askDecor({ container, inertTargets, t, name: line.name, decor: line.decor || null, count: () => (now() ? now().pages.length : 0),
      change: decor => {
        if (!plan.setDecor(work, line.id, decor)) return;
        if (committed) plan.amend(work); else { plan.commit(work, { key: 'at.step.decor', vars: {} }); committed = true; }
        this.#persist();
        this.#paint();
      },
      preview: (decor, at) => {
        const page = now() && now().pages[at];
        if (!page || !this.#engine) return none;
        return this.#engine.preview(plan.specsOf([page])[0], marksOf(decor), tokensOf(decor, { title: now().name.replace(/\.pdf$/i, ''), locale: locale() }),
          at,
          now().pages.length, PREVIEW_WIDTH);
      } });
    if (committed && this.#parts) this.#parts.win.say(t('at.step.decor'));
  }

  // Ctrl+C / Ctrl+V : les pages choisies sont retenues, puis collées après la page qui a le clavier (d'une ligne à l'autre sans glisser).
  #copy() {
    const n = gestures.copyToClip(this.#S);
    if (n) this.#o.notice(this.#o.t('at.copied', { n }));
  }

  #paste() {
    if (!this.#apply(gestures.paste(this.#S))) this.#o.notice(this.#o.t('at.pasteEmpty'));
  }

  // Un bouton posé sur une vignette : la page est choisie seule, puis l'outil agit.
  #pageAct(act, lineId, uid) {
    gestures.select(this.#S, lineId, [uid], uid);
    this.#tool(act === 'rotate' ? 'rotateRight' : 'remove');
  }

  // Un double-clic sur une page l'ouvre dans « Modifier la page ».
  #gridDouble(event) {
    const tile = event.target.closest('.at-page');
    if (!tile || event.target.closest('button')) return;
    gestures.select(this.#S, tile.dataset.line, [tile.dataset.uid], tile.dataset.uid);
    this.#paint();
    this.#edit();
  }

  #select(grid, uid) {
    const node = grid.pageNode(uid);
    if (node) gestures.select(this.#S, node.dataset.line, [uid], uid);
    this.#paint();
  }

  #gridClick(event) {
    const tile = event.target.closest('.at-page');
    if (!tile) { gestures.select(this.#S, null, [], null); this.#paint(); return; }
    gestures.click(this.#S, tile.dataset.line, tile.dataset.uid, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey });
    this.#paint();
    this.#parts.grid.focusPage(tile.dataset.uid);
  }

  #history(which) {
    const { t } = this.#o;
    const label = which === 'undo' ? plan.undo(this.#S.work) : plan.redo(this.#S.work);
    if (!label) { this.#o.notice(t(which === 'undo' ? 'at.nothing.undo' : 'at.nothing.redo')); return; }
    gestures.pruneSelection(this.#S);
    this.#persist();
    this.#paint();
    this.#o.notice(t(which === 'undo' ? 'at.undone' : 'at.redone', { what: label.key ? t(label.key, label.vars) : '' }));
  }

  // Un geste rendu par js/atelier/atelier-gestures.js : point de retour, choix des pages, redessin, phrase du pied. Rend vrai quand le plan a changé.
  #apply(result) {
    if (!result) return false;
    plan.commit(this.#S.work, result.label);
    if (result.select) gestures.select(this.#S, result.line || this.#S.selLine, result.select);
    this.#persist();
    this.#paint();
    if (this.#parts) this.#parts.win.say(this.#o.t(result.label.key, result.label.vars));
    return true;
  }

  // ---------- ce qui se voit ----------

  #paint() {
    const parts = this.#parts;
    if (!parts) return;
    const S = this.#S;
    const { work } = S;
    parts.grid.render(work, { selection: S.selection, active: S.active || this.#firstPage() });
    const final = plan.finalLine(work);
    const why = plan.saveWhy(work);
    parts.win.paint({ canUndo: plan.canUndo(work), canRedo: plan.canRedo(work), selected: S.selection.size, final: final ? final.name : '',
      hasLines: work.lines.length > 0, saveWhy: why ? this.#o.t(why) : '', reading: this.#reading });
    parts.win.paintEmpty({ onDocument: () => void this.addPdf('document'), onComputer: () => void this.addPdf('computer'),
      onImages: () => void this.addPdf('images') });
  }

  #firstPage() {
    for (const line of this.#S.work.lines) if (line.pages.length) return line.pages[0].uid;
    return null;
  }
}

export function createAtelier(c) {
  return new AtelierControl({ doc: c.doc, container: c.$('stage'), t: c.t, lang: () => c.lang, locale: () => c.locale, inertTargets: c.inertTargets,
    ask: opts => c.ask(opts),
    notice: text => c.notice(text),
    kept: c.kept, docId: () => c.docId(),
    attachments: attachmentsOf(c), files: () => (c.explorer ? c.explorer.files : []), readonly: () => c.readonly, fullAccess: () => c.fullAccess,
      writeBlock: () => c.writeBlock(),
    folder: () => (c.explorer && c.explorer.state.view === 'folder' ? c.explorer.state.path : ''), producer: () => c.t('at.producer'),
      refresh: () => c.refreshFiles() });
}

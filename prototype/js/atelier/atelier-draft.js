// Le brouillon de l'atelier PDF (règle absolue du porteur, 03/12 : « aucun texte tapé ne doit jamais être perdu » ; demandée de nouveau pour l'atelier le
// 08/12) : le travail de l'atelier (le plan : lignes, pages, rotations, historique, et plus tard les textes ajoutés) est gardé sur le navigateur de GFS à
// chaque geste, avec les PDF dont il a besoin, pour que recharger la page ou quitter la page de Grist ne le perde pas. Rien n'est écrit dans Grist : le
// brouillon vit dans la base du navigateur (IndexedDB, `gfs-atelier`), par document, et s'efface quand on enregistre, qu'on abandonne le travail, ou au bout de
// 30 jours (au démarrage de GFS, js/atelier/atelier-draft-sweep.js).
//
// Ce module est la logique, sans navigateur (essayée sous Node avec un faux fond) : `backend` (js/atelier/atelier-draft-idb.js en vrai) sait `get`, `put`,
// `delete` et `keys` sur deux casiers, `plan` (un enregistrement par document) et `blobs` (un PDF par source). Un navigateur qui refuse de garder (cadre sans
// stockage, navigation privée, quota) n'arrête rien : `state` le dit, et le contrôle prévient la personne (jamais un travail perdu sans qu'elle le sache).

import { cleanDecor } from './atelier-marks.js';
import { cleanEdits, REF } from './atelier-edits.js';
import { DRAFT_MAX_AGE_MS } from './atelier-draft-sweep.js';

export const DRAFT_VERSION = 1;
export { DRAFT_MAX_AGE_MS };
const WRITE_DELAY_MS = 400;

// Les images (lot 4b) que le travail pose, dans ses lignes et dans chaque point de retour : l'ensemble de leurs références.
export function usedPictures(work) {
  const used = new Set();
  const scan = line => { for (const page of line.pages) for (const edit of page.edits || []) if (edit.k === 'image') used.add(edit.ref); };
  work.lines.forEach(scan);
  work.history.forEach(point => point.lines.forEach(scan));
  return used;
}

// Le plan tel qu'on le garde : l'origine d'un PDF de ce document se retient par sa clé (le fichier lui-même se retrouve dans l'explorateur à la reprise).
// `pics` : ce que l'on sait des images posées, { référence: { name, sign, w, h, mime } } (leurs octets sont dans le casier `blobs`, sous `pic-<référence>`).
export function toRecord(work, now, pics = {}) {
  const sources = {};
  for (const [id, source] of Object.entries(work.sources)) {
    const { origin } = source;
    const generated = origin.generated ? { generated: true } : {};
    const stored = origin.kind === 'kept' ? { kind: 'kept', key: origin.file.key } :
      (origin.kind === 'attachment' ? { ...origin } : { kind: 'computer', ...generated });
    sources[id] = { ...source, origin: stored };
  }
  return { v: DRAFT_VERSION, at: now, work: { ...work, sources }, pics };
}

// Le plan repris : chaque source retrouve son origine (un PDF du document qui n'y est plus devient un PDF de l'ordinateur, dont on a gardé les octets). Rend {
// work, blobs, missing, pics, lostPictures } ; `missing` : les sources dont les octets ne sont plus là (le navigateur les a effacés), que le contrôle retire du
// plan ;
// `pics` : les images dont les octets sont là, { référence: { blob, meta } } ; `lostPictures` : le nombre d'images posées dont les octets ne sont plus là
//   (leurs modifications sont retirées du plan).
export function revive(record, blobs, files, pics = {}) {
  const sources = {};
  const missing = [];
  for (const [id, source] of Object.entries(record.work.sources)) {
    const blob = blobs[id];
    if (!blob) { missing.push(Number(id)); continue; }
    const file = source.origin.kind === 'kept' ? files.find(each => each.key === source.origin.key && !each.trashed) : null;
    const generated = source.origin.generated ? { generated: true } : {};
    const origin = source.origin.kind === 'attachment' ? source.origin : (file ? { kind: 'kept', file } : { kind: 'computer', blob, ...generated });
    sources[id] = { ...source, origin };
  }
  const lost = [...usedPictures(record.work)].filter(ref => !pics[ref]);
  const work = cleanedDecors({ ...record.work, sources: { ...record.work.sources, ...sources } });
  return { work: lost.length ? keepPictures(work, new Set(Object.keys(pics))) : work, blobs, missing, pics, lostPictures: lost.length };
}

// Le plan sans les modifications d'image dont la référence n'est pas dans `known` (des octets perdus : jamais une image qui ne se dessinerait pas), dans les
// lignes et dans chaque point de retour.
export function keepPictures(work, known) {
  const page = each => {
    if (!each.edits || !each.edits.some(edit => edit.k === 'image' && !known.has(edit.ref))) return each;
    const kept = each.edits.filter(edit => edit.k !== 'image' || known.has(edit.ref));
    const out = { ...each, edits: kept };
    if (!kept.length) delete out.edits;
    return out;
  };
  const line = each => ({ ...each, pages: each.pages.map(page) });
  return { ...work, lines: work.lines.map(line), history: work.history.map(point => ({ ...point, lines: point.lines.map(line) })) };
}

// Les repères et ce que la personne a posé sur les pages sont ramenés dans leurs bornes (un brouillon abîmé ou d'une autre version ne casse pas la
// fabrication), dans les lignes et dans chaque point de retour.
function cleanedDecors(work) {
  const page = each => {
    if (!each.edits) return each;
    const kept = cleanEdits(each.edits);
    const out = { ...each, edits: kept };
    if (!kept.length) delete out.edits;
    return out;
  };
  const clean = line => ({ ...line, ...(line.decor ? { decor: cleanDecor(line.decor) } : {}), pages: line.pages.map(page) });
  return { ...work, lines: work.lines.map(clean), history: work.history.map(point => ({ ...point, lines: point.lines.map(clean) })) };
}

const valid = record => Boolean(record) && record.v === DRAFT_VERSION && Number.isFinite(record.at) && Boolean(record.work) &&
  Array.isArray(record.work.lines) && Array.isArray(record.work.history) && Boolean(record.work.sources) && typeof record.work.sources === 'object';

export class DraftStore {
  #o;
  #chain = Promise.resolve();
  #timer = null;
  #work = null; // le dernier plan à écrire
  #held = new Map(); // les octets des PDF lus, tenus tant que le travail dure (le brouillon peut s'effacer puis revenir : il lui faut de quoi se réécrire)
  #stored = new Set(); // les sources dont les octets sont écrits
  #pics = new Map(); // les images posées (lot 4b) : référence → { blob, meta }, tenues tant que le travail dure
  #picsStored = new Set(); // les images dont les octets sont écrits
  #state = 'ok'; // 'ok', ou 'unavailable' / 'failed' : le navigateur ne garde pas
  #blind = false; // le brouillon n'a pas pu être lu : rien ne s'écrit ni ne s'efface par-dessus ce qu'on n'a pas vu

  // opts : { backend, docKey() -> Promise<string>, now(), delay (ms), setTimer, clearTimer, onState(state) }
  constructor(opts) {
    this.#o = { now: Date.now, delay: WRITE_DELAY_MS, setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: id => clearTimeout(id), onState: () => {},
      ...opts };
  }

  get state() { return this.#state; }

  // Les octets d'un PDF que l'atelier vient de lire : ils partent avec le plan, au premier enregistrement du brouillon.
  hold(id, blob) { this.#held.set(id, blob); }

  // Une image posée (js/atelier/atelier-pictures.js) : ses octets partent avec le plan qui la nomme, au premier enregistrement.
  holdPicture(ref, blob, meta) { this.#pics.set(ref, { blob, meta }); }

  // Le travail est fini (enregistré, abandonné, fermé sans rien à garder) : les octets tenus sont rendus.
  release() { this.#held.clear(); this.#pics.clear(); }

  // Le plan a changé : il s'écrit dans un instant (plusieurs gestes de suite ne font qu'une écriture).
  save(work) {
    if (this.#blind) return;
    this.#work = work;
    if (this.#timer !== null) this.#o.clearTimer(this.#timer);
    this.#timer = this.#o.setTimer(() => { this.#timer = null; void this.flush(); }, this.#o.delay);
  }

  // Écrit sans attendre ce qui attend (la page se ferme, ou la personne quitte l'onglet). Rend la promesse de l'écriture.
  flush() {
    if (this.#timer !== null) { this.#o.clearTimer(this.#timer); this.#timer = null; }
    const work = this.#work;
    this.#work = null;
    return work ? this.#queue(() => this.#write(work)) : this.#chain;
  }

  // Le brouillon de ce document : { work, blobs, missing }, ou null (aucun, trop vieux, ou illisible : un brouillon qu'on ne sait pas lire est retiré).
  async load(files) {
    try {
      const key = await this.#o.docKey();
      const record = await this.#o.backend.get('plan', key);
      if (!record) return null;
      if (!valid(record) || this.#o.now() - record.at > DRAFT_MAX_AGE_MS) { await this.clear(); return null; }
      const blobs = {};
      for (const id of Object.keys(record.work.sources)) blobs[id] = await this.#o.backend.get('blobs', `${key}/${id}`);
      Object.entries(blobs).filter(([, blob]) => blob).forEach(([id, blob]) => { this.#stored.add(Number(id)); this.#held.set(Number(id), blob); });
      return revive(record, blobs, files, await this.#loadPictures(record, key));
    } catch (error) {
      this.#blind = true;
      this.#fail('unavailable', error);
      return null;
    }
  }

  // Les images posées du brouillon dont les octets sont là : { référence: { blob, meta } } (une référence ou des réglages abîmés sont écartés).
  async #loadPictures(record, key) {
    const found = {};
    const list = record.pics && typeof record.pics === 'object' ? Object.entries(record.pics) : [];
    for (const [ref, meta] of list) {
      if (!REF.test(ref) || !meta || typeof meta !== 'object') continue;
      const blob = await this.#o.backend.get('blobs', `${key}/pic-${ref}`);
      if (!blob) continue;
      found[ref] = { blob, meta };
      this.#pics.set(ref, { blob, meta });
      this.#picsStored.add(ref);
    }
    return found;
  }

  // Efface le brouillon de ce document (le plan et les PDF écrits) : enregistré, abandonné, ou plus rien à garder. Les octets tenus restent (`release` les
  // rend) : un travail qui redevient à garder se réécrit.
  clear() {
    if (this.#blind) return this.#chain;
    if (this.#timer !== null) { this.#o.clearTimer(this.#timer); this.#timer = null; }
    this.#work = null;
    this.#stored.clear();
    this.#picsStored.clear();
    return this.#queue(async () => {
      const key = await this.#o.docKey();
      const { backend } = this.#o;
      await backend.delete('plan', key);
      for (const each of await backend.keys('blobs', `${key}/`)) await backend.delete('blobs', each);
    });
  }

  // La page se cache ou se ferme : le brouillon s'écrit tout de suite. Rend ce qui retire l'écoute.
  watch(doc) {
    const win = doc.defaultView;
    const hide = () => { void this.flush(); };
    const change = () => { if (doc.visibilityState === 'hidden') hide(); };
    win.addEventListener('pagehide', hide);
    doc.addEventListener('visibilitychange', change);
    return () => { win.removeEventListener('pagehide', hide); doc.removeEventListener('visibilitychange', change); };
  }

  // Les écritures se suivent dans l'ordre (les octets d'un PDF sont écrits avant le plan qui les nomme) ; une qui échoue le dit, sans arrêter les suivantes.
  #queue(job) {
    this.#chain = this.#chain.then(job).then(() => this.#ok(), error => this.#fail('failed', error));
    return this.#chain;
  }

  async #write(work) {
    const key = await this.#o.docKey();
    const { backend } = this.#o;
    for (const id of Object.keys(work.sources).map(Number)) {
      const blob = this.#held.get(id);
      if (this.#stored.has(id) || !blob) continue;
      await backend.put('blobs', `${key}/${id}`, blob);
      this.#stored.add(id);
    }
    const used = usedPictures(work);
    const pics = {};
    for (const ref of used) {
      const one = this.#pics.get(ref);
      if (!one) continue;
      if (!this.#picsStored.has(ref)) { await backend.put('blobs', `${key}/pic-${ref}`, one.blob); this.#picsStored.add(ref); }
      pics[ref] = one.meta;
    }
    await backend.put('plan', key, toRecord(work, this.#o.now(), pics));
    // une image qu'aucun point de retour ne pose plus ne se garde plus
    for (const ref of [...this.#picsStored].filter(each => !used.has(each))) {
      await backend.delete('blobs', `${key}/pic-${ref}`); this.#picsStored.delete(ref); }
  }

  #ok() { if (this.#state === 'failed') this.#set('ok'); }

  #fail(state, error) {
    console.warn('GFS : le brouillon de l’atelier n’a pas pu être gardé', error);
    this.#set(state);
  }

  #set(state) {
    if (this.#state === state) return;
    this.#state = state;
    this.#o.onState(state);
  }
}

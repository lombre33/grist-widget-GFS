// Ce que le contrôleur fait de la fenêtre « Sécurité » des réglages (l'ancienne « Dépendances », demande du porteur du 18/11) : lit le relevé daté de GFS
// (bibliotheques/releve.json, tiré du registre par outils/releve-dependances.mjs, jamais par le navigateur), calcule les lignes d'après le catalogue des
// bibliothèques et les apps installées, ouvre la fenêtre (js/apps/dependencies-window.js) et lui prête la vérification d'une copie. Le fichier est à part pour
// que le contrôleur ne grossisse que de quelques lignes. Les lignes se relisent d'après les apps à chaque choix. Une écriture n'a lieu que sur un geste de la
// personne : le choix de la source d'une bibliothèque ou de toutes, que `apply` écrit comme la fiche d'une app (js/apps/dependencies-source.js) ; l'export ne
// fait que produire un fichier.

import { dependencyRows } from './dependencies-model.js';
import { carriedOf } from './dependencies-carried.js';
import { securityOf, carriedCheck, isReport } from './dependencies-security.js';
import { openDependencies } from './dependencies-window.js';
import { verifyCopy } from './dependencies-audit.js';
import { allUnits } from './dependencies-source.js';
import { saveText, newSerial } from './dependencies-export.js';
import { isYours, securityPoints } from './security-points.js';
import { appsAccessOf } from './security-access.js';
import { auditOf, isNotes } from './security-audit.js';

export const RELEVE_PATH = 'bibliotheques/releve.json';
export const SECURITE_PATH = 'bibliotheques/securite.json';
export const NOTES_PATH = 'bibliotheques/notes-audit.json';
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export class DependenciesControl {
  #opts;
  #releve = null; // le relevé, gardé quand il s'est lu ; un fichier absent ou illisible se relit à l'ouverture suivante
  #securite = null; // le contrôle de sécurité des apps (bibliotheques/securite.json), de même
  #notes = null; // les notes de GW Audit (bibliotheques/notes-audit.json), de même
  #checks = new Map(); // l'id d'un fichier -> sa vérification (rendue à la personne qui rouvre la fenêtre : la copie ne change pas entre deux ouvertures)
  #opened = false;

  // opts : { container, inertTargets(), t, locale() -> 'fr-FR', lang() -> 'fr', base (l'adresse de GFS), model() -> modulesModel, catalogue() -> readCatalogue,
  //   readJson(chemin), relay() -> ce que le relais des appels bloqués a vu (js/broker/security-relay.js, `snapshot`), readBytes(adresse) ->
  //   Promise<ArrayBuffer>, blocked() -> la raison pour laquelle rien ne s'écrit (texte), ou null,
  //   apply(plan, mode) -> Promise (écrit les choix de source), toggle(app, extension, ajouter) -> Promise (ajoute ou retire une extension),
  //   ask(opts) -> Promise<booléen>, openSheet(app) (la fiche d'une app), person() -> { why, open() } (« Accès d'une personne »), doc (la page : l'export
  //   s'y offre au téléchargement) }
  constructor(opts) { this.#opts = opts; }

  get isOpen() { return this.#opened; }

  async open() {
    if (this.#opened) return;
    this.#opened = true;
    try {
      const { container, inertTargets, t, locale, lang, model } = this.#opts;
      const releve = await this.#read();
      const report = await this.#readSecurity();
      const notes = await this.#readNotes();
      const { blocked, apply, toggle, ask, doc, openSheet, person } = this.#opts;
      await openDependencies({ container, inertTargets, t, locale: locale(), lang: lang(),
        rows: () => this.#rows(releve),
        carried: rows => carriedOf({ modules: model(), lang: lang(), rows }),
        security: () => this.#security(report),
          checkCarried: report ? entry => carriedCheck(report, entry) : null,
        surveyed: releve ? releve.releve : null, verify: row => this.#verify(row), blocked, apply, toggle, ask, openSheet, person,
          access: () => appsAccessOf({ modules: model(), lang: lang() }), audit: () => auditOf({ notes, modules: model(), lang: lang() }),
            units: () => allUnits(model(), lang()),
          now: () => new Date(),
        uuid: () => newSerial(), save: (name, text, type) => saveText(doc, name, text, type) });
    } finally { this.#opened = false; }
  }

  // Le nombre de points à régler (js/apps/security-points.js) : ce que la ligne « Sécurité… » du menu « Réglages » annonce. Rien ne s'écrit ni ne part.
  async count() {
    const releve = await this.#read();
    const report = await this.#readSecurity();
    return securityPoints({ rows: this.#rows(releve), security: this.#security(report) }).filter(isYours).length;
  }

  #rows(releve) {
    const { catalogue, model, lang } = this.#opts;
    return dependencyRows({ catalogue: catalogue(), releve, modules: model(), lang: lang() });
  }

  #security(report) {
    const { model, lang, relay } = this.#opts;
    return securityOf({ report, modules: model(), lang: lang(), relay: relay ? relay() : null });
  }

  // Le relevé daté, ou null (le fichier manque, ou n'a pas la forme attendue : la fenêtre montre alors ce que GFS sert, sans dernières versions ni avis, et le
  // dit).
  async #read() {
    if (this.#releve) return this.#releve;
    try {
      const releve = await this.#opts.readJson(RELEVE_PATH);
      if (!isObject(releve) || !isObject(releve.paquets) || Number.isNaN(Date.parse(releve.releve))) throw new Error('forme inattendue');
      this.#releve = releve;
    } catch (error) {
      console.warn('GFS : le relevé des dépendances est illisible', error);
    }
    return this.#releve;
  }

  // Le contrôle de sécurité daté (outils/controle-securite.mjs, contrats 2.6 point 18), ou null : sans lui, la vue « Sécurité » le dit et la liste garde ses
  // textes d'avant.
  async #readSecurity() {
    if (this.#securite) return this.#securite;
    try {
      const report = await this.#opts.readJson(SECURITE_PATH);
      if (!isReport(report)) throw new Error('forme inattendue');
      this.#securite = report;
    } catch (error) {
      console.warn('GFS : le contrôle de sécurité des apps est illisible', error);
    }
    return this.#securite;
  }

  // Les notes de GW Audit, ou null : sans elles, l'onglet « Audit » le dit.
  async #readNotes() {
    if (this.#notes) return this.#notes;
    try {
      const notes = await this.#opts.readJson(NOTES_PATH);
      if (!isNotes(notes)) throw new Error('forme inattendue');
      this.#notes = notes;
    } catch (error) {
      console.warn('GFS : les notes de GW Audit sont illisibles', error);
    }
    return this.#notes;
  }

  // Relit chaque fichier de la ligne et recalcule son empreinte ; un fichier déjà vérifié, intact, n'est pas relu.
  async #verify(row) {
    const { readBytes, base } = this.#opts;
    return Promise.all(row.files.map(async file => {
      const kept = this.#checks.get(file.id);
      if (kept && kept.state === 'ok') return kept;
      const result = await verifyCopy(file, { readBytes, base });
      this.#checks.set(file.id, result);
      return result;
    }));
  }
}

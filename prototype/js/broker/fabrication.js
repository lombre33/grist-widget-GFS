// Fabriquer un fichier pour une autre app (contrats 5.4, point 20 ; décision du porteur du 04/12, « Calendrier+ veut ses exports faits par Publipostage+ ») :
// l'app active (Calendrier+) demande un `png` ou un `pdf` à une autre (Publipostage+) par l'appel `fabriquer { app, modele, format, table, lignes, periode?,
// nom?, valeurs? }`, sans que la personne quitte l'app qui demande. GFS démarre l'app qui fabrique dans un SECOND sous-cadre, caché, qui ne lit de GFS que
// `contexte` et `stockage` ; il lui envoie l'appel `fabriquer`, attend son fichier, le vérifie (taille, premiers octets) et le rend. Aucune donnée ne passe par
// le message : l'app qui fabrique lit les lignes dans Grist avec son propre manifeste. Une fabrication à la fois, dans l'ordre d'arrivée ; l'app qui fabrique
// reste 30 s en place après sa réponse, puis son cadre est détruit (il l'est aussitôt que l'app qui demande n'est plus l'app active).
//
// L'explorateur de GFS est un second demandeur (décision du porteur du 10/12, « Télécharger en ZIP » : un document d'app revient dans son format naturel) :
// `exportFile` demande à l'app UN de ses fichiers (`modele` : l'identifiant du fichier), sans table ni ligne, dans le format que l'app déclare pour son type
// (`actions.exporter`, contrats 5.4, point 29), ou dans l'un des formats qu'elle déclare quand elle en a plusieurs (`format`, 23/12). Même cadre caché, même
// file d'attente, mêmes limites de temps ; mais aucune app active n'est requise, aucune ligne d'état n'est posée (le panneau du ZIP dit où il en est) et aucune
// fenêtre ne s'ouvre pour allumer une app : une app éteinte est un refus en clair.
//
// Le même cadre caché sert à demander à une autre app d'écrire chez elle (`demander { app, action, valeurs }`, décision du porteur du 23/12, « Calendar+ crée
// l'événement » ; contrats 5.4, point 30) : au lieu d'un fichier, l'app visée rend `{ crees, refuses }` pour une action de la liste fermée de GFS. Mêmes file,
// délais, fenêtre des tables et app active obligatoire ; une app n'écrit jamais dans les tables d'une autre, c'est celle qui reçoit qui écrit, avec son
// manifeste.

import { ERR, Refus, readRefusal } from './filter.js';
import { within } from './within.js';
import { tablesQuestion } from './quiet-tables-window.js';
import { demandAccepted, demandAsked, exportFormats, fabricationAsked, fabricationMade } from '../apps/manifest-fabrication.js';
import { checkFile, fileName, mimeOf, readExport, readRequest } from './fabrication-file.js';
import { demandCount, readAnswer, readDemand } from './demande-file.js';

const TIMING = Object.freeze({ poll: 150, start: 90000, make: 120000, idle: 30000 });
const MESSAGE_MAX = 300;
const CODE = /^GFS_[A-Z_]{1,40}$/;

const refuse = message => new Refus(ERR.REFUSE, message);
const EXPLORER = Object.freeze({ id: 'gfs', explorer: true }); // le demandeur qui n'est pas une app : `de.app` de l'appel

// L'état de Grist que reçoit l'app qui fabrique : ce que l'app active a reçu (réglages, thème, table), rejoué au démarrage, sans abonnement : une ligne qu'on
// clique dans la page ne la réveille pas.
export function quietState(live) {
  return { get options() { return live.options; }, get theme() { return live.theme; }, get table() { return live.table; },
    get grantedAccess() { return live.grantedAccess; },
    tableNow: () => live.tableNow(), subscribe: () => () => {} };
}

export class Fabrication {
  #host;
  #timing;
  #queue = Promise.resolve();
  #service = null; // l'app qui fabrique, en place : { id, app, session, served (une promesse), ready(), fail(erreur), idle (le minuteur) }
  #job = null; // la fabrication (ou la demande d'action) en cours : { caller, name, app, kind ('fab' ou 'dem'), declined, verdict }
  #asking = 0; // fenêtres ouvertes : le délai de l'app ne court pas pendant ce temps

  // host : { session() (l'app active), appById(id) -> { manifest } | null, appName(id), t(clé, vars), say(texte) (la ligne d'état), ask(réglages) ->
  //   Promise<bool>,
  //   lockOf(fichier), unlock(grisé) (la fenêtre qui débloque une app : js/broker/entries.js), openService(app, parts) -> AppSession (le cadre caché : le
  //   contrôleur lui donne ce qu'il donne à toute app), contextFor(session), storage(session) (les appels de stockage de l'app), router (GFSRouter) },
  //   timing? : { poll, start, make, idle } en millisecondes (les essais)
  constructor(host, timing = {}) {
    this.#host = host;
    this.#timing = { ...TIMING, ...timing };
  }

  // Les appels que reçoit l'app active (contrats 5.1) ; jamais ceux du second cadre, qui n'a que `contexte` et `stockage`.
  handlers(session) {
    return { fabriquer: args => this.#request(session, args), demander: args => this.#demand(session, args) };
  }

  // L'app active se ferme ou est remplacée : ce qu'elle attendait est abandonné, l'app qui fabriquait est détruite aussitôt.
  callerGone() {
    if (this.#job && this.#job.caller.explorer) return; // l'explorateur demande, et il reste : son fichier se fabrique encore
    this.#destroy();
  }

  // Un fichier d'une app, fabriqué pour l'explorateur : `{ app, type, id, nom? }` -> `{ fichier (un File), nom, type (le format) }`. Les refus de forme et de
  // déclaration partent tout de suite, avant que rien ne démarre.
  async exportFile(args) {
    const want = readExport(args);
    const target = this.#host.appById(want.app);
    if (!target) throw new Refus(ERR.INTROUVABLE, `GFS ne connaît pas l'app « ${want.app} ».`);
    const formats = exportFormats(target.manifest, want.type);
    if (!formats.length) throw refuse(`exporter : l'app « ${want.app} » ne déclare pas de format pour le type « ${want.type} » dans actions.exporter.`);
    // `format` : l'un de ceux que l'app déclare (une app qui en déclare plusieurs est interrogée une fois par format) ; sans lui, le premier.
    if (want.format !== undefined && !formats.includes(want.format)) throw refuse(
      `exporter : le format « ${want.format} » ne figure pas dans actions.exporter de l'app « ${want.app} » pour le type « ${want.type} » (${formats.join(', ')}).`);
    want.format ??= formats[0];
    return this.#enqueue(() => this.#run(EXPLORER, want, target));
  }

  // Une fabrication de plus, dans l'ordre d'arrivée. Les refus de forme et de droit partent tout de suite, avant que rien ne démarre.
  async #request(caller, args) {
    const want = readRequest(args);
    const host = this.#host;
    this.#stillActive(caller);
    if (want.app === caller.id) throw refuse('fabriquer : une app ne se demande pas un fichier à elle-même.');
    const target = host.appById(want.app);
    if (!target) throw new Refus(ERR.INTROUVABLE, `GFS ne connaît pas l'app « ${want.app} ».`);
    if (!fabricationAsked(caller.manifest, want.app).includes(want.format)) throw refuse(
      `fabriquer : ${want.format} ne figure pas dans actions.fabriquer de l'app « ${caller.id} » pour l'app « ${want.app} ».`);
    if (!fabricationMade(target.manifest).includes(want.format)) throw refuse(
      `fabriquer : l'app « ${want.app} » ne déclare pas le format ${want.format} dans actions.fabrique.`);
    const reading = readRefusal(caller.policy, want.table);
    if (reading) throw new Refus(ERR.ACCES, `fabriquer : l'app « ${caller.id} » ne peut pas lire la table ${want.table} : ${reading}`);
    return this.#enqueue(() => this.#run(caller, want, target));
  }

  // Une action demandée à une autre app, dans l'ordre d'arrivée. Les refus de forme et de droit partent tout de suite, avant que rien ne démarre : la liste
  // des actions est fermée, les deux apps doivent l'avoir déclarée (`actions.demander` chez l'une, `actions.accepte` chez l'autre).
  async #demand(caller, args) {
    const want = readDemand(args);
    const host = this.#host;
    this.#stillActive(caller);
    if (want.app === caller.id) throw refuse('demander : une app ne se demande pas une action à elle-même.');
    const target = host.appById(want.app);
    if (!target) throw new Refus(ERR.INTROUVABLE, `GFS ne connaît pas l'app « ${want.app} ».`);
    if (!demandAsked(caller.manifest, want.app).includes(want.action)) throw refuse(
      `demander : ${want.action} ne figure pas dans actions.demander de l'app « ${caller.id} » pour l'app « ${want.app} ».`);
    if (!demandAccepted(target.manifest).includes(want.action)) throw refuse(
      `demander : l'app « ${want.app} » ne déclare pas l'action ${want.action} dans actions.accepte.`);
    return this.#enqueue(() => this.#run(caller, want, target));
  }

  #enqueue(work) {
    const turn = this.#queue.then(work);
    this.#queue = turn.catch(() => {});
    return turn;
  }

  get #kind() { return this.#job ? this.#job.kind : 'fab'; }

  #stillActive(caller) {
    if (caller !== this.#host.session()) throw new Refus(ERR.INACTIF, `L'app n'est plus active.`);
  }

  async #run(caller, want, target) {
    const host = this.#host;
    const quiet = caller.explorer === true;
    if (!quiet) this.#stillActive(caller);
    await this.#unlocked(want.app, quiet);
    if (!quiet) this.#stillActive(caller);
    const app = host.appName(want.app);
    const kind = want.action ? 'dem' : 'fab'; // une action demandée (`demander`) ou un fichier fabriqué (`fabriquer`, `exporter`)
    const name = want.action ? host.t(`dem.what.${want.action}`, { n: demandCount(want) }) : want.nom || (want.periode && want.periode.libelle) || want.modele;
    const job = { caller, name, app, kind, declined: false, verdict: null };
    this.#job = job;
    if (!quiet) host.say(host.t(`${kind}.status`, { name, app }));
    try {
      const service = await this.#started(target);
      const answer = await this.#made(service, caller, want);
      return await (want.action ? this.#answer(want, answer, app) : this.#reply(want, answer, app, name));
    } catch (error) {
      throw job.declined ? new Refus(ERR.ANNULE, host.t(`${kind}.err.declined`)) : error;
    } finally {
      if (!quiet) host.say('');
      this.#job = null;
      this.#park();
    }
  }

  // Une app non installée, ou dont l'extension est éteinte, se traite comme pour `ouvrir` (5.4, point 7) : la fenêtre des apps s'ouvre sur sa ligne, l'appel
  // attend ; sans choix, `GFS_ANNULE`. Pour l'explorateur (`quiet`), aucune fenêtre au milieu d'un lot : la phrase de la serrure est le refus.
  async #unlocked(appId, quiet = false) {
    const { lockOf, unlock } = this.#host;
    const probe = { app: appId, known: true, typeInfo: { extension: null } };
    if (!lockOf(probe)) return;
    if (quiet) throw refuse(lockOf(probe).text);
    await unlock(lockOf(probe));
    const still = lockOf(probe);
    if (still) throw new Refus(ERR.ANNULE, still.text);
  }

  // ---------- le second cadre ----------

  // L'app qui fabrique, démarrée et son contexte servi (ou reprise : elle est encore là, `idle`), au plus 90 s d'attente.
  async #started(target) {
    const kept = this.#service;
    if (kept && kept.id === target.manifest.id && !kept.session.gaveUp) {
      clearTimeout(kept.idle);
      return kept;
    }
    this.#destroy();
    const entry = this.#open(target);
    this.#service = entry;
    try {
      await within(entry.served, this.#timing.start, { poll: this.#timing.poll, paused: () => this.#asking > 0 });
    } catch (error) {
      this.#destroy();
      throw error && error.late ? new Refus(ERR.ECHEC, this.#host.t(`${this.#kind}.err.noStart`, { app: entry.app })) : error;
    }
    return entry;
  }

  #open(target) {
    const host = this.#host;
    const id = target.manifest.id;
    const entry = { id, app: host.appName(id), session: null, idle: null };
    entry.served = new Promise((resolve, reject) => { entry.ready = resolve; entry.fail = reject; });
    entry.served.catch(() => {}); // personne n'attend plus : pas de rejet sans écouteur
    let held = null;
    const router = {
      setActive: (win, handler) => { held = win; host.router.setSecond(win, handler); },
      clearActive: () => host.router.clearSecond(held),
    };
    entry.session = host.openService(target, {
      router,
      onStatus: status => { if (status === 'timeout') entry.fail(new Refus(ERR.ECHEC, host.t(`${this.#kind}.err.noStart`, { app: entry.app }))); },
      envelopeHandlers: session => ({
        contexte: async () => { const context = await host.contextFor(session); entry.ready(); return context; },
        ...host.storage(session),
      }),
      agreeTables: (session, names) => this.#agree(entry, names),
    });
    entry.session.open();
    entry.session.show(false);
    return entry;
  }

  // Le cadre est détruit. Une demande qui attendait son contexte, ou sa réponse, est rejetée par `GFS_INACTIF`.
  #destroy() {
    const entry = this.#service;
    if (!entry) return;
    this.#service = null;
    clearTimeout(entry.idle);
    entry.fail(new Refus(ERR.INACTIF, `L'app n'est plus active.`));
    entry.session.close();
  }

  // La fabrication est finie : l'app qui fabrique reste 30 s en place, au cas où une autre demande suivrait.
  #park() {
    const entry = this.#service;
    if (!entry) return;
    clearTimeout(entry.idle);
    entry.idle = setTimeout(() => { if (this.#service === entry) this.#destroy(); }, this.#timing.idle);
  }

  // Une app que la personne ne voit pas ne crée pas de table à son insu : une fois par fabrication (la réponse vaut pour la suite), la fenêtre « Créer des
  // tables pour fabriquer ce fichier ? » ; sans fabrication en cours, refusé.
  #agree(entry, names) {
    const job = this.#job;
    if (!job || entry !== this.#service) return Promise.resolve(false);
    if (!job.verdict) {
      const host = this.#host;
      this.#asking += 1;
      job.verdict = Promise.resolve(host.ask(tablesQuestion({ t: host.t, app: job.app, name: job.name,
        caller: job.caller.explorer ? host.t('fab.explorer') : host.appName(job.caller.id), tables: names,
        kind: job.kind, role: host.appTableRole })))
        .catch(() => false)
        .then(agreed => { this.#asking -= 1; job.declined = !agreed; return Boolean(agreed); });
    }
    return job.verdict;
  }

  // ---------- l'appel et sa réponse ----------

  // L'appel `fabriquer` à l'app qui fabrique : au plus 120 s d'attente. Son erreur repart à l'app qui demande, avec son code.
  async #made(service, caller, want) {
    const args = callArgs(caller, want);
    try {
      const call = want.action ? service.session.demand(args) : service.session.fabricate(args);
      return await within(call, this.#timing.make, { poll: this.#timing.poll, paused: () => this.#asking > 0 });
    } catch (error) {
      if (error && error.late) {
        this.#destroy(); // une app qui ne répond pas n'est pas gardée
        throw new Refus(ERR.ECHEC, this.#host.t('fab.err.silent', { app: service.app })); // le même texte pour les deux : « n'a pas répondu à temps »
      }
      const code = error && typeof error.code === 'string' && CODE.test(error.code) ? error.code : ERR.ECHEC;
      throw new Refus(code, String((error && error.message) || 'Erreur').slice(0, MESSAGE_MAX));
    }
  }

  // Ce que GFS rend à l'app qui a demandé une action : la réponse de l'app visée, lue (`{ crees, refuses }`, un élément par chose demandée), ou `GFS_ECHEC`.
  async #answer(want, answer, app) {
    const host = this.#host;
    if (this.#job && this.#job.declined) throw new Refus(ERR.ANNULE, host.t('dem.err.declined')); // la personne a refusé les tables : l'app n'a rien pu écrire
    const read = readAnswer(answer, demandCount(want), host.t('dem.err.unanswered', { app }));
    if (!read) throw new Refus(ERR.ECHEC, host.t('dem.err.badAnswer', { app }));
    return read;
  }

  // Ce que GFS rend à l'app qui demande : le fichier vérifié, nommé et typé par GFS (jamais par l'app qui fabrique), et le fichier qu'a servi le modèle.
  async #reply(want, answer, app, name) {
    const given = answer && typeof answer === 'object' ? answer : {};
    if (!(await checkFile(given.fichier, want.format))) throw new Refus(ERR.ECHEC, this.#host.t('fab.err.notFile', { app, format: want.format }));
    const file = fileName(given.nom, want.format, name);
    const reply = { fichier: new File([given.fichier], file, { type: mimeOf(want.format) }), nom: file, type: want.format };
    const made = readMade(given.modele, want.app);
    if (made) reply.modele = made;
    return reply;
  }
}

// Les arguments de l'appel que reçoit l'app visée : `demande { de, action, valeurs }` pour une action demandée, `fabriquer { de, modele, format, … }` sinon.
function callArgs(caller, want) {
  const de = { app: caller.id };
  if (want.action) return { de, action: want.action, valeurs: want.valeurs };
  const { periode, nom, valeurs } = want;
  return { de, modele: want.modele, format: want.format, ...(want.table ? { table: want.table, lignes: want.lignes } : {}),
    ...(periode ? { periode } : {}), ...(nom ? { nom } : {}), ...(valeurs ? { valeurs } : {}) };
}

// `modele` de la réponse : `{ app, id, type }`, le fichier de l'app qui fabrique que le modèle a servi. Un autre `app` que celle qui répond, ou une forme hors
// règle, n'est pas gardé : la réponse n'en est pas moins bonne.
function readMade(raw, appId) {
  if (!raw || typeof raw !== 'object' || raw.app !== appId) return null;
  const id = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).trim() : '';
  if (!id || id.length > 64 || typeof raw.type !== 'string' || raw.type === '' || raw.type.length > 80) return null;
  return { app: appId, id, type: raw.type };
}

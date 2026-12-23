// Les liens entre apps (contrats 5.4, points 2, 7 et 16) : une app demande à GFS de lui faire choisir un fichier d'une autre app (`choisir`), puis de l'ouvrir
// plus tard (`ouvrir`), ou une personne de l'annuaire du document (`choisirPersonne`). Elle garde la clé { app, id, type } que rend `choisir` ; GFS n'écrit
// rien pour elle et ne lit rien de ses tables. Ce module lit les deux demandes (sans effet de bord) et mène les deux appels ; le contrôleur lui prête ce qu'il
// sait faire (l'explorateur, le grisé et sa fenêtre, l'ouverture d'une app) par l'objet `host` : ni lui ni ce module ne connaît le code d'une app.

import { ERR, Refus, readRefusal } from './filter.js';
import { readLink, LinkLimiter } from './open-link.js';

const NAME_MAX = 64;
const ID_MAX = 200;
const TITLE_MAX = 120;
const LIST_MAX = 16;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shortText = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;
const refuse = message => new Refus(ERR.REFUSE, message);

// Une liste de 1 à 16 noms courts (`types`, `apps`), sans doublon.
function nameList(value, where) {
  if (!Array.isArray(value) || value.length === 0 || value.length > LIST_MAX || !value.every(item => shortText(item, NAME_MAX))) {
    throw refuse(`${where} : une liste de 1 à ${LIST_MAX} noms est attendue.`);
  }
  return [...new Set(value)];
}

// `choisir { types, apps?, titre? }` (5.4, point 2) -> { types, apps | null, titre }. Une forme hors règle est refusée (GFS_REFUSE) avant que rien ne s'ouvre ;
// `titre` est un texte que GFS montre tel quel (déjà traduit par l'app), sur une ligne et au plus 120 signes.
export function readChoice(args) {
  const { titre } = args;
  if (titre !== undefined && typeof titre !== 'string') throw refuse('choisir : titre doit être un texte.');
  return {
    types: nameList(args.types, 'choisir : types'),
    apps: args.apps === undefined ? null : nameList(args.apps, 'choisir : apps'),
    titre: (titre || '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX),
  };
}

// Les fichiers que cette demande peut désigner : leur type est demandé ET offert par leur app (`actions.choisir`, 2.7 point 2), et leur app figure dans `apps`
// quand la demande en donne.
export function chooser(manifests, { types, apps }) {
  const offered = new Map(manifests.map(manifest => [manifest.id, new Set((manifest.actions && manifest.actions.choisir) || [])]));
  return file => types.includes(file.type) && (!apps || apps.includes(file.app)) && Boolean(offered.get(file.app) && offered.get(file.app).has(file.type));
}

// `choisirPersonne { titre? }` (5.4, point 16) -> { titre } : le texte que GFS montre dans sa fenêtre, déjà traduit par l'app, sur une ligne, 120 signes au
// plus.
export function readPersonChoice(args) {
  const { titre } = args;
  if (titre !== undefined && typeof titre !== 'string') throw refuse('choisirPersonne : titre doit être un texte.');
  return { titre: (titre || '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX) };
}

// La personne que GFS rend (5.4, point 16) : { nom, email, titre, telephone, annuaire }, des textes ; jamais autre chose de la fiche. `null` : la personne a
// annulé. `readable(table)` : l'app déclare `actions.personnes.reference` (point 17) et dit si elle lit la table ; elle reçoit alors aussi `table` et `ligne`,
// l'endroit du document où la personne s'écrit, ou `null` et `null` (la copie d'un sous-annuaire n'a pas de table ; une table que l'app ne lit pas ne se dit
// pas).
export function personAnswer(person, readable) {
  if (!isObject(person)) return null;
  const text = value => (typeof value === 'string' ? value : '');
  const answer = { nom: text(person.nom), email: text(person.email), titre: text(person.titre), telephone: text(person.telephone),
    annuaire: text(person.annuaire) };
  if (typeof readable !== 'function') return answer;
  const at = isObject(person.source) ? person.source : {};
  const known = shortText(at.table, ID_MAX) && Number.isInteger(at.ligne) && at.ligne > 0 && readable(at.table);
  return { ...answer, table: known ? at.table : null, ligne: known ? at.ligne : null };
}

// Les annuaires du document : le nom de la table et de sa colonne du nom, pour une colonne Référence (5.4, point 17) ; sans entrée mal formée ni table que
// l'app ne lit pas.
export function directoriesAnswer(list, readable) {
  const entries = Array.isArray(list) ? list : [];
  return entries.filter(each => isObject(each) && shortText(each.table, ID_MAX) && readable(each.table)).map(each => ({ nom: String(each.nom || ''),
    table: each.table, colonneNom: shortText(each.colonneNom, ID_MAX) ? each.colonneNom : null }));
}

// Les lieux du document : le nom de la table et de ses colonnes utiles, pour une colonne Référence (5.4, point 21) ; sans entrée mal formée ni table que l'app
// ne lit pas.
export function placesAnswer(list, readable) {
  const entries = Array.isArray(list) ? list : [];
  const column = value => (shortText(value, ID_MAX) ? value : null);
  return entries.filter(each => isObject(each) && shortText(each.table, ID_MAX) && readable(each.table)).map(each => ({ nom: String(each.nom || ''),
    table: each.table, colonneNom: column(each.colonneNom), colonneUsage: column(each.colonneUsage), colonneCapacite: column(each.colonneCapacite) }));
}

// Les raisons fermées de `creerAnnuaire` et de `creerLieux` (5.4, points 19 et 28) : acces (pas l'accès complet), existe (le document a déjà un annuaire),
// ecriture (le document ne s'écrit pas), annule (la personne a renoncé), inconnue (le reste).
const CREATE_REASONS = ['acces', 'existe', 'ecriture', 'annule', 'inconnue'];

// La réponse de `creerAnnuaire` : `{ cree: true }`, ou `{ cree: false, raison }` ; une raison hors de la liste devient `inconnue`, jamais autre chose de la
// fenêtre.
export function createAnswer(result) {
  if (isObject(result) && result.cree === true) return { cree: true };
  return { cree: false, raison: isObject(result) && CREATE_REASONS.includes(result.raison) ? result.raison : 'inconnue' };
}

// L'app peut-elle demander une personne ? `actions.personnes.choisir` (2.7, point 8).
export const mayAskPerson = manifest => Boolean(manifest && manifest.actions && manifest.actions.personnes && manifest.actions.personnes.choisir === true);

// L'app pose-t-elle une colonne Référence vers l'annuaire ? `actions.personnes.reference` (2.7, point 8 ; 5.4, point 17).
export const mayReference = manifest => Boolean(manifest && manifest.actions && manifest.actions.personnes && manifest.actions.personnes.reference === true);

// L'app pose-t-elle une colonne Référence vers les lieux ? `actions.lieux.reference` (2.7, point 10 ; 5.4, point 21).
export const mayPlaces = manifest => Boolean(manifest && manifest.actions && manifest.actions.lieux && manifest.actions.lieux.reference === true);

// `ouvrir { app, fichier: { id, type }, raison? }` (5.4, point 7) -> { app, id, type }, l'`id` pris comme texte. `raison` ne peut valoir que « lien » ici : GFS
// donne lui-même la raison à l'app visée. `montrer` (point 26) lit la même forme (`name` : l'appel qui parle dans ses refus).
export function readOpen(args, name = 'ouvrir') {
  const file = isObject(args.fichier) ? args.fichier : {};
  const id = Number.isInteger(file.id) ? String(file.id) : file.id;
  if (!shortText(args.app, NAME_MAX) || !shortText(id, ID_MAX) || !shortText(file.type, NAME_MAX)) throw refuse(
    `${name} : { app, fichier: { id, type } } est attendu.`);
  if (args.raison !== undefined && args.raison !== 'lien') throw refuse(`${name} : raison ne peut valoir que « lien ».`);
  return { app: args.app, id: id.trim(), type: file.type };
}

export class AppLinks {
  #host;
  #choice = null;
  #asking = false; // une fenêtre de l'annuaire est ouverte pour une app (« Choisir une personne », « Nouvel annuaire »)
  #limiter;

  // host : { explorer(), session(), manifests(), appById(id), appName(id), fullAccess(), t(clé, vars), notice(texte), lockOf(fichier), unlock(grisé) ->
  //   Promise, showExplorer(), hideExplorer(),
  //          loadFiles(apps) -> Promise<{ files, problems }>, openIn(app, ouverture) -> Promise<boolean>, manifestOf(app), pickPerson({ title, app }) ->
  //          Promise<personne ou
  //          null> (la fenêtre de l'annuaire), cancelPick() (la ferme), directories() -> Promise<[{ nom, table, colonneNom }]> (les annuaires lus, 5.4 point
  //          17), places() -> Promise<[{ nom, table, colonneNom, colonneUsage, colonneCapacite }]> (les tables de lieux lues, 5.4 point 21), createDirectory()
  //          -> Promise<{ cree, raison? }> (la fenêtre « Nouvel annuaire », 5.4 point 19), createPlaces() -> Promise<{ cree, raison? }> (la table des lieux et
  //          son annuaire, 5.4 point 28) }
  constructor(host) { this.#host = host; this.#limiter = new LinkLimiter(host.now); }

  // Les appels de l'app à GFS, pour la table des poignées de l'enveloppe (5.1).
  handlers(session) {
    return { choisir: args => this.choose(session, args), ouvrir: args => this.open(session, args), choisirPersonne: args => this.choosePerson(session, args),
      annuaires: () => this.directories(session), creerAnnuaire: () => this.createDirectory(session), creerLieux: () => this.createPlaces(session),
      lieux: () => this.places(session), ouvrirLien: args => this.openLink(session, args) };
  }

  // ---------- choisirPersonne ----------

  // La fenêtre de l'annuaire s'ouvre par-dessus l'app (qui reste en place) ; la promesse se tient jusqu'au choix (la personne : `{ nom, email, titre,
  // telephone, annuaire }`) ou à l'annulation (`null`). Une app qui ne déclare pas `actions.personnes.choisir` est refusée ; un seul choix à la fois ; l'app
  // remplacée pendant le choix n'a plus de destinataire.
  async choosePerson(session, args) {
    const request = readPersonChoice(args);
    const host = this.#host;
    if (!mayAskPerson(host.manifestOf(session.id))) throw refuse(`choisirPersonne : l'app « ${session.id} » ne déclare pas actions.personnes.choisir.`);
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    if (this.#asking) throw refuse('choisirPersonne : un choix de personne est déjà en cours.');
    this.#asking = true;
    try {
      const reference = mayReference(host.manifestOf(session.id));
      const person = personAnswer(await host.pickPerson({ title: request.titre, app: host.appName(session.id) }),
        reference ? table => this.#reads(session, table) : null);
      this.#stillActive(session);
      return person;
    } finally {
      this.#asking = false;
    }
  }

  // L'app lit-elle cette table ? (son manifeste : `permissions.lit`) : ce que GFS lui dit de l'annuaire ne dépasse pas ce qu'elle lit déjà.
  #reads(session, table) { return Boolean(session.policy) && readRefusal(session.policy, table) === null; }

  // ---------- ouvrirLien ----------

  // `ouvrirLien { adresse }` (5.4, point 31) -> { ouvert } : GFS montre l'adresse entière dans sa page, avec le nom de l'app qui la demande, et la personne
  // l'ouvre dans un nouvel onglet ou non (`ouvert: false`). Aucune déclaration au manifeste : c'est la question qui garde. Une adresse hors de la liste des
  // schémas, une question déjà posée, la pause qui suit « Annuler » : GFS_REFUSE ; l'app remplacée pendant la question n'a plus de destinataire.
  async openLink(session, args) {
    const link = readLink(args);
    this.#limiter.begin(session);
    let answer;
    try {
      answer = await this.#host.askLink({ link, app: this.#host.appName(session.id) }) === true;
      this.#stillActive(session);
      return { ouvert: answer };
    } catch (error) {
      answer = undefined;
      throw error;
    } finally {
      this.#limiter.end(session, answer);
    }
  }

  // ---------- annuaires ----------

  // `annuaires {}` (5.4, point 17) -> [{ nom, table, colonneNom }] : les annuaires principaux du document que la personne lit et que l'app lit aussi. Une app
  // qui ne déclare pas `actions.personnes.reference` est refusée ; rien ne se rend sans l'accès complet.
  async directories(session) {
    const host = this.#host;
    if (!mayReference(host.manifestOf(session.id))) throw refuse(`annuaires : l'app « ${session.id} » ne déclare pas actions.personnes.reference.`);
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    const list = directoriesAnswer(await host.directories(), table => this.#reads(session, table));
    this.#stillActive(session);
    return list;
  }

  // `lieux {}` (5.4, point 21) -> [{ nom, table, colonneNom, colonneUsage, colonneCapacite }] : les tables de lieux du document que la personne lit et que
  // l'app lit aussi. Une app qui ne déclare pas `actions.lieux.reference` est refusée ; rien ne se rend sans l'accès complet.
  async places(session) {
    const host = this.#host;
    if (!mayPlaces(host.manifestOf(session.id))) throw refuse(`lieux : l'app « ${session.id} » ne déclare pas actions.lieux.reference.`);
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    const list = placesAnswer(await host.places(), table => this.#reads(session, table));
    this.#stillActive(session);
    return list;
  }

  // `creerAnnuaire {}` (5.4, point 19) -> { cree: true } | { cree: false, raison } : la fenêtre « Nouvel annuaire » de GFS s'ouvre par-dessus l'app quand le
  // document n'a aucun annuaire ; GFS écrit seul, avec l'accord de la personne (la table `GFS_Directories` naît à sa demande), et l'app relit `annuaires`. Une
  // app qui ne déclare pas `actions.personnes.reference` est refusée ; rien sans l'accès complet ; une seule fenêtre d'annuaire à la fois ; l'app remplacée
  // pendant la fenêtre n'a plus de destinataire.
  createDirectory(session) {
    return this.#create(session, 'creerAnnuaire', 'actions.personnes.reference', mayReference, () => this.#host.createDirectory());
  }

  // `creerLieux {}` (5.4, point 28) -> { cree: true } | { cree: false, raison } : le pendant de `creerAnnuaire` pour les lieux. GFS demande à la personne de
  // créer la table des lieux (11.16) et pose l'annuaire des lieux dessus ; l'app relit `lieux`. Mêmes règles, mais la déclaration est
  // `actions.lieux.reference`.
  createPlaces(session) {
    return this.#create(session, 'creerLieux', 'actions.lieux.reference', mayPlaces, () => this.#host.createPlaces());
  }

  async #create(session, name, declaration, declared, run) {
    const host = this.#host;
    if (!declared(host.manifestOf(session.id))) throw refuse(`${name} : l'app « ${session.id} » ne déclare pas ${declaration}.`);
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    if (this.#asking) throw refuse(`${name} : une fenêtre d'annuaire est déjà ouverte pour une app.`);
    this.#asking = true;
    try {
      const answer = createAnswer(await run());
      this.#stillActive(session);
      return answer;
    } finally {
      this.#asking = false;
    }
  }

  // ---------- choisir ----------

  // L'explorateur s'ouvre en mode choix, filtré par la demande ; la promesse se tient jusqu'au choix (`{ app, id, nom, type }`) ou à l'annulation (`null`). Un
  // seul choix à la fois.
  choose(session, args) {
    const request = readChoice(args);
    const host = this.#host;
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    if (this.#choice) throw refuse('choisir : un choix de fichier est déjà en cours.');
    return new Promise(resolve => {
      this.#choice = { session, resolve, wasOpen: host.explorer().isOpen };
      host.explorer().enterChoice({ title: request.titre, accept: chooser(host.manifests(), request), onPick: file => this.#pick(file),
        onCancel: () => this.cancel() });
      host.showExplorer();
    });
  }

  // Un fichier grisé (app non installée, extension éteinte) ne se choisit pas : la fenêtre qui le débloque s'ouvre et le choix continue. `nom` est le nom que
  // la personne a vu.
  #pick(file) {
    const host = this.#host;
    const lock = host.lockOf(file);
    if (lock) { void host.unlock(lock); return; }
    this.#end({ app: file.app, id: file.id, nom: file.name || host.t('ex.untitled'), type: file.type }, true);
  }

  // La personne annule (Annuler, Échap, Fermer) ou l'explorateur se ferme par un autre geste : `null`. `hide` : l'explorateur se referme sur l'app, sauf s'il
  // était ouvert avant la demande.
  cancel(hide = true) { this.#end(null, hide); }

  // L'app qui demandait n'est plus là (retirée, remplacée) : le choix finit sans toucher à ce qui est affiché, le contrôleur décide de la suite.
  drop() {
    this.#end(null, false);
    if (this.#asking) this.#host.cancelPick();
    if (this.#host.cancelLink) this.#host.cancelLink();
  }

  #end(result, hide) {
    const choice = this.#choice;
    if (!choice) return;
    this.#choice = null;
    this.#host.explorer().exitChoice();
    if (hide && !choice.wasOpen) this.#host.hideExplorer();
    choice.resolve(result);
  }

  // ---------- ouvrir ----------

  // GFS ouvre le fichier que l'app désigne par sa clé : l'app du fichier devient l'app active (celle qui a demandé s'en va, une seule app à la fois, 1.4), sauf
  // si c'est elle, qui reçoit l'appel `ouvrir`. Rend { ouvert } ; les refus ont leur code (3.6) : GFS_REFUSE (forme, type), GFS_ACCES, GFS_INTROUVABLE (app ou
  // fichier), GFS_ANNULE (la personne n'a pas débloqué l'app).
  async open(session, args) {
    const want = readOpen(args);
    const host = this.#host;
    const target = host.appById(want.app);
    if (!target) throw new Refus(ERR.INTROUVABLE, `GFS ne connaît pas l'app « ${want.app} ».`);
    if (!((target.manifest.actions && target.manifest.actions.ouvrir) || []).includes(want.type)) throw refuse(
      `ouvrir : le type « ${want.type} » ne figure pas dans actions.ouvrir de l'app « ${want.app} ».`);
    if (!host.fullAccess()) throw new Refus(ERR.ACCES, host.t('gfs.needsFullAccess'));
    const file = await this.#find(target, want);
    this.#stillActive(session);
    await this.#unlocked(file);
    this.#stillActive(session);
    return { ouvert: await host.openIn(want.app, { fichier: { id: file.id, type: file.type }, type: file.type, dossier: file.folder, raison: 'lien' }) };
  }

  // L'app qui a demandé a été fermée ou remplacée pendant l'attente : rien ne s'ouvre (sa réponse n'a plus de destinataire).
  #stillActive(session) {
    if (session !== this.#host.session()) throw new Refus(ERR.INACTIF, `L'app n'est plus active.`);
  }

  // La ligne du fichier, relue dans la table de l'app visée (une lecture fraîche : la liste de l'explorateur peut dater). Un fichier qui n'y est plus, ou une
  // table illisible, est dit à la personne.
  async #find(target, want) {
    const host = this.#host;
    const { files, problems } = await host.loadFiles([target]);
    const file = files.find(item => item.id === want.id && item.type === want.type);
    if (file) return file;
    const app = host.appName(want.app);
    const reason = problems.length ? problems[0].reason : '';
    host.notice(reason ? host.t('ex.readFailed', { app, reason }) : host.t('link.gone', { app }));
    throw new Refus(ERR.INTROUVABLE, reason ? `La table des fichiers de l'app « ${want.app} » est illisible : ${reason}` :
      `Le fichier ${want.id} (${want.type}) n'est plus dans la table de l'app « ${want.app} ».`);
  }

  // Un fichier grisé : la fenêtre qui le débloque s'ouvre comme au clic dans l'explorateur, et l'appel attend qu'elle se ferme ; la personne qui ne le débloque
  // pas annule (GFS_ANNULE).
  async #unlocked(file) {
    const host = this.#host;
    if (!host.lockOf(file)) return;
    await host.unlock(host.lockOf(file));
    const still = host.lockOf(file);
    if (still) throw new Refus(ERR.ANNULE, still.text);
  }
}

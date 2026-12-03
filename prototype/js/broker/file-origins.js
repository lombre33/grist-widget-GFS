// L'appel `origines` (contrats 5.4, point 18 ; demande du porteur du 03/12 pour les agendas de Calendrier+ : « Groupes et droits ») : l'app demande à GFS d'où
// vient chacun de ses fichiers pour la personne (le sien, partagé avec elle, d'un Espace) et ce que « Partager… » lui y donne (lecture, écriture,
// administration). L'app en tire son volet (« Mes agendas », « Partagés avec moi », « De l'Espace X ») et grise d'avance ce qu'elle sait ne pas pouvoir écrire.
// Aucun droit nouveau, aucune table : c'est ce que GFS lit déjà pour son explorateur (js/sharing/file-access.js), relu en entier pour la seule app qui demande,
// comme `choisir` (js/broker/links.js). Une indication : Grist reste seul à refuser. Jamais une erreur : l'app qui ne reçoit rien garde sa conduite d'avant
// (tout est « moi », modifiable).

import { originsAnswer } from '../sharing/file-access.js';

// Pourquoi GFS ne dit rien, en mots fermés : `acces` (GFS n'a pas l'accès complet au document), `lecture` (la table des fichiers de l'app est illisible),
// `inconnue` (le reste).
const NOTHING = reason => ({ partage: false, fichiers: null, raison: reason });

export class FileOrigins {
  #host;
  #reading = new Map(); // id de l'app -> la lecture en cours : deux demandes qui se suivent n'en font qu'une

  // host : { fullAccess(), readonly(), isOwner() -> Promise<vrai si la personne est propriétaire>, appById(id) -> l'app ({ manifest }) ou rien,
  //   loadFiles(app) -> Promise<{ files, spaces, problems }> (la lecture en entier de ses tables de fichiers) }
  constructor(host) { this.#host = host; }

  // Les poignées de l'enveloppe (5.1) : `origines` -> `{ partage, fichiers: [{ id, type, origine, espace?, droit }] }`, ou `{ fichiers: null, raison }`.
  handlers(session) { return { origines: () => this.answer(session) }; }

  async answer(session) {
    const host = this.#host;
    if (!host.fullAccess()) return NOTHING('acces');
    const app = host.appById(session.id);
    if (!app || !Array.isArray(app.manifest && app.manifest.fichiers) || !app.manifest.fichiers.length) return { partage: false, fichiers: [] };
    if (!this.#reading.has(session.id)) {
      const read = this.#read(app).finally(() => this.#reading.delete(session.id));
      this.#reading.set(session.id, read);
    }
    return this.#reading.get(session.id);
  }

  async #read(app) {
    const host = this.#host;
    try {
      const [read, owner] = await Promise.all([host.loadFiles(app), host.isOwner()]);
      if (read.problems.length) return NOTHING('lecture');
      return originsAnswer(read.files, { spaces: read.spaces, owner: owner === true, readonly: host.readonly() });
    } catch (error) {
      console.warn('GFS : l\'appel « origines » n\'a pas pu lire les fichiers', error);
      return NOTHING('inconnue');
    }
  }
}

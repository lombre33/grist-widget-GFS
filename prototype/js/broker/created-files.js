// Le fichier qu'une app crée après « Nouveau », « Depuis un modèle » ou « Importer » va dans le dossier où la personne était (contrats 5.4, point 1 ; demande
// du porteur du 25/11 : « quand on fait Nouveau, ça met à la racine et pas là où l'on est »). L'ouverture porte bien `dossier`, mais ce n'est qu'une
// indication : Publipostage+ ne la lit pas, les autres apps n'ont pas de colonne de dossier, et le dossier d'un espace ne s'écrit que par GFS (le placement).
// GFS range donc lui-même, comme il range un PDF importé : le courtier voit l'app écrire (c'est lui qui parle à Grist), reconnaît la ligne neuve de la table de
// fichiers de l'app (le numéro que Grist rend à l'ajout) et la range une seule fois (`Filing.rangeNew`). Rien n'est lu ni écrit tant que l'app n'a pas créé son
// fichier : un modèle vierge qu'on n'enregistre pas ne laisse rien.
// Ce fichier neuf est aussi celui que la personne a sous les yeux (décision du porteur du 03/12, après un texte perdu dans un « Nouveau » jamais enregistré :
// « il faut absolument commencer à sauvegarder au premier caractère tapé ») : GFS le retient comme le fichier ouvert (`adopt`), pour que la reprise après un
// rechargement de la page, ou un retour sur la page de Grist, rouvre ce même fichier dans l'app, avec ce que l'app en avait écrit, et non l'explorateur.

import { tableNames } from '../apps/doc-names.js';
import { openingKind } from '../files/import-file.js';

const KINDS = new Set(['nouveau', 'modele', 'importer']);
const QUIET = 'importer-en-coulisse'; // la raison d'une ouverture qui n'ouvre rien (js/broker/quiet-import.js)
const ADDS = new Set(['AddRecord', 'BulkAddRecord']);

// Les numéros des lignes que ce lot ajoute aux tables de fichiers de l'app : `retValues` suit les actions, un numéro pour `AddRecord`, une liste pour
// `BulkAddRecord`. Rien quand Grist ne les rend pas. La table se reconnaît sous tous ses noms (`tableNames`) : dans un document qui n'a encore aucune table de
// l'app, le manifeste que GFS rend est adapté au schéma d'avant la création, et le premier ajout de l'app vise déjà le nom anglais (retour de Publipostage+,
// 02/12).
export function createdRows(manifest, actions, result) {
  const specs = manifest && Array.isArray(manifest.fichiers) ? manifest.fichiers : [];
  const values = result && Array.isArray(result.retValues) ? result.retValues : [];
  const ids = [];
  (Array.isArray(actions) ? actions : []).forEach((action, at) => {
    if (!Array.isArray(action) || !ADDS.has(action[0]) || !specs.some(spec => tableNames(manifest, spec).includes(action[1]))) return;
    ids.push(...[].concat(values[at]).filter(id => Number.isInteger(id) && id > 0));
  });
  return ids;
}

export class CreatedFiles {
  #opts;
  #waiting = null; // { app, folder, session, shown } : la création que la personne vient de demander, qui attend l'écriture de l'app
  #shelving = Promise.resolve(); // le dernier rangement parti (`settled`)

  // opts : { manifestOf(id) -> le manifeste de l'app, place(entries) -> Promise (le rangement de fichiers neufs : `Filing.rangeNew`), done() (la liste montre
  //   le
  //   dossier : elle se relit si l'explorateur est ouvert), adopt(app, id, session) -> Promise (optionnel : le fichier neuf est le fichier ouvert ; appelé une
  //   fois le rangement fini, pour un seul fichier) }
  constructor(opts) { this.#opts = opts; }

  // GFS vient de demander à l'app ce que la personne voulait (`opening` : js/files/import-file.js ; `session` : l'app qui l'ouvre) ; elle n'a pas encore
  // répondu. Une création (« Nouveau », un modèle de départ, « Importer ») attend l'écriture de l'app et retient `opening.dossier` (le dossier ouvert, vide à
  // la racine) ; tout autre geste, ou rien (`null`), fait oublier l'attente : ce que l'app créerait ensuite n'est plus ce « Nouveau ».
  // L'attente se pose AVANT la réponse de l'app : une app déjà ouverte peut ne répondre à `ouvrir` qu'une fois son fichier écrit (Calendrier+ : la fenêtre
  // « Nouvel agenda » attend « Créer l'agenda »), et l'écriture arrive alors avant la réponse (un agenda créé depuis un dossier restait à la racine, 11/12).
  // `answered` : la réponse de l'app (une promesse, ou une valeur) ; le fichier neuf ne devient le fichier ouvert qu'après elle (GFS note alors que « Nouveau »
  // n'a rien ouvert de précis, `Openings#remember`, puis le fichier neuf s'y met). Rend l'attente posée (`abandon` la retire si l'app refuse).
  opened(appId, opening, session, answered = null) {
    const creating = Boolean(opening) && KINDS.has(openingKind(opening));
    const previous = this.#waiting;
    if (previous) previous.previous = null; // l'attente d'avant ne revient qu'une fois : la chaîne ne s'allonge pas
    // Un import en coulisse n'ouvre rien : le fichier qu'il écrit n'est pas celui que la personne a sous les yeux (`shown` faux).
    this.#waiting = creating ? { app: appId, folder: opening.dossier || '', session, shown: opening.raison !== QUIET, answered, previous } : null;
    return this.#waiting;
  }

  // L'app n'a pas ouvert la création (la personne a annulé dans l'app, l'app ne connaît pas l'appel) : rien n'est attendu de ce « Nouveau », l'attente d'avant
  // revient. Sans effet quand l'attente a déjà été prise par l'écriture de l'app, ou remplacée par un autre geste.
  abandon(waiting) {
    if (waiting && this.#waiting === waiting) this.#waiting = waiting.previous || null;
  }

  // Le courtier a appliqué ce lot pour l'app `session`. Le premier ajout à une table de fichiers, tant que cette app est celle que la personne a ouverte, est
  // le fichier de la création : il part dans le dossier retenu. Rend sans attendre : l'app n'a pas à patienter pour le rangement, et un rangement qui échoue ne
  // perd rien (le fichier est à la racine).
  written(session, actions, result) {
    const waiting = this.#waiting;
    if (!waiting || waiting.session !== session || waiting.app !== session.id) return;
    const ids = createdRows(this.#opts.manifestOf(session.id), actions, result);
    if (!ids.length) return;
    this.#waiting = null;
    this.#shelving = this.#follow(waiting, ids);
  }

  // Une création attend encore l'écriture de l'app (rien n'a été écrit depuis `opened`).
  get waiting() { return this.#waiting !== null; }

  // On n'attend plus l'écriture : ce que l'app écrirait ensuite n'est pas cette création (la fin d'un import en coulisse, js/broker/quiet-import.js).
  cancel() { this.#waiting = null; }

  // Le rangement parti est fini (réussi ou non : il ne rejette jamais).
  settled() { return this.#shelving; }

  // Le rangement d'abord (la liste que GFS relit ensuite montre le fichier à sa place), puis le fichier neuf devient le fichier ouvert.
  async #follow({ app, folder, session, shown, answered }, ids) {
    if (folder) await this.#shelve(app, ids, folder);
    if (shown) {
      if (answered) await answered;
      await this.#adopt(app, ids, session);
    }
  }

  // Une création qui n'a fait qu'un fichier : c'est celui que la personne a sous les yeux. Plusieurs (une importation) : aucun n'est « le » fichier ouvert.
  async #adopt(app, ids, session) {
    if (ids.length !== 1 || !this.#opts.adopt) return;
    try {
      await this.#opts.adopt(app, ids[0], session);
    } catch (error) {
      console.warn('GFS : le fichier que l\'app vient de créer n\'a pas pu être retenu comme fichier ouvert', error);
    }
  }

  async #shelve(app, ids, folder) {
    try {
      await this.#opts.place(ids.map(id => ({ app, file: String(id), pinned: false, folder })));
      this.#opts.done();
    } catch (error) {
      console.warn('GFS : le fichier que l\'app vient de créer n\'a pas pu être rangé dans son dossier', error);
    }
  }
}

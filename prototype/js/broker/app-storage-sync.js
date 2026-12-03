// Les choix de chaque personne dans une app, rangés dans le document (contrats 5.3, points 4 à 6 ; décision du porteur du 03/12 : « Table de GFS »). L'espace
// d'une app reste tenu en mémoire (js/broker/app-storage.js : clés, valeurs, quota) ; ce module le remplit au démarrage depuis la ligne de la personne
// (js/files/app-choices.js, sous `GFS_Filing`) et l'y écrit à chaque choix. Ce que le navigateur gardait avant (`gfs.stockage.<id>.<clé>`) sert de départ à une
// app qui n'a pas encore de ligne, sans jamais être écrit ni retiré ; la première écriture le copie dans la ligne. Ce qui ne peut pas s'écrire (document en
// lecture seule, personne inconnue, table refusée, Grist qui refuse) vaut pour la page seulement : `persist` rend alors `false`, jamais une erreur.

import { TableDeclined } from '../files/own-table.js';
import { choiceActions, readChoices } from '../files/app-choices.js';
import { PREFIX } from './app-storage.js';

// Ce que le navigateur gardait : { identifiant d'app: { clé: valeur } }.
function legacySpaces(legacy) {
  const spaces = {};
  for (const [full, value] of legacy ? legacy.list(PREFIX) : []) {
    const rest = full.slice(PREFIX.length);
    const dot = rest.indexOf('.');
    if (dot > 0 && dot < rest.length - 1) (spaces[rest.slice(0, dot)] ||= {})[rest.slice(dot + 1)] = value;
  }
  return spaces;
}

export class StorageSync {
  #storage;
  #rangement;
  #legacy;
  #canWrite;
  #isOwner;
  #warn;
  #loading = null;
  #declined = false; // la personne a refusé de créer la table : plus de question jusqu'au rechargement de la page
  #dirty = new Map(); // app -> Set des clés écrites en mémoire et pas encore dans le document
  #tail = new Map(); // app -> la dernière écriture lancée : les suivantes passent après elle, dans l'ordre
  #last = new Map(); // app -> le résultat de la dernière écriture

  // storage : AppStorage ; rangement : { readChoiceRows(), writeChoices(make), known } ; legacy : { list(préfixe) } ou null ; canWrite() : faux quand le
  //   document ne s'écrit pas ; isOwner() : une promesse (true seulement pour un propriétaire prouvé) ; warn(texte, erreur).
  constructor({ storage, rangement, legacy = null, canWrite = () => true, isOwner = async () => false, warn = console.warn }) {
    this.#storage = storage;
    this.#rangement = rangement;
    this.#legacy = legacy;
    this.#canWrite = canWrite;
    this.#isOwner = isOwner;
    this.#warn = warn;
  }

  // Remplit les espaces : d'abord ce que le navigateur gardait, puis la ligne de la personne pour chaque app qui en a une (la ligne passe devant). Une fois ;
  // ne lève jamais : un document illisible laisse les espaces à ce que le navigateur donne.
  load() {
    this.#loading ??= this.#load().catch(error => this.#warn('GFS : les choix des apps n’ont pas pu être lus dans le document', error));
    return this.#loading;
  }

  async #load() {
    for (const [app, space] of Object.entries(legacySpaces(this.#legacy))) this.#seed(app, space);
    if (!this.#canWrite()) return; // la personne ne se reconnaît que par une écriture (sonde de l'adresse) : sans elle, ses choix valent pour la page
    const { data, identity } = await this.#rangement.readChoiceRows();
    for (const [app, { values }] of readChoices(data, identity)) this.#seed(app, values);
  }

  // L'espace de l'app devient exactement `space` (une clé hors règle ou qui dépasse le quota est laissée de côté, avec un avertissement).
  #seed(app, space) {
    const storage = this.#storage;
    for (const key of Object.keys(storage.read(app))) if (!(key in space)) storage.write(app, key, null);
    for (const [key, value] of Object.entries(space)) {
      try { storage.write(app, key, value); } catch (error) { this.#warn(`GFS : ${app} : le choix « ${key} » n’est pas repris (${error.code})`); }
    }
  }

  // Le choix `key` de l'app vient d'être écrit en mémoire : il part dans le document. Rend `true` quand il y est, `false` quand il ne vaut que pour la page.
  persist(app, key) {
    if (!this.#dirty.has(app)) this.#dirty.set(app, new Set());
    this.#dirty.get(app).add(key);
    const next = (this.#tail.get(app) || Promise.resolve()).then(() => this.#flush(app));
    this.#tail.set(app, next);
    return next;
  }

  async #flush(app) {
    const keys = this.#dirty.get(app);
    if (!keys || !keys.size) return this.#last.get(app) ?? false; // une écriture lancée avant celle-ci a déjà porté ce choix
    this.#dirty.set(app, new Set());
    const done = await this.#attempt(app, [...keys]);
    if (!done) for (const key of keys) this.#dirty.get(app).add(key); // un autre essai (le prochain choix) les reprend
    this.#last.set(app, done);
    return done;
  }

  async #attempt(app, keys) {
    if (this.#declined || !this.#canWrite()) return false;
    await this.load();
    // Sans table, seul un propriétaire est interrogé : une autre personne ne pourrait pas la créer, la question serait vaine.
    if (!this.#rangement.known && (await this.#isOwner()) !== true) return false;
    let unchanged = false;
    try {
      const written = await this.#rangement.writeChoices(({ data, tableId, identity }) => {
        const changes = choiceChanges(readChoices(data, identity).has(app), this.#storage.read(app), keys);
        const actions = choiceActions({ data, tableId, identity }, app, changes);
        unchanged = actions.length === 0;
        return actions;
      });
      return written || unchanged; // le document porte déjà ce choix : il y est
    } catch (error) {
      if (error instanceof TableDeclined) this.#declined = true;
      else this.#warn(`GFS : les choix de ${app} n’ont pas pu être écrits dans le document`, error);
      return false;
    }
  }
}

// Ce qui s'écrit : l'espace entier tant que la personne n'a pas de ligne (il porte aussi ce que le navigateur gardait), sinon les seules clés que la page vient
// d'écrire (`null` pour une clé retirée), sur la ligne telle que le document la porte.
function choiceChanges(hasRow, space, keys) {
  if (!hasRow) return space;
  return Object.fromEntries(keys.map(key => [key, Object.hasOwn(space, key) ? space[key] : null]));
}

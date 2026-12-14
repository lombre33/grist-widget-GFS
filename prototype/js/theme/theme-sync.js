// Le thème dans le document (décision du porteur, 14/12 ; contrats 5.2 point 10) : lit, au démarrage, le thème du document (une ligne réservée de `GFS_Filing`,
// que tout le monde lit) et le choix de la personne (son espace `gfs`, que `StorageSync` lit et écrit comme celui d'une app) ; écrit le choix de la personne à
// chaque geste et, pour un propriétaire, le thème du document. Rien n'est créé sans l'accord de la personne (la table du rangement : `Rangement`), et rien ne
// s'écrit sans un geste de la fenêtre « Thème ». Un document en lecture seule, une personne inconnue, un refus de Grist : le choix vaut pour la page, et la
// fenêtre le dit (`onUnsaved`). Le démarrage ne retient jamais GFS : au bout de `timeout`, la page garde ce qu'elle a.

import { THEME_SPACE, readDocumentTheme, documentValue } from './theme-layers.js';

export const DOCUMENT_FILE = 'theme';

export class ThemeSync {
  #layers;
  #rangement;
  #storage;
  #sync;
  #canRead;
  #canWrite;
  #isOwner;
  #warn;
  #timeout;
  #started = null;

  // layers : ThemeLayers ; rangement : { readReserved(file), writeReserved(file, valeur | null) } ; storage : AppStorage ; sync() : le StorageSync (monté à la
  //   première demande) ; canRead() : faux tant que GFS n'a pas l'accès complet au document (un widget qui vient d'être ajouté : rien à lire, rien à dire) ;
  //   canWrite() : faux quand le document ne s'écrit pas ; isOwner() : une promesse (true seulement pour un propriétaire prouvé).
  constructor({ layers, rangement, storage, sync, canRead = () => true, canWrite = () => true, isOwner = async () => false, warn = console.warn,
    timeout = 4000 }) {
    this.#layers = layers;
    this.#rangement = rangement;
    this.#storage = storage;
    this.#sync = sync;
    this.#canRead = canRead;
    this.#canWrite = canWrite;
    this.#isOwner = isOwner;
    this.#warn = warn;
    this.#timeout = timeout;
  }

  // Branche l'espace personnel, puis lit le thème du document et le choix de la personne ; la promesse ne lève jamais et attend au plus `timeout`.
  start() {
    this.#started ??= Promise.race([this.#load(), new Promise(resolve => setTimeout(resolve, this.#timeout))]);
    return this.#started;
  }

  async #load() {
    this.#layers.connect({ read: () => this.#storage.read(THEME_SPACE), write: (key, value) => this.#write(key, value) });
    await Promise.all([this.#loadDocument(), this.#loadOwn()]);
  }

  async #loadDocument() {
    if (!this.#canRead()) return;
    try {
      this.#layers.setDocument(readDocumentTheme(await this.#rangement.readReserved(DOCUMENT_FILE)));
    } catch (error) {
      this.#warn('GFS : le thème du document n’a pas pu être lu', error);
    }
  }

  // Le choix de la personne : la lecture de ses choix remplit l'espace `gfs` (comme celui de chaque app) ; sans droit d'écrire, la personne n'a pas de ligne.
  async #loadOwn() {
    if (!this.#canRead() || !this.#canWrite()) return;
    try {
      await this.#sync().load();
      this.#layers.changed();
    } catch (error) {
      this.#warn('GFS : le choix de thème de la personne n’a pas pu être lu', error);
    }
  }

  // Le choix `key` de la personne : en mémoire tout de suite, puis dans le document. Rend `false` quand le document ne s'écrit pas ; un refus plus tard est dit
  // par `onUnsaved`.
  #write(key, value) {
    this.#storage.write(THEME_SPACE, key, value);
    if (!this.#canWrite()) return false;
    this.#sync().persist(THEME_SPACE, key).then(kept => { if (!kept) this.#layers.unsaved(); }, error => {
      this.#warn('GFS : le choix de thème n’a pas pu être écrit dans le document', error);
      this.#layers.unsaved();
    });
    return true;
  }

  // La personne est propriétaire du document : seule à poser le thème du document.
  async isOwner() {
    try { return (await this.#isOwner()) === true; } catch (error) { return false; }
  }

  // Pose le thème du document (`theme` : { ambiance, color }) ou le retire (null). Réservé aux propriétaires. Rend `true` quand la ligne est écrite ; la
  // personne qui l'a posé le suit ensuite (son propre choix s'efface : elle reçoit les changements que d'autres propriétaires y feront).
  async setDocument(theme) {
    if (!(await this.isOwner()) || !this.#canWrite()) return false;
    try {
      const done = await this.#rangement.writeReserved(DOCUMENT_FILE, theme ? documentValue(theme) : null);
      if (!done && theme) return false;
    } catch (error) {
      this.#warn('GFS : le thème du document n’a pas pu être écrit', error);
      return false;
    }
    this.#layers.setDocument(theme);
    if (theme) this.#layers.forgetLook();
    return true;
  }
}

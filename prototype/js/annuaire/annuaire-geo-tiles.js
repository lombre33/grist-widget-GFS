// Les tuiles du fond de carte (module Annuaire, plan des bâtiments, lot 5). La carte se dessine dans un cadre isolé (`sandbox` sans `allow-same-origin` :
// origine opaque), et un document d'origine opaque n'envoie AUCUN en-tête Referer (mesuré dans Chromium : les images demandées depuis un tel cadre partent sans
// lui, même avec `referrerpolicy`) ; or la politique d'usage des serveurs de tuiles d'OpenStreetMap exige un Referer valide et refuse les autres. Les tuiles
// sont donc chargées par la page de GFS, qui a une origine, puis remises au cadre comme des images décodées (`ImageBitmap`, par le canal privé du cadre). Le
// cadre n'a ainsi aucune adresse d'images à lui, et la page de GFS n'ouvre que l'adresse des tuiles, pour des images (`img-src`, index.html ;
// test/csp.test.mjs).
//
// Le cadre ne choisit pas l'adresse : il donne trois nombres (zoom, colonne, ligne), contrôlés ici, et GFS en fait l'adresse d'une tuile. Rien d'autre ne peut
// sortir par ce chemin que ces trois nombres.

export const TILE_HOST = 'https://tile.openstreetmap.org';
export const MAX_ZOOM = 19; // le zoom le plus fort qu'OpenStreetMap sert
export const MAX_PARALLEL = 8; // tuiles chargées à la fois (la politique d'usage demande de ménager les serveurs)
export const MAX_QUEUED = 64; // demandes en attente : au-delà, les plus anciennes sont renvoyées en échec (le cadre ne les montre plus, il a déjà bougé)

// L'adresse d'une tuile, d'après trois nombres déjà contrôlés.
export const tileUrl = (z, x, y) => `${TILE_HOST}/${z}/${x}/${y}.png`;

// La demande d'une tuile telle que le cadre la fait : { type: 'tile', id, z, x, y }. Rend { id, z, x, y }, ou null quand elle n'a pas la forme d'une tuile qui
// existe (des entiers, un zoom de 0 à 19, une colonne et une ligne dans les 2^z du monde).
export function tileOf(message) {
  if (!message || typeof message !== 'object') return null;
  const { id, z, x, y } = message;
  if (![id, z, x, y].every(Number.isInteger) || id <= 0 || z < 0 || z > MAX_ZOOM) return null;
  const size = 2 ** z;
  return x >= 0 && y >= 0 && x < size && y < size ? { id, z, x, y } : null;
}

// Charge une image et la rend décodée. `cancel()` l'abandonne (le navigateur ne la finit pas). L'image se demande avec l'adresse du site pour Referer (origine
// seule, jamais un chemin) ; aucun cookie n'est envoyé à un autre site par défaut.
function fetchBitmap(url, doc) {
  const image = doc.createElement('img');
  const task = { cancel: () => { image.onload = null; image.onerror = null; image.src = ''; } };
  task.done = new Promise((resolve, reject) => {
    image.referrerPolicy = 'strict-origin-when-cross-origin';
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => { task.cancel = () => {}; createImageBitmap(image).then(resolve, reject); };
    image.onerror = () => reject(new Error('tuile'));
    image.src = url;
  });
  return task;
}

export class TileLoader {
  #fetch;
  #parallel;
  #queued;
  #running = new Map(); // id -> { task, reply }
  #waiting = []; // [{ tile, reply }]
  #serial = 0;
  #closed = false;

  // opts : { fetch(url) -> { done: Promise<ImageBitmap>, cancel() }, parallel, queued }
  constructor({ fetch = url => fetchBitmap(url, globalThis.document), parallel = MAX_PARALLEL, queued = MAX_QUEUED } = {}) {
    this.#fetch = fetch;
    this.#parallel = parallel;
    this.#queued = queued;
  }

  // Une demande du cadre. `reply(message, transfer)` rend la tuile ({ type: 'tile', id, bitmap }) ou son échec ({ type: 'tile', id, failed: true }). Rend false
  // quand la demande n'est pas celle d'une tuile (rien ne part).
  request(message, reply) {
    const tile = tileOf(message);
    if (!tile || this.#closed) return false;
    this.#waiting.push({ tile, reply });
    while (this.#waiting.length > this.#queued) this.#fail(this.#waiting.shift());
    this.#pump();
    return true;
  }

  // Le cadre est retiré ou repart de zéro : ce qui se charge est abandonné, rien n'est plus rendu.
  cancel() {
    for (const { task } of this.#running.values()) task.cancel();
    this.#running.clear();
    this.#waiting = [];
  }

  close() {
    this.cancel();
    this.#closed = true;
  }

  #fail({ tile, reply }) {
    try { reply({ type: 'tile', id: tile.id, failed: true }); } catch (error) { /* le canal est fermé : le cadre n'attend plus rien */ }
  }

  #pump() {
    while (this.#running.size < this.#parallel && this.#waiting.length) {
      const entry = this.#waiting.shift();
      this.#start(entry);
    }
  }

  #start({ tile, reply }) {
    let task;
    try { task = this.#fetch(tileUrl(tile.z, tile.x, tile.y)); } catch (error) { this.#fail({ tile, reply }); return; }
    const key = ++this.#serial;
    this.#running.set(key, { task, reply });
    task.done.then(bitmap => {
      if (!this.#running.delete(key)) { if (bitmap && bitmap.close) bitmap.close(); return; } // abandonnée en route
      try { reply({ type: 'tile', id: tile.id, bitmap }, [bitmap]); } catch (error) { /* le canal est fermé */ }
    }, () => {
      if (this.#running.delete(key)) this.#fail({ tile, reply });
    }).finally(() => this.#pump());
  }
}

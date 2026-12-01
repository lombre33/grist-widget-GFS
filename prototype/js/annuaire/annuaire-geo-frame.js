// Le cadre de carte dans la page (module Annuaire, plan des bâtiments, lot 5 ; choix du porteur du 01/12 : « une case dans le réglage de l'annuaire »). La
// carte OpenStreetMap se dessine dans un cadre de GFS (carte/index.html), isolé : `sandbox` sans `allow-same-origin`, donc une origine opaque, et sa propre
// politique de sécurité (la page de GFS n'en impose aucune à un sous-cadre : elle est écrite dans sa page). Il ne parle qu'à GFS, par un canal privé
// (`MessageChannel`) remis à chaque chargement du cadre : aucun message de la page ne le traverse, le routeur de GFS (js/broker/router.js) n'en voit aucun. Il
// n'a d'autre pouvoir que de charger Leaflet (le CDN, ou la copie de GFS) et les tuiles d'OpenStreetMap ; rien de ce que GFS lui donne n'en sort.
//
// Ce que GFS reçoit (contrôlé ici, jamais pris tel quel) : { type: 'ready' } (Leaflet est chargé), { type: 'fail', reason } (« library » : ni le CDN ni la
// copie ; « frame » : le cadre ne répond pas), { type: 'pick', id } (un repère choisi), { type: 'link' } (la mention « © OpenStreetMap » est cliquée), { type:
// 'escape' }, { type: 'tile', id, z, x, y } (une tuile du fond de carte : GFS la charge, le cadre isolé n'envoie aucun Referer,
// js/annuaire/annuaire-geo-tiles.js, et la lui rend décodée).

import { TileLoader } from './annuaire-geo-tiles.js';

export const FRAME_PAGE = '../../carte/index.html';
const READY_TIMEOUT_MS = 20 * 1000; // Leaflet se charge d'un CDN (ou de la copie) : au-delà, il ne viendra pas

// Le cadre dans la page : un `iframe` visible (on y clique), isolé, sans rien d'autre que `allow-scripts`. `title` : son nom pour les lecteurs d'écran.
export function buildGeoFrame(doc, url, title) {
  const frame = doc.createElement('iframe');
  frame.className = 'an-pl-geoframe';
  frame.title = title;
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.src = url;
  return frame;
}

export class GeoFrame {
  #frame;
  #on;
  #channel;
  #port = null;
  #ready = false;
  #last = null;
  #timer = null;
  #tiles;

  // opts : { doc, url (l'adresse de la page du cadre), title, on(événement), channel() -> MessageChannel, tiles (un TileLoader) }
  constructor({ doc = globalThis.document, url, title = '', on, channel = () => new MessageChannel(), tiles = new TileLoader() }) {
    this.#on = on;
    this.#channel = channel;
    this.#tiles = tiles;
    this.#frame = buildGeoFrame(doc, url, title);
    this.#frame.addEventListener('load', () => this.#connect());
    this.#watch();
  }

  get element() { return this.#frame; }

  get ready() { return this.#ready; }

  // Donne l'état à montrer au cadre ; il part dès que le cadre est prêt (le dernier seul compte), et repart quand le cadre se recharge.
  post(message) {
    this.#last = message;
    if (this.#ready && this.#port) this.#port.postMessage(message);
  }

  close() {
    this.#unwatch();
    this.#closePort();
    this.#tiles.close();
    this.#frame.remove();
    this.#on = () => {};
  }

  #watch() {
    this.#unwatch();
    this.#timer = setTimeout(() => this.#on({ type: 'fail', reason: 'frame' }), READY_TIMEOUT_MS);
  }

  #unwatch() {
    clearTimeout(this.#timer);
    this.#timer = null;
  }

  #closePort() {
    this.#tiles.cancel(); // les tuiles en route étaient pour l'ancien canal
    if (this.#port) { this.#port.onmessage = null; try { this.#port.close(); } catch (error) { /* déjà fermé */ } }
    this.#port = null;
    this.#ready = false;
  }

  // Le cadre vient de se charger (la première fois, ou après avoir été retiré de la page puis remis) : un canal neuf. La cible est '*' : le cadre est un
  // `sandbox` sans `allow-same-origin`, son origine est opaque, aucune adresse ne peut la désigner. Le message ne dit rien ; ce qui compte est le port
  // transféré, et le cadre est celui que GFS vient de créer.
  #connect() {
    this.#closePort();
    const { port1, port2 } = this.#channel();
    port1.onmessage = event => this.#receive(event.data);
    this.#port = port1;
    this.#watch();
    try { this.#frame.contentWindow.postMessage({ gfs: 'carte' }, '*', [port2]); }
      catch (error) { this.#unwatch(); this.#on({ type: 'fail', reason: 'frame' }); }
  }

  #receive(data) {
    const message = data && typeof data === 'object' ? data : {};
    if (message.type === 'ready') {
      this.#unwatch();
      this.#ready = true;
      // un cadre qui repart de zéro se recadre sur ce qu'on lui montre
      if (this.#last) this.#port.postMessage({ ...this.#last, fit: true });
      this.#on({ type: 'ready' });
    } else if (message.type === 'fail') {
      this.#unwatch();
      this.#on({ type: 'fail', reason: 'library' });
    } else if (message.type === 'pick' && Number.isInteger(message.id) && message.id > 0) this.#on({ type: 'pick', id: message.id });
    else if (message.type === 'link' && message.which === 'copyright') this.#on({ type: 'link' });
    else if (message.type === 'escape') this.#on({ type: 'escape' });
    else if (message.type === 'tile') this.#tile(message);
  }

  // Une tuile demandée par le cadre : GFS la charge et la lui rend (le canal d'alors : une tuile qui arrive après un rechargement du cadre n'est plus rendue).
  #tile(message) {
    const port = this.#port;
    this.#tiles.request(message, (reply, transfer) => { if (this.#port === port && port) port.postMessage(reply, transfer || []); });
  }
}

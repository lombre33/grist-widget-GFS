// La liste qui se tient à jour toute seule (demande du porteur, 25/11 : « tout les 5 s ok, que ça voie tout » — un fichier créé, renommé, déplacé ou supprimé
// par quelqu'un d'autre, sans recharger — « et pour les gros fichiers aucun impact : jamais les lire en entier, juste leur nom »). GFS n'écoute rien de ce que
// Grist ne lui pousse pas (une section de widget n'est prévenue que pour sa propre table, faits vérifiés 179) : il relit, doucement, la liste que l'explorateur
// montre.
//
// Les règles de ce module (aucune ne touche à une cellule de contenu) :
//   - seule la lecture que l'explorateur fait déjà tourne, en silence (`quiet`) : la lecture légère (js/explorer/explorer-sql.js, les noms et le poids, jamais
//   le
//     contenu) quand le document est lourd, la lecture complète d'un document léger (moins de 4 Mo de fichiers) sinon ; un document lourd que Grist ne laisse
//     lire qu'en entier (règles d'accès, `/sql` refusé) ne se relit PAS tout seul : c'est lui que la relecture épargnerait. Avec l'index des noms
//     (js/explorer/index-model.js, choix du porteur du 26/11), il se relit comme un document léger : le résumé que Grist tient ne porte aucun contenu ;
//   - le rythme suit le coût : 5 s au plus vite, 15 s quand la lecture passe par l'API REST (`/sql` compte dans le plafond d'appels des offres hébergées), et
//     jamais plus vite que 5 fois la durée de la dernière lecture ;
//   - une seule relecture automatique en route à la fois (audit de charge du 22/12, défaut 1) : la suivante ne part qu'après la réponse de la précédente
//     (réussite ou échec), et son pas se compte d'après la durée vraie de celle-là, du départ à la réponse, même si une lecture lancée par un geste l'a
//     dépassée en route (sa réponse n'est alors plus posée : seule cette durée la dit encore). Sans cela, un Grist qui passait de 100 ms à 7 s de réponse
//     voyait partir une lecture toutes les 5 s, dont aucune n'aboutissait (la plus récente fait seule foi : js/explorer/file-refresh.js) : la liste restait
//     figée, le pas à 5 s, 1,4 Mo reçus et jetés à chaque fois ;
//   - une relecture qui ne répond jamais (connexion coupée) est tenue pour perdue au bout de 2 minutes, ou de cinq fois la durée de la dernière réponse reçue
//     si c'est plus : une minuterie y veille, une autre repart alors. Tant qu'elle n'est pas tenue pour perdue, rien ne la double, pas même le retour sur
//     l'onglet ni le premier geste après un calme ; une fois perdue, l'un ou l'autre en relance une tout de suite ;
//   - rien ne tourne explorateur fermé, page cachée, ni après 5 minutes sans geste ; le retour sur l'onglet et le premier geste après un calme relisent tout de
//     suite ;
//   - jamais pendant qu'un menu ou une fenêtre est ouvert (la liste ne se redessine pas sous la main de la personne) ;
//   - une lecture qui ne change rien ne redessine rien (js/explorer/files-reading.js).

import { HEAVY_BYTES } from './explorer-sql.js';

export const LIVE_EVERY = 5000; // le pas de la relecture, au plus vite
export const LIVE_EVERY_REST = 15000; // celui d'une lecture qui passe par l'API REST (la lecture légère)
export const LIVE_IDLE = 5 * 60 * 1000; // sans geste depuis ce temps, la relecture s'arrête jusqu'au prochain geste
export const LIVE_SLOWER = 5; // jamais plus vite que ce multiple de la durée de la dernière lecture
export const LIVE_LOST = 2 * 60 * 1000; // une relecture sans réponse depuis ce temps (au moins) est tenue pour perdue : une autre peut partir
const POKE_GAP = 1000; // deux relectures « tout de suite » ne se suivent jamais plus vite que cela

// Le pas avant la prochaine relecture d'après ce que la dernière a coûté (`stats` : { ms, bytes, light }, js/explorer/explorer-data.js), ou null : le document
// est lourd et se lit en entier, la relecture automatique ne le lirait pas sans un coût qu'on ne veut pas (voir en tête). `waited` : le temps que la dernière
// relecture automatique a mis à répondre, mesuré d'ici (millisecondes) ; le plus grand des deux compte, car `stats` manque quand la lecture a été dépassée.
export function paceOf(stats, waited = 0) {
  const spent = Math.max(0, Number(stats && stats.ms) || 0, Number(waited) || 0) * LIVE_SLOWER;
  if (!stats) return Math.max(LIVE_EVERY, spent);
  if (stats.light) return Math.max(LIVE_EVERY_REST, spent);
  if (stats.indexed) return Math.max(LIVE_EVERY, spent); // l'index des noms : une lecture par la page, sans appel REST ni contenu, quel que soit le poids
  if ((Number(stats.bytes) || 0) >= HEAVY_BYTES) return null;
  return Math.max(LIVE_EVERY, spent);
}

const INPUTS = ['pointerdown', 'keydown', 'wheel'];

export class LiveList {
  #o;
  #stats = null;
  #timer = null;
  #running = false;
  #last = 0; // le dernier geste de la personne
  #poked = 0; // la dernière relecture « tout de suite »
  #flight = null; // la relecture automatique en route : { started } (une seule à la fois), ou null
  #waited = 0; // ce que la dernière relecture automatique a mis à répondre

  // o : { refresh({ quiet, live }) (la lecture des fichiers : rend une promesse qui finit avec la lecture, réussie ou non), isOpen() (l'explorateur est
  //   ouvert),
  //   canRead() (GFS a l'accès complet), loading() (une lecture est en cours), doc (le document de la page), now?() (les millisecondes, pour les essais),
  //   setTimer?, clearTimer? }
  constructor(o) {
    this.#o = { now: () => Date.now(), setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: id => clearTimeout(id), ...o };
    this.#last = this.#o.now();
  }

  get running() { return this.#running; }

  // Ce que la dernière lecture a coûté : elle règle le pas de la suivante.
  note(stats) { this.#stats = stats; }

  start() {
    if (this.#running) return;
    this.#running = true;
    this.#last = this.#o.now();
    this.#o.doc.addEventListener('visibilitychange', this.#onVisible);
    for (const type of INPUTS) this.#o.doc.addEventListener(type, this.#onInput, { passive: true, capture: true });
    this.#schedule();
  }

  stop() {
    this.#running = false;
    this.#flight = null; // l'explorateur rouvert relit par un geste : la relecture partie avant n'y fait plus foi, sa réponse ne compte que pour sa durée
    if (this.#timer !== null) this.#o.clearTimer(this.#timer);
    this.#timer = null;
    this.#o.doc.removeEventListener('visibilitychange', this.#onVisible);
    for (const type of INPUTS) this.#o.doc.removeEventListener(type, this.#onInput, { capture: true });
  }

  // Y a-t-il lieu de relire maintenant ? Chaque raison de se taire est ici.
  may() {
    const o = this.#o;
    if (!o.isOpen() || !o.canRead() || o.loading() || this.#inFlight()) return false;
    if (o.doc.visibilityState === 'hidden' || paceOf(this.#stats) === null) return false;
    if (o.now() - this.#last >= LIVE_IDLE) return false;
    return !o.doc.querySelector('[data-layer]'); // un menu ou une fenêtre est ouvert : la liste ne bouge pas sous la main de la personne
  }

  // Une relecture automatique attend encore sa réponse (et n'est pas tenue pour perdue) : une autre ne part pas, ses réponses seraient jetées (voir en tête).
  #inFlight() {
    return this.#flight !== null && this.#o.now() - this.#flight.started < this.#lostAfter();
  }

  #lostAfter() { return Math.max(LIVE_LOST, LIVE_SLOWER * this.#waited); }

  // Le délai avant le prochain regard : celui du pas d'après la dernière réponse, ou, tant qu'une relecture est en route, le temps qu'il lui reste avant d'être
  // tenue pour perdue (c'est ce qui relance la liste quand une réponse ne vient jamais).
  #delay() {
    if (this.#inFlight()) return Math.max(POKE_GAP, this.#flight.started + this.#lostAfter() - this.#o.now());
    const pace = paceOf(this.#stats, this.#waited);
    return pace === null ? LIVE_EVERY_REST : pace;
  }

  #schedule() {
    if (!this.#running) return;
    if (this.#timer !== null) this.#o.clearTimer(this.#timer);
    this.#timer = this.#o.setTimer(() => this.#tick(), this.#delay());
  }

  // Lance une relecture automatique et retient qu'elle est en route ; sa réponse (ou son échec) la clôt et règle le pas suivant d'après sa durée.
  #launch() {
    const flight = { started: this.#o.now() };
    this.#flight = flight;
    const answered = () => this.#answered(flight);
    new Promise(resolve => resolve(this.#o.refresh({ quiet: true, live: true }))).then(answered, answered);
  }

  #answered(flight) {
    this.#waited = Math.max(0, this.#o.now() - flight.started); // la durée vraie, même si une lecture plus récente a pris la place de celle-ci
    if (this.#flight !== flight) return; // tenue pour perdue entre-temps (ou liste arrêtée) : une autre est partie ou partira, sa durée suffit
    this.#flight = null;
    this.#schedule();
  }

  #tick() {
    this.#timer = null;
    if (!this.#running) return;
    if (this.may()) this.#launch();
    this.#schedule();
  }

  // Le retour sur l'onglet, ou un geste après un long calme : une relecture tout de suite (jamais deux à moins d'une seconde l'une de l'autre).
  #poke() {
    const now = this.#o.now();
    if (!this.#running || now - this.#poked < POKE_GAP) return;
    this.#poked = now;
    if (this.may()) this.#launch();
    this.#schedule();
  }

  #onVisible = () => { if (this.#o.doc.visibilityState === 'visible') { this.#last = this.#o.now(); this.#poke(); } };

  #onInput = () => {
    const now = this.#o.now();
    const idle = now - this.#last >= LIVE_IDLE;
    this.#last = now;
    if (idle) this.#poke();
  };
}

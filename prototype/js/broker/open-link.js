// La porte « ouvrir le lien » (contrats 5.4, point 31 ; audit de sécurité du 23/12) : un cadre d'app n'a plus le droit d'ouvrir une fenêtre (`allow-popups`
// retiré, js/broker/frames.js) ; elle demande à GFS d'ouvrir une adresse, et c'est la personne qui décide, devant l'adresse entière. Ce module lit la demande
// (sans effet de bord) et tient les gardes : une adresse d'une liste fermée de schémas, une question à la fois par app, une pause après « Annuler ». La
// question et l'ouverture sont du contrôleur (js/shell/link-door.js), jamais de l'app : elle ne donne aucun libellé à la place de l'adresse.

import { ERR, Refus } from './filter.js';

// La liste fermée des schémas (audit du 23/12) : `http:` y est parce que des apps ouvrent des adresses venues des données du document ; la question le dit.
export const LINK_SCHEMES = Object.freeze(['https:', 'http:', 'mailto:', 'tel:']);
export const LINK_MAX = 2000;

// Après « Annuler », la même app ne repose pas la question tout de suite ; à la troisième fois, plus du tout tant que l'app reste la même (une app qui boucle
// ne devient pas la question de la personne).
export const LINK_PAUSE_MS = 10000;
export const LINK_CANCELS_MAX = 3;

const refuse = message => new Refus(ERR.REFUSE, message);

// Un caractère de commande, une coupure de ligne ou une marque d'espace : l'analyseur d'adresses les retire en silence, la question montrerait autre chose que
// ce que GFS ouvre.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Le texte de la demande : une adresse sans caractère caché, de 2 000 signes au plus.
function textOf(args) {
  const text = isObject(args) ? args.adresse : undefined;
  if (typeof text !== 'string' || text.trim() === '') throw refuse('ouvrirLien : adresse doit être un texte.');
  if (text.length > LINK_MAX) throw refuse(`ouvrirLien : une adresse de ${LINK_MAX} signes au plus est attendue.`);
  if (HIDDEN.test(text.trim())) throw refuse('ouvrirLien : l\'adresse porte un caractère invisible ou de commande.');
  return text.trim();
}

// L'adresse lue : un schéma de la liste fermée, sans identifiant.
function urlOf(text) {
  let url;
  try { url = new URL(text); } catch (error) { throw refuse('ouvrirLien : cette adresse n\'est pas une adresse complète.'); }
  if (!LINK_SCHEMES.includes(url.protocol)) throw refuse(`ouvrirLien : GFS n'ouvre que ${LINK_SCHEMES.join(', ')} (reçu ${url.protocol}).`);
  if (url.username || url.password) throw refuse('ouvrirLien : une adresse avec identifiant n\'est pas ouverte.');
  return url;
}

const isWeb = url => url.protocol === 'https:' || url.protocol === 'http:';

// `ouvrirLien { adresse }` -> { href, parts: { before, host, after }, plain, idn } : l'adresse telle que GFS la montre ET l'ouvre (la forme normalisée : le
// nom du site en ASCII, les espaces codés). Une adresse hors règle est refusée (GFS_REFUSE) avant qu'aucune question s'ouvre.
export function readLink(args) {
  const url = urlOf(textOf(args));
  const web = isWeb(url);
  if (web && !url.hostname) throw refuse('ouvrirLien : le nom du site manque.');
  if (!web && url.pathname === '' && url.search === '') throw refuse('ouvrirLien : il manque la destination.');
  const href = url.href;
  const before = web ? `${url.protocol}//` : '';
  const parts = web ? { before, host: url.host, after: href.slice(before.length + url.host.length) } : { before: '', host: '', after: href };
  return { href, parts, plain: url.protocol === 'http:', idn: web && url.hostname.split('.').some(label => label.startsWith('xn--')) };
}

// Les gardes par app (la session qui demande) : une question à la fois, une pause après « Annuler », puis plus de question.
export class LinkLimiter {
  #now;
  #state = new WeakMap();
  constructor(now = () => Date.now()) { this.#now = now; }

  // Une question est-elle posée pour cette app ? (l'app remplacée pendant la question la ferme : js/broker/links.js `drop`)
  asking(owner) { return Boolean(this.#state.get(owner) && this.#state.get(owner).asking); }

  // Avant la question : refuse (GFS_REFUSE) quand une autre attend, pendant la pause et quand l'app a trop été refusée.
  begin(owner) {
    const state = this.#state.get(owner) || { asking: false, until: 0, cancels: 0 };
    this.#state.set(owner, state);
    if (state.asking) throw refuse('ouvrirLien : une adresse attend déjà la réponse de la personne.');
    if (state.cancels >= LINK_CANCELS_MAX) throw refuse('ouvrirLien : la personne a refusé plusieurs adresses de cette app.');
    if (this.#now() < state.until) throw refuse('ouvrirLien : la personne vient de refuser une adresse de cette app.');
    state.asking = true;
  }

  // Après la question : `answer` vaut true (ouverte), false (« Annuler ») ou rien (l'app n'est plus là : ni pause ni compte).
  end(owner, answer) {
    const state = this.#state.get(owner);
    if (!state) return;
    state.asking = false;
    if (answer === false) { state.cancels += 1; state.until = this.#now() + LINK_PAUSE_MS; }
  }
}

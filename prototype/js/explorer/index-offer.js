// La proposition de l'index des noms (23/12, étude « Première ouverture de GFS », lot B, choix du porteur : « ok pour A et B »). Quand Grist, ou le pare-feu
// devant lui, refuse la lecture légère de la liste (js/explorer/explorer-sql.js, `refused`), GFS lit chaque table de fichiers EN ENTIER, contenu compris : sur
// un document de 42 Mo, 8,6 s et un gel de 1,4 s d'un coup à chaque ouverture et à chaque rafraîchissement (mesuré). L'index des noms que GFS sait déjà créer
// (« Réglages > Index des noms… », js/rights/index-control.js) ramène la liste à 2,4 s et le gel à 0,1 s ; la personne ne le savait pas, ou ne savait pas que
// c'était pour cela.
//
// Une phrase et le bouton qui existe déjà, dans l'explorateur (un bandeau sous l'en-tête, comme celui du poids : js/weight/weight-alert.js) : « Créer l'index
// des noms… » ouvre la fenêtre d'accord du geste, qui dit ce que Grist ajoute (rien ne s'écrit sans elle) ; « Plus tard » met le bandeau de côté pour cet
// onglet. Il ne paraît que si le geste est possible ici (le propriétaire prouvé, des tables à indexer, aucune règle d'autrui dessus : `possible()`), et que si
// la lecture a vraiment coûté (au moins `OFFER_BYTES` de fichiers : sous ce poids la lecture en entier est rapide). Il s'en va tout seul dès que la liste vient
// de l'index.
//
// Ce qui se garde : « plus tard », par document, sous `gfs.indexoffer.<identifiant du document>` (`sessionStorage` : l'onglet) ; aucun contenu, aucun nom. Sans
// stockage, le choix ne vaut que pour la page. Rien n'est jamais obligatoire.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

// Sous ce poids de fichiers, la lecture en entier prend moins de deux secondes : l'index n'y changerait rien de visible.
export const OFFER_BYTES = 10 * 1024 * 1024;
export const OFFER_PREFIX = 'gfs.indexoffer.';

// `t` : les textes ; `possible()` : le geste est-il possible ici (promesse d'un booléen) ; `open()` : le geste (js/rights/index-control.js) ; `repaint()` :
//   redessine la liste et son bandeau ; `docId()` : l'identifiant du document (promesse), `store(clé)` : { read(), write(valeur) } sur l'onglet, ou rien ;
//   `bytes` : le poids à partir duquel on propose.
export function createIndexOffer({ t, possible, open, repaint, docId = null, store = null, bytes = OFFER_BYTES }) {
  let shown = false; // le bandeau est à montrer (le geste est possible et la lecture coûte)
  let later = false; // « Plus tard » : cette page, et l'onglet quand il se garde
  let seconds = 0;
  let checked = null; // la promesse de la vérification de `possible()`, faite une fois par page
  let slot = null;

  const find = async () => {
    try {
      const id = docId && store ? await docId() : null;
      slot = id ? store(`${OFFER_PREFIX}${id}`) : null;
      if (slot && slot.read() === 'later') later = true;
    } catch (error) { slot = null; }
  };
  const check = async () => {
    try {
      await find();
      if (later || !(await possible())) return;
      shown = true;
      repaint();
    } catch (error) { /* le geste n'est pas proposé : rien ne se dit */ }
  };

  return {
    // Ce que la dernière lecture des fichiers a mesuré (js/explorer/explorer-data.js, `stats`). Appelée à chaque lecture, y compris celles qui se refont
    // seules.
    note(stats) {
      const costly = Boolean(stats && stats.refused && !stats.indexed && (Number(stats.bytes) || 0) >= bytes);
      if (!costly) {
        if (shown) { shown = false; checked = null; repaint(); }
        return;
      }
      seconds = Math.max(1, Math.round((Number(stats.ms) || 0) / 1000));
      checked = checked || check();
    },
    // Le bandeau, ou rien : [élément].
    alerts() {
      if (!shown || later) return [];
      return [h('div', { class: 'banner banner--offer', role: 'status', dataset: { indexOffer: '' } }, icon('info'),
        h('span', { class: 'banner-text' }, t('index.offer', { n: seconds })),
        h('button', { type: 'button', class: 'btn', dataset: { indexOfferYes: '' }, on: { click: () => void open() } }, t('index.offer.create')),
        h('button', { type: 'button', class: 'btn', dataset: { indexOfferLater: '' }, on: { click: () => {
          later = true;
          if (slot) slot.write('later');
          repaint();
        } } }, t('index.offer.later')))];
    },
  };
}

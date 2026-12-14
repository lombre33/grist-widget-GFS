// Le bandeau de logos de la Vitrine (module Annuaire, demande du porteur du 04/12, lot 2 : « un bandeau de logos des structures en bas »), réglé par la case
// « Bandeau de logos » de l'onglet « Apparence ». Les logos sont ceux que le chemin « Logo » de l'onglet « Personnes » donne déjà : ceux des structures de la
// hiérarchie (dans son ordre), puis ceux que les personnes portent elles-mêmes ; chaque image une seule fois, même quand plusieurs structures la partagent. Le
// bandeau montre tout l'annuaire (la recherche et les filtres ne le changent pas) et s'écrit à la fin de la liste des cartes. Des fonctions qui construisent
// des nœuds ; aucune ne parle à Grist (js/annuaire/annuaire-images.js lit les images).

import { h } from '../ui/dom.js';
import { logoNode } from './annuaire-images.js';
import { logoFilter } from './annuaire-logo-filter.js';
import { isVitrine } from './annuaire-look.js';

// Au plus ce nombre de logos : au-delà, « et N autres logos » (jamais une coupe sans le dire).
export const BAND_MAX = 24;

// Les logos de l'annuaire, dans l'ordre : [{ id (la pièce jointe), name (la structure ou la personne qui le porte), level (le rang du niveau de la structure,
// -1 pour une personne) }], sans doublon.
export function bandLogos(data) {
  const seen = new Set();
  const out = [];
  const take = (id, name, level) => { if (id && !seen.has(id)) { seen.add(id); out.push({ id, name, level }); } };
  const walk = node => { take(node.logo, node.name, node.level); (node.ch || []).forEach(walk); };
  if (data.tree) walk(data.tree);
  for (const person of data.people || []) take(person.logo, person.name, -1);
  return out;
}

// Le clavier du bandeau (retour du 14/12 : un logo filtre) : un seul logo garde le Tab, ← et → passent de l'un à l'autre (comme les cartes), pour ne pas faire
// vingt-quatre arrêts d'un Tab.
function bandKeys(footer) {
  footer.addEventListener('keydown', event => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const stops = [...footer.querySelectorAll('button.an-vb-logo')];
    const next = move ? stops[stops.indexOf(event.target) + move] : null;
    if (!move || !stops.includes(event.target)) return;
    event.preventDefault();
    if (!next) return;
    for (const stop of stops) stop.tabIndex = stop === next ? 0 : -1;
    next.focus();
  });
}

// Le bandeau, en un tableau (vide quand la case est éteinte, que le style n'est pas Vitrine, que la vue n'est pas « Cartes » ou qu'aucun logo n'est venu) :
// `ctx` : { cards, config, data, t, filters }. Le logo d'une structure est un bouton qui filtre sur elle ; celui d'une personne, une image qui dit son nom.
export function bandNodes({ cards, config, data, t, filters }) {
  if (!cards || !isVitrine(config) || !config.look.logos) return [];
  const logos = bandLogos(data);
  const nodes = logos.slice(0, BAND_MAX).map(({ id, name, level }, at) => {
    const filter = logoFilter(level, name, { t, config, filters }, at === 0);
    const node = logoNode(id, 'an-logo-l an-vb-logo', filter);
    // l'image est le seul contenu du bandeau : elle dit son nom à qui la lit (la pastille des cartes, elle, reste muette : le nom est écrit à côté)
    if (node && !filter) {
      node.removeAttribute('aria-hidden');
      node.setAttribute('role', 'img');
      node.setAttribute('aria-label', name);
      node.title = name;
    }
    return node;
  }).filter(Boolean);
  if (!nodes.length) return [];
  const more = logos.length - BAND_MAX;
  const band = h('footer', { class: 'an-vb', role: 'group', 'aria-label': t('an.look.logosLabel'), dataset: { logo: config.look.logoSize } }, ...nodes,
    more > 0 ? h('span', { class: 'an-vb-more' }, t('an.look.logosMore', { n: more })) : null);
  bandKeys(band);
  return [band];
}

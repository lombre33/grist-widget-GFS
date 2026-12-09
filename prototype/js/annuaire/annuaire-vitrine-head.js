// L'en-tête de la Vitrine (module Annuaire, demande du porteur du 04/12, lot 2 : « un en-tête de vitrine avec titre, sous-titre, slogan et le nombre de
// personnes ») : trois textes libres, réglés dans l'onglet « Apparence », et le nombre de personnes en pastille. Il s'écrit en tête de la liste des cartes,
// dont il défile avec elles (il ne prend pas de place à demeure dans un cadre de 700 × 400), et seulement avec le style Vitrine : sans texte ni pastille, rien
// n'est ajouté. Des fonctions qui construisent des nœuds ; aucune ne parle à Grist. Aucune couleur ici (css/annuaire-look.css).

import { h } from '../ui/dom.js';
import { isVitrine } from './annuaire-look.js';
import { bandNodes } from './annuaire-vitrine-band.js';

// Ce que l'en-tête a à dire : un texte au moins, ou la pastille.
export const hasHead = look => Boolean(look.title || look.subtitle || look.slogan || look.count);

// L'en-tête d'une liste de cartes, en un tableau (vide quand il n'y a rien à dire) : `ctx` : { cards (la vue Cartes), config, t, count (les personnes que la
// liste montre) }.
export function headNodes({ cards, config, t, count }) {
  if (!cards || !isVitrine(config) || !hasHead(config.look)) return [];
  const { title, subtitle, slogan, count: counted } = config.look;
  return [h('header', { class: 'an-vh' },
    title || counted ? h('div', { class: 'an-vh-t' }, title ? h('h3', { class: 'an-vh-title' }, title) : null,
      counted ? h('span', { class: 'an-vh-count' }, t('an.count', { n: count })) : null) : null,
    subtitle ? h('p', { class: 'an-vh-sub' }, subtitle) : null, slogan ? h('p', { class: 'an-vh-slogan' }, slogan) : null)];
}

// Ce que la Vitrine ajoute à la liste des cartes : `head` en tête (l'en-tête), `tail` à la fin (le bandeau de logos). `ctx` : { cards, config, data, t, count
// }.
export const listDecor = ctx => ({ head: headNodes(ctx), tail: bandNodes(ctx) });

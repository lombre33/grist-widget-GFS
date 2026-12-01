// Le contenu d'un guide neuf (module Guide, demande du porteur du 01/12 : « les types, un Tuto GFS et des exemples » dès la création, pour que le guide ne soit
// pas vide à la première ouverture). Du code sans effet de bord, essayé sous Node : la structure (qui est sous qui, de quel type, quelles parties) est ici ;
// les mots sont à js/i18n/i18n-guide-starter.js. Le contact est écrit en texte, et seulement quand la colonne de contact est du texte (sans annuaire) : une
// colonne qui désigne une personne de l'annuaire reste vide, GFS ne choisit pas une personne à la place de la personne.

import { STARTER_LIMIT } from './guide-config.js';

// Parties d'une démarche : t titre, k mots-clés, s étapes (une par ligne), d détails, c contact en texte, x.<champ> un champ du type.
export const STARTER = Object.freeze([
  { id: 'tuto', parent: null, kind: 'info', parts: ['t', 'k', 'x.answer', 'c'] },
  { id: 'tuto-find', parent: 'tuto', kind: 'info', parts: ['t', 'x.answer', 's'] },
  { id: 'tuto-write', parent: 'tuto', kind: 'info', parts: ['t', 'x.answer', 's', 'd'] },
  { id: 'tuto-themes', parent: 'tuto', kind: 'info', parts: ['t', 'x.answer', 's'] },
  { id: 'tuto-who', parent: 'tuto', kind: 'info', parts: ['t', 'x.answer', 's'] },
  { id: 'tuto-check', parent: 'tuto', kind: 'info', parts: ['t', 'x.answer', 's', 'd'] },
  { id: 'tuto-clean', parent: 'tuto', kind: 'info', parts: ['t', 'x.answer', 's'] },
  { id: 'ex-arrive', parent: null, kind: 'route', parts: ['t', 'k', 'd', 'c'] },
  { id: 'ex-arrive-prep', parent: 'ex-arrive', kind: 'route', parts: ['t', 'x.when', 's'] },
  { id: 'ex-arrive-badge', parent: 'ex-arrive', kind: 'route', parts: ['t', 'x.when', 's', 'c'] },
  { id: 'ex-arrive-day', parent: 'ex-arrive', kind: 'route', parts: ['t', 'x.when', 's', 'c'] },
  { id: 'ex-arrive-month', parent: 'ex-arrive', kind: 'route', parts: ['t', 'x.when', 's', 'c'] },
  { id: 'ex-leave', parent: null, kind: 'request', parts: ['t', 'k', 'x.pieces', 'x.delay', 'x.audience', 's', 'c'] },
  { id: 'ex-car', parent: null, kind: 'meeting', parts: ['t', 'k', 'x.where', 'x.hours', 'x.bring', 's', 'c'] },
  { id: 'ex-incident', parent: null, kind: 'report', parts: ['t', 'k', 'x.phone', 'x.hours', 'x.say', 's', 'c'] },
  { id: 'ex-it', parent: null, kind: 'contact', parts: ['t', 'k', 'd', 'c'] },
]);

// Les démarches à écrire, parents d'abord : [{ id, parent (id de la mère ou null), record (sans la colonne de la mère, que le contrôle pose d'après la ligne
// écrite) }]. Une colonne que la configuration ne nomme pas n'est pas écrite ; un type que la configuration n'a pas laisse la démarche sans type.
export function starterPlan(config, t, { contactText = false } = {}) {
  const role = config.roles.find(each => each.preset === 'ask') || config.roles[0] || null;
  const colOf = part => {
    const named = { t: config.title, k: config.keywords, s: config.steps, d: config.details, c: contactText && role ? role.col : '' };
    if (part.startsWith('x.')) { const field = config.fields.find(each => each.id === part.slice(2)); return field ? field.col : ''; }
    return named[part] || '';
  };
  return STARTER.map(node => {
    const record = {};
    for (const part of node.parts) {
      const col = colOf(part);
      if (col) record[col] = t(`gd.st.${node.id}.${part}`);
    }
    if (config.kind && config.types.some(type => type.id === node.kind)) record[config.kind] = node.kind;
    return { id: node.id, parent: node.parent, record };
  });
}

// Le journal à garder dans la configuration : les numéros de ligne écrits (bornés), pour pouvoir retirer le tout d'un geste.
export const starterRows = rows => [...new Set(rows.filter(row => Number.isInteger(row) && row > 0))].slice(0, STARTER_LIMIT);

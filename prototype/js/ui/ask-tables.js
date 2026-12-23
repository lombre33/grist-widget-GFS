// La question « créer des tables ? » (demande du porteur du 23/12 : « une liste à puces avec le nom de la table et son rôle » ; changement 9 de l'audit de
// l'interface du 22/12 : un titre en mots, le nom exact une fois, le détail replié ; contrats 6.4 point 51). Toutes les fenêtres de GFS qui créent une table
// passent par ici : la même phrase d'annonce, la même liste, les mêmes boutons. Le rôle d'une table de GFS est écrit à un seul endroit, `tbl.<table>`
// (js/i18n/i18n-tables.js) ; celui d'une table d'app vient de son manifeste (`tables.roles`, js/broker/quiet-tables-window.js).

import { STRING_TABLES } from '../i18n/i18n.js';

// Le rôle d'une table de GFS dans la langue de la personne ; une table que GFS ne connaît pas n'en a pas (son nom seul est montré, sans demander à `t` un
// texte qui n'existe pas : il le signalerait dans la console).
export function roleOf(t, name) {
  const key = `tbl.${name}`;
  return Object.hasOwn(STRING_TABLES.fr, key) ? t(key) : '';
}

// Des noms de tables, chacun avec son rôle : ce que la fenêtre écrit en liste (js/ui/ask-window.js, `tables`). Une entrée est un nom, ou { name, role } quand
// l'appelant connaît le rôle lui-même (la table d'un guide, celle d'une app).
export const tableLines = (t, tables) => tables.map(each => (typeof each === 'string' ? { name: each, role: roleOf(t, each) } : each));

// Les réglages de la question. `note` : ce qui compte pour décider (ce qui y est lu, ce qui se passe sans elle), en une ou deux phrases ; `details` : le reste,
// replié ; `confirmLabel` : un autre mot que « Créer la table ».
export function tablesAsk(t, { title, tables, note = '', details = '', confirmLabel = '' }) {
  const n = tables.length;
  return { title, message: t('ask.tables.lead', { n }), tables: tableLines(t, tables), note: [note, t('ask.tables.keep')].filter(Boolean).join(' '),
    details: details ? { label: t('ask.details'), text: details } : null,
    confirmLabel: confirmLabel || t(n > 1 ? 'ask.tables.create' : 'table.create'), cancelLabel: t('table.cancel') };
}

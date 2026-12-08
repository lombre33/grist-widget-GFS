// Modifier le texte DÉJÀ écrit d'une page de l'atelier PDF (lot 4d, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu
// déjà présent »). Du code sans écran : la retouche d'une ligne est une entrée de `page.edits` (la même liste que les ajouts du lot 4a,
// js/atelier/atelier-edits.js), de genre « retext » :
//   { k: 'retext', id, key, was, now, align }
// `key` désigne la ligne (sa place dans le PDF, que le moteur donne : atelier/retext-lines.js), `was` son texte d'origine (le moteur refuse la retouche si la
// ligne n'est plus celle-là), `now` le texte tapé, `align` ('left', 'center' ou 'right') ce qui reste en place quand la ligne s'allonge ou se raccourcit
// (centré et à droite : une ligne qui tient dans une seule opération du PDF seulement). Une retouche dont le texte est redevenu celui d'origine disparaît (rien
// n'est écrit pour rien). Les listes ne sont jamais changées sur place : les points de retour du plan les partagent.

import { RETEXT, MAX_EDITS, MAX_TEXT } from './atelier-edits.js';

export const ALIGNS = Object.freeze(['left', 'center', 'right']);

// Pourquoi une ligne ne se réécrit pas (atelier/retext-lines.js) : le texte d'une phrase de la fenêtre pour chacune ; 'empty' n'est pas montrée (une ligne de
// blancs n'est pas du texte).
export const REASONS = Object.freeze(['invisible', 'type3', 'vertical', 'codes', 'overlap', 'angle']);

export const isRetext = edit => Boolean(edit) && edit.k === RETEXT;
export const retextsOf = edits => (edits || []).filter(isRetext);
export const othersOf = edits => (edits || []).filter(edit => !isRetext(edit));
export const entryOf = (edits, key) => retextsOf(edits).find(edit => edit.key === key) || null;

// Les deux moitiés d'une page se recollent : les retouches du texte d'abord (le moteur les fait avant les ajouts), puis les ajouts.
export const joined = (retexts, others) => [...retexts, ...others];

// Le texte tapé tient sur une ligne : un retour à la ligne ou une tabulation devient une espace (comme le moteur, atelier/retext-write.js).
export const oneLine = text => String(text).replace(/[\r\n\t]+/g, ' ').slice(0, MAX_TEXT);

const same = (a, b) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

// La retouche d'une ligne : l'entrée de `page.edits`.
const entryFor = (line, text, align) => ({ k: RETEXT, id: `r:${line.key}`.slice(0, 24), key: line.key, was: line.text, now: text, align });

// La liste `edits` avec la ligne `line` ({ key, text }) réécrite en `now` et alignée en `align` ; rend la nouvelle liste, ou `edits` telle quelle quand rien ne
// change (ou que la page porte déjà trop de modifications).
export function rewritten(edits, line, now, align = null) {
  const before = entryOf(edits, line.key);
  const kept = align || (before ? before.align : 'left');
  const text = oneLine(now);
  if (!ALIGNS.includes(kept)) return edits;
  const others = (edits || []).filter(edit => !(isRetext(edit) && edit.key === line.key));
  if (same(text, line.text) && kept === 'left') return before ? others : edits;
  const entry = entryFor(line, text, kept);
  if (!before) return others.length >= MAX_EDITS ? edits : [...others, entry];
  const unchanged = before.now === entry.now && before.align === entry.align && before.was === entry.was;
  return unchanged ? edits : (edits || []).map(edit => (edit === before ? entry : edit));
}

// La ligne remise comme dans le PDF d'origine.
export const reverted = (edits, key) => (entryOf(edits, key) ? (edits || []).filter(edit => !(isRetext(edit) && edit.key === key)) : edits);

// Le texte à montrer pour une ligne : celui tapé, sinon celui d'origine.
export const shownText = (edits, line) => { const entry = entryOf(edits, line.key); return entry ? entry.now : line.text; };

// Ce que le moteur a dit d'une retouche (le rapport de l'aperçu, atelier/retext-write.js) : { status, reason, warns } ou null quand il n'en a rien dit.
export const reportOf = (report, key) => (report || []).find(item => item.key === key) || null;

// Les lignes qu'on peut montrer : toutes, sauf celles qui ne contiennent que des blancs.
export const listable = lines => (lines || []).filter(line => line.reason !== 'empty');

// Le nombre de lignes réécrites d'une page.
export const changedCount = edits => retextsOf(edits).length;

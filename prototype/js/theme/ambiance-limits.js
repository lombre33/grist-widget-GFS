// Les seuils de contraste des ambiances et ce qui les tient dans les deux modes, communs à js/theme/ambiance.js et à « Comme Grist »
// (js/theme/ambiance-grist.js). Du code sans DOM ni stockage.

import { contrast, hexToOklch, settle } from './oklch.js';

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const WHITE = '#ffffff';
export const BLACK = '#0b0d12';
export const MODES = Object.freeze(['clair', 'sombre']);

const MIN_TEXT = 4.6; // un peu au-dessus de 4,5 : l'arrondi du `#rrggbb` ne doit jamais la faire passer dessous
const MIN_FILL = 4.55; // le texte d'un bouton plein
// Le texte tenu à 7:1 (WCAG 1.4.6, niveau AAA), avec la même marge d'arrondi, quand la personne a allumé l'accessibilité renforcée ; et un trait (champ,
// bouton, séparateur) à 3:1 sur le fond, la carte, le creux et le fond doux (WCAG 1.4.11). Les ambiances d'origine tiennent 4,5:1 pour le texte et ne tiennent
// pas toutes 3:1 pour les traits : le mode renforcé le fait pour qui le choisit.
export const NORMAL = Object.freeze({ text: MIN_TEXT, fill: MIN_FILL });
export const STRICT = Object.freeze({ text: 7.05, fill: 7.05 });
export const MIN_EDGE = 3.05;

// Les traits d'un mode montés à `MIN_EDGE`:1 : la ligne des champs, des boutons et des pastilles (`--border-strong`) et celle des séparateurs (`--border`), sur
// le fond, la carte, le creux et le fond doux.
export function raiseEdges(colors, mode) {
  const backs = [colors['--bg'], colors['--surface'], colors['--surface-sunken'], colors['--accent-soft']];
  const out = { ...colors };
  for (const token of ['--border-strong', '--border']) {
    out[token] = settle(hexToOklch(colors[token]), mode === 'clair' ? -0.004 : 0.004, hex => backs.every(back => contrast(hex, back) >= MIN_EDGE)).hex;
  }
  return out;
}

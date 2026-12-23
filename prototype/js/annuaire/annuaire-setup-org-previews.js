// Les vignettes des cinq styles de l'organigramme (réglage « Style des cartes » ; demande du porteur du 23/12 : qu'on les distingue d'un coup d'œil). Chaque
// vignette est la vraie carte du style (js/annuaire/annuaire-org-card.js), à sa taille, écrite avec des exemples : elle montre ce que l'organigramme dessinera,
// avec les réglages en cours (teinte, coins, relief, cases, champ au choix). Rien n'y est cliquable : la vignette est elle-même un bouton.

import { h } from '../ui/dom.js';
import { structureCard, orgFieldLabel } from './annuaire-org-card.js';
import { ORG_BOXES, canvasClasses, shown } from './annuaire-org-look.js';

// Une personne d'exemple, sans prénom, au nom court : une vignette est étroite, rien n'y doit être coupé.
const NAME = 'C. Roy';
// L'Étiquette tient sur une ligne : trois cartes, puisqu'elle en met plus à l'écran. [clé du nom, nombre de personnes].
const ROWS = Object.freeze({ label: Object.freeze([['title', 12], ['two', 5], ['three', 8]]) });
const ONE = Object.freeze([['title', 12]]);

// La structure d'exemple, telle que js/annuaire/annuaire-items.js l'écrit : son responsable a ses coordonnées et, s'il y en a un, le champ choisi.
function sampleCard(t, field, title, count) {
  const who = { name: NAME, email: t('an.org.sample.email'), phone: t('an.org.sample.phone'), fields: field ? { [field]: [t('an.org.sample.value')] } : {} };
  return { title, sub: t('an.org.sample.sub'), count, share: count / 30, head: NAME, who, initials: 'CR', avatar: 0, logo: 0, lines: [] };
}

// Ce que la vignette du style `style` montre : un petit dessin d'organigramme de la même feuille de style que le vrai (classes de `canvasClasses`, teinte
// unique).
export function stylePreview(style, config, t) {
  const look = { ...config.look.org, style };
  const ctx = { t, look, show: shown(look), selected: '', lineage: null, fieldLabel: orgFieldLabel(config), preview: true };
  const cards = (ROWS[style] || ONE).map(([key, count], at) => {
    const item = { id: `sample${at}`, card: sampleCard(t, ctx.show.field, t(`an.org.sample.${key}`), count) };
    const { body, acts } = structureCard({ item, stack: 0 }, ctx);
    return h('span', { class: 'an-ocw', vars: { '--ow': `${ORG_BOXES[style].w}px` } }, body, acts);
  });
  return h('span', { class: canvasClasses(look), 'data-tint': look.color === 'single' ? look.tint : null }, ...cards);
}

// L'apparence de l'organigramme de l'annuaire (module Annuaire, demande du porteur du 08/12 : « laisser quelques options pour personnaliser l'affichage, choix
// couleur, style… » ; maquette puis exemple de mise en forme du porteur : un organigramme d'université, tout en une teinte, des cartes à bandeau). Du code sans
// effet de bord : ce que la configuration garde (`readOrgLook`, dans `look.org`), la taille des cartes de chaque style (`orgGeometry`), la teinte de chaque
// carte (`tintOf`) et ce qui se grise dans le réglage, avec sa raison (`orgRules`). Le dessin est à js/annuaire/annuaire-org-view.js, le réglage à
// js/annuaire/annuaire-setup-org.js. Sans rien choisir, rien ne change : style « Classique », aucune couleur, traits en équerre. Les teintes sont celles de
// l'apparence des cartes (js/annuaire/annuaire-look.js, `TINTS`), donc celles de la charte : aucune couleur neuve.

import { TINTS, readLook } from './annuaire-look.js';
import { CREW } from './annuaire-org.js';

export const ORG_STYLES = Object.freeze(['classic', 'vitrine', 'compact', 'band']);
// Aucune couleur ; une seule teinte pour tout ; une teinte par étage ; une teinte par branche (chaque pôle a la sienne, ses descendants la gardent).
export const ORG_COLORS = Object.freeze(['none', 'single', 'level', 'branch']);
export const ORG_LINES = Object.freeze(['elbow', 'curve', 'straight']);
// Le sens de lecture (décidé le 09/12) : de haut en bas comme aujourd'hui, ou de gauche à droite (js/annuaire/annuaire-org-flow.js).
export const ORG_FLOWS = Object.freeze(['down', 'right']);
export const ORG_WEIGHTS = Object.freeze(['thin', 'mid', 'thick']);
// Les cases, dans l'ordre du réglage.
export const ORG_FLAGS = Object.freeze(['lineColor', 'nameInk', 'center', 'count', 'avatar', 'sub', 'names', 'dots']);
// « center » est allumée au départ parce qu'elle ne sert qu'au style Bandeau (grisée avec les autres) : choisi, le Bandeau est centré comme sa maquette.
export const ORG_DEFAULT = Object.freeze({ style: ORG_STYLES[0], color: ORG_COLORS[0], tint: TINTS[0], lines: ORG_LINES[0], flow: ORG_FLOWS[0],
  weight: ORG_WEIGHTS[1],
  lineColor: false, nameInk: false, center: true, count: true, avatar: true, sub: true, names: false, dots: false });

// L'apparence lue de la configuration : toujours complète, jamais d'exception ; une valeur inconnue (une version plus récente) reprend le défaut.
export function readOrgLook(input) {
  const object = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const pick = (key, list) => (list.includes(object[key]) ? object[key] : ORG_DEFAULT[key]);
  const flags = Object.fromEntries(ORG_FLAGS.map(key => [key, typeof object[key] === 'boolean' ? object[key] : ORG_DEFAULT[key]]));
  return { style: pick('style', ORG_STYLES), color: pick('color', ORG_COLORS), tint: pick('tint', TINTS), lines: pick('lines', ORG_LINES),
    flow: pick('flow', ORG_FLOWS),
    weight: pick('weight', ORG_WEIGHTS), ...flags };
}

// L'apparence des cartes de la vue « Cartes » (`readLook`) avec, en plus, celle de l'organigramme (`org`) : ce que `config.look` garde.
export const readLookWithOrg = input => ({ ...readLook(input), org: readOrgLook(input && input.org) });

// La carte (largeur, hauteur) et l'espace entre deux cartes d'un étage (gx) et entre deux étages (gy), par style. « Compacte » : le nom et le nombre, plus
// de cartes à l'écran.
export const ORG_BOXES = Object.freeze({ classic: { w: 196, h: 66, gx: 12, gy: 34 }, vitrine: { w: 196, h: 72, gx: 12, gy: 34 },
  compact: { w: 176, h: 46, gx: 10, gy: 26 }, band: { w: 196, h: 66, gx: 12, gy: 34 } });
// Le style « Bandeau » : la carte d'une structure qui montre ses personnes n'est plus que son bandeau (BAND_HEAD) ; ses personnes sont rangées dans le même
// cadre, une pile qui commence juste dessous et finit à 6 px du bas (le repli déborde sous le cadre).
export const BAND_HEAD = 34;
export const BAND_CREW = Object.freeze({ h: 36, gap: 4, top: 6, end: 2 });
// De gauche à droite, l'espace entre deux étages est horizontal : il garde la place du bouton de repli, qui sort à droite de la carte ; les personnes d'une
// structure commencent plus près d'elle (le repli n'est plus dessous).
export const FLOW_GAP = 14;
export const FLOW_CREW_TOP = 6;

// Ce que la mise en page prend du style : { box, crew, head }. `lines` : combien de petites lignes de relation les cartes portent (chacune ajoute `lineHeight`
// à la hauteur) ; `grow` : { title, crew }, les lignes de plus qu'il faut au nom d'une structure et à celui d'une personne pour s'écrire en entier (« Noms
// entiers », mesurées dans le dessin par js/annuaire/annuaire-org-view.js) ; `head(hasCrew, item)` : la hauteur de la carte d'un élément (au style Bandeau, le
// bandeau seul quand l'élément montre ses personnes ou n'a rien à écrire sous son nom).
export function orgGeometry(look, lines = 0, lineHeight = 15, grow = { title: 0, crew: 0 }) {
  const base = ORG_BOXES[look.style] || ORG_BOXES.classic;
  const right = look.flow === 'right';
  const box = { ...base, h: base.h + (lines + grow.title) * lineHeight, gy: base.gy + (right ? FLOW_GAP : 0) };
  const band = look.style === 'band';
  const pile = band ? BAND_CREW : (grow.crew ? { ...CREW, h: CREW.h + grow.crew * lineHeight } : CREW);
  const bare = item => {
    const card = (item && item.card) || {};
    return !look.sub || (!card.head && !card.sub && !(card.lines || []).length);
  };
  return { box, crew: right ? { ...pile, top: Math.min(pile.top, FLOW_CREW_TOP) } : pile,
    head: (hasCrew, item) => (band && (hasCrew || bare(item)) ? BAND_HEAD : box.h) };
}

// La teinte d'une carte (un élément de `TINTS`, ou rien : la couleur d'accent). `entry` : { depth, branch, person } de la mise en page ; une personne prend la
// teinte de sa structure (celle de l'étage au-dessus d'elle). La racine n'a pas de teinte sauf quand tout est d'une seule teinte.
export function tintOf(look, entry) {
  if (look.color === 'single') return look.tint;
  if (look.color === 'level') {
    const depth = entry.person ? entry.depth - 1 : entry.depth;
    return depth >= 1 ? TINTS[(depth - 1) % TINTS.length] : '';
  }
  if (look.color === 'branch') return entry.branch >= 0 ? TINTS[entry.branch % TINTS.length] : '';
  return '';
}

// Ce qui est grisé, jamais masqué, et pourquoi : la clé du texte de la raison, ou rien quand la case est libre.
export function orgRules(look) {
  const noColor = look.color === 'none';
  return {
    tint: look.color === 'single' ? '' : 'an.org.set.needSingle',
    lineColor: noColor ? 'an.org.set.needColor' : '',
    nameInk: noColor ? 'an.org.set.needColor' : '',
    center: look.style === 'band' ? '' : 'an.org.set.needBand',
    avatar: look.style === 'compact' || look.style === 'band' ? 'an.org.set.noAvatar' : '',
    sub: look.style === 'compact' ? 'an.org.set.noSub' : '',
    names: look.style === 'band' ? 'an.org.set.needWrap' : '',
  };
}

// L'apparence de l'organigramme de l'annuaire (module Annuaire, demandes du porteur du 08/12 et du 22/12 : cinq cartes harmonisées). Du code sans effet de
// bord : ce que la configuration garde (`readOrgLook`, dans `look.org`), ce que les cartes montrent vraiment (`shown`, les valeurs de départ de chaque style),
// leur taille dans la mise en page (`orgGeometry`), la teinte de chaque carte (`tintOf`) et ce qui se grise dans le réglage, avec sa raison (`orgRules`). Le
// dessin des cartes est à js/annuaire/annuaire-org-card.js, celui de l'organigramme à js/annuaire/annuaire-org-view.js, le réglage à
// js/annuaire/annuaire-setup-org.js. Les teintes sont celles de l'apparence des cartes (js/annuaire/annuaire-look.js, `TINTS`), donc celles de la charte :
// aucune couleur neuve.

import { TINTS, readLook } from './annuaire-look.js';
import { CREW } from './annuaire-org.js';

// Les cinq cartes : Classique, Vitrine, Détaillée (`detail`), Profil (`profile`) et Étiquette (`label`).
export const ORG_STYLES = Object.freeze(['classic', 'vitrine', 'detail', 'profile', 'label']);
// Aucune couleur ; une seule teinte pour tout ; une teinte par étage ; une teinte par branche (chaque pôle a la sienne, ses descendants la gardent).
export const ORG_COLORS = Object.freeze(['none', 'single', 'level', 'branch']);
export const ORG_LINES = Object.freeze(['elbow', 'curve', 'straight']);
// Le sens de lecture (décidé le 09/12) : de haut en bas comme aujourd'hui, ou de gauche à droite (js/annuaire/annuaire-org-flow.js).
export const ORG_FLOWS = Object.freeze(['down', 'right']);
export const ORG_WEIGHTS = Object.freeze(['thin', 'mid', 'thick']);
export const ORG_SIZES = Object.freeze(['s', 'm', 'l']);
export const ORG_CORNERS = Object.freeze(['sharp', 'round', 'soft']);
export const ORG_RELIEFS = Object.freeze(['line', 'flat', 'shadow']);
// Le visuel d'une carte : les initiales ou le logo de la structure (en carré ou en rond), le visage du responsable, rien. Le réglage gardé vide (`''`) suit le
// style.
export const ORG_VISUALS = Object.freeze(['square', 'round', 'face', 'none']);
export const ORG_NUMBERS = Object.freeze(['pill', 'text', 'gauge', 'none']);
// Les cases oui/non, dans l'ordre du réglage. `resp` et `contact` ont en plus l'état « comme le style » (null, voir `ORG_AUTO`).
export const ORG_FLAGS = Object.freeze(['lineColor', 'nameInk', 'banner', 'inside', 'center', 'type', 'names', 'dots']);
export const ORG_AUTO = Object.freeze(['resp', 'contact']);

export const ORG_DEFAULT = Object.freeze({ style: ORG_STYLES[0], color: ORG_COLORS[0], tint: TINTS[0], lines: ORG_LINES[0], flow: ORG_FLOWS[0],
  weight: ORG_WEIGHTS[1], size: ORG_SIZES[1], corners: ORG_CORNERS[1], relief: ORG_RELIEFS[2], visual: '', number: ORG_NUMBERS[0], resp: null, contact: null,
  field: '', lineColor: false, nameInk: false, banner: false, inside: false, center: true, type: true, names: false, dots: false });

// Ce que chaque style montre quand la personne n'a rien choisi (maquette validée le 22/12).
export const STYLE_SHOW = Object.freeze({
  classic: Object.freeze({ visual: 'none', resp: false, contact: false }),
  vitrine: Object.freeze({ visual: 'round', resp: false, contact: true }),
  detail: Object.freeze({ visual: 'square', resp: true, contact: true }),
  profile: Object.freeze({ visual: 'round', resp: true, contact: false }),
  label: Object.freeze({ visual: 'square', resp: false, contact: false }),
});

// Les réglages d'avant le 22/12 : « Compacte » est devenue l'Étiquette, « Bandeau » la Vitrine à bandeau plein, personnes dans la carte ; les cases « Photo »,
// « Nombre » et « Ligne sous le nom » sont devenues le visuel, le nombre, le type et le responsable.
function migrate(object) {
  const out = { ...object };
  if (out.style === 'compact') out.style = 'label';
  if (out.style === 'band') { out.style = 'vitrine'; out.banner ??= true; out.inside ??= true; }
  if (out.count === false) out.number ??= 'none';
  if (out.avatar === false) out.visual ??= 'none';
  if (out.sub === false) { out.type ??= false; out.resp ??= false; }
  return out;
}

const FIELD_MAX = 100;

// L'apparence lue de la configuration : toujours complète, jamais d'exception ; une valeur inconnue (une version plus récente) reprend le défaut.
export function readOrgLook(input) {
  const object = migrate(input && typeof input === 'object' && !Array.isArray(input) ? input : {});
  const pick = (key, list) => (list.includes(object[key]) ? object[key] : ORG_DEFAULT[key]);
  const flags = Object.fromEntries(ORG_FLAGS.map(key => [key, typeof object[key] === 'boolean' ? object[key] : ORG_DEFAULT[key]]));
  const autos = Object.fromEntries(ORG_AUTO.map(key => [key, typeof object[key] === 'boolean' ? object[key] : null]));
  return { style: pick('style', ORG_STYLES), color: pick('color', ORG_COLORS), tint: pick('tint', TINTS), lines: pick('lines', ORG_LINES),
    flow: pick('flow', ORG_FLOWS), weight: pick('weight', ORG_WEIGHTS), size: pick('size', ORG_SIZES), corners: pick('corners', ORG_CORNERS),
    relief: pick('relief', ORG_RELIEFS), visual: ORG_VISUALS.includes(object.visual) ? object.visual : '', number: pick('number', ORG_NUMBERS),
    field: typeof object.field === 'string' ? object.field.slice(0, FIELD_MAX) : '', ...autos, ...flags };
}

// L'apparence des cartes de la vue « Cartes » (`readLook`) avec, en plus, celle de l'organigramme (`org`) : ce que `config.look` garde.
export const readLookWithOrg = input => ({ ...readLook(input), org: readOrgLook(input && input.org) });

// Le visuel et le nombre montrés : le choix (le visuel vide suit le style), borné par ce que le style peut porter (le Profil n'a que des ronds et pas de jauge,
// l'Étiquette que la pastille ou rien).
function visualOf(look, base) {
  const wanted = look.visual || base.visual;
  return look.style === 'profile' && (wanted === 'square' || wanted === 'none') ? 'round' : wanted;
}

function numberOf({ style, number }) {
  if (style === 'profile' && number === 'gauge') return 'pill';
  return style === 'label' && (number === 'text' || number === 'gauge') ? 'pill' : number;
}

// Ce que les cartes montrent vraiment : le réglage, complété par le style, borné par ce que le style peut porter (l'Étiquette tient sur une ligne ; le Profil
// n'a pas la place des contacts ; le bandeau et les personnes dans la carte sont à la Vitrine).
export function shown(look) {
  const base = STYLE_SHOW[look.style] || STYLE_SHOW.classic;
  const profile = look.style === 'profile';
  const lines = look.style === 'label' ? { type: false, resp: false, contact: false, field: '' } : { type: look.type, resp: look.resp ?? base.resp,
    contact: !profile && (look.contact ?? base.contact), field: profile ? '' : look.field };
  const vitrine = look.style === 'vitrine';
  return { visual: visualOf(look, base), number: numberOf(look), ...lines, banner: vitrine && look.banner, inside: vitrine && look.inside };
}

// Les classes du dessin : le style, les coins, le relief, les cases et l'épaisseur du trait.
export function canvasClasses(look) {
  const colored = look.color !== 'none';
  const vitrine = look.style === 'vitrine';
  const banner = vitrine && look.banner;
  return ['an-org-canvas', `is-${look.style}`, `w-${look.weight}`, `c-${look.corners}`, `r-${look.relief}`, colored && 'is-tinted',
    colored && look.lineColor && 'has-lc', colored && look.nameInk && 'has-ink', look.flow === 'right' && 'flow-right', banner && 'has-banner',
    vitrine && look.inside && 'has-inside', banner && look.center && 'is-ctr', look.names && 'is-names'].filter(Boolean).join(' ');
}

// La carte de chaque style (largeur, hauteur estimée), l'espace entre deux cartes d'un étage (gx) et entre deux étages (gy), la carte d'une personne sous sa
// structure (`person` ; `pw` : sa largeur quand elle est plus étroite). Les hauteurs ne servent qu'à défaut de mesure (le dessin mesure les siennes).
export const ORG_BOXES = Object.freeze({
  classic: Object.freeze({ w: 200, h: 82, gx: 12, gy: 34, person: 58 }),
  vitrine: Object.freeze({ w: 236, h: 104, gx: 14, gy: 34, person: 58 }),
  detail: Object.freeze({ w: 240, h: 116, gx: 14, gy: 34, person: 58 }),
  profile: Object.freeze({ w: 176, h: 150, gx: 14, gy: 34, person: 112, pw: 160 }),
  label: Object.freeze({ w: 228, h: 40, gx: 12, gy: 30, person: 34 }),
});
export const ORG_SCALE = Object.freeze({ s: 0.86, m: 1, l: 1.16 });
// La Vitrine avec les personnes dans la carte : la carte d'une structure qui les montre n'est plus que son entête (`head`) ; ses personnes sont rangées dans le
// même cadre, une pile qui commence juste dessous et finit à 2 px du bas (le repli déborde sous le cadre).
export const BAND_HEAD = 46;
export const BAND_CREW = Object.freeze({ h: 36, gap: 4, top: 6, end: 2 });
// De gauche à droite, l'espace entre deux étages est horizontal : il garde la place du bouton de repli, qui sort à droite de la carte ; les personnes d'une
// structure commencent plus près d'elle (le repli n'est plus dessous).
export const FLOW_GAP = 14;
export const FLOW_CREW_TOP = 6;

// Ce que la mise en page prend du style : { box, crew, head }. `measured` : { card, head, person }, les hauteurs que le dessin a mesurées (la plus haute carte
// de structure, la plus haute carte qui montre ses personnes dans son cadre, la plus haute carte de personne) ; sans mesure, celles du style.
// `head(hasCrew)` : la hauteur de la carte d'un élément.
export function orgGeometry(look, measured = {}) {
  const base = ORG_BOXES[look.style] || ORG_BOXES.classic;
  const scale = ORG_SCALE[look.size] || 1;
  const right = look.flow === 'right';
  const size = value => Math.round(value * scale);
  const box = { w: size(base.w), h: measured.card || size(base.h), gx: base.gx, gy: base.gy + (right ? FLOW_GAP : 0) };
  const inside = look.style === 'vitrine' && look.inside;
  const pile = inside ? { ...BAND_CREW, h: measured.person || BAND_CREW.h } : { ...CREW, h: measured.person || size(base.person) };
  return { box, crew: right ? { ...pile, top: Math.min(pile.top, FLOW_CREW_TOP) } : pile,
    head: hasCrew => (inside && hasCrew ? measured.head || size(BAND_HEAD) : box.h), personWidth: base.pw ? size(base.pw) : 0 };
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

const only = (when, key) => (when ? key : '');

// Ce qui est grisé, jamais masqué, et pourquoi : la clé du texte de la raison, ou rien quand le réglage est libre. `visual` et `number` disent la raison de
// chacun de leurs choix.
export function orgRules(look) {
  const noColor = look.color === 'none';
  const vitrine = look.style === 'vitrine';
  const profile = look.style === 'profile';
  const label = look.style === 'label';
  const oneLine = only(label, 'an.org.set.oneLine');
  const contact = only(profile, 'an.org.set.noRoom') || oneLine;
  return {
    tint: only(look.color !== 'single', 'an.org.set.needSingle'),
    lineColor: only(noColor, 'an.org.set.needColor'),
    nameInk: only(noColor, 'an.org.set.needColor'),
    banner: only(!vitrine, 'an.org.set.vitrineOnly'),
    inside: only(!vitrine, 'an.org.set.vitrineOnly'),
    center: only(!(vitrine && look.banner), 'an.org.set.needBanner'),
    type: oneLine,
    resp: oneLine,
    contact,
    field: contact,
    names: '',
    dots: '',
    visual: Object.fromEntries(ORG_VISUALS.map(value => [value, only(profile && (value === 'square' || value === 'none'), 'an.org.set.roundOnly')])),
    number: Object.fromEntries(ORG_NUMBERS.map(value => [value, only(profile && value === 'gauge', 'an.org.set.noGauge') ||
      only(label && (value === 'text' || value === 'gauge'), 'an.org.set.oneLinePill')])),
  };
}

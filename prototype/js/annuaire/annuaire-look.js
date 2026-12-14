// L'apparence des cartes d'un annuaire (module Annuaire, demande du porteur du 04/12 : « que l'annuaire ressemble à celui du PUI, sur la forme, avec des choix
// comme Grist-BI » ; maquette validée par le porteur le 04/12, lot 1). Un annuaire a un style de carte (« Classique » : celle d'aujourd'hui, « Vitrine » :
// liseré, avatar plein, un champ par section) et quelques cases ; un champ a, en plus, « Carte » (il s'écrit sur la carte Vitrine) et une teinte. Ce module ne
// dessine rien et ne parle ni à Grist ni à la page : il dit ce que la configuration contient (`readLook`) et quelle teinte prend chaque champ (`fieldTints`).
// Sans rien choisi, rien ne change : le style est « Classique ». Les teintes sont celles de l'apparence des dossiers (js/files/folder-looks.js, `COLORS`), donc
// celles de la charte : aucune couleur neuve.

export const LOOK_STYLES = Object.freeze(['classic', 'vitrine']);
// Les sept teintes, dans l'ordre où « Auto » les donne (bleu, violet, orange : les trois premiers champs d'une carte).
export const TINTS = Object.freeze(['blue', 'purple', 'orange', 'green', 'teal', 'red', 'gray']);
// Le jeton de couleur de chaque teinte (css/gfs.css : `--t-<jeton>`, `--t-<jeton>-ink` pour le texte et le fond d'une pastille) ; le gris est le texte discret.
export const TINT_TOKEN = Object.freeze({ blue: 't-doc', purple: 't-email', orange: 't-slides', green: 't-grid', teal: 't-annuaire', red: 't-pdf',
  gray: 'text-muted' });
// La disposition : « side » (hiérarchie à gauche, liste ou cartes, fiche à droite : aujourd'hui) ou « wide » (« Cartes larges » : la liste ou les cartes
// prennent toute la largeur, sans hiérarchie à gauche ; la fiche s'ouvre dans le volet de droite, à côté des cartes). Elle est indépendante du style : une
// Vitrine avec fiche et un Classique en cartes larges sont deux combinaisons permises.
export const LAYOUTS = Object.freeze(['side', 'wide']);
// Les cases : « colors » (une couleur par champ) éteinte, « ribbon » (le liseré de la carte) et « pills » (une pastille filtre d'un clic) allumées ; l'en-tête
// de la Vitrine : trois textes libres (titre, sous-titre, slogan, vides), « count » (le nombre de personnes en pastille, éteinte) et « logos » (le bandeau des
// logos des structures en bas de la liste, éteint) ; « aside » : la clé du champ (`config.fields`) dont la valeur s'écrit à côté de l'adresse sur la carte
// Vitrine (« ligne libre » : un bureau, un site ; vide : aucune) ; « toggle » : dans la barre des filtres, un filtre à deux valeurs devient un interrupteur à
// deux segments (éteint). Avec « une couleur par champ », chaque filtre d'un champ de la carte porte un point de sa teinte (`barLook`). « logoSize » : la
// taille des logos de la Vitrine (carte et bandeau), « s » petite (celle d'avant), « m » moyenne, « l » grande ; « cols » : au plus ce nombre de cartes par
// ligne (0 : autant que la place en donne), pour des cartes plus larges.
export const LOGO_SIZES = Object.freeze(['s', 'm', 'l']);
export const COLS_CHOICES = Object.freeze([0, 1, 2, 3, 4]);
export const LOOK_DEFAULT = Object.freeze({ style: LOOK_STYLES[0], layout: LAYOUTS[0], colors: false, ribbon: true, pills: true, title: '', subtitle: '',
  slogan: '', count: false, logos: false, aside: '', toggle: false, logoSize: LOGO_SIZES[0], cols: COLS_CHOICES[0] });
// Les textes libres : leur longueur au plus (le réglage les borne de même).
export const HEAD_MAX = Object.freeze({ title: 80, subtitle: 160, slogan: 160, aside: 240 });

// L'apparence lue de la configuration : toujours complète, jamais d'exception ; une valeur inconnue (une version plus récente) reprend le défaut.
export function readLook(input) {
  const object = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const flag = key => (typeof object[key] === 'boolean' ? object[key] : LOOK_DEFAULT[key]);
  const text = key => (typeof object[key] === 'string' ? object[key].trim().slice(0, HEAD_MAX[key]) : '');
  return { style: LOOK_STYLES.includes(object.style) ? object.style : LOOK_DEFAULT.style,
    layout: LAYOUTS.includes(object.layout) ? object.layout : LOOK_DEFAULT.layout,
    colors: flag('colors'), ribbon: flag('ribbon'), pills: flag('pills'), title: text('title'), subtitle: text('subtitle'), slogan: text('slogan'),
      count: flag('count'), logos: flag('logos'), aside: text('aside'), toggle: flag('toggle'),
    logoSize: LOGO_SIZES.includes(object.logoSize) ? object.logoSize : LOOK_DEFAULT.logoSize,
    cols: COLS_CHOICES.includes(object.cols) ? object.cols : LOOK_DEFAULT.cols };
}

export const isVitrine = config => Boolean(config && config.look && config.look.style === 'vitrine');
export const isWide = config => Boolean(config && config.look && config.look.layout === 'wide');

// Ce que la barre des filtres reprend de l'apparence : `toggle` (les filtres à deux valeurs en interrupteur) et `tints` (colonne du filtre → teinte du point),
// seulement en style Vitrine ; la teinte ne se voit qu'avec « une couleur par champ ».
export function barLook(config) {
  if (!isVitrine(config)) return { toggle: false, tints: new Map() };
  return { toggle: config.look.toggle, tints: config.look.colors ? fieldTints(config.fields) : new Map() };
}

// La teinte de chaque champ « Carte » (clé du champ → teinte) : celle que la personne a choisie, sinon la suivante que les autres champs n'ont pas prise ; une
// fois les sept prises, « Auto » reprend au début.
export function fieldTints(fields) {
  const cards = (fields || []).filter(field => field.card);
  const free = TINTS.filter(tint => !cards.some(field => field.tint === tint));
  let next = 0;
  return new Map(cards.map(field => {
    if (field.tint) return [field.col, field.tint];
    const pool = free.length ? free : TINTS;
    next += 1;
    return [field.col, pool[(next - 1) % pool.length]];
  }));
}

// Le liseré d'une carte quand « une couleur par champ » est allumée : la teinte de chaque champ de la carte, de gauche à droite (une seule : unie) ; rien quand
// aucun champ n'a de teinte (le liseré prend alors la couleur d'accent).
export function ribbonOf(tints) {
  const colors = [...new Set(tints.values())].map(tint => `var(--${TINT_TOKEN[tint]})`);
  if (!colors.length) return '';
  return colors.length === 1 ? colors[0] : `linear-gradient(90deg, ${colors.join(', ')})`;
}

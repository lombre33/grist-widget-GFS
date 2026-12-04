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
// Les cases : « colors » (une couleur par champ) éteinte, « ribbon » (le liseré de la carte) et « pills » (une pastille filtre d'un clic) allumées.
export const LOOK_DEFAULT = Object.freeze({ style: LOOK_STYLES[0], colors: false, ribbon: true, pills: true });

// L'apparence lue de la configuration : toujours complète, jamais d'exception ; une valeur inconnue (une version plus récente) reprend le défaut.
export function readLook(input) {
  const object = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const flag = key => (typeof object[key] === 'boolean' ? object[key] : LOOK_DEFAULT[key]);
  return { style: LOOK_STYLES.includes(object.style) ? object.style : LOOK_DEFAULT.style, colors: flag('colors'), ribbon: flag('ribbon'),
    pills: flag('pills') };
}

export const isVitrine = config => Boolean(config && config.look && config.look.style === 'vitrine');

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

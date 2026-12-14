// Le choix de thème de GFS (décision du porteur, 03/11) : une ambiance (Grist Factory d'origine, Pop, Papier, Brut, Comme Grist) et, au choix, la couleur de la
// personne, qui remplace celle de l'ambiance (sauf pour « Comme Grist », qui garde celles de l'instance) ; puis, à part (décision du 04/11), l'accessibilité
// renforcée, qui se pose sur l'ambiance et la couleur choisies. Un seul choix pour GFS et pour toutes ses apps. Depuis le 14/12 il n'est plus retenu sur le
// navigateur : le choix de la personne est rangé dans le document, et l'ambiance et la couleur qu'elle n'a pas choisies sont celles que l'administrateur a
//   posées pour le document (js/theme/theme-layers.js : le choix personnel d'abord, puis le thème du document, puis l'aspect d'origine) ; sans droit d'écrire,
//   le choix vaut pour la page, et GFS le dit. Le clair et le sombre restent ceux de Grist. Les apps le reçoivent par le contexte et par l'événement `ambiance`
//   (contrats 5.2, point
// 10) : la même règle pour toutes.

import { StoredChoice } from '../shell/stored-choice.js';
import { AMBIANCES, DEFAULT_AMBIANCE, GRIST, ORIGIN, RENFORCEE, ambiancePalette } from './ambiance.js';
import { gristKey } from './ambiance-grist.js';
import { isHex, parseHex } from './oklch.js';
import { NO_COLOR } from './theme-layers.js';

// L'accessibilité renforcée est allumée (la clé vaut `renforcee`) ou éteinte (la clé est absente).
const STANDARD = 'standard';
const ACCESS_CHOICES = Object.freeze([STANDARD, RENFORCEE]);

// Ce que les apps reçoivent (contrats 5.2, point 10) : l'ambiance (`id`), la couleur libre (`couleur`, ou null), les dix-neuf jetons de couleur de chaque mode
// et les jetons de forme ; `null` quand rien n'est choisi : l'app garde alors ses propres couleurs, celles de la charte. `ajustee` dit qu'une couleur a dû être
// éclaircie ou assombrie pour que le texte reste lisible. Avec l'accessibilité renforcée (`strict`), l'`id` est `renforcee` et non celui de l'ambiance : ni GFS
// ni une app n'accroche alors le décor d'une ambiance (lueurs, capitales) à une page qui n'en veut plus ; les jetons, eux, gardent la couleur de l'ambiance.
// `grist` : ce que Grist dit de son thème (js/theme/grist-sheet.js), que « Comme Grist » reprend ; cette ambiance n'a pas de couleur libre (`couleur` est
//   null).
export function ambianceMessage(id, color, strict = false, grist = null) {
  const palette = ambiancePalette(id, color, { renforcee: strict, grist });
  if (!palette) return null;
  return { id: strict ? RENFORCEE : id, couleur: color && id !== GRIST ? parseHex(color) : null, ajustee: palette.ajustee, clair: palette.clair,
    sombre: palette.sombre, forme: palette.forme };
}

// Ce que la vignette d'une ambiance montre (fenêtre « Thème ») : le message de cette ambiance pour la couleur choisie, et pour l'accessibilité renforcée si
// elle est allumée (la vignette montre ce que le choix donnerait). L'ambiance d'origine, sans couleur ni accessibilité renforcée, n'écrit rien sur la page ; sa
// vignette pose pourtant les couleurs d'origine, pour les montrer même quand la page porte une autre ambiance.
export function previewMessage(id, color, strict = false, grist = null) {
  return ambianceMessage(id, color, strict, grist) || { id: DEFAULT_AMBIANCE, couleur: null, ajustee: false, clair: ORIGIN.clair, sombre: ORIGIN.sombre,
    forme: {} };
}

export class ThemeSetting {
  #ambiance;
  #color;
  #access;
  #listeners = [];
  #held = false; // un geste change les deux choix (« Revenir à l'origine ») : on ne le dit qu'une fois
  #told;
  #grist = null; // ce que Grist dit de son thème (js/theme/grist-sheet.js), pour « Comme Grist »
  #layers; // les couches du thème (js/theme/theme-layers.js) : le thème du document, le choix de la personne

  // ambianceStore, colorStore, accessStore : { read(), write(valeur | null) → retenu ? } (`ThemeLayers.stores()`) ; `layers` : les couches qui les servent
  // (le thème du document, et le choix personnel qui prime). L'ambiance et la couleur choisies s'écrivent toujours en toutes lettres (celle d'origine aussi, la
  // couleur « de l'ambiance » aussi : `NO_COLOR`) : une clé absente veut dire « comme le document ». L'accessibilité éteinte est la clé absente.
  constructor({ ambianceStore, colorStore, accessStore, layers = null }) {
    this.#layers = layers;
    // Enseigne (retirée le 01/12 au profit de « Comme Grist ») et Néon (retiré le 04/11) ont pu être choisies : leur clé n'est plus dans la liste, la lecture
    // retombe sur Grist Factory, et la clé n'est réécrite qu'au prochain choix de la personne.
    this.#ambiance = new StoredChoice({ choices: AMBIANCES, fallback: DEFAULT_AMBIANCE, store: ambianceStore });
    this.#color = new StoredChoice({ choices: value => value === null || isHex(value), fallback: null, store: colorStore,
      keep: value => (value === null ? NO_COLOR : value) });
    this.#access = new StoredChoice({ choices: ACCESS_CHOICES, fallback: STANDARD, store: accessStore, keep: value => (value === RENFORCEE ? value : null) });
    this.#told = this.#key();
    for (const choice of [this.#ambiance, this.#color, this.#access]) choice.onChange(() => this.#tell());
    if (layers) layers.onChange(() => this.reload());
  }

  // Le thème que l'administrateur a posé pour le document : { ambiance, color }, ou null.
  get documentTheme() { return this.#layers ? this.#layers.document : null; }
  // La personne suit le thème du document : elle n'a choisi ni ambiance ni couleur.
  get followsDocument() { return Boolean(this.documentTheme) && !this.#layers.hasOwnLook; }
  // Ce que la page montre (ambiance et couleur) est le thème du document.
  get matchesDocument() { return Boolean(this.#layers) && this.#layers.matchesDocument(this.ambiance, this.color); }
  // La personne reprend le thème du document : son ambiance et sa couleur s'effacent. Rend `true` si le document a retenu le retrait.
  useDocument() {
    if (!this.#layers) return true;
    this.#held = true;
    const kept = this.#layers.forgetLook();
    this.#held = false;
    this.reload();
    return kept;
  }
  // listener() : le thème du document a changé (la fenêtre se redessine même quand ce que la page montre ne change pas).
  onLayers(listener) { return this.#layers ? this.#layers.onChange(listener) : () => {}; }
  // listener() : un choix que la page croyait retenu ne l'a pas été.
  onUnsaved(listener) { return this.#layers ? this.#layers.onUnsaved(listener) : () => {}; }

  get ambiance() { return this.#ambiance.value; }
  // La couleur libre (`#rrggbb`), ou null : celle de l'ambiance.
  get color() { return this.#color.value; }
  // L'accessibilité renforcée est allumée : le texte à 7:1, chaque trait à 3:1, des cadres épais, sans décor, sur l'ambiance et la couleur choisies.
  get access() { return this.#access.value === RENFORCEE; }
  // La personne a choisi une ambiance ou une couleur : ce que « Revenir à Grist Factory » défait.
  get hasOwnLook() { return this.ambiance !== DEFAULT_AMBIANCE || this.color !== null; }
  // Rien n'est choisi : GFS et ses apps ont l'aspect d'origine (le message est `null`).
  get isOrigin() { return !this.hasOwnLook && !this.access; }
  // Les jetons calculés pour ce choix, ou null quand rien ne s'écrit.
  get palette() { return ambiancePalette(this.ambiance, this.color, { renforcee: this.access, grist: this.#grist }); }
  message() { return ambianceMessage(this.ambiance, this.color, this.access, this.#grist); }
  // Ce que Grist dit de son thème en ce moment (ou null : la page n'est pas dans Grist), pour les vignettes et pour « Comme Grist ».
  get grist() { return this.#grist; }
  // La page a lu le thème de Grist (js/theme/theme-apply.js) : GFS le garde, et le dit (page, apps) quand « Comme Grist » est l'ambiance choisie et que ce que
  // Grist dit a changé ; pour toute autre ambiance, rien ne change.
  useGrist(source) {
    if (JSON.stringify(source) === JSON.stringify(this.#grist)) return;
    this.#grist = source;
    this.#tell();
  }

  // Le choix de la personne. Rend `true` si le document le retient (ou le croit : `onUnsaved` dit le refus) ; sinon il vaut jusqu'au rechargement de la page.
  // Une valeur hors liste est ignorée.
  choose(id) { return this.#ambiance.choose(id); }
  // `null` : la couleur de l'ambiance. Un texte qui n'est pas une couleur est ignoré.
  chooseColor(text) {
    const hex = text === null ? null : parseHex(text);
    return text !== null && !hex ? true : this.#color.choose(hex);
  }
  // Allumer (`true`) ou éteindre l'accessibilité renforcée. Rend `true` si le navigateur l'a retenue.
  chooseAccess(on) { return this.#access.choose(on ? RENFORCEE : STANDARD); }
  // Revenir à l'aspect d'origine : l'ambiance Grist Factory, sans couleur choisie. L'accessibilité renforcée n'est pas touchée : c'est un besoin et non un
  // goût, qu'un retour à l'origine du décor ne doit pas retirer à qui en a besoin ; elle s'éteint par son interrupteur.
  reset() {
    this.#held = true;
    const kept = [this.#ambiance.choose(DEFAULT_AMBIANCE), this.#color.choose(null)].every(Boolean);
    this.#held = false;
    this.#tell();
    return kept;
  }

  // Une couche a changé (le thème du document a été lu, le choix de la personne est arrivé du document) : on relit les trois.
  reload() {
    this.#held = true;
    this.#ambiance.reload();
    this.#color.reload();
    this.#access.reload();
    this.#held = false;
    this.#tell();
  }

  // listener({ ambiance, color, access }) : appelé quand le choix change vraiment (une fois par geste).
  onChange(listener) {
    this.#listeners.push(listener);
    return () => { this.#listeners = this.#listeners.filter(item => item !== listener); };
  }

  #key() { return `${this.ambiance}|${this.color}|${this.access}${this.ambiance === GRIST ? `|${gristKey(this.#grist)}` : ''}`; }

  #tell() {
    if (this.#held) return;
    const key = this.#key();
    if (key === this.#told) return;
    this.#told = key;
    for (const listener of [...this.#listeners]) listener({ ambiance: this.ambiance, color: this.color, access: this.access });
  }
}

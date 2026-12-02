// « Comme Grist » (décision du porteur, 01/12, à la place d'Enseigne) : une ambiance qui se fond dans l'instance de Grist qui héberge GFS, en reprenant les
// variables natives de Grist (`--grist-theme-*`) : ses couleurs, la police de son interface, l'arrondi de ses boutons et l'ombre de ses menus. GFS LIT ces
// variables dans la feuille que le script d'API de Grist pose dans sa page (js/theme/grist-sheet.js ; sa politique `style-src 'self'` refuse de l'appliquer,
// mais le texte se
// lit : fait 217) et en tire de vrais jetons de couleur, que la page de GFS et toutes les apps reçoivent comme ceux des autres ambiances (contrats 5.2, point
//   10) : une app n'a donc rien à lire chez Grist, même sous une politique qui lui refuserait la feuille (Automation+). Du code sans DOM ni stockage.
//
// Les couleurs de Grist ne tiennent pas toutes le contraste de la norme (son vert `primary` donne 2,7:1 sous un texte blanc ; son gris secondaire 3,1:1) : le
// moteur n'écrit que des variables natives qui le tiennent (`primary-dim` sous le texte blanc, `primary-emphasis` en sombre, un mélange du texte et du fond
// pour le texte discret) et ne bouge une valeur, par la clarté seulement, que si elle ne le tient pas, comme pour les autres ambiances (4,5:1 ; 7:1 et traits à
// 3:1 avec l'accessibilité renforcée). Grist ne dit que son thème du moment : l'autre mode prend les valeurs d'une instance standard (GristLight, GristDark),
// comme tout le thème quand la page n'est pas dans Grist.
//
// Les valeurs de repli ci-dessous sont celles des thèmes standard de Grist : grist-core, app/common/themes/Base.ts, GristLight.ts et GristDark.ts, sous licence
// Apache 2.0, Copyright 2014-2022 Grist Labs Inc. (https://github.com/gristlabs/grist-core), reprises ici avec cette mention (compatible avec la GPL 3.0). Ni
// logo, ni icône, ni fichier de police de Grist n'est repris : la politique de marque de Grist ne couvre que son nom et ses logos (docs/faits-verifies.md, fait
// 218).

import { FORME, GRIST_FONT } from './ambiance-forme.js';
import { MODES, NORMAL, STRICT, raiseEdges } from './ambiance-limits.js';
import { contrast, hexToOklch, parseHex, settle } from './oklch.js';

// Les variables natives que GFS lit (leur nom sans `--grist-theme-`), et leur valeur dans les thèmes standard de Grist.
const COLORS = Object.freeze({
  clair: Object.freeze({
    'page-bg': '#f7f7f7', 'bg-default': '#ffffff', body: '#262633', decoration: '#d9d9d9', 'decoration-secondary': '#e8e8e8',
    'control-secondary-hover-bg': '#e8e8e8', primary: '#16b378', 'primary-dim': '#007548', 'primary-emphasis': '#b1ffe2', 'control-primary-bg': '#16b378',
      'control-primary-fg': '#ffffff',
    'token-selection-opaque': '#dcf4eb', warning: '#dd962c', 'toast-info-bg': '#3b82f6', 'menu-shadow': '#262633',
  }),
  sombre: Object.freeze({
    'page-bg': '#262633', 'bg-default': '#32323f', body: '#efefef', decoration: '#70707d', 'decoration-secondary': '#60606d',
    'control-secondary-hover-bg': '#41414e', primary: '#17b378', 'primary-dim': '#157a54', 'primary-emphasis': '#13d78d', 'control-primary-bg': '#157a54',
      'control-primary-fg': '#ffffff',
    'token-selection-opaque': '#2f4748', warning: '#dd962c', 'toast-info-bg': '#3b82f6', 'menu-shadow': '#000000',
  }),
});
// Ce qui n'est pas une couleur et ne change pas d'un thème à l'autre : lu une fois, vaut pour les deux modes.
const SHAPE = Object.freeze({ 'font-family': GRIST_FONT, 'control-border-radius': '4px' });
const SHAPE_NAMES = Object.freeze(Object.keys(SHAPE));
export const NATIVE_NAMES = Object.freeze([...Object.keys(COLORS.clair), ...SHAPE_NAMES]);

const CHANNEL = '\\s*(\\d{1,3}(?:\\.\\d+)?)\\s*';
const RGB = new RegExp(`^rgba?\\(${CHANNEL},${CHANNEL},${CHANNEL}(?:,\\s*(\\d*\\.?\\d+)\\s*)?\\)$`);
const FONT = /^[A-Za-z0-9 ,'"._-]{1,400}$/;
const RADIUS = /^\d{1,2}(?:\.\d+)?px$/;

// `#rrggbb` d'une valeur de couleur de Grist (`#rgb`, `#rrggbb`, `rgb(…)`, `rgba(…)`), ou null ; `opaque` : refuse une transparence (une couleur qui se pose
// sur un fond ne se mélange pas ici : ce serait une couleur que Grist ne dit pas).
export function nativeHex(text, opaque = true) {
  const value = String(text ?? '').trim().toLowerCase();
  const hex = parseHex(value);
  if (hex) return hex;
  const found = RGB.exec(value);
  if (!found) return null;
  const channels = found.slice(1, 4).map(Number);
  const alpha = found[4] === undefined ? 1 : Number(found[4]);
  if (channels.some(channel => channel > 255) || alpha > 1 || (opaque && alpha < 1)) return null;
  return `#${channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

// La valeur de la variable `name` que Grist dit (`text`), nettoyée, ou null quand elle n'est pas de la forme attendue : une couleur, un arrondi en px, une
// liste de noms de polices. Rien d'autre n'entre dans les jetons que GFS pose et envoie aux apps.
function checked(name, text) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (name === 'font-family') return FONT.test(value) ? value : null;
  if (name === 'control-border-radius') return RADIUS.test(value) && parseFloat(value) <= 20 ? value : null;
  return nativeHex(value, name !== 'menu-shadow');
}

// Les variables natives d'un mode, chacune lue chez Grist quand `source` ({ mode, natives }, js/theme/grist-sheet.js) vaut pour ce mode et que la valeur est
// valide, sinon celle du thème standard. Les polices et l'arrondi valent pour les deux modes.
export function nativesOf(source, mode) {
  const out = {};
  for (const name of NATIVE_NAMES) {
    const shape = SHAPE_NAMES.includes(name);
    const own = source && source.natives && (shape || source.mode === mode) ? checked(name, source.natives[name]) : null;
    out[name] = own ?? (shape ? SHAPE[name] : COLORS[mode][name]);
  }
  return out;
}

// De quoi dire si ce que Grist dit change ce que GFS écrit : les variables de chaque mode telles que GFS les prend (celles de Grist, ou le repli). Un Grist
// dont le thème est un thème standard donne la même clé que « pas de Grist » : les apps ne reçoivent pas deux fois le même message.
export const gristKey = source => JSON.stringify(MODES.map(mode => nativesOf(source, mode)));

// La couleur du bouton plein : celle que Grist peint à son bouton principal (`control-primary-bg`) quand `ok` la tient (le contraste sous le texte du bouton),
// sinon sa variante plus sombre (`primary-dim`), que `hold` ne bouge que si elle ne tient pas non plus. Une instance au thème bleu garde son bleu (son
// `primary-dim` y est un bleu marine, pas celui du bouton) ; le vert de Grist, que le texte blanc ne lit pas (2,7:1), prend le vert foncé que Grist lui donne.
const paintedOrDim = (n, ok) => (ok(n['control-primary-bg']) ? n['control-primary-bg'] : n['primary-dim']);

// La couleur de l'ambiance (la pastille « Celle de l'ambiance ») : celle du bouton plein de Grist dans ce mode.
export function gristSeed(source, mode = 'clair') {
  const n = nativesOf(source, mode);
  return paintedOrDim(n, hex => contrast(hex, n['control-primary-fg']) >= NORMAL.fill);
}

function mixHex(first, second, share) {
  const [a, b] = [first, second].map(hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16)));
  return `#${a.map((value, index) => Math.round(value * share + b[index] * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
}

// Garde la valeur de Grist telle quelle quand `ok` la tient ; sinon la clarté bouge, pas à pas, jusqu'à ce que `ok` la tienne (la teinte et la vivacité
// restent).
function hold(moves, hex, step, ok) {
  if (ok(hex)) return hex;
  moves.moved = true;
  return settle(hexToOklch(hex), step, ok).hex;
}

// Le fond doux (la ligne choisie, l'accent sur fond doux) : `token-selection-opaque` de Grist, la teinte du vert qui sélectionne ; un fond sur lequel le texte
// de Grist ne se lit pas (un thème d'instance qui y met une couleur franche) est remplacé par le vert de Grist très dilué dans la carte, comme Grist teinte ses
// sélections.
function softOf(n, mode, limits, moves) {
  if (contrast(n.body, n['token-selection-opaque']) >= limits.text) return n['token-selection-opaque'];
  moves.moved = true;
  return mixHex(n.primary, n['bg-default'], mode === 'clair' ? 0.15 : 0.3);
}

// Les gris et le texte d'un mode : le fond de la page (`page-bg`), la carte (`bg-default`), le creux (un peu de la teinte de survol de Grist), les traits
// (`decoration-secondary`, `decoration`), le texte (`body`) et le texte discret (le texte à 75 % dans la carte : le gris secondaire de Grist n'a que 3:1).
function surfaces(n, mode, limits, moves) {
  const step = mode === 'clair' ? -0.004 : 0.004;
  const surface = n['bg-default'];
  const sunken = mixHex(n['control-secondary-hover-bg'], surface, 0.4);
  const soft = softOf(n, mode, limits, moves);
  const backs = [surface, sunken, n['page-bg'], soft];
  const readable = hex => backs.every(back => contrast(hex, back) >= limits.text);
  const text = hold(moves, n.body, step, readable);
  return { soft, backs, step, colors: { '--bg': n['page-bg'], '--surface': surface, '--surface-sunken': sunken, '--border': n['decoration-secondary'],
    '--border-strong': n.decoration, '--text': text, '--text-muted': hold(moves, mixHex(text, surface, 0.75), step, readable) } };
}

// L'accent : le bouton plein (texte du bouton dessus) est la couleur du bouton principal de Grist, `paintedOrDim` ; en clair l'accent (le texte, les icônes)
//   part de la même couleur, en sombre il est `primary-emphasis`, que Grist garde pour cela. Le survol est un cran plus sombre (bouton) ou plus clair (accent
//   en sombre).
function greens(n, mode, limits, base, moves) {
  const ink = n['control-primary-fg'];
  const inkStep = hexToOklch(ink).L > 0.5 ? -0.004 : 0.004;
  const filled = hex => contrast(hex, ink) >= limits.fill;
  const solid = hold(moves, paintedOrDim(n, filled), inkStep, filled);
  const solidHover = hold(moves, mixHex(solid, inkStep < 0 ? '#000000' : '#ffffff', 0.8), inkStep, filled);
  const light = mode === 'clair';
  const [surface, sunken, bg, soft] = base.backs;
  const onCards = light ? [surface, bg] : [surface, sunken, bg];
  const readsOnCards = hex => onCards.every(back => contrast(hex, back) >= limits.text);
  const accent = hold(moves, light ? paintedOrDim(n, readsOnCards) : n['primary-emphasis'], base.step, readsOnCards);
  const readableOn = backs => hex => backs.every(back => contrast(hex, back) >= limits.text);
  return { '--accent': accent, '--accent-solid': solid, '--accent-solid-hover': solidHover, '--on-accent': ink, '--accent-end': solid,
    '--accent-hover': hold(moves, mixHex(accent, light ? '#000000' : '#ffffff', light ? 0.8 : 0.85), base.step, readableOn(onCards)),
    '--accent-ink': hold(moves, accent, base.step, readableOn([surface, soft, bg])),
    '--accent-soft': soft, '--accent-soft-border': mixHex(n.primary, surface, light ? 0.35 : 0.4) };
}

// Les dix-neuf jetons d'un mode, avec `moved` : une valeur de Grist a dû s'éclaircir ou s'assombrir pour tenir le contraste.
function gristColors(n, mode, limits) {
  const moves = { moved: false };
  const base = surfaces(n, mode, limits, moves);
  const colors = { ...base.colors, ...greens(n, mode, limits, base, moves), '--accent-2': n.warning, '--accent-3': n['toast-info-bg'],
    '--hard': n['menu-shadow'] };
  return { colors, moved: moves.moved };
}

// La forme de l'instance : la police de son interface et l'arrondi de ses boutons, comme Grist les dit ; le reste est la forme de Grist mesurée
// (js/theme/ambiance-forme.js).
function gristForme(source) {
  const n = nativesOf(source, 'clair');
  const radius = n['control-border-radius'];
  return { ...FORME.grist, '--font-ui': n['font-family'], '--radius-btn': radius, '--radius-md': radius, '--radius-lg': radius };
}

// Rend { clair, sombre, forme, ajustee, graine } comme `ambiancePalette` des autres ambiances, pour ce que Grist dit de son thème (`source`, ou null : les
// thèmes standard de Grist). Une couleur libre n'y change rien : les couleurs sont celles de l'instance.
export function gristPalette(source, renforcee = false) {
  const limits = renforcee ? STRICT : NORMAL;
  const out = { forme: renforcee ? FORME.renforcee : gristForme(source), ajustee: false, graine: gristSeed(source, 'clair') };
  for (const mode of MODES) {
    const { colors, moved } = gristColors(nativesOf(source, mode), mode, limits);
    out[mode] = renforcee ? raiseEdges(colors, mode) : colors;
    out.ajustee = out.ajustee || moved;
  }
  return out;
}

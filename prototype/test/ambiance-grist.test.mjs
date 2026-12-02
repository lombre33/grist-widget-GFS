// « Comme Grist » (décision du porteur, 01/12, à la place d'Enseigne) : GFS lit les variables natives de Grist (`--grist-theme-*`, dans la feuille que le script d'API de Grist pose dans la
// page : js/theme/grist-sheet.js) et en tire de vrais jetons de couleur et de forme (js/theme/ambiance-grist.js), au contraste de la norme, sans rien appliquer de la feuille. Les relevés de
// `test/fixtures/grist-themes.json` sont ceux d'un VRAI Grist (grist-static 0.1.6) : GristLight, GristDark et HighContrastLight. Ce qui dépend de ce que Grist envoie se mesure aussi dans un vrai
// Grist (labo/run-theme.mjs) ; ici, la lecture, la validation, le calcul et le contraste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ratio } from './helpers.mjs';
import { AMBIANCES, COLOR_TOKENS, GRIST, ACCENT_PAIRS, TEXT_PAIRS, ambiancePalette, seedOf, weakestContrast, weakestEdge } from '../js/theme/ambiance.js';
import { FORME, FORME_TOKENS, GRIST_FONT } from '../js/theme/ambiance-forme.js';
import { NATIVE_NAMES, gristKey, gristPalette, nativeHex, nativesOf } from '../js/theme/ambiance-grist.js';
import { parseSheet, readGristTheme, resolveVariable } from '../js/theme/grist-sheet.js';
import { ambianceMessage } from '../js/theme/theme.js';
import { isHex } from '../js/theme/oklch.js';
import { SHAPE_TOKENS, normalizeAmbiance } from '../kit/js/ambiance-message.js';

const THEMES = JSON.parse(readFileSync(new URL('./fixtures/grist-themes.json', import.meta.url), 'utf8'));
const NAMES = ['GristLight', 'GristDark', 'HighContrastLight'];
const MODES = ['clair', 'sombre'];

// La feuille que le script d'API de Grist pose, avec les variables d'un relevé ; et la page qui la porte (un `<style id="grist-theme">` et deux attributs de <html>).
const sheetText = vars => `@layer grist-theme {\n  :root {\n${Object.entries(vars).map(([name, value]) => `    --grist-theme-${name}: ${value};`).join('\n')}\n  }\n}\n`;
function pageOf(name, changes = {}) {
  const theme = THEMES[name];
  const attributes = { 'data-grist-appearance': theme.appearance, 'data-grist-theme': name, ...changes.attributes };
  const sheet = changes.sheet === undefined ? { textContent: sheetText({ ...theme.vars, ...changes.vars }) } : changes.sheet;
  return { getElementById: id => (id === 'grist-theme' ? sheet : null), documentElement: { getAttribute: attribute => attributes[attribute] ?? null } };
}
const sourceOf = (name, changes) => readGristTheme(pageOf(name, changes));
const withVars = (name, vars) => sourceOf(name, { vars });

test('la feuille : ses déclarations se lisent, et une valeur qui renvoie à une autre variable est suivie jusqu\'à sa valeur', () => {
  const sheet = parseSheet(sheetText(THEMES.GristLight.vars));
  assert.equal(sheet.get('primary-dim'), '#007548');
  assert.equal(sheet.get('bg-default'), 'var(--grist-theme-white)', 'la valeur écrite est un renvoi');
  assert.equal(resolveVariable(sheet, 'bg-default'), '#ffffff');
  assert.equal(resolveVariable(sheet, 'page-bg'), '#f7f7f7', 'deux renvois de suite');
  assert.equal(resolveVariable(sheet, 'rien-de-tel'), undefined);
  const loop = parseSheet('--grist-theme-a: var(--grist-theme-b);\n--grist-theme-b: var(--grist-theme-a);\n--grist-theme-c: var(--grist-theme-absente);\n--grist-theme-d: var(--grist-theme-e, #fff);\n--grist-theme-e: #123456 }');
  assert.equal(resolveVariable(loop, 'a'), undefined, 'une boucle ne bloque rien');
  assert.equal(resolveVariable(loop, 'c'), undefined, 'un renvoi sans valeur');
  assert.equal(resolveVariable(loop, 'd'), '#123456', 'un renvoi avec valeur de repli');
  assert.equal(parseSheet(undefined).size, 0);
  assert.equal(parseSheet('{ font-family: Arial }').size, 0, 'seules les variables de Grist comptent');
  assert.equal(parseSheet('--grist-theme-font-family: -apple-system,\n    Helvetica,\tArial').get('font-family'), '-apple-system, Helvetica, Arial', 'une valeur sur plusieurs lignes');
});

test('readGristTheme : le mode, le nom du thème et les seules variables que GFS lit, pour chacun des trois thèmes de Grist', () => {
  for (const name of NAMES) {
    const source = sourceOf(name);
    assert.equal(source.mode, THEMES[name].appearance === 'dark' ? 'sombre' : 'clair', name);
    assert.equal(source.theme, name);
    assert.ok(Object.keys(source.natives).every(native => NATIVE_NAMES.includes(native)), `${name} : rien d'autre que ce que GFS lit`);
    for (const native of ['primary-dim', 'page-bg', 'bg-default', 'body', 'control-border-radius']) assert.ok(source.natives[native], `${name} ${native}`);
  }
  assert.equal(sourceOf('GristLight').natives['bg-default'], '#ffffff', 'le renvoi est résolu');
});

test('readGristTheme : sans feuille de Grist, ou sans le mode qu\'elle pose, ou sans aucune variable que GFS lit, il n\'y a rien à lire', () => {
  assert.equal(sourceOf('GristLight', { sheet: null }), null, 'la page n\'est pas dans Grist, ou le script d\'API n\'a pas encore parlé');
  assert.equal(sourceOf('GristLight', { attributes: { 'data-grist-appearance': null } }), null);
  assert.equal(sourceOf('GristLight', { attributes: { 'data-grist-appearance': 'sepia' } }), null);
  assert.equal(sourceOf('GristLight', { sheet: { textContent: '' } }), null);
  assert.equal(sourceOf('GristLight', { sheet: { textContent: '--grist-theme-unused: #fff;' } }), null);
});

test('nativeHex : `#rgb`, `#rrggbb`, `rgb()` et `rgba()` ; une transparence n\'est pas une couleur qu\'on pose sur un fond', () => {
  assert.equal(nativeHex('#D9D9D9'), '#d9d9d9');
  assert.equal(nativeHex(' #fff '), '#ffffff');
  assert.equal(nativeHex('rgb(38, 38, 51)'), '#262633');
  assert.equal(nativeHex('rgba(38,38,51,1)'), '#262633');
  assert.equal(nativeHex('rgba(38,38,51,0.6)'), null, 'une couleur qui se pose sur un fond : refusée');
  assert.equal(nativeHex('rgba(38,38,51,0.6)', false), '#262633', 'la couleur d\'une ombre : sa teinte seule');
  for (const odd of ['', 'red', 'transparent', 'rgb(300, 0, 0)', 'rgba(1,2,3,1.5)', 'var(--grist-theme-x)', '#12345', 'url(#a)', null, undefined]) assert.equal(nativeHex(odd), null, String(odd));
});

test('les thèmes standard de Grist (GristLight, GristDark) sont ce que GFS écrit sans rien lire : les valeurs de repli sont celles de Grist, au bit près', () => {
  const standard = gristPalette(null);
  for (const [name, mode] of [['GristLight', 'clair'], ['GristDark', 'sombre']]) {
    const live = gristPalette(sourceOf(name));
    assert.deepEqual(live, standard, `${name} lu en direct = le repli`);
    const natives = nativesOf(sourceOf(name), mode);
    for (const native of NATIVE_NAMES) {
      const written = sourceOf(name).natives[native];
      if (native === 'font-family' || native === 'control-border-radius') assert.equal(natives[native], written.replace(/\s+/g, ' ').trim(), `${name} ${native}`);
      else assert.equal(natives[native], nativeHex(written, native !== 'menu-shadow'), `${name} ${native}`);
    }
  }
});

test('les variables de Grist ont leur place dans les jetons : fond, carte, traits, texte, vert, survol de Grist, tels que Grist les dit', () => {
  const clair = gristPalette(sourceOf('GristLight')).clair;
  const sombre = gristPalette(sourceOf('GristDark')).sombre;
  assert.equal(clair['--bg'], '#f7f7f7');
  assert.equal(clair['--surface'], '#ffffff');
  assert.equal(clair['--border'], '#e8e8e8');
  assert.equal(clair['--border-strong'], '#d9d9d9');
  assert.equal(clair['--text'], '#262633');
  assert.equal(clair['--accent-solid'], '#007548', '`primary-dim` : le vert de Grist qui tient le texte blanc (le `primary` ne le tient pas : 2,7:1)');
  assert.equal(clair['--on-accent'], '#ffffff');
  assert.equal(clair['--accent-soft'], '#dcf4eb', '`token-selection-opaque`');
  assert.equal(clair['--hard'], '#262633', 'la teinte de l\'ombre des menus de Grist');
  assert.equal(sombre['--bg'], '#262633');
  assert.equal(sombre['--surface'], '#32323f');
  assert.equal(sombre['--border'], '#60606d');
  assert.equal(sombre['--text'], '#efefef');
  assert.equal(sombre['--accent'], '#13d78d', '`primary-emphasis`, que Grist garde pour le texte vert en sombre');
  assert.equal(sombre['--accent-solid'], '#157a54');
  assert.equal(sombre['--accent-soft'], '#2f4748');
  assert.equal(sombre['--hard'], '#000000');
});

test('le thème à contraste élevé de Grist (HighContrastLight) est lu : ses traits et son vert, pour le mode qu\'il pose ; l\'autre mode garde le thème standard', () => {
  const hc = gristPalette(sourceOf('HighContrastLight'));
  assert.equal(hc.clair['--border-strong'], '#8f8f8f');
  assert.equal(hc.clair['--border'], '#cfcfcf');
  assert.equal(hc.clair['--accent-solid'], '#0f7b51', '`control-primary-bg` : le vert que ce thème peint à son bouton principal (5,4:1 sous le blanc), plus sa variante `primary-dim`');
  assert.notDeepEqual(hc.clair, gristPalette(null).clair);
  assert.deepEqual(hc.sombre, gristPalette(null).sombre, 'Grist ne dit que son thème du moment');
  assert.ok(ratio(hc.clair['--border-strong'], hc.clair['--surface']) >= 3, 'les traits du thème à contraste élevé tiennent 3:1 sans que GFS y touche');
});

test('un mode que Grist ne pose pas prend le thème standard, et ce que Grist dit du mode qu\'il pose passe devant', () => {
  const custom = withVars('GristDark', { 'bg-default': '#101820', 'page-bg': '#0a1016', body: '#f0f0f0', 'primary-dim': '#0a6e4a' });
  const palette = gristPalette(custom);
  assert.equal(palette.sombre['--surface'], '#101820');
  assert.equal(palette.sombre['--bg'], '#0a1016');
  assert.equal(palette.sombre['--accent-solid'], '#0a6e4a');
  assert.deepEqual(palette.clair, gristPalette(null).clair);
  const light = gristPalette(withVars('GristLight', { 'bg-default': '#fffdf5' }));
  assert.equal(light.clair['--surface'], '#fffdf5');
  assert.deepEqual(light.sombre, gristPalette(null).sombre);
});

test('une valeur que Grist dit mal (ni couleur, ni arrondi, ni liste de polices) est ignorée, variable par variable ; une valeur qui sortirait de sa déclaration n\'entre jamais', () => {
  const clean = gristPalette(null);
  const bad = withVars('GristLight', { 'primary-dim': 'red', 'decoration': 'url(https://example.test/x.png)', 'warning': 'var(--grist-theme-absente)', 'page-bg': '#f0f0f0' });
  const palette = gristPalette(bad);
  assert.equal(palette.clair['--accent-solid'], clean.clair['--accent-solid'], 'primary-dim invalide : celui du thème standard');
  assert.equal(palette.clair['--border-strong'], clean.clair['--border-strong']);
  assert.equal(palette.clair['--accent-2'], clean.clair['--accent-2']);
  assert.equal(palette.clair['--bg'], '#f0f0f0', 'une variable valide est gardée');
  // Dans la feuille, une valeur s'arrête au `;` ou à l'accolade : ce qui suit n'est pas la valeur. Une valeur qui arriverait entière (un autre chemin) est refusée par la vérification.
  assert.equal(parseSheet('--grist-theme-font-family: Arial; } body { background: url(https://example.test/x) }').get('font-family'), 'Arial');
  const natives = { 'font-family': 'Arial; } body { background: url(https://example.test/x) } @import', 'control-border-radius': '40px', 'primary-dim': 'javascript:alert(1)' };
  const forced = { mode: 'clair', theme: 'GristLight', natives };
  assert.equal(gristPalette(forced).forme['--font-ui'], GRIST_FONT);
  assert.equal(gristPalette(forced).forme['--radius-btn'], '4px');
  assert.equal(gristPalette(forced).clair['--accent-solid'], clean.clair['--accent-solid']);
  const message = normalizeAmbiance(ambianceMessage(GRIST, null, false, forced));
  assert.equal(message.forme['--font-ui'], GRIST_FONT);
  for (const [name, value] of Object.entries(message.forme)) assert.doesNotMatch(value, /[{};]|url\(|@import/, `${name}`);
  for (const radius of ['0px', '2px', '4.5px', '8px', '20px']) {
    assert.equal(gristPalette(withVars('GristLight', { 'control-border-radius': radius })).forme['--radius-btn'], radius, radius);
  }
  for (const radius of ['21px', '1em', '-2px', '4', 'calc(4px)']) assert.equal(gristPalette({ ...forced, natives: { 'control-border-radius': radius } }).forme['--radius-btn'], '4px', radius);
  for (const font of ['', 'a'.repeat(401), 'Arial\u0000', 'Arial{', 'url(x)']) assert.equal(gristPalette({ ...forced, natives: { 'font-family': font } }).forme['--font-ui'], GRIST_FONT, JSON.stringify(font));
});

test('la police et l\'arrondi de l\'instance : lus chez Grist, pour les deux modes', () => {
  const source = withVars('GristLight', { 'font-family': "Inter,'Helvetica Neue',sans-serif", 'control-border-radius': '6px' });
  const { forme } = gristPalette(source);
  assert.equal(forme['--font-ui'], "Inter,'Helvetica Neue',sans-serif");
  assert.equal(forme['--radius-btn'], '6px');
  assert.equal(forme['--radius-md'], '6px');
  assert.equal(forme['--radius-lg'], '6px');
  assert.equal(forme['--radius-input'], '3px', 'le champ de Grist : 3 px (mesuré), pas une variable');
  assert.deepEqual(nativesOf(source, 'sombre')['font-family'], "Inter,'Helvetica Neue',sans-serif");
});

test('la forme : la même clé que FORME.grist (pour que les jetons se retirent d\'un coup), tous lus par le kit, jamais de dégradé, de halo ni d\'ombre sur un panneau', () => {
  const { forme } = gristPalette(null);
  assert.deepEqual(forme, FORME.grist);
  assert.deepEqual(Object.keys(gristPalette(sourceOf('HighContrastLight')).forme).sort(), Object.keys(FORME.grist).sort());
  for (const token of Object.keys(FORME.grist)) assert.ok(FORME_TOKENS.includes(token) && SHAPE_TOKENS.includes(token), `${token} : le moteur et le kit le connaissent`);
  assert.equal(forme['--radius-btn'], '4px');
  assert.equal(forme['--radius-input'], '3px');
  assert.equal(forme['--radius-xs'], '2px');
  assert.equal(forme['--radius-panel'], '0px');
  assert.equal(forme['--shadow-float'], '0 2px 20px 0 color-mix(in srgb, var(--hard) 60%, transparent)');
  for (const token of ['--wash', '--stripe', '--shadow-ctl', '--shadow-panel', '--fill']) assert.equal(forme[token], undefined, `${token} : aucun décor, la valeur d'origine de gfs.css vaut`);
  assert.doesNotMatch(Object.values(forme).join(' '), /gradient/);
});

test('contraste : 4,5:1 au moins pour le texte et l\'accent, en clair et en sombre, pour chaque thème de Grist et pour des thèmes d\'instance très mal contrastés', () => {
  const odd = [
    ['GristLight', { primary: '#a8e6cf', 'primary-dim': '#9fe0c4', body: '#9a9aa5', 'page-bg': '#fafafa', 'bg-default': '#ffffff', 'control-secondary-hover-bg': '#f2f2f2' }],
    ['GristDark', { 'primary-emphasis': '#0b5a3a', 'primary-dim': '#2f9e73', body: '#6b6b7a', 'bg-default': '#1b1b22', 'page-bg': '#15151a', 'token-selection-opaque': '#33423d' }],
    ['GristLight', { 'control-primary-fg': '#101010', 'primary-dim': '#11140f', 'token-selection-opaque': '#101010' }],
  ];
  const sources = [...NAMES.map(name => sourceOf(name)), ...odd.map(([name, vars]) => withVars(name, vars))];
  for (const [index, source] of sources.entries()) {
    const palette = gristPalette(source);
    const note = `source ${index}`;
    assert.ok(weakestContrast(palette) >= 4.5, `${note} : ${weakestContrast(palette).toFixed(2)}:1`);
    for (const mode of MODES) for (const [text, back] of ACCENT_PAIRS) assert.ok(ratio(palette[mode][text], palette[mode][back]) >= 4.5, `${note} ${mode} ${text} sur ${back}`);
    for (const mode of MODES) for (const token of COLOR_TOKENS) assert.ok(isHex(palette[mode][token]), `${note} ${mode} ${token} : ${palette[mode][token]}`);
  }
  assert.equal(gristPalette(sources[0]).ajustee, false, 'les thèmes de Grist tiennent le contraste tels quels : rien ne bouge');
  assert.ok(gristPalette(sources[3]).ajustee, 'un thème qui ne le tient pas : une couleur a dû bouger');
});

test('contraste : la couleur de Grist reste telle quelle quand elle tient, et ne bouge que par la clarté quand elle ne tient pas', () => {
  const kept = gristPalette(sourceOf('GristLight')).clair;
  assert.equal(kept['--text'], '#262633');
  assert.equal(kept['--accent-solid'], '#007548');
  const pale = gristPalette(withVars('GristLight', { 'primary-dim': '#16b378' })).clair;
  assert.notEqual(pale['--accent-solid'], '#16b378', 'le `primary` de Grist n\'est qu\'à 2,7:1 sous un texte blanc : il s\'assombrit');
  assert.ok(ratio(pale['--on-accent'], pale['--accent-solid']) >= 4.55);
  const turn = Math.abs(((hue(pale['--accent-solid']) - hue('#16b378') + 540) % 360) - 180);
  assert.ok(turn < 6, `la teinte ne tourne pas (${turn.toFixed(1)}°)`);
});

// Une instance au thème bleu (celle de la DINUM, capture du porteur, 02/12) : son bouton « Ajouter » est `#3e5de7` (5,35:1 sous le blanc) alors que son `primary-dim` est un bleu
// marine `#223e9e`. Les boutons pleins prenaient le marine ; ils prennent la couleur que Grist peint à son bouton principal (`control-primary-bg`) quand elle tient le contraste.
const BLUE = { primary: '#3e5de7', 'primary-dim': '#223e9e', 'control-primary-bg': '#3e5de7' };

test('le bouton plein est la couleur du bouton principal de l\'instance quand elle tient le contraste, `primary-dim` seulement sinon (retour de Publipostage+ du 02/12)', () => {
  const clair = gristPalette(withVars('GristLight', BLUE)).clair;
  assert.equal(clair['--accent-solid'], '#3e5de7', 'le bleu de « Ajouter », pas le bleu marine de `primary-dim`');
  assert.equal(clair['--accent'], '#3e5de7', 'en clair l\'accent part de la même couleur');
  assert.ok(ratio(clair['--on-accent'], clair['--accent-solid']) >= 4.5);
  const sombre = gristPalette(withVars('GristDark', BLUE)).sombre;
  assert.equal(sombre['--accent-solid'], '#3e5de7');
  assert.equal(sombre['--accent'], gristPalette(null).sombre['--accent'], 'en sombre l\'accent reste `primary-emphasis`');
  // Un bouton principal que le texte blanc ne lit pas : la variante plus sombre que Grist donne, comme pour son vert.
  const pale = gristPalette(withVars('GristLight', { 'control-primary-bg': '#a8e6cf', 'primary-dim': '#0a6e4a' })).clair;
  assert.equal(pale['--accent-solid'], '#0a6e4a');
  assert.equal(gristPalette(sourceOf('GristLight')).clair['--accent-solid'], '#007548', 'le vert standard de Grist (2,7:1) : toujours `primary-dim`, rien ne change');
  assert.equal(gristPalette(sourceOf('GristDark')).sombre['--accent-solid'], '#157a54');
});

test('la pastille « Celle de l\'ambiance » suit le bouton plein, et `control-primary-bg` change ce que GFS écrit aux apps', () => {
  assert.equal(seedOf(GRIST, 'clair', withVars('GristLight', BLUE)), '#3e5de7');
  assert.equal(seedOf(GRIST, 'clair', withVars('GristLight', { 'control-primary-bg': '#a8e6cf', 'primary-dim': '#0a6e4a' })), '#0a6e4a');
  assert.notEqual(gristKey(withVars('GristLight', { 'control-primary-bg': '#3e5de7' })), gristKey(null));
  assert.ok(NATIVE_NAMES.includes('control-primary-bg'));
});

function hue(hex) {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min || 1e-9;
  const raw = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (raw * 60 + 360) % 360;
}

test('accessibilité renforcée : le texte à 7:1 et chaque trait à 3:1 sur « Comme Grist », avec la forme du mode renforcé ; la couleur libre n\'y change rien', () => {
  for (const source of [null, ...NAMES.map(name => sourceOf(name))]) {
    const strict = ambiancePalette(GRIST, null, { renforcee: true, grist: source });
    assert.ok(weakestContrast(strict) >= 7, `texte ${weakestContrast(strict).toFixed(2)}:1`);
    assert.ok(weakestEdge(strict) >= 3, `traits ${weakestEdge(strict).toFixed(2)}:1`);
    for (const mode of MODES) for (const [text, back] of TEXT_PAIRS.concat(ACCENT_PAIRS)) assert.ok(ratio(strict[mode][text], strict[mode][back]) >= 7, `${mode} ${text} sur ${back}`);
    assert.deepEqual(strict.forme, FORME.renforcee);
  }
  assert.deepEqual(ambiancePalette(GRIST, '#d6336c', { grist: null }), ambiancePalette(GRIST, null, { grist: null }), 'une couleur libre : ignorée, les couleurs sont celles de l\'instance');
});

test('le message aux apps : l\'`id` `grist`, aucune couleur libre, les dix-neuf jetons de chaque mode et la forme, lisibles par le kit ; en accessibilité renforcée l\'`id` est `renforcee`', () => {
  const message = ambianceMessage(GRIST, '#d6336c', false, sourceOf('GristLight'));
  assert.equal(message.id, 'grist');
  assert.equal(message.couleur, null);
  assert.deepEqual(Object.keys(message).sort(), ['ajustee', 'clair', 'couleur', 'forme', 'id', 'sombre']);
  const read = normalizeAmbiance(JSON.parse(JSON.stringify(message)));
  assert.equal(read.id, 'grist');
  for (const mode of MODES) assert.deepEqual(Object.keys(read[mode]).sort(), [...COLOR_TOKENS].sort(), mode);
  assert.deepEqual(read.forme, message.forme, 'le kit garde toute la forme : aucun jeton refusé');
  assert.equal(ambianceMessage(GRIST, null, true, null).id, 'renforcee');
  assert.notEqual(ambianceMessage(GRIST, null, false, null), null, 'hors de Grist : les thèmes standard de Grist');
});

test('gristKey : ce que GFS écrit pour un thème ; un thème standard de Grist donne la clé de « pas de Grist », un autre mode ou une variable changée en donne une autre', () => {
  assert.equal(gristKey(sourceOf('GristLight')), gristKey(null), 'GristLight lu = le repli : les apps ne reçoivent pas deux fois le même message');
  assert.equal(gristKey(sourceOf('GristDark')), gristKey(null));
  assert.notEqual(gristKey(sourceOf('HighContrastLight')), gristKey(null));
  assert.notEqual(gristKey(withVars('GristLight', { 'primary-dim': '#007549' })), gristKey(null));
  assert.equal(gristKey(withVars('GristLight', { 'toast-info-bg': '#3b82f6', 'unused-variable': '#000000' })), gristKey(null), 'une variable que GFS ne lit pas ne change rien');
  assert.notEqual(gristKey(withVars('GristLight', { 'font-family': 'Inter,sans-serif' })), gristKey(null), 'la police aussi compte');
});

test('la pastille « Celle de l\'ambiance » : le vert plein de Grist dans le mode demandé, celui de l\'instance quand Grist le dit', () => {
  assert.equal(seedOf(GRIST, 'clair'), '#007548');
  assert.equal(seedOf(GRIST, 'sombre'), '#157a54');
  assert.equal(seedOf(GRIST, 'clair', withVars('GristLight', { 'primary-dim': '#0a6e4a' })), '#0a6e4a');
  assert.equal(seedOf(GRIST, 'sombre', withVars('GristLight', { 'primary-dim': '#0a6e4a' })), '#157a54', 'l\'autre mode : le thème standard');
});

test('Enseigne est remplacée : « Comme Grist » est la cinquième vignette, et aucune règle de feuille de style ne vise plus `enseigne`', () => {
  assert.deepEqual(AMBIANCES, ['defaut', 'pop', 'papier', 'brut', 'grist']);
  for (const sheet of ['gfs.css', 'explorer.css', 'modules.css']) {
    assert.doesNotMatch(readFileSync(new URL(`../css/${sheet}`, import.meta.url), 'utf8'), /data-ambiance="enseigne"/, sheet);
  }
});

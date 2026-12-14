// L'onglet « Apparence » du réglage de l'annuaire (module Annuaire, demande du porteur du 04/12 : « des choix d'interface comme Grist-BI » ; maquette validée,
// lots 1 et 2) : deux vignettes de style (« Classique » : la carte d'aujourd'hui, « Vitrine » : liseré, avatar plein, un champ par section), deux vignettes de
// disposition (« Avec fiche » : aujourd'hui, « Cartes larges » : la fiche s'ouvre à la place de la liste), puis des cases (une couleur par champ, le liseré,
// une pastille qui filtre d'un clic) et l'en-tête de la Vitrine (titre, sous-titre, slogan, nombre de personnes). Une vignette est un dessin en petit, un nom
// et une phrase ; celle qui est choisie est cernée de l'accent. Ce qui ne sert qu'au style Vitrine reste là, grisé, avec sa raison, tant que ce style n'est pas
// choisi (grisé, jamais masqué). Le groupe « Organigramme » est à js/annuaire/annuaire-setup-org.js. Le choix se garde dans le brouillon du réglage et ne
// s'écrit qu'au clic sur « Enregistrer » (js/annuaire/annuaire-look.js). `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { LOOK_STYLES, LAYOUTS, HEAD_MAX, LOGO_SIZES, COLS_CHOICES } from './annuaire-look.js';
import { fieldLabel } from './annuaire-config.js';
import { chosenLogoLevel, logoLevelChoices } from './annuaire-logo-level.js';
import { switchRow, block, formRow, chooser } from './annuaire-setup-shared.js';
import { orgBlocks, orgAct, groupTitle } from './annuaire-setup-org.js';

const FLAGS = Object.freeze(['colors', 'ribbon', 'pills']);
const HEAD_FLAGS = Object.freeze(['count', 'logos']);
const BAR_FLAGS = Object.freeze(['toggle']);
const TEXTS = Object.freeze(['title', 'subtitle', 'slogan']);

// Un trait, un rond, une pastille ou un volet du dessin : sa place (x, y), sa largeur et, pour un volet, sa hauteur, en pixels de la vignette (par variables :
// la politique de sécurité refuse le style en ligne).
const bit = (kind, x, y, w = 16, high = null) => h('i', { class: kind, vars: { '--x': x, '--y': y, '--w': w, ...(high === null ? {} : { '--h': high }) } });

// La carte « Classique » en petit : l'avatar, le nom, le poste, deux pastilles grises et une ligne.
const classicMini = (left, name) => h('span', { class: 'an-lm', vars: { '--lx': left } }, bit('m-av', 7, 7), bit('', 30, 10, name), bit('m-soft', 30, 19, 40),
  bit('m-gp', 7, 36, 36),
  bit('m-gp', 47, 36, 44), bit('m-soft', 7, 52, 80));

// La carte « Vitrine » en petit : le liseré, l'avatar plein, le nom, le poste, une ligne et trois pastilles pleines (de couleurs différentes quand « une
// couleur par champ » est allumée).
const vitrineMini = (left, name) => h('span', { class: 'an-lm', vars: { '--lx': left } }, bit('m-rb', 0, 0, 0), bit('m-av m-sd', 7, 10), bit('', 30, 13, name),
  bit('m-soft', 30, 22, 40),
  bit('m-soft', 7, 32, 90), bit('m-pl m-b', 7, 44, 44), bit('m-pl m-p', 56, 44, 36), bit('m-pl m-o', 97, 44, 34));

// La disposition « Avec fiche » en petit : la hiérarchie, deux cartes, la fiche. « Cartes larges » : trois cartes sur toute la largeur.
const sideMini = () => h('span', { class: 'an-lm an-lm-lay', vars: { '--lx': 10 } }, bit('m-bx', 5, 6, 24, 54), bit('m-bx', 34, 6, 62, 24),
  bit('m-bx', 34, 36, 62, 24),
  bit('m-bx m-fi', 101, 6, 37, 54));
const wideMini = () => h('span', { class: 'an-lm an-lm-lay', vars: { '--lx': 10 } }, bit('m-bx', 5, 6, 40, 54), bit('m-bx', 51, 6, 40, 54),
  bit('m-bx', 97, 6, 41, 54));

// Une vignette : un bouton sur toute sa surface, le dessin, le nom, la phrase, la coche de celle qui est choisie. `key` : la clé de `look` qu'elle règle,
// `value` : sa valeur.
function tile({ t, look, key, value, minis, act, fk }) {
  return h('button', { type: 'button', class: 'an-look', 'aria-pressed': String(look[key] === value), dataset: { act, value, fk: `${fk}:${value}` } },
    h('span', { class: 'an-look-chk', 'aria-hidden': 'true' }, icon('check')), h('span',
      { class: `an-look-pv${look.colors ? ' is-colors' : ''}`, 'aria-hidden': 'true' }, ...minis),
    h('span', { class: 'an-look-n' }, t(`an.look.${value}`)), h('span', { class: 'an-look-d' }, t(`an.look.${value}Sub`)));
}

const styleTile = (style, ctx) => tile({ ...ctx, key: 'style', value: style, act: 'look-style', fk: 'ls',
  minis: style === 'vitrine' ? [vitrineMini(10, 62), vitrineMini(162, 54)] : [classicMini(10, 62), classicMini(162, 54)] });
const layoutTile = (layout, ctx) => tile({ ...ctx, key: 'layout', value: layout, act: 'look-layout', fk: 'ly',
  minis: [layout === 'wide' ? wideMini() : sideMini()] });

// Un texte libre de l'en-tête : grisé, avec sa raison, tant que le style n'est pas Vitrine.
function textRow(host, key, vitrine) {
  const { t, draft } = host;
  const input = h('input', { type: 'text', class: 'an-set-input', value: draft.config.look[key], maxlength: String(HEAD_MAX[key]), autocomplete: 'off',
    disabled: !vitrine,
    placeholder: t(`an.look.${key}Hint`), 'aria-label': t(`an.look.${key}`), dataset: { fk: `lt:${key}`, input: 'look-text', key } });
  return formRow(t(`an.look.${key}`), input, vitrine ? '' : t('an.look.needVitrine'));
}

// La case « Bandeau de logos » : grisée, avec sa raison, sans le style Vitrine, ou tant qu'aucun logo n'est réglé (le bouton mène à l'onglet « Personnes », où
// se choisit la colonne du logo).
function logosRow(host, vitrine) {
  const { t, draft } = host;
  const needLogo = vitrine && !draft.config.logo;
  const reason = vitrine ? (needLogo ? t('an.look.logosNeed') : '') : t('an.look.needVitrine');
  const action = needLogo ? h('button', { type: 'button', class: 'btn sm', dataset: { act: 'tab', tab: 'people', fk: 'lo-logo' } }, t('an.look.logosNeedBtn')) :
    null;
  return switchRow({ on: draft.config.look.logos, label: t('an.look.logos'), sub: reason || t('an.look.logosSub'), fk: 'lo:logos',
    data: { act: 'look-flag', key: 'logos' },
    disabled: Boolean(reason), title: reason, action });
}

// La case « Interrupteur » de la barre des filtres : grisée, avec sa raison, sans le style Vitrine ou tant que les filtres ne s'affichent pas en barre (le
// bouton les y met, dans le brouillon, et se retrouve dans l'onglet « Options »).
function toggleRow(host, vitrine) {
  const { t, draft } = host;
  const bar = draft.config.filterMode === 'bar';
  const reason = vitrine ? (bar ? '' : t('an.look.toggleNeed')) : t('an.look.needVitrine');
  const action = vitrine && !bar ? h('button', { type: 'button', class: 'btn sm', dataset: { act: 'look-bar-on', fk: 'lo-bar' } }, t('an.look.toggleNeedBtn')) :
    null;
  return switchRow({ on: draft.config.look.toggle, label: t('an.look.toggle'), sub: reason || t('an.look.toggleSub'), fk: 'lo:toggle',
    data: { act: 'look-flag', key: 'toggle' },
    disabled: Boolean(reason), title: reason, action });
}

// La ligne libre à côté de l'e-mail (lot 3) : le champ de « Champs de la fiche » dont la valeur s'écrit à côté de l'adresse. Grisée, avec sa raison, sans le
// style Vitrine ; sans champ, la phrase porte le bouton qui mène à « Champs de la fiche » (jamais d'impasse).
function asideRow(host, vitrine) {
  const { t, draft } = host;
  const { fields, look } = draft.config;
  const field = fields.find(each => each.col === look.aside);
  const needField = vitrine && !fields.length;
  const reason = vitrine ? (needField ? t('an.look.asideNeed') : '') : t('an.look.needVitrine');
  const action = needField ? h('button', { type: 'button', class: 'btn sm', dataset: { act: 'tab', tab: 'fields', fk: 'la-fields' } },
    t('an.look.asideNeedBtn')) : null;
  return formRow(t('an.look.aside'), chooser(t, 'la:aside', field ? fieldLabel(field) : t('an.look.asideNone'), { act: 'look-aside' },
    { disabled: Boolean(reason), title: reason }), reason || t('an.look.asideSub'), action);
}

// Un choix parmi quelques valeurs, en boutons collés (« Petite, Moyenne, Grande » ; « Automatique, 1, 2, 3, 4 ») : grisé, avec sa raison, sans le style
// Vitrine. `key` : la clé de `look`, `values` : ses valeurs, `text(value)` : le texte de chacune.
function segRow(host, { key, label, sub, values, text, vitrine }) {
  const { t, draft } = host;
  const reason = vitrine ? '' : t('an.look.needVitrine');
  const button = value => h('button', { type: 'button', class: 'an-ob-seg-b', 'aria-pressed': String(draft.config.look[key] === value),
    'aria-disabled': reason ? 'true' : null, title: reason,
    dataset: { act: 'look-pick', key, value: String(value), fk: `lp:${key}:${value}` } }, text(value));
  return formRow(label, h('span', { class: 'an-ob-seg', role: 'group', 'aria-label': label }, ...values.map(button)), reason || sub);
}

// Le niveau du logo (14/12 : « une personne d'un laboratoire, à rattacher à l'établissement ») : la liste avec recherche des niveaux de la hiérarchie. Grisée,
// avec sa raison et le bouton qui la dégrise, tant qu'aucun logo ni aucun niveau n'est réglé ; sans le style Vitrine elle sert aussi (le logo se voit sur la
// carte classique).
function logoLevelRow(host) {
  const { t, draft } = host;
  const { config } = draft;
  const choices = logoLevelChoices(config);
  const needLogo = !config.logo;
  const reason = needLogo ? t('an.look.logoLevelNeedLogo') : (choices.length ? '' : t('an.look.logoLevelNeedLevels'));
  const rank = chosenLogoLevel(config);
  const action = reason ? h('button', { type: 'button', class: 'btn sm', dataset: { act: 'tab', tab: needLogo ? 'people' : 'hier', fk: 'll-fix' } },
    t(needLogo ? 'an.look.logosNeedBtn' : 'an.look.logoLevelNeedBtn')) : null;
  return formRow(t('an.look.logoLevel'), chooser(t, 'll:level', rank >= 0 ? choices[rank].label : t('an.look.logoLevelAuto'), { act: 'look-logo-level' },
    { disabled: Boolean(reason), title: reason }), reason || t('an.look.logoLevelSub'), action);
}

// Le bloc « Logos et largeur des cartes » : le niveau du logo, sa taille et le nombre de cartes par ligne (lot du 14/12 : « des logos plus gros, et des fiches
// plus larges »).
const sizeBlock = (host, vitrine) => {
  const { t } = host;
  return block(t('an.look.size'), t('an.look.sizeSub'), logoLevelRow(host),
    segRow(host, { key: 'logoSize', label: t('an.look.logoSize'), sub: t('an.look.logoSizeSub'), values: LOGO_SIZES,
      text: value => t(`an.look.logo${value.toUpperCase()}`), vitrine }),
    segRow(host, { key: 'cols', label: t('an.look.cols'), sub: t('an.look.colsSub'), values: COLS_CHOICES,
      text: value => (value ? String(value) : t('an.look.colsAuto')),
      vitrine }));
};

export function lookTab(host) {
  const { t, draft } = host;
  const { look } = draft.config;
  const vitrine = look.style === 'vitrine';
  const why = t('an.look.needVitrine');
  const row = key => switchRow({ on: look[key], label: t(`an.look.${key}`), sub: vitrine ? t(`an.look.${key}Sub`) : why, fk: `lo:${key}`,
    data: { act: 'look-flag', key },
    disabled: !vitrine, title: vitrine ? '' : why });
  const choice = (title, sub, values, make) => block(t(title), t(sub), h('div', { class: 'an-look-grid', role: 'group', 'aria-label': t(title) },
    ...values.map(value => make(value, { t, look }))));
  return h('div', { class: 'an-tabpanel an-obs' }, h('p', { class: 'an-set-help' }, t('an.look.help')), groupTitle(t('an.org.set.groupCards')),
    choice('an.look.style', 'an.look.styleSub', LOOK_STYLES, styleTile), choice('an.look.layout', 'an.look.layoutSub', LAYOUTS, layoutTile),
    block(t('an.look.card'), t('an.look.cardSub'), ...FLAGS.map(row), asideRow(host, vitrine)),
    sizeBlock(host, vitrine), block(t('an.look.bar'), t('an.look.barSub'), toggleRow(host, vitrine)),
    block(t('an.look.head'), t('an.look.headSub'), ...TEXTS.map(key => textRow(host, key, vitrine)), row('count'), logosRow(host, vitrine)),
      ...orgBlocks(host));
}

// Le texte tapé dans l'en-tête : gardé dans le brouillon à chaque caractère (rien n'est perdu), écrit au clic sur « Enregistrer ».
export function lookInput(host, input) {
  const { key } = input.dataset;
  if (TEXTS.includes(key)) host.draft.config.look[key] = input.value;
}

// ---------- les gestes ----------

const ACTS = Object.freeze({
  'look-style': (host, data) => {
    host.draft.config.look.style = LOOK_STYLES.includes(data.value) ? data.value : LOOK_STYLES[0];
    host.repaint();
    host.focus(`ls:${data.value}`);
  },
  'look-layout': (host, data) => {
    host.draft.config.look.layout = LAYOUTS.includes(data.value) ? data.value : LAYOUTS[0];
    host.repaint();
    host.focus(`ly:${data.value}`);
  },
  'look-flag': (host, data) => {
    const { look } = host.draft.config;
    // grisé : la phrase de la case dit pourquoi
    const { config } = host.draft;
    if (look.style !== 'vitrine' || ![...FLAGS, ...HEAD_FLAGS, ...BAR_FLAGS].includes(data.key) || (data.key === 'logos' && !config.logo)
      || (data.key === 'toggle' && config.filterMode !== 'bar')) return;
    look[data.key] = !look[data.key];
    host.repaint();
    host.focus(`lo:${data.key}`);
  },
  // un choix de taille ou de nombre : grisé sans le style Vitrine (la phrase du bloc dit pourquoi) ; la valeur doit être de la liste
  'look-pick': (host, data) => {
    const { look } = host.draft.config;
    const allowed = { cols: COLS_CHOICES, logoSize: LOGO_SIZES }[data.key] || [];
    const value = data.key === 'cols' ? Number(data.value) : data.value;
    if (look.style !== 'vitrine' || !allowed.includes(value)) return;
    look[data.key] = value;
    host.repaint();
    host.focus(`lp:${data.key}:${data.value}`);
  },
  // la ligne libre : la liste avec recherche des champs de la carte (« Aucune ligne » en tête) ; rien ne change quand la personne renonce
  'look-aside': async host => {
    const { t, draft } = host;
    const { fields, look } = draft.config;
    if (look.style !== 'vitrine' || !fields.length) return; // grisé : la phrase de la ligne dit pourquoi
    const items = [{ value: '', label: t('an.look.asideNone'), glyph: 'x', fk: 'pick-none' },
      ...fields.map(field => ({ value: field.col, label: fieldLabel(field), glyph: 'list' }))];
    const chosen = await host.list({ title: t('an.look.aside'), text: t('an.look.asidePickText'), items, current: look.aside || '',
      none: t('an.set.noColumn') });
    if (chosen !== null) look.aside = chosen;
    host.repaint();
    host.focus('la:aside');
  },
  // le niveau du logo : la liste avec recherche des niveaux (« Celui du chemin du logo » en tête : rien n'est imposé) ; rien ne change quand la personne
  // renonce
  'look-logo-level': async host => {
    const { t, draft } = host;
    const { config } = draft;
    const choices = logoLevelChoices(config);
    if (!config.logo || !choices.length) return; // grisé : la phrase de la ligne dit pourquoi
    const items = [{ value: '', label: t('an.look.logoLevelAuto'), glyph: 'x', fk: 'pick-none' },
      ...choices.map(choice => ({ value: choice.key, label: choice.label, glyph: 'list' }))];
    const chosen = await host.list({ title: t('an.look.logoLevel'), text: t('an.look.logoLevelPickText'), items, current: config.logoLevel || '',
      none: t('an.set.noColumn') });
    if (chosen !== null) {
      if (chosen) config.logoLevel = chosen;
      else delete config.logoLevel;
    }
    host.repaint();
    host.focus('ll:level');
  },
  // le bouton de la case « Interrupteur » quand les filtres ne sont pas en barre
  'look-bar-on': host => {
    host.draft.config.filterMode = 'bar';
    host.repaint();
    host.focus('lo:toggle');
  },
  // le bouton de « Champs de la fiche » quand les teintes ne se voient pas encore
  'look-colors-on': host => {
    host.draft.config.look.colors = true;
    host.repaint();
    host.focus('fld-need');
  },
});

// Rend true quand le geste est de cet onglet.
export function lookAct(host, act, data) {
  const run = ACTS[act];
  if (run) run(host, data);
  return Boolean(run) || orgAct(host, act, data);
}

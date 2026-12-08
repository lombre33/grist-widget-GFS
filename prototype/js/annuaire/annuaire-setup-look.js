// L'onglet « Apparence » du réglage de l'annuaire (module Annuaire, demande du porteur du 04/12 : « des choix d'interface comme Grist-BI » ; maquette validée,
// lot 1) : deux vignettes de style (« Classique » : la carte d'aujourd'hui, « Vitrine » : liseré, avatar plein, un champ par section) puis des cases (une
// couleur par champ, le liseré, une pastille qui filtre d'un clic). Une vignette est un dessin en petit de la carte, un nom et une phrase ; celle qui est
// choisie est cernée de l'accent. Les cases qui ne servent qu'au style Vitrine restent là, grisées, avec leur raison, tant que ce style n'est pas choisi
// (grisé, jamais masqué). Le groupe « Organigramme » est à js/annuaire/annuaire-setup-org.js. Le choix se garde dans le brouillon du réglage et ne s'écrit
// qu'au clic sur « Enregistrer » (js/annuaire/annuaire-look.js). `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { LOOK_STYLES } from './annuaire-look.js';
import { switchRow, block } from './annuaire-setup-shared.js';
import { orgBlocks, orgAct, groupTitle } from './annuaire-setup-org.js';

const FLAGS = Object.freeze(['colors', 'ribbon', 'pills']);

// Un trait, un rond ou une pastille du dessin : sa place (x, y) et sa largeur, en pixels de la vignette (par variables : la politique de sécurité refuse le
// style en ligne).
const bit = (kind, x, y, w = 16) => h('i', { class: kind, vars: { '--x': x, '--y': y, '--w': w } });

// La carte « Classique » en petit : l'avatar, le nom, le poste, deux pastilles grises et une ligne.
const classicMini = (left, name) => h('span', { class: 'an-lm', vars: { '--lx': left } }, bit('m-av', 7, 7), bit('', 30, 10, name), bit('m-soft', 30, 19, 40),
  bit('m-gp', 7, 36, 36),
  bit('m-gp', 47, 36, 44), bit('m-soft', 7, 52, 80));

// La carte « Vitrine » en petit : le liseré, l'avatar plein, le nom, le poste, une ligne et trois pastilles pleines (de couleurs différentes quand « une
// couleur par champ » est allumée).
const vitrineMini = (left, name) => h('span', { class: 'an-lm', vars: { '--lx': left } }, bit('m-rb', 0, 0, 0), bit('m-av m-sd', 7, 10), bit('', 30, 13, name),
  bit('m-soft', 30, 22, 40),
  bit('m-soft', 7, 32, 90), bit('m-pl m-b', 7, 44, 44), bit('m-pl m-p', 56, 44, 36), bit('m-pl m-o', 97, 44, 34));

// Une vignette : un bouton sur toute sa surface, le dessin, le nom, la phrase, la coche de celle qui est choisie.
function vignette(style, { t, look }) {
  const minis = style === 'vitrine' ? [vitrineMini(10, 62), vitrineMini(162, 54)] : [classicMini(10, 62), classicMini(162, 54)];
  return h('button', { type: 'button', class: 'an-look', 'aria-pressed': String(look.style === style),
    dataset: { act: 'look-style', style, fk: `ls:${style}` } },
    h('span', { class: 'an-look-chk', 'aria-hidden': 'true' }, icon('check')), h('span',
      { class: `an-look-pv${look.colors ? ' is-colors' : ''}`, 'aria-hidden': 'true' }, ...minis),
    h('span', { class: 'an-look-n' }, t(`an.look.${style}`)), h('span', { class: 'an-look-d' }, t(`an.look.${style}Sub`)));
}

export function lookTab(host) {
  const { t, draft } = host;
  const { look } = draft.config;
  const vitrine = look.style === 'vitrine';
  const why = t('an.look.needVitrine');
  const row = key => switchRow({ on: look[key], label: t(`an.look.${key}`), sub: vitrine ? t(`an.look.${key}Sub`) : why, fk: `lo:${key}`,
    data: { act: 'look-flag', key },
    disabled: !vitrine, title: vitrine ? '' : why });
  return h('div', { class: 'an-tabpanel an-obs' }, h('p', { class: 'an-set-help' }, t('an.look.help')), groupTitle(t('an.org.set.groupCards')),
    block(t('an.look.style'), t('an.look.styleSub'), h('div', { class: 'an-look-grid', role: 'group', 'aria-label': t('an.look.style') },
      ...LOOK_STYLES.map(style => vignette(style, { t, look })))),
    block(t('an.look.card'), t('an.look.cardSub'), ...FLAGS.map(row)), ...orgBlocks(host));
}

// ---------- les gestes ----------

const ACTS = Object.freeze({
  'look-style': (host, data) => {
    host.draft.config.look.style = LOOK_STYLES.includes(data.style) ? data.style : LOOK_STYLES[0];
    host.repaint();
    host.focus(`ls:${data.style}`);
  },
  'look-flag': (host, data) => {
    const { look } = host.draft.config;
    if (look.style !== 'vitrine' || !FLAGS.includes(data.key)) return; // grisé : la phrase de la case dit pourquoi
    look[data.key] = !look[data.key];
    host.repaint();
    host.focus(`lo:${data.key}`);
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

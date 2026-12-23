// Le commutateur à trois positions du dossier de la console de fichiers (retour du porteur du 23/12 : « un commutateur simple à trois positions : désactivé, la
// console suit l'explorateur, et vice versa »). Le même, au pied de la fenêtre et dans l'en-tête du panneau fixé : trois boutons côte à côte (le segment de la
// console, `cs-seg`), un seul enfoncé (`aria-pressed`, en trait et en gras, pas à la seule couleur). Devant la requête ou le script il est grisé, jamais
// caché : un clic dit pourquoi. Sous 520 px (la limite de l'explorateur) il n'y a pas la place de trois boutons au pied de la fenêtre : seule la position
// choisie reste, et un clic passe à la suivante (désactivé, l'explorateur suit, la console suit, désactivé…). Les positions et ce qu'elles font :
// js/console/shell-follow.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { FOLLOW_MODES } from './shell-follow.js';

const GLYPH = { off: 'minus', console: 'terminal', explorer: 'folder' };
const NARROW = '(max-width: 519px)'; // la même limite que css/console.css
// L'ordre du bouton unique : chaque pas ne fait sauter un dossier qu'à l'endroit où l'un des deux se met à suivre l'autre (désactivé -> l'explorateur suit : il
// va dans le dossier de la console ; l'explorateur suit -> la console suit : rien ne bouge ; la console suit -> désactivé : rien ne bouge).
const CYCLE = ['off', 'explorer', 'console'];

// opts : { t, win (la fenêtre du navigateur, pour savoir si la place manque), onPick(mode) (une position choisie), onGated(phrase) (un clic sur le grisé : la
//   raison) }. Rend { node, paint({ mode, disabled, why }), relocalize({ t }) } ; `paint` garde ce qu'on ne lui redit pas.
export function followSwitch(opts) {
  let t = opts.t;
  let state = { mode: 'console', disabled: false, why: '' };
  const narrow = () => { try { return Boolean(opts.win && opts.win.matchMedia(NARROW).matches); } catch { return false; } };
  const buttons = {};
  const caption = h('span', { class: 'cs-follow-cap' });
  const group = h('span', { class: 'cs-seg cs-follow-seg' });
  for (const mode of FOLLOW_MODES) {
    buttons[mode] = h('button', { type: 'button', class: 'cs-seg-b', 'aria-pressed': 'false', dataset: { follow: mode, fk: `follow-${mode}` } },
      icon(GLYPH[mode]), h('span', { class: 'cs-seg-t' }));
    group.append(buttons[mode]);
  }
  const node = h('span', { class: 'cs-follow', role: 'group', dataset: { fk: 'follow' } }, caption, group);

  const paint = next => {
    if (next) state = { ...state, ...next };
    node.setAttribute('aria-label', t('cs.follow.tip'));
    node.title = state.disabled ? state.why : t('cs.follow.tip');
    caption.textContent = t('cs.follow');
    for (const mode of FOLLOW_MODES) {
      const button = buttons[mode];
      button.querySelector('.cs-seg-t').textContent = t(`cs.follow.${mode}`);
      button.setAttribute('aria-label', t(`cs.follow.${mode}`));
      button.setAttribute('aria-pressed', String(state.mode === mode));
      button.setAttribute('aria-disabled', String(state.disabled));
      button.title = state.disabled ? state.why : `${t(`cs.follow.${mode}.tip`)}${state.mode === mode ? ` ${t('cs.follow.cycle')}` : ''}`;
    }
  };
  node.addEventListener('click', event => {
    const button = event.target.closest('[data-follow]');
    if (!button || !node.contains(button)) return;
    if (state.disabled) opts.onGated(state.why);
    else if (narrow()) opts.onPick(CYCLE[(CYCLE.indexOf(state.mode) + 1) % CYCLE.length]);
    else opts.onPick(button.dataset.follow);
  });
  paint();
  return { node, paint, relocalize: next => { t = next.t; paint(); } };
}

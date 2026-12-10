// La fenêtre « Langue » (contrats 5.4, point 23) : la ligne « Langue » du menu « Réglages » de l'explorateur, ouverte par-dessus l'app qui renvoie la personne
// vers GFS (« La langue se choisit dans GFS »). Trois choix, comme le sous-menu : « Comme Grist », Français, English. Un choix s'applique tout de suite
// (le contrôleur le retient et le fait suivre aux apps) ; la fenêtre se redit dans la langue qui vaut. Une fenêtre sur la base commune (js/ui/modal.js) :
// le titre et le pied restent en place. Rend une promesse réglée à sa fermeture (« Fermer » ou Échap).
//
// host : { container, inertTargets(), t() (la fonction de traduction qui vaut maintenant), language() -> { choice, grist }, choose(choix) }

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { LANGUAGE_NAMES } from './language.js';

const CHOICES = Object.freeze(['auto', 'fr', 'en']);

export function openLanguageWindow(host) {
  const radios = CHOICES.map(value => ({ value, input: h('input', { type: 'radio', name: 'lang', value, dataset: { fk: `lang:${value}` } }),
    label: h('span') }));
  const title = h('h2', { id: 'lang-title' });
  const text = h('p', { class: 'mod-count' });
  const close = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'lang-close' } });
  const section = h('section', { class: 'mod lang-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lang-title' },
    h('header', { class: 'mod-head' }, title, text),
    h('div', { class: 'mod-body' }, h('div', { role: 'radiogroup', 'aria-labelledby': 'lang-title' },
      ...radios.map(item => h('label', { class: 'rd' }, item.input, h('span', { class: 'rd-text' }, h('span', { class: 'rd-label' }, item.label)))))),
    h('footer', { class: 'mod-foot' }, close));
  // Les textes et le choix coché, dans la langue qui vaut (« Comme Grist » dit la langue que Grist donne).
  const paint = () => {
    const t = host.t();
    const { choice, grist } = host.language();
    title.textContent = t('lang.menu');
    text.textContent = t('lang.tip');
    close.textContent = t('mod.close');
    for (const item of radios) {
      item.input.checked = item.value === choice;
      item.label.textContent = item.value === 'auto' ? t('lang.auto', { name: LANGUAGE_NAMES[grist] }) : LANGUAGE_NAMES[item.value];
    }
  };
  paint();
  const modal = openModal({ container: host.container, section, inertTargets: host.inertTargets, first: radios.find(item => item.input.checked).input,
    cancel: null });
  section.addEventListener('change', ({ target }) => {
    if (target.name !== 'lang') return;
    host.choose(target.value);
    paint();
  });
  close.addEventListener('click', () => modal.done(null));
  return modal.result.then(() => undefined);
}

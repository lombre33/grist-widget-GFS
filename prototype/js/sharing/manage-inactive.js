// « Gérer les partages » tant que le partage n'est pas activé (23/12, planche PA-1 acceptée par le porteur ; contrats 11.7, point 13.i) : un seul écran, sans
// onglets, au lieu de quatre onglets qui disaient la même phrase. Ce que le partage apporte, le geste ici même (jamais une impasse, demande du 30/11), et
// les deux gestes qui marchent sans lui : la structure du document et les documents reliés. L'onglet demandé à l'ouverture est gardé (`ctx.tab`) : la fenêtre
// s'y rouvre une fois le partage activé.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { otherManageTab } from './manage-other-tab.js';

const button = (cls, fk, label, run, more = {}) => {
  const node = h('button', { type: 'button', class: cls, dataset: { fk }, ...more }, label);
  node.addEventListener('click', run);
  return node;
};

// Réserver (ou rouvrir) la structure : le même geste que dans « Options », grisé avec sa raison, jamais masqué.
function structureButton(ctx) {
  const { t, state: { structure } } = ctx;
  const can = Boolean(structure && structure.kind);
  const why = structure ? structure.why : 'rights.act.why.unreadable';
  const label = structure && structure.kind === 'open' ? t(structure.label) : t('manage.off.structure');
  return button('btn quiet', 'manage-structure', label, () => (can ? void ctx.structure() : ctx.say(t(why))),
    { 'aria-disabled': can ? null : 'true', title: t(can ? structure.hint : why) });
}

export function inactiveScreen(ctx) {
  const { t } = ctx;
  if (ctx.tab === 'other') {
    const back = button('btn sm', 'manage-off-back', [icon('chev-left'), t('manage.off.back')], () => ctx.go('groups'));
    return h('div', { class: 'mg-panel', role: 'region', 'aria-label': t('manage.tab.other') }, h('p', { class: 'sg-actions mg-back' }, back),
      otherManageTab(ctx));
  }
  const activate = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'manage-activate' } }, t('share.inactive.activate'));
  activate.addEventListener('click', () => void ctx.activate());
  const screen = emptyState({ glyph: 'users', title: t('manage.off.title'), text: t('manage.off.text'), actions: activate });
  screen.append(h('div', { class: 'empty-btns' }, structureButton(ctx),
    button('btn quiet', 'manage-off-other', t('manage.off.other'), () => ctx.go('other'))));
  return h('div', { class: 'mg-panel mg-off', role: 'region', 'aria-label': t('manage.title') }, screen);
}

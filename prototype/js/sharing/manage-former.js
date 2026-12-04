// La section « Anciens propriétaires » de l'onglet Options de « Gérer les partages » (défaut 6 de l'audit du 25/11, contrats 11.7, point 18) : le geste qui
// retire ce qu'une personne rétrogradée a donné, ou s'est donné, quand elle était propriétaire (js/sharing/former-owner.js). Grisé, jamais masqué, quand aucune
// ligne n'a été écrite en propriétaire ; la raison se lit dessous.

import { h } from '../ui/dom.js';
import { ownerAuthors } from './former-owner.js';

export function formerSection(ctx) {
  const { t, state } = ctx;
  const some = ownerAuthors(state.shareRows).length > 0;
  const button = h('button', { type: 'button', class: 'btn', 'aria-disabled': some ? null : 'true', dataset: { fk: 'manage-former' } },
    t('manage.options.former.button'));
  button.addEventListener('click', () => (some ? void ctx.former() : ctx.say(t('manage.options.former.none'))));
  return [h('div', { class: 'sec' }, t('manage.options.former')), h('p', { class: 'fine' }, t('manage.options.former.text')),
    h('p', { class: 'sg-actions' }, button), some ? null : h('p', { class: 'fine' }, t('manage.options.former.none'))];
}

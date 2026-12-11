// La section « Fichiers sans auteur » de l'onglet Options de « Gérer les partages » (11/12, contrats 11.7, point 13.p) : le geste qui attribue à la personne
// les fichiers que GFS n'a pas pu ranger à un auteur (js/sharing/authorless.js). Le clic dit tout seul s'il n'y en a aucun (jamais un bouton qui ne répond
// pas).

import { h } from '../ui/dom.js';

export function authorlessSection(ctx) {
  const { t } = ctx;
  const button = h('button', { type: 'button', class: 'btn', dataset: { fk: 'manage-authorless' } }, t('manage.options.authorless.button'));
  button.addEventListener('click', () => void ctx.authorless());
  return [h('div', { class: 'sec' }, t('manage.options.authorless')), h('p', { class: 'fine' }, t('manage.options.authorless.text')),
    h('p', { class: 'sg-actions' }, button)];
}

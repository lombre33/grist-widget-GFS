// Le menu du filtre de type de l'explorateur (js/explorer/explorer.js) : « Tous les types », puis un article par type présent dans la liste, avec son compte.
// Sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit.
//
// x : { opts (i18n), type (le filtre en cours), types (js/explorer/explorer-model.js, `typeChoices`), setType(valeur), anchor, host }

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openMenu } from '../ui/menu.js';

// Le bouton du filtre : le type choisi, avec son icône ; sans filtre, « Tous les types », que la rangée du haut écrit « Type » tant que le panneau est trop
// étroit pour le dire en entier sans couper le fil d'Ariane (css/explorer.css, 820 px ; le nom entier reste celui du bouton pour un lecteur d'écran).
export function paintTypeButton(button, choice, t) {
  const label = choice ? [h('span', { class: 'tyi', 'data-fam': choice.known ? choice.family : null }, icon(choice.icon)), choice.label] :
    [h('span', { class: 'ty-all' }, t('ex.allTypes')), h('span', { class: 'ty-short', 'aria-hidden': 'true' }, t('ex.type'))];
  button.replaceChildren(...label, icon('chev-down'));
}

export function openTypeMenu(x) {
  const { t } = x.opts.i18n;
  const items = [{ label: t('ex.allTypes'), icon: 'list', check: x.type === 'all', run: () => x.setType('all') }, '-',
    ...x.types.map(item => ({ label: `${item.label} (${item.count})`, icon: item.icon, family: item.known ? item.family : null, check: x.type === item.value,
      run: () => x.setType(item.value) }))];
  openMenu(x.anchor, items, { host: x.host, label: t('ex.typeFilter') });
}

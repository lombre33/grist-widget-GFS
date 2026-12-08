// Le menu du filtre de type de l'explorateur (js/explorer/explorer.js) : « Tous les types », puis un article par type présent dans la liste, avec son compte.
// Sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit.
//
// x : { opts (i18n), type (le filtre en cours), types (js/explorer/explorer-model.js, `typeChoices`), setType(valeur), anchor, host }

import { openMenu } from '../ui/menu.js';

export function openTypeMenu(x) {
  const { t } = x.opts.i18n;
  const items = [{ label: t('ex.allTypes'), icon: 'list', check: x.type === 'all', run: () => x.setType('all') }, '-',
    ...x.types.map(item => ({ label: `${item.label} (${item.count})`, icon: item.icon, family: item.known ? item.family : null, check: x.type === item.value,
      run: () => x.setType(item.value) }))];
  openMenu(x.anchor, items, { host: x.host, label: t('ex.typeFilter') });
}

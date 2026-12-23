// Le point rouge de « Réglages » : il reste des points de sécurité à régler (js/apps/security-points.js, comptés par le contrôleur). Le même sur la barre des
// modules de l'explorateur (js/explorer/explorer-view.js) et sur la barre posée sur une app (js/shell/dock.js). La couleur ne le dit pas seule : le nom du
// bouton et son info-bulle disent le nombre, et la ligne « Sécurité… » du menu le redit. Le nombre reste sur le bouton (`data-risk`) : un bouton réécrit dans
// une autre langue le retrouve (`riskOf`).

import { h } from '../ui/dom.js';

export const riskOf = button => Number(button.dataset.risk) || 0;

// button : le bouton « Réglages », déjà dessiné ; count : les points à régler (0 : pas de point, le nom d'avant) ; t.
export function markRisk(button, count, t) {
  const tip = count > 0 ? t('set.tipRisk', { n: count }) : t('set.tip');
  const dot = [...button.children].find(node => node.className === 'risk-dot');
  if (dot) dot.remove();
  if (count > 0) {
    button.dataset.risk = String(count);
    button.append(h('span', { class: 'risk-dot', 'aria-hidden': 'true' }));
  } else delete button.dataset.risk;
  button.title = tip;
  button.setAttribute('aria-label', tip);
}

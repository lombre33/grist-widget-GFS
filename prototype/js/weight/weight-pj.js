// La case « pièces jointes » de la fenêtre « Poids du document » (23/12). Elle était dans le pied de l'explorateur (« + pièces jointes », 25/11) et l'a quitté
// pour qu'il tienne sur une ligne : le total du pied se lit d'un coup d'œil, et ce qu'il compte se règle ici, dans la fenêtre qu'un clic sur lui ouvre. Cochée
// de départ (demande du porteur, 25/11) : le total ajoute au poids de la liste les pièces jointes du document qui ne sont pas des fichiers de l'explorateur.
//
// Grisée, jamais masquée, quand GFS ne peut pas lire les pièces jointes : la raison est écrite sous la case, sans attendre un clic. `aria-disabled` et non
// `disabled` : une case désactivée ne reçoit ni le clavier ni le clic, et sa raison ne se lirait plus.
//
// box : la case de l'explorateur (js/explorer/explorer-pj.js) : facts() rend { on, ready, busy, bytes, grey }, toggle(cochée) rend la raison du grisé ou null,
//   watch(écouteur) rend de quoi ne plus écouter.

import { h } from '../ui/dom.js';

// Ce que la case fait au total, en une phrase : la raison du grisé, la lecture en cours, le total avec les pièces, ou « sans ».
function stateText({ t, show, list }, pj) {
  if (pj.grey) return pj.grey;
  if (!pj.on) return t('wd.pjOff');
  return pj.ready ? t('wd.estimatePj', { total: show(list + pj.bytes) }) : t('weight.pjLoading');
}

// opts : { t, show(octets), list (octets : ce que la liste montre), box }. Rend { nodes (la case et sa phrase), stop() (la fenêtre se ferme) }.
export function pjChoice(opts) {
  const { t, box } = opts;
  const input = h('input', { type: 'checkbox', dataset: { fk: 'weight-pj' } });
  const label = h('label', { class: 'wd-pj', title: t('weight.pjTip') }, input, h('span', null, t('wd.pj')));
  const state = h('p', { class: 'wd-lead wd-pj-state', role: 'status', 'aria-live': 'polite' });
  const paint = () => {
    const pj = box.facts();
    input.checked = pj.on;
    input.setAttribute('aria-disabled', String(Boolean(pj.grey)));
    label.classList.toggle('is-grey', Boolean(pj.grey));
    state.textContent = stateText(opts, pj);
  };
  // Grisée, le clic ne coche rien (la raison est déjà sous la case).
  input.addEventListener('click', event => {
    if (box.toggle(input.checked)) event.preventDefault();
    paint();
  });
  paint();
  return { nodes: [label, state], stop: box.watch(paint) };
}

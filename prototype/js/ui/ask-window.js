// Une question à la personne, dans une fenêtre du widget (charte : jamais `confirm()`), sur la base commune des fenêtres (js/ui/modal.js) : le titre et les
// boutons restent en place, Tab reste dans ses boutons. La promesse vaut `true` pour le bouton principal, `false` pour « Annuler » ou Échap (un clic hors de la
// fenêtre ne la ferme pas). Sans `cancelLabel`, la fenêtre n'a que son bouton, neutre (un compte rendu) ; `items` ajoute une liste sous le message, `note`
// une phrase sous la liste. `safeFirst` donne le clavier à « Annuler » : ce qu'on n'accorde pas d'un Entrée distrait (ouvrir des données au public).

import { h } from './dom.js';
import { openModal } from './modal.js';

// opts : { container, title, message, items?, note?, confirmLabel, cancelLabel?, safeFirst?, inertTargets() -> [élément] }
export function ask({ container, title, message, items = [], note = '', confirmLabel, cancelLabel = null, safeFirst = false, inertTargets }) {
  const no = cancelLabel ? h('button', { type: 'button', class: 'btn', dataset: { fk: 'ask-no' } }, cancelLabel) : null;
  // Le bleu va à l'action : un compte rendu (sans « Annuler ») n'a que son bouton qui ferme, neutre comme tout « Fermer » (23/12, contrats 6.4 point 46).
  const yes = h('button', { type: 'button', class: no ? 'btn primary' : 'btn', dataset: { fk: 'ask-yes' } }, confirmLabel);
  const list = items.length ? [h('ul', { class: 'ask-items' }, ...items.map(item => h('li', {}, item)))] : [];
  const section = h('section', { class: 'mod ask', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'ask-title',
    'aria-describedby': message ? 'ask-text' : false },
    h('header', { class: 'mod-head' }, h('h2', { id: 'ask-title' }, title)),
    h('div', { class: 'ask-body' }, ...(message ? [h('p', { id: 'ask-text' }, message)] : []), ...list, ...(note ? [h('p', { class: 'ask-note' }, note)] : [])),
    h('footer', { class: 'mod-foot ask-foot' }, ...(no ? [no] : []), yes));
  const { done, result } = openModal({ container, section, inertTargets, first: safeFirst && no ? no : yes, cancel: false });
  yes.addEventListener('click', () => done(true));
  if (no) no.addEventListener('click', () => done(false));
  return result;
}

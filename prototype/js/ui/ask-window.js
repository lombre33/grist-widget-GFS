// Une question à la personne, dans une fenêtre du widget (charte : jamais `confirm()`), sur la base commune des fenêtres (js/ui/modal.js) : le titre et les
// boutons restent en place, Tab reste dans ses boutons. La promesse vaut `true` pour le bouton principal, `false` pour « Annuler » ou Échap (un clic hors de la
// fenêtre ne la ferme pas). Sans `cancelLabel`, la fenêtre n'a que son bouton, neutre (un compte rendu) ; `items` ajoute une liste sous le message, `note`
// une phrase sous la liste. `safeFirst` donne le clavier à « Annuler » : ce qu'on n'accorde pas d'un Entrée distrait (ouvrir des données au public).
// `address` ({ before, host, after }) : une adresse que « oui » ouvre, en entier, le nom du site en gras (la porte « ouvrir le lien », js/shell/link-door.js) ;
// `confirmDelay` (ms) : « oui » ne répond qu'après ce délai (un double clic ne confirme pas) ; `abort` (AbortSignal) : la fenêtre se ferme sur « non ».
// `tables` (js/ui/ask-tables.js) : les tables que « oui » crée, une ligne à puce par table, son nom puis son rôle ; `tablesLead` les annonce quand une liste
// d'effets les précède. `details` : ce qui n'aide pas à décider, replié sous son mot.

import { h } from './dom.js';
import { openModal } from './modal.js';
import { foldedDetails, paragraph, tableList } from './table-list.js';

// Les réponses : « oui » après son délai (grisé jusque-là, `aria-disabled` : le clavier l'atteint), « non », et la fermeture sur `abort`.
function wireAnswer({ yes, no, done, confirmDelay, abort }) {
  if (confirmDelay > 0) {
    yes.setAttribute('aria-disabled', 'true');
    setTimeout(() => yes.removeAttribute('aria-disabled'), confirmDelay);
  }
  yes.addEventListener('click', () => { if (yes.getAttribute('aria-disabled') !== 'true') done(true); });
  if (no) no.addEventListener('click', () => done(false));
  if (abort) abort.addEventListener('abort', () => done(false));
}

const addressBlock = ({ before, host, after }) => [h('p', { class: 'ask-address', dir: 'ltr', dataset: { fk: 'ask-address' } }, before, h('b', {}, host),
  after)];

// opts : { container, title, message, address?, items?, tables? ([{ name, role }]), tablesLead?, note?, details? ({ label, text : un texte, ou une liste de
//   textes et de { text, tables } }),
//   confirmLabel, cancelLabel?, safeFirst?, confirmDelay?, abort?, inertTargets() -> [élément] }
export function ask({ container, title, message, address = null, items = [], tables = [], tablesLead = '', note = '', details = null, confirmLabel,
  cancelLabel = null, safeFirst = false, confirmDelay = 0, abort = null, inertTargets }) {
  const no = cancelLabel ? h('button', { type: 'button', class: 'btn', dataset: { fk: 'ask-no' } }, cancelLabel) : null;
  // Le bleu va à l'action : un compte rendu (sans « Annuler ») n'a que son bouton qui ferme, neutre comme tout « Fermer » (23/12, contrats 6.4 point 46).
  const yes = h('button', { type: 'button', class: no ? 'btn primary' : 'btn', dataset: { fk: 'ask-yes' } }, confirmLabel);
  const list = items.length ? [h('ul', { class: 'ask-items' }, ...items.map(item => h('li', {}, item)))] : [];
  const { lang } = container.ownerDocument.documentElement;
  const created = tables.length ? [...paragraph(tablesLead, { class: 'ask-lead' }), tableList(tables, lang)] : [];
  const more = details ? [foldedDetails(details, lang)] : [];
  const section = h('section', { class: 'mod ask', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'ask-title',
    'aria-describedby': message ? 'ask-text' : false },
    h('header', { class: 'mod-head' }, h('h2', { id: 'ask-title' }, title)),
    h('div', { class: 'ask-body' }, ...paragraph(message, { id: 'ask-text' }), ...(address ? addressBlock(address) : []), ...list, ...created,
      ...paragraph(note, { class: 'ask-note' }), ...more),
    h('footer', { class: 'mod-foot ask-foot' }, ...(no ? [no] : []), yes));
  const { done, result } = openModal({ container, section, inertTargets, first: safeFirst && no ? no : yes, cancel: false });
  wireAnswer({ yes, no, done, confirmDelay, abort });
  return result;
}

// La fenêtre « Adresses à autoriser » (réglages ; demande du porteur du 23/12, choix « liste + fenêtre ») : ce que le service informatique d'un client qui
// filtre les sorties du réseau doit laisser passer, dans deux blocs (à autoriser ; seulement si la fonction est utilisée), une adresse par ligne avec ce
// qu'elle sert à faire, et un bouton qui copie la liste en texte. Les lignes viennent du kit (kit/js/adresses.js) et de l'installation
// (js/apps/addresses-model.js) ; ici, le dessin seulement. Sur la base commune des fenêtres
// (js/ui/modal.js) : le titre et les boutons restent en place, le contenu défile. Rien ne s'écrit nulle part.
// Jamais d'impasse : si le navigateur refuse la copie (un cadre sans le droit du presse-papiers), la liste s'affiche en texte sélectionné, à copier à la main.
// Le retour d'une copie réussie est
// dans le pied (toujours visible : le contenu défile) ; celui d'un échec, au-dessus du texte, qu'on fait défiler jusqu'à l'écran.

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { addressRows, addressesText } from './addresses-model.js';

const rowNode = (t, row) => h('li', { class: 'ad-row', dataset: { id: row.id } },
  h('span', { class: 'ad-hosts' }, ...row.hosts.map(host => h('code', null, host))), h('span', { class: 'ad-what' }, t(`addr.what.${row.id}`)));

const sectionNode = (t, key, list) => (list.length
  ? h('section', { class: 'ad-sec' }, h('h3', null, t(key)), h('ul', { class: 'ad-list' }, ...list.map(row => rowNode(t, row))))
  : null);

// Copie `text` dans le presse-papiers : l'API du navigateur d'abord, puis le champ sélectionné (`execCommand`) ; rend vrai si l'un des deux a réussi.
async function copyText(text, field) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* le cadre n'a pas ce droit : on essaie le champ */ }
  field.hidden = false;
  field.value = text;
  field.focus();
  field.select();
  try { return field.ownerDocument.execCommand('copy'); } catch { return false; }
}

// opts : { container, t, inertTargets() -> [élément], origin (l'adresse de la page), gristBase (l'adresse du serveur Grist du document, ou null) }. Rend la
//   promesse de la fermeture.
export function openAddresses({ container, t, inertTargets, origin, gristBase = null }) {
  const rows = addressRows({ origin, gristBase });
  const text = addressesText(rows, t);
  const state = h('p', { class: 'ad-state', role: 'alert', hidden: true });
  const done_ = h('p', { class: 'mod-note ad-ok', role: 'status', 'aria-live': 'polite' });
  const field = h('textarea', { class: 'ad-field', readonly: true, rows: 8, hidden: true, 'aria-label': t('addr.field') });
  const copy = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'addr-copy' } }, t('addr.copy'));
  const close = h('button', { type: 'button', class: 'btn', dataset: { fk: 'addr-close' } }, t('addr.close'));
  const body = h('div', { class: 'ask-body ad-body' }, h('p', { class: 'ad-lead' }, t('addr.intro')),
    sectionNode(t, 'addr.sec.must', rows.must), sectionNode(t, 'addr.sec.optional', rows.optional), state, field);
  const dialog = h('section', { class: 'mod ad', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ad-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'ad-title' }, t('addr.title'))),
    body, h('footer', { class: 'mod-foot' }, done_, copy, close));
  const { done, result } = openModal({ container, section: dialog, inertTargets, first: copy, cancel: null });
  close.addEventListener('click', () => done(null));
  copy.addEventListener('click', async () => {
    const copied = await copyText(text, field);
    field.hidden = copied;
    state.hidden = copied;
    done_.textContent = copied ? t('addr.copied') : '';
    if (copied) return;
    state.textContent = t('addr.copy.failed');
    field.scrollIntoView({ block: 'nearest' });
  });
  return result;
}

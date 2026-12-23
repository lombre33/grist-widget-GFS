// « Accès d'une personne », lot 3 : la rangée du bas de l'onglet « Personnes » (22/12 ; contrats 11.7, point 13.s) : « Tout transférer à… », « Retirer tous ses
// accès… » et « Dernières reprises (N) ». Grisés avec leur raison, jamais masqués : un administrateur du document ou d'un espace n'écrit ni l'auteur des
// fichiers ni le rangement de « Moi »
// (mesuré : propriétaires seuls). Ce que chaque geste fait est dans js/sharing/transfer-control.js ; la question et l'aperçu dans
//   js/sharing/transfer-window.js.
// `ctx` : celui de la fenêtre : `t`, `state`, `view`, `say`, `transfer(mode)`, `openReprises()`.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { gesture } from './people-buttons.js';

export function transferRow(ctx, view) {
  const { t, state } = ctx;
  const owners = state.owner === true;
  const why = owners ? null : t('people.why.transferOwners');
  const count = (view.reprises || []).length;
  return [h('div', { class: 'sec' }, t('people.transfer')), h('p', { class: 'fine' }, t('people.transfer.note')),
    h('p', { class: 'sg-actions pp-transfer' },
      gesture(ctx, 'people-transfer', t('people.btn.transfer'), { why, glyph: 'move', run: () => ctx.transfer('transfer') }),
      gesture(ctx, 'people-retire-all', t('people.btn.retire'), { why, glyph: 'trash', run: () => ctx.transfer('remove') }),
      gesture(ctx, 'people-reprises', t('people.btn.reprises', { n: count }), { why: owners ? (count ? null : t('people.why.noReprise')) : why, glyph: 'undo',
        run: () => ctx.openReprises() }))];
}

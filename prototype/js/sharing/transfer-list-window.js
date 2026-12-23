// « Accès d'une personne », lot 3 : « Dernières reprises (N) » (22/12). Les dix dernières reprises que le document garde (js/sharing/transfer-undo.js), la plus
// récente d'abord, chacune avec « Annuler cette reprise » : la question et l'écriture sont celles de js/sharing/transfer-control.js `undo`, ici on ne fait que
// les montrer. Sur la base des fenêtres à étapes (js/sharing/steps-window.js).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, openSteps } from './steps-window.js';

// opts : { container, inertTargets, t, locale, items (les reprises lues), when(date ISO) (l'heure dite), undo(reprise) → null (renoncé) | { ok, restored,
//   skipped, message? },
//   reload() → les reprises relues }. Rend la promesse de la fermeture : true quand une reprise a été annulée, null sinon.
export function openReprises(opts) {
  const { t } = opts;
  const steps = openSteps({ container: opts.container, t, inertTargets: opts.inertTargets, title: t('transfer.list.title'), sub: '',
    foot: t('transfer.list.sub'),
    errorText: error => String((error && error.message) || error).slice(0, 160) });
  let items = opts.items;
  let wrote = false;
  const list = h('ul', { class: 'rt-list sg-list', dataset: { fk: 'transfer-list' } });
  const close = button('transfer-list-close', t('transfer.done.close'), true);
  close.addEventListener('click', () => steps.done(wrote ? true : null));

  const rowOf = (item, index) => {
    const text = t(item.mode === 'remove' ? 'transfer.list.row.remove' : 'transfer.list.row',
      { from: item.from, to: item.to, n: item.n, when: opts.when(item.at) });
    const undo = steps.go(button(`reprise-undo-${index}`, t('transfer.list.undo')), async () => {
      const answer = await opts.undo(item);
      undo.setAttribute('aria-disabled', 'false');
      if (!answer) return;
      if (!answer.ok) { steps.say(t('transfer.failed', { message: answer.message || '' })); return; }
      wrote = true;
      items = (await opts.reload()) || [];
      draw();
      steps.say([t('transfer.undone.lead', { n: answer.restored }), answer.skipped ? t('transfer.undone.skipped', { n: answer.skipped }) :
        ''].filter(Boolean).join(' '));
    });
    return h('li', { class: 'rr', dataset: { fk: `reprise-${index}` } }, icon('undo', 'big'), h('span', { class: 'nm' }, h('b', null, text)),
      h('span', { class: 'pp-acts' }, undo));
  };
  const draw = () => list.replaceChildren(...(items.length ? items.map(rowOf) : [h('li', { class: 'rt-none', dataset: { fk: 'transfer-list-empty' } },
    t('transfer.list.empty'))]));

  steps.show({ body: h('div', { class: 'rt-content' }, list), buttons: [close], first: 'transfer-list-close' });
  draw();
  return steps.result.then(value => (value || wrote ? true : null));
}

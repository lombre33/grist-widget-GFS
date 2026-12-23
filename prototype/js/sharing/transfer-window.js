// « Accès d'une personne », lot 3 : la fenêtre de « Tout transférer à… » et de « Retirer tous ses accès… » (22/12 ; maquette approuvée : un aperçu avant, une
// seule écriture, un compte rendu relu dans Grist, un retour en arrière). Sur la base des fenêtres à étapes (js/sharing/steps-window.js : titre et boutons
// fixes). Elle ne lit ni n'écrit rien : `opts.plan(choix)` rend le plan d'à présent (js/sharing/transfer-plan.js), `opts.commit(plan, choix)` l'écrit
// (js/sharing/transfer-control.js) et `opts.undo()` revient en arrière. Un clic sur le voile ne ferme rien ; « Annuler » et Échap ferment sans rien écrire.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { button, openSteps } from './steps-window.js';
import { previewNodes, statsLines } from './transfer-report.js';

const sec = text => h('div', { class: 'sec' }, text);
const lead = (kind, text) => h('p', { class: 'so-lead' }, icon(kind), h('span', null, text));

function timeText(locale) {
  try { return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date()); } catch (error) { return ''; }
}

// opts : { container, inertTargets, t, locale, ctx: { mode ('transfer' | 'remove'), from, to }, handRules (les tables de règles écrites à la main qui citent la
//   personne),
//   label(ligne) (le nom d'une cible), plan({ files, given }), commit(plan, choix) → { ok, stale?, message?, at, kept, total, before, after }, undo() → { ok,
//   restored, skipped,
//   message? }, maxSteps }. Rend la promesse de la fermeture : true quand quelque chose a été écrit ou défait (la fenêtre « Personnes » se relit), null sinon.
export function openTransfer(opts) {
  const { t } = opts;
  const remove = opts.ctx.mode === 'remove';
  const { from, to } = opts.ctx;
  const ctx = { t, label: opts.label, from, to };
  const steps = openSteps({ container: opts.container, t, inertTargets: opts.inertTargets, title: t(remove ? 'transfer.title.remove' : 'transfer.title'),
    sub: t(remove ? 'transfer.sub.remove' : 'transfer.sub', { from, to }), foot: t('transfer.foot'),
    errorText: error => String((error && error.message) || error).slice(0, 160) });
  const state = { options: { files: !remove, given: 'keep' }, plan: null, wrote: false };
  const host = h('div', { class: 'rt-content', dataset: { fk: 'transfer-preview' } });
  const write = button('transfer-write', '', true);
  const close = button('transfer-close', t('transfer.done.close'), true);
  close.addEventListener('click', () => steps.done(true));
  const enable = () => write.setAttribute('aria-disabled', state.plan && state.plan.ok ? 'false' : 'true');

  // L'aperçu : redessiné quand une case change (le plan est recalculé, rien n'est relu) ; le clavier revient sur la case touchée.
  const draw = focus => {
    const plan = opts.plan(state.options);
    state.plan = plan;
    const view = previewNodes({ ctx, plan, full: remove ? plan : opts.plan({ ...state.options, files: true }), options: state.options, remove,
      handRules: opts.handRules });
    host.replaceChildren(...view.nodes);
    if (view.files) view.files.check.addEventListener('change', () => { state.options.files = view.files.check.checked; draw('transfer-files'); });
    for (const radio of view.given ? view.given.radios : []) {
      radio.input.addEventListener('change', () => { state.options.given = radio.mode; draw(`transfer-given-${radio.mode}`); });
    }
    write.textContent = t('transfer.write', { n: plan.total || 0 });
    enable();
    steps.say(!plan.ok ? t('transfer.none') : (plan.steps.length > opts.maxSteps ? t('transfer.foot.nokeep') : t('transfer.foot')));
    const target = focus && host.querySelector(`[data-fk="${focus}"]`);
    if (target) target.focus({ preventScroll: true });
  };

  const writeNow = async () => {
    steps.say(t('transfer.working'));
    const answer = await opts.commit(state.plan, state.options);
    if (answer.stale) { draw(); steps.say(t('transfer.stale')); return; }
    if (!answer.ok) { steps.say(t('transfer.failed', { message: answer.message || '' })); enable(); return; }
    state.wrote = true;
    showDone(answer);
  };

  const undoNow = async () => {
    const answer = await opts.undo();
    if (!answer || !answer.ok) {
      steps.say(t('transfer.failed', { message: (answer && answer.message) || '' })); undo.setAttribute('aria-disabled', 'false'); return; }
    steps.show({ body: h('div', { class: 'rt-content', dataset: { fk: 'transfer-undone' } }, sec(t('transfer.undone.title')),
      lead('check', t('transfer.undone.lead', { n: answer.restored })),
      ...(answer.skipped ? [h('p', { class: 'fine' }, t('transfer.undone.skipped', { n: answer.skipped }))] : [])), buttons: [close], first: 'transfer-close',
        foot: t('transfer.undone.title') });
  };
  const undo = steps.go(button('transfer-undo', t('transfer.done.undo')), undoNow);

  // Le compte rendu : ce qui a été relu dans Grist (avant → après), ce qui reste à faire ailleurs, le retour en arrière.
  function showDone(answer) {
    const elsewhere = state.plan.sections.groups.elsewhere.map(item => `« ${item.name} »`).join(', ');
    steps.show({ body: h('div', { class: 'rt-content', dataset: { fk: 'transfer-done' } }, sec(t('transfer.done.title')),
      lead('check', t('transfer.done.lead', { n: answer.total, time: timeText(opts.locale) })), ...statsLines(ctx, answer),
      ...(elsewhere ? [h('p', { class: 'fine' }, t('transfer.done.elsewhere', { names: elsewhere }))] : []),
      ...(answer.kept ? [] : [h('p', { class: 'so-beta', role: 'note', dataset: { fk: 'transfer-nokeep' } }, icon('warning'),
        h('span', null, t('transfer.done.nokeep')))])),
    buttons: answer.kept ? [undo, close] : [close], first: 'transfer-close', foot: t('transfer.done.title') });
  }

  steps.show({ body: host, buttons: [steps.cancelButton(), steps.go(write, writeNow, () => !state.plan || !state.plan.ok)], first: 'so-cancel' });
  draw();
  return steps.result.then(value => (value || state.wrote ? true : null));
}

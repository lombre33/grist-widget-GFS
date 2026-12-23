// La case « pièces jointes » de la fenêtre « Poids du document » (js/weight/weight-pj.js, 23/12 : elle a quitté le pied de l'explorateur, qui tient sur une ligne). Un DOM de poche remplace celui du navigateur
// (le texte, les attributs, les écouteurs) ; l'aspect, la souris et le clavier se mesurent dans le vrai Grist (labo/run-poids.mjs, section 6) et sous Firefox (test/pieces-jointes-firefox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { pjChoice } = await import('../js/weight/weight-pj.js');
const { buildWeightView } = await import('../js/weight/weight-window.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const show = bytes => `${bytes} o`;

// Une case d'essai : son état se change à la main, `toggle` note ce qu'on lui demande, `watch` garde les écouteurs.
function fakeBox(start = {}) {
  const state = { on: true, ready: true, busy: false, bytes: 300, count: 2, grey: '', ...start };
  const asked = [];
  const watchers = new Set();
  return { state, asked, watchers,
    facts: () => ({ ...state, on: state.on && !state.grey }),
    toggle: checked => { asked.push(checked); if (state.grey) return state.grey; state.on = checked; return null; },
    watch: listener => { watchers.add(listener); return () => { watchers.delete(listener); }; } };
}
const parts = choice => { const [label, state] = choice.nodes; return { label, input: label.elements[0], text: label.elements[1].textContent, state: state.textContent }; };
// Un clic sur la case : le navigateur change `checked` avant d'appeler l'écouteur ; `prevented` dit si l'écouteur a refusé le clic.
const click = input => { const event = { prevented: false, preventDefault() { this.prevented = true; } }; input.checked = !input.checked; for (const fn of input.listeners.click) fn(event); return event.prevented; };

test('cochée et lue : la case est cochée et dit le total avec les pièces jointes ; son nom et son infobulle sont ceux des tables de textes', () => {
  const box = fakeBox();
  const one = parts(pjChoice({ t, show, list: 1000, box }));
  assert.equal(one.text, t('wd.pj'));
  assert.equal(one.label.attrs.title, t('weight.pjTip'));
  assert.deepEqual([one.input.checked, one.input.attrs['aria-disabled'], one.label.classList.contains('is-grey')], [true, 'false', false]);
  assert.equal(one.state, t('wd.estimatePj', { total: '1300 o' }));
});

test('cochée, la lecture en cours : la phrase dit que les pièces jointes se lisent ; la réponse arrivée, la fenêtre prévenue dit le total', () => {
  const box = fakeBox({ ready: false, busy: true, bytes: 0 });
  const choice = pjChoice({ t, show, list: 1000, box });
  assert.equal(parts(choice).state, t('weight.pjLoading'));
  Object.assign(box.state, { ready: true, busy: false, bytes: 450 });
  for (const listener of box.watchers) listener();
  assert.equal(parts(choice).state, t('wd.estimatePj', { total: '1450 o' }));
});

test('un clic décoche : la case de l\'explorateur le reçoit, la phrase dit que le total ne compte plus les pièces jointes ; un second clic recoche', () => {
  const box = fakeBox();
  const choice = pjChoice({ t, show, list: 1000, box });
  const { input } = parts(choice);
  assert.equal(click(input), false, 'le clic n\'est pas refusé');
  assert.deepEqual([box.asked, input.checked, parts(choice).state], [[false], false, t('wd.pjOff')]);
  click(input);
  assert.deepEqual([box.asked, input.checked, parts(choice).state], [[false, true], true, t('wd.estimatePj', { total: '1300 o' })]);
});

test('grisée, jamais masquée : la raison est écrite sous la case sans attendre un clic ; le clic ne coche rien (`aria-disabled`, pas `disabled` : la case garde le clavier)', () => {
  const box = fakeBox({ grey: 'Cette fenêtre ne peut pas lire les pièces jointes du document.' });
  const choice = pjChoice({ t, show, list: 1000, box });
  const one = parts(choice);
  assert.deepEqual([one.input.checked, one.input.attrs['aria-disabled'], one.label.classList.contains('is-grey'), one.input.attrs.disabled], [false, 'true', true, undefined]);
  assert.equal(one.state, box.state.grey);
  assert.equal(click(one.input), true, 'le clic est refusé : la case reste décochée');
  assert.equal(parts(choice).state, box.state.grey);
});

test('`stop` : la fenêtre fermée n\'écoute plus la case', () => {
  const box = fakeBox();
  const choice = pjChoice({ t, show, list: 1000, box });
  assert.equal(box.watchers.size, 1);
  choice.stop();
  assert.equal(box.watchers.size, 0);
});

test('la fenêtre « Poids du document » porte la case quand l\'explorateur la lui donne, sous « Ce que la liste montre » ; sans elle, la phrase d\'avant', () => {
  const texts = node => (typeof node === 'string' ? [] : [node.className, ...node.children.flatMap(texts)]);
  const box = fakeBox();
  const withBox = buildWeightView({ t, locale: 'fr', estimate: { list: 1000, box } });
  const classes = texts(withBox.root);
  assert.ok(classes.indexOf('wd-pj') > classes.indexOf('wd-lead') && classes.indexOf('wd-pj') < classes.indexOf('wd-sec wd-exact'), classes.join(' | '));
  assert.equal(box.watchers.size, 1);
  withBox.stop();
  assert.equal(box.watchers.size, 0, 'la fenêtre fermée rend la case');
  const without = buildWeightView({ t, locale: 'fr', estimate: { list: 1000, pj: { bytes: 24 } } });
  assert.equal(texts(without.root).includes('wd-pj'), false);
  assert.ok(without.root.textContent.includes(t('wd.estimatePj', { total: '1 000 o' }).split(':')[0]), without.root.textContent);
  assert.doesNotThrow(() => without.stop());
});

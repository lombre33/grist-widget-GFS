// La garde « saisie en cours » des fenêtres (js/ui/leave-guard.js ; audit du 15/12, défaut n° 1 : Échap perdait le texte tapé sans rien demander) : sans saisie la sortie est libre, avec saisie la question est posée une
// fois, avec « Continuer la saisie » sous le clavier, et la fenêtre ne part que sur « Abandonner ». Les fenêtres elles-mêmes, à la vraie touche, se mesurent sous Firefox (test/saisie-echap-firefox.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leaveGuard } from '../js/ui/leave-guard.js';
import { createI18n } from '../js/i18n/i18n.js';

const later = () => new Promise(resolve => setTimeout(resolve, 0));

// Une fenêtre factice : `typed` dit si elle a de la saisie, `answers` la réponse de la personne (rendue quand `reply(oui|non)` est appelée), `asked` ce qu'on lui a montré.
function windowWith({ typed = false, busy = false, language = 'fr' } = {}) {
  const { t } = createI18n(language);
  const state = { typed, busy, asked: [], closed: 0, reply: null };
  const question = opts => new Promise(resolve => { state.asked.push(opts); state.reply = resolve; });
  const guard = leaveGuard({ container: 'conteneur', inertTargets: () => [], t, dirty: () => state.typed, busy: () => state.busy, question });
  return { state, guard, t, leave: () => { state.closed += 1; } };
}

test('sans saisie, la sortie est libre : rien n\'est demandé, la fenêtre se ferme comme avant', () => {
  const { state, guard, leave } = windowWith();
  assert.equal(guard.hold(leave), false, 'Échap : la base ferme la fenêtre elle-même');
  guard.request(leave);
  assert.equal(state.closed, 1, 'un bouton de sortie ferme tout de suite');
  assert.equal(state.asked.length, 0);
});

test('avec saisie, la sortie est retenue et la question est posée : le clavier sur « Continuer la saisie », jamais sur « Abandonner »', async () => {
  const { state, guard, t, leave } = windowWith({ typed: true });
  assert.equal(guard.hold(leave), true);
  assert.equal(state.asked.length, 1);
  const [asked] = state.asked;
  assert.equal(asked.safeFirst, true, 'le bouton sous Entrée est celui qui ne perd rien');
  assert.equal(asked.confirmLabel, t('leave.yes'));
  assert.equal(asked.cancelLabel, t('leave.no'));
  assert.deepEqual([asked.title, asked.message], [t('leave.title'), t('leave.text')]);
  assert.equal(asked.container, 'conteneur');
  assert.equal(state.closed, 0, 'rien ne se ferme avant la réponse');
});

test('« Continuer la saisie » (ou Échap dans la question) ne ferme rien ; « Abandonner » ferme une fois', async () => {
  const stay = windowWith({ typed: true });
  stay.guard.request(stay.leave);
  stay.state.reply(false);
  await later();
  assert.equal(stay.state.closed, 0);
  assert.equal(stay.guard.asking, false, 'la question suivante pourra se poser');

  const go = windowWith({ typed: true });
  go.guard.request(go.leave);
  go.state.reply(true);
  await later();
  assert.equal(go.state.closed, 1);
});

test('la question ne se pose qu\'une fois à la fois, même si la personne sort de deux façons', async () => {
  const { state, guard, leave } = windowWith({ typed: true });
  assert.equal(guard.hold(leave), true);
  assert.equal(guard.asking, true);
  assert.equal(guard.hold(leave), true, 'une seconde sortie pendant la question est retenue aussi');
  guard.request(leave);
  assert.equal(state.asked.length, 1);
  state.reply(true);
  await later();
  assert.equal(state.closed, 1, 'une seule fermeture');
});

test('pendant une écriture, rien ne se quitte et rien n\'est demandé (la fenêtre rend la main quand elle a fini)', () => {
  for (const typed of [true, false]) {
    const { state, guard, leave } = windowWith({ typed, busy: true });
    assert.equal(guard.hold(leave), true);
    guard.request(leave);
    assert.deepEqual([state.closed, state.asked.length], [0, 0]);
  }
});

test('la saisie est relue à chaque sortie : taper puis tout effacer rend la sortie libre', () => {
  const { state, guard, leave } = windowWith({ typed: true });
  state.typed = false;
  assert.equal(guard.hold(leave), false);
});

test('les textes de la question existent dans les deux langues, au vouvoiement', () => {
  for (const language of ['fr', 'en']) {
    const { t } = createI18n(language);
    for (const key of ['leave.title', 'leave.text', 'leave.yes', 'leave.no']) assert.notEqual(t(key), key, `${key} manque en ${language}`);
  }
  assert.match(createI18n('fr').t('leave.text'), /vous avez saisi/);
});

// Les trois questions « Abandonner ? » qui existaient avant la garde commune (le guide, « Modifier la liste », le tracé du plan) mettent aussi le clavier sur « Continuer » : au guide, « Abandonner » avait le clavier et
// un Entrée distrait perdait la démarche (audit du 15/12).
test('toute question « Abandonner ? » met le clavier sur le bouton qui ne perd rien (safeFirst)', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { ROOT } = await import('./helpers.mjs');
  for (const file of ['js/guide/guide-edit-window.js', 'js/annuaire/annuaire-lists-edit.js', 'js/annuaire/annuaire-trace-window.js']) {
    const source = readFileSync(join(ROOT, file), 'utf8');
    // la question : de `ask({` aux 450 caractères qui suivent (un texte avec `{ n: … }` empêche de s'arrêter à la première accolade)
    const asks = [...source.matchAll(/ask\(\{/g)].map(found => source.slice(found.index, found.index + 450)).filter(text => /leave/i.test(text.split('safeFirst')[0]));
    assert.ok(asks.length >= 1, `${file} : la question « Abandonner ? » n'est plus là`);
    for (const text of asks) assert.match(text, /safeFirst: true/, `${file} : « Abandonner » aurait le clavier`);
  }
});

// Un module chargé au geste (l'annuaire, le guide) qui ne se charge pas (js/shell/lazy-failure.js, 30/11 : « l'annuaire ne s'ouvre pas », console « disallowed MIME type (text/html) » sur
// annuaire-setup-table.js). Le CDN de GitHub Pages garde un 404 par chemin (et Firefox retient l'échec d'un module pour toute la page) : « réessayez » échouait toujours. La personne
// reçoit maintenant une question qui recharge GFS à une adresse neuve (celle que la garde de démarrage sait reprendre), jamais un rechargement tout seul. Le comportement dans un vrai
// navigateur et un vrai Grist se mesure par labo/run-annuaire-charge-tardive.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n } from '../js/i18n/i18n.js';
import { isLoadFailure, reloadGfs, reportLoadFailure } from '../js/shell/lazy-failure.js';
import { openAnnuaire, pickPerson } from '../js/shell/annuaire-entry.js';
import { openGuide } from '../js/shell/guide-entry.js';

// Ce que le porteur a copié de sa console Firefox le 30/11, mot pour mot (hors l'adresse), puis les phrases de Chrome et de Safari.
const FIREFOX = new TypeError('error loading dynamically imported module: https://lombre33.github.io/grist-widget-GFS/prototype/js/annuaire/annuaire-setup-table.js?v=5f5eac48b0');
const CHROME = new TypeError('Failed to fetch dynamically imported module: https://x.example/prototype/js/annuaire/annuaire-control.js?v=0123456789');
const SAFARI = new TypeError('Importing a module script failed.');
const MISMATCH = new SyntaxError('The requested module ./annuaire-store.js does not provide an export named \'newThing\'');

// Un contrôleur de poche : la question répond `answer`, les phrases sont celles de GFS dans la langue demandée, et tout ce qui se dit ou s'écrit est gardé.
function controller(language, answer) {
  const { t } = createI18n(language);
  const seen = { asked: [], notices: [] };
  return { seen, t, notice: text => seen.notices.push(text), ask: async options => { seen.asked.push(options); return answer; } };
}

test('isLoadFailure : les phrases de Firefox, de Chrome et de Safari, et une page d\'hier avec un fichier d\'aujourd\'hui', () => {
  for (const error of [FIREFOX, CHROME, SAFARI, MISMATCH]) assert.equal(isLoadFailure(error), true, String(error.message));
});

test('isLoadFailure : une erreur d\'un code qui tourne n\'est pas un échec de chargement (recharger n\'y changerait rien)', () => {
  for (const error of [new TypeError('c.annuaire.open is not a function'), new ReferenceError('x is not defined'), new Error('Failed to fetch'),
    new RangeError('Invalid array length'), 'error loading dynamically imported module', null, undefined]) {
    assert.equal(isLoadFailure(error), false, String(error && error.message ? error.message : error));
  }
});

test('reportLoadFailure : un échec de chargement ouvre la question, « Recharger GFS » recharge, rien ne se dit en plus', async () => {
  const c = controller('fr', true);
  let reloads = 0;
  const again = await reportLoadFailure(c, FIREFOX, 'an.loadFailed', () => { reloads += 1; });
  assert.equal(again, true);
  assert.equal(reloads, 1, 'GFS se recharge une fois');
  assert.equal(c.seen.asked.length, 1);
  assert.deepEqual(c.seen.notices, [], 'la question remplace la phrase de la porte');
  const [question] = c.seen.asked;
  assert.equal(question.title, 'GFS doit se recharger');
  assert.equal(question.confirmLabel, 'Recharger GFS');
  assert.equal(question.cancelLabel, 'Plus tard');
  assert.match(question.message, /GitHub vient sans doute de publier une mise à jour/);
  assert.match(question.message, /Enregistrez d’abord ce que vous faites dans une app ouverte/, 'la personne est prévenue avant de perdre ce qui n\'est pas enregistré');
});

test('reportLoadFailure : « Plus tard » ne recharge rien, et la question est la même en anglais', async () => {
  const c = controller('en', false);
  let reloads = 0;
  const again = await reportLoadFailure(c, CHROME, 'an.loadFailed', () => { reloads += 1; });
  assert.equal(again, false);
  assert.equal(reloads, 0, 'aucun rechargement sans le bouton');
  assert.equal(c.seen.asked[0].title, 'GFS needs to reload');
  assert.equal(c.seen.asked[0].confirmLabel, 'Reload GFS');
  assert.equal(c.seen.asked[0].cancelLabel, 'Later');
  assert.deepEqual(c.seen.notices, []);
});

test('reportLoadFailure : une autre erreur garde la phrase de la porte, sans question ni rechargement', async () => {
  const c = controller('fr', true);
  let reloads = 0;
  const again = await reportLoadFailure(c, new TypeError('c.annuaire.open is not a function'), 'an.loadFailed', () => { reloads += 1; });
  assert.equal(again, false);
  assert.equal(c.seen.asked.length, 0);
  assert.equal(reloads, 0);
  assert.deepEqual(c.seen.notices, [createI18n('fr').t('an.loadFailed')]);
});

test('reloadGfs : la garde de démarrage recharge à l\'adresse de l\'essai suivant ; sans elle, la page est relue', () => {
  const calls = [];
  reloadGfs({ GFSBootGuard: { reload: () => calls.push('garde') }, location: { reload: () => calls.push('page') } });
  assert.deepEqual(calls, ['garde']);
  reloadGfs({ location: { reload: () => calls.push('page') } });
  assert.deepEqual(calls, ['garde', 'page']);
});

// Les portes : l'erreur que le navigateur lève au chargement d'un module du graphe de l'annuaire (ou du guide) arrive à la question, pas à la phrase « rechargez la page ».
async function throughDoor(open, make) {
  const reloads = [];
  globalThis.window = { GFSBootGuard: { reload: () => reloads.push(true) }, location: { reload: () => reloads.push(false) } };
  try {
    const c = controller('fr', true);
    make(c);
    await open(c);
    return { c, reloads };
  } finally {
    delete globalThis.window;
  }
}

test('openAnnuaire : un module de l\'annuaire qui ne se charge pas ouvre la question et recharge par la garde', async () => {
  const { c, reloads } = await throughDoor(door => openAnnuaire(door), door => { door.annuaire = { open: async () => { throw FIREFOX; } }; });
  assert.equal(c.seen.asked.length, 1);
  assert.equal(c.seen.asked[0].title, 'GFS doit se recharger');
  assert.deepEqual(reloads, [true], 'par la garde, pas par un simple rechargement de la page');
  assert.deepEqual(c.seen.notices, []);
});

test('pickPerson : le choix d\'une personne pour une app, même porte, rend `null` après la question', async () => {
  let picked = 'rien';
  const { c } = await throughDoor(async door => { picked = await pickPerson(door, {}); }, door => { door.annuaire = { pick: async () => { throw SAFARI; } }; });
  assert.equal(picked, null);
  assert.equal(c.seen.asked.length, 1);
});

test('openGuide : le guide a la même porte', async () => {
  const { c, reloads } = await throughDoor(door => openGuide(door), door => { door.guide = { open: async () => { throw CHROME; } }; });
  assert.equal(c.seen.asked.length, 1);
  assert.deepEqual(reloads, [true]);
});

test('openAnnuaire : une erreur de code garde la phrase de la porte, sans question', async () => {
  const { c, reloads } = await throughDoor(door => openAnnuaire(door), door => { door.annuaire = { open: async () => { throw new TypeError('x is undefined'); } }; });
  assert.equal(c.seen.asked.length, 0);
  assert.deepEqual(reloads, []);
  assert.equal(c.seen.notices.length, 1);
});

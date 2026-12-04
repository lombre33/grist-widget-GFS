// L'attente d'une app qui ne compte pas le temps d'une fenêtre de GFS (js/broker/within.js ; l'import en coulisse et la fabrication d'un fichier).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { within } from '../js/broker/within.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('la promesse qui arrive à temps est rendue telle quelle ; son rejet aussi', async () => {
  assert.equal(await within(wait(3).then(() => 'fait'), 50, { poll: 1 }), 'fait');
  await assert.rejects(within(Promise.reject(new Error('refus')), 50, { poll: 1 }), error => error.message === 'refus' && !error.late);
});

test('passé la limite, le rejet porte `late` ; en pause, l\'horloge s\'arrête', async () => {
  await assert.rejects(within(new Promise(() => {}), 10, { poll: 1 }), error => error.late === true);
  let paused = true;
  setTimeout(() => { paused = false; }, 40);
  const started = Date.now();
  await assert.rejects(within(new Promise(() => {}), 10, { poll: 1, paused: () => paused }), error => error.late === true);
  assert.ok(Date.now() - started >= 40, 'les 40 ms de pause n\'ont pas compté dans les 10 ms de la limite');
});

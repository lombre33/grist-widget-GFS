// La liste qui se tient à jour toute seule (js/explorer/live-list.js, demande du porteur du 25/11 : « tout les 5 s ok, que ça voie tout, et les gros fichiers sans
// impact ») : le rythme suit le coût, rien ne tourne quand l'explorateur est fermé, la page cachée, un menu ouvert ou la personne partie, et un document lourd lu en
// entier ne se relit pas tout seul. Le temps et le document sont des doublures ; ce que Grist rend vraiment se mesure dans le labo (labo/run-direct.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveList, paceOf, LIVE_EVERY, LIVE_EVERY_REST, LIVE_IDLE, LIVE_LOST } from '../js/explorer/live-list.js';
import { HEAVY_BYTES } from '../js/explorer/explorer-sql.js';
import { listSignature } from '../js/explorer/list-signature.js';

// Un document de page qui garde ses écoutes, et une horloge à la main. Par défaut la lecture répond tout de suite ; `state.hold = true` la fait attendre sa
// réponse, que `reply()` donne (ou `reply(true)`, un échec) : c'est ce qui permet de compter les lectures en route pendant qu'une réponse tarde.
function bench(over = {}) {
  const listeners = new Map();
  const doc = {
    visibilityState: 'visible', layers: 0,
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) || []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) || []).filter(one => one !== fn)),
    querySelector: () => (doc.layers ? {} : null),
  };
  const state = { now: 1_000_000, open: true, read: true, loading: false, timer: null, asked: [], hold: false, held: [] };
  const live = new LiveList({
    doc, now: () => state.now, isOpen: () => state.open, canRead: () => state.read, loading: () => state.loading,
    refresh: opts => { state.asked.push(opts); return state.hold ? new Promise((resolve, reject) => state.held.push({ resolve, reject })) : undefined; }, setTimer: (fn, ms) => { state.timer = { fn, ms }; return 1; }, clearTimer: () => { state.timer = null; }, ...over,
  });
  const fire = type => (listeners.get(type) || []).forEach(fn => fn({}));
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const tick = async () => { const { fn } = state.timer; fn(); await flush(); };
  const reply = async fail => { const one = state.held.shift(); if (fail) one.reject(new Error('Grist ne répond pas')); else one.resolve(); await flush(); };
  return { doc, state, live, fire, tick, reply, flush, listeners };
}

test('le pas : 5 s, 15 s par l\'API REST, jamais plus vite que 5 fois la durée de la lecture, et rien pour un document lourd lu en entier', () => {
  assert.equal(paceOf(null), LIVE_EVERY);
  assert.equal(paceOf({ ms: 40, bytes: 1000, light: false }), LIVE_EVERY);
  assert.equal(paceOf({ ms: 3000, bytes: 1000, light: false }), 15000, 'une lecture lente espace la suivante');
  assert.equal(paceOf({ ms: 30, bytes: 900 * 1024 * 1024, light: true }), LIVE_EVERY_REST, 'la lecture légère passe par l\'API REST : plus lente');
  assert.equal(paceOf({ ms: 30, bytes: 900 * 1024 * 1024, light: false, indexed: true }), LIVE_EVERY, 'l\'index des noms : une lecture sans contenu, même sur un gros document');
  assert.equal(paceOf({ ms: 30, bytes: 900 * 1024 * 1024, light: false }), null, 'sans index, un gros document lu en entier ne se relit pas tout seul');
  assert.equal(paceOf({ ms: 30, bytes: HEAVY_BYTES - 1, light: false }), LIVE_EVERY);
  assert.equal(paceOf({ ms: 800, bytes: HEAVY_BYTES, light: false }), null, 'un document lourd lu en entier : jamais relu tout seul');
});

test('une relecture silencieuse toutes les 5 s tant que l\'explorateur est ouvert', async () => {
  const b = bench();
  b.live.start();
  assert.equal(b.state.timer.ms, LIVE_EVERY);
  await b.tick(); await b.tick();
  assert.deepEqual(b.state.asked, [{ quiet: true, live: true }, { quiet: true, live: true }]);
  assert.equal(b.state.timer.ms, LIVE_EVERY, 'le pas se reprogramme');
});

test('le pas suit ce que la dernière lecture a coûté', async () => {
  const b = bench();
  b.live.start();
  b.live.note({ ms: 30, bytes: 800 * 1024 * 1024, light: true });
  await b.tick();
  assert.equal(b.state.timer.ms, LIVE_EVERY_REST);
  b.live.note({ ms: 4000, bytes: 100, light: false });
  await b.tick();
  assert.equal(b.state.timer.ms, 20000);
});

test('un document lourd qui ne se lit qu\'en entier ne se relit pas tout seul, et reprend si une lecture légère devient possible', async () => {
  const b = bench();
  b.live.start();
  b.live.note({ ms: 900, bytes: HEAVY_BYTES * 3, light: false });
  await b.tick(); await b.tick();
  assert.deepEqual(b.state.asked, []);
  b.live.note({ ms: 30, bytes: HEAVY_BYTES * 3, light: true });
  await b.tick();
  assert.equal(b.state.asked.length, 1);
});

test('rien ne tourne : explorateur fermé, accès incomplet, lecture en cours, page cachée, menu ou fenêtre ouverts', async () => {
  const b = bench();
  b.live.start();
  const none = async () => { const before = b.state.asked.length; await b.tick(); assert.equal(b.state.asked.length, before); };
  b.state.open = false; await none(); b.state.open = true;
  b.state.read = false; await none(); b.state.read = true;
  b.state.loading = true; await none(); b.state.loading = false;
  b.doc.visibilityState = 'hidden'; await none(); b.doc.visibilityState = 'visible';
  b.doc.layers = 1; await none(); b.doc.layers = 0;
  await b.tick();
  assert.equal(b.state.asked.length, 1, 'tout redevenu libre, la relecture repart');
});

test('cinq minutes sans geste : elle s\'arrête ; le premier geste la relance tout de suite', async () => {
  const b = bench();
  b.live.start();
  b.state.now += LIVE_IDLE;
  await b.tick();
  assert.equal(b.state.asked.length, 0, 'la personne est partie');
  b.fire('pointerdown');
  assert.equal(b.state.asked.length, 1, 'un geste après le calme relit tout de suite');
  b.state.now += 100;
  b.fire('keydown');
  assert.equal(b.state.asked.length, 1, 'un geste pendant le travail ne relit rien de plus');
});

test('le retour sur l\'onglet relit tout de suite, mais pas deux fois en moins d\'une seconde', async () => {
  const b = bench();
  b.live.start();
  b.doc.visibilityState = 'hidden'; b.fire('visibilitychange');
  assert.equal(b.state.asked.length, 0);
  b.doc.visibilityState = 'visible'; b.fire('visibilitychange');
  assert.equal(b.state.asked.length, 1);
  b.fire('visibilitychange');
  assert.equal(b.state.asked.length, 1);
  await b.flush();
  b.state.now += 1500; b.fire('visibilitychange');
  assert.equal(b.state.asked.length, 2);
});

test('arrêtée, elle ne laisse ni minuterie ni écoute', () => {
  const b = bench();
  b.live.start();
  b.live.stop();
  assert.equal(b.state.timer, null);
  assert.ok([...b.listeners.values()].every(list => list.length === 0));
  assert.equal(b.live.running, false);
});

test('le pas compte la durée vraie : une réponse lente fait attendre cinq fois autant, même sans mesure de lecture', () => {
  assert.equal(paceOf(null, 7000), 35000, 'pas encore de mesure, mais une lecture a mis 7 s');
  assert.equal(paceOf({ ms: 114, bytes: 1000, light: false }, 7000), 35000, 'la mesure dit 114 ms, la réponse en a mis 7000 : la plus longue compte');
  assert.equal(paceOf({ ms: 30, bytes: 1000, light: true }, 7000), 35000);
  assert.equal(paceOf({ ms: 30, bytes: HEAVY_BYTES * 3, light: false }, 7000), null, 'un document lourd lu en entier reste hors de la relecture');
  assert.equal(paceOf(null, 0), LIVE_EVERY);
});

test('une lecture de 7 s sous un pas de 5 s : une seule relecture en route, puis le pas suivant vaut 35 s (audit de charge du 22/12, défaut 1)', async () => {
  const b = bench(); b.state.hold = true;
  b.live.start();
  b.live.note({ ms: 114, bytes: 1000, light: false }); // jusque-là, Grist répondait en 114 ms
  b.state.now += LIVE_EVERY; await b.tick();
  assert.equal(b.state.asked.length, 1);
  for (let i = 0; i < 3; i++) { b.state.now += LIVE_EVERY; await b.tick(); }
  assert.equal(b.state.asked.length, 1, 'la première n\'a pas répondu : aucune autre ne part, quel que soit le nombre de pas passés');
  b.state.now = 1_000_000 + LIVE_EVERY + 7000; await b.reply(); // la réponse arrive 7 s après le départ de la lecture
  assert.equal(b.state.timer.ms, 35000, 'le pas suivant : cinq fois les 7 s de la réponse');
  b.state.now += 35000; await b.tick();
  assert.equal(b.state.asked.length, 2, 'puis une seconde relecture part');
});

test('une lecture lancée par un geste a dépassé la relecture en route : sa durée compte tout de même', async () => {
  const b = bench(); b.state.hold = true;
  b.live.start();
  b.state.now += LIVE_EVERY; await b.tick();
  b.state.now += 1000;
  b.live.note({ ms: 90, bytes: 1000, light: false }); // un rangement a relu et l'a emporté : la liste a sa mesure, rapide
  b.state.now += 6000; await b.reply(); // la relecture automatique répond enfin, 7 s après son départ (sa réponse n'est plus posée)
  assert.equal(b.state.timer.ms, 35000, 'le pas suit la durée de la relecture automatique, pas les 90 ms de l\'autre');
});

test('une relecture qui échoue a répondu : la suivante peut partir, au pas de sa durée', async () => {
  const b = bench(); b.state.hold = true;
  b.live.start();
  b.state.now += LIVE_EVERY; await b.tick();
  b.state.now += 40; await b.reply(true);
  assert.equal(b.state.timer.ms, LIVE_EVERY);
  b.state.now += LIVE_EVERY; await b.tick();
  assert.equal(b.state.asked.length, 2);
});

test('une relecture qui ne répond jamais ne tait pas la liste pour toujours : tenue pour perdue au bout de 2 minutes, une autre repart', async () => {
  const b = bench(); b.state.hold = true;
  b.live.start();
  b.live.note({ ms: 114, bytes: 1000, light: false });
  b.state.now += LIVE_EVERY; await b.tick();
  assert.equal(b.state.timer.ms, LIVE_LOST, 'une minuterie veille sur elle');
  b.state.now += LIVE_LOST - 1; await b.tick();
  assert.equal(b.state.asked.length, 1, 'pas encore perdue');
  b.state.now += 1; await b.tick();
  assert.equal(b.state.asked.length, 2, 'perdue : une autre part');
  b.state.now += 20_000; await b.reply(); // la réponse de la perdue arrive enfin (après 140 s) : elle ne clôt pas la relecture en route
  b.state.now += LIVE_EVERY; await b.tick();
  assert.equal(b.state.asked.length, 2, 'la seconde est en route : rien ne part, et le délai avant de la tenir pour perdue suit la durée de la dernière réponse reçue (140 s)');
  b.state.now += 5 * 140_000 - LIVE_EVERY - 1; await b.tick();
  assert.equal(b.state.asked.length, 2);
});

test('le retour sur l\'onglet ne double pas une relecture en route, et en relance une qui n\'a jamais répondu', async () => {
  const b = bench(); b.state.hold = true;
  b.live.start();
  b.state.now += LIVE_EVERY; await b.tick();
  b.doc.visibilityState = 'hidden'; b.fire('visibilitychange');
  b.state.now += 2000;
  b.doc.visibilityState = 'visible'; b.fire('visibilitychange');
  assert.equal(b.state.asked.length, 1, 'une relecture attend encore sa réponse : le retour ne la double pas');
  b.state.now += LIVE_LOST; b.doc.visibilityState = 'hidden'; b.fire('visibilitychange');
  b.state.now += 2000; b.doc.visibilityState = 'visible'; b.fire('visibilitychange');
  assert.equal(b.state.asked.length, 2, 'rien n\'est venu en deux minutes : le retour relance tout de suite');
});

test('arrêtée puis relancée, la liste n\'attend pas la réponse d\'une relecture partie avant', async () => {
  const b = bench(); b.state.hold = true;
  b.live.start();
  b.state.now += LIVE_EVERY; await b.tick();
  b.live.stop(); b.live.start();
  b.state.now += LIVE_EVERY; await b.tick();
  assert.equal(b.state.asked.length, 2);
  b.state.now += 100; await b.reply(); // la réponse de l'ancienne arrive : elle ne clôt pas la nouvelle
  b.state.now += LIVE_EVERY; await b.tick();
  assert.equal(b.state.asked.length, 2);
});

test('l\'empreinte d\'une lecture : un renommage, un déplacement, une suppression ou un poids changent l\'empreinte ; le contenu qui ne se voit pas, non', () => {
  const file = (over = {}) => ({ key: 'pp:1', name: 'Convocation', folder: 'Formation', ts: 5, by: 'a@x.fr', weight: 100, pinned: false, typeInfo: { x: 1 }, search: 'convocation', pieces: [], ...over });
  const read = (files, over = {}) => ({ files, trash: [], folders: [], received: [], spaces: null, problems: [], ...over });
  const base = listSignature(read([file()]));
  assert.equal(listSignature(read([file({ typeInfo: { x: 2 }, search: 'autre', pieces: [['a', 3]] })])), base, 'ce qui se déduit du reste ne compte pas');
  for (const changed of [{ name: 'Renommé' }, { folder: 'Archives' }, { weight: 101 }, { ts: 6 }, { by: 'b@x.fr' }, { pinned: true }]) {
    assert.notEqual(listSignature(read([file(changed)])), base, JSON.stringify(changed));
  }
  assert.notEqual(listSignature(read([])), base, 'un fichier supprimé');
  assert.notEqual(listSignature(read([file(), file({ key: 'pp:2' })])), base, 'un fichier créé');
  assert.notEqual(listSignature(read([file()], { problems: [{ app: 'pp' }] })), base, 'une app qui devient illisible');
  const space = { spaces: [{ key: 'a', name: 'A', path: 'Espaces/A' }], links: [], placed: new Map([['pp:1', { space: { key: 'a' }, folder: '' }]]) };
  assert.notEqual(listSignature(read([file()], { spaces: space })), base, 'un placement dans un espace');
});

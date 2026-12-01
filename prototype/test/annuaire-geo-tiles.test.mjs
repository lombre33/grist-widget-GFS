// Les tuiles du fond de carte (lot 5 du plan des bâtiments ; js/annuaire/annuaire-geo-tiles.js et le canal du cadre, js/annuaire/annuaire-geo-frame.js). Le cadre de la carte
// est isolé (origine opaque) et n'envoie donc aucun Referer, que les serveurs de tuiles d'OpenStreetMap exigent (mesuré dans Chromium, 01/12) : la page de GFS charge les
// tuiles et les rend au cadre décodées. Ici : ce que le cadre peut demander (trois nombres de tuile qui existent, jamais une adresse), la limite de tuiles en vol, la file,
// l'abandon d'un cadre qui part. Le vrai chargement d'une image, la décoder et la dessiner se mesurent dans le vrai Grist (labo/run-annuaire-plan.mjs, section 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { tileOf, tileUrl, TileLoader, TILE_HOST, MAX_ZOOM, MAX_PARALLEL, MAX_QUEUED } = await import('../js/annuaire/annuaire-geo-tiles.js');
const { GeoFrame } = await import('../js/annuaire/annuaire-geo-frame.js');

// Un chargeur d'images de pacotille : chaque demande reste en vol jusqu'à ce que l'essai la termine.
function fetcher() {
  const calls = [];
  const fetch = url => {
    const call = { url, cancelled: false };
    call.done = new Promise((resolve, reject) => { call.resolve = resolve; call.reject = reject; });
    call.cancel = () => { call.cancelled = true; };
    calls.push(call);
    return call;
  };
  return { calls, fetch };
}
const bitmap = name => ({ name, closed: false, close() { this.closed = true; } });
const later = () => new Promise(resolve => setImmediate(resolve));

test('une tuile qui existe : des entiers, un zoom de 0 à 19, une colonne et une ligne dans les 2^zoom du monde ; le reste n\'est pas une tuile', () => {
  assert.deepEqual(tileOf({ type: 'tile', id: 4, z: 3, x: 2, y: 5 }), { id: 4, z: 3, x: 2, y: 5 });
  assert.deepEqual(tileOf({ id: 1, z: 0, x: 0, y: 0 }), { id: 1, z: 0, x: 0, y: 0 });
  assert.deepEqual(tileOf({ id: 1, z: MAX_ZOOM, x: 2 ** MAX_ZOOM - 1, y: 0 }), { id: 1, z: MAX_ZOOM, x: 2 ** MAX_ZOOM - 1, y: 0 });
  for (const bad of [null, 'tuile', 3, {}, { id: 1, z: 20, x: 0, y: 0 }, { id: 1, z: -1, x: 0, y: 0 }, { id: 1, z: 2, x: 4, y: 0 }, { id: 1, z: 2, x: 0, y: 4 }, { id: 1, z: 2, x: -1, y: 0 },
    { id: 1, z: 2.5, x: 0, y: 0 }, { id: 1, z: '2', x: 0, y: 0 }, { id: 0, z: 2, x: 0, y: 0 }, { id: -3, z: 2, x: 0, y: 0 }, { id: 'a', z: 2, x: 0, y: 0 }, { id: 1, z: 2, x: NaN, y: 0 },
    { id: 1, z: 2, x: Infinity, y: 0 }, { id: 1, z: 2, x: 0 }]) assert.equal(tileOf(bad), null, JSON.stringify(bad));
});

test('l\'adresse d\'une tuile est celle d\'OpenStreetMap, faite par GFS d\'après trois nombres : le cadre n\'en choisit aucune', () => {
  assert.equal(TILE_HOST, 'https://tile.openstreetmap.org');
  assert.equal(tileUrl(3, 2, 5), 'https://tile.openstreetmap.org/3/2/5.png');
  const { calls, fetch } = fetcher();
  const loader = new TileLoader({ fetch });
  loader.request({ id: 1, z: 3, x: 2, y: 5, url: 'https://pirate.example/x.png', host: 'pirate.example' }, () => {});
  assert.deepEqual(calls.map(call => call.url), ['https://tile.openstreetmap.org/3/2/5.png']);
});

test('une tuile chargée est rendue décodée, avec son numéro, en transférant l\'image ; une tuile en échec est rendue « failed »', async () => {
  const { calls, fetch } = fetcher();
  const loader = new TileLoader({ fetch });
  const replies = [];
  const reply = (message, transfer) => replies.push({ message, transfer });
  assert.equal(loader.request({ id: 7, z: 1, x: 0, y: 1 }, reply), true);
  assert.equal(loader.request({ id: 8, z: 1, x: 1, y: 1 }, reply), true);
  const first = bitmap('a');
  calls[0].resolve(first);
  calls[1].reject(new Error('404'));
  await later();
  assert.deepEqual(replies.map(each => each.message), [{ type: 'tile', id: 7, bitmap: first }, { type: 'tile', id: 8, failed: true }]);
  assert.deepEqual(replies[0].transfer, [first]);
  assert.equal(replies[1].transfer, undefined);
  assert.equal(loader.request({ id: 9, z: 99, x: 0, y: 0 }, reply), false, 'pas une tuile : rien ne part');
  assert.equal(calls.length, 2);
});

test('les tuiles se chargent huit à la fois : les autres attendent leur tour, dans l\'ordre ; la file est bornée, les plus anciennes demandes sont renvoyées en échec', async () => {
  const { calls, fetch } = fetcher();
  const loader = new TileLoader({ fetch });
  const replies = [];
  const reply = message => replies.push(message);
  for (let id = 1; id <= MAX_PARALLEL + 3; id += 1) loader.request({ id, z: 4, x: id % 16, y: 0 }, reply);
  assert.equal(calls.length, MAX_PARALLEL, 'huit en vol, trois en attente');
  calls[0].resolve(bitmap('a'));
  await later();
  assert.equal(calls.length, MAX_PARALLEL + 1, 'une de finie : la suivante part');
  assert.equal(calls[MAX_PARALLEL].url, tileUrl(4, (MAX_PARALLEL + 1) % 16, 0), 'dans l\'ordre des demandes');
  const queued = new TileLoader({ fetch, parallel: 1, queued: 2 });
  const dropped = [];
  for (let id = 1; id <= 5; id += 1) queued.request({ id, z: 2, x: 0, y: 0 }, message => dropped.push(message.id));
  assert.deepEqual(dropped, [2, 3], 'une en vol (1), deux en attente (4, 5) : les plus anciennes en attente (2, 3) sont renvoyées en échec');
  assert.ok(MAX_QUEUED >= 16, 'la file par défaut couvre l\'écran');
});

test('un cadre qui part ou se recharge abandonne ce qui se charge : rien n\'est rendu, l\'image décodée en retard est libérée ; fermé, le chargeur refuse tout', async () => {
  const { calls, fetch } = fetcher();
  const loader = new TileLoader({ fetch });
  const replies = [];
  loader.request({ id: 1, z: 2, x: 0, y: 0 }, message => replies.push(message));
  loader.request({ id: 2, z: 2, x: 1, y: 0 }, message => replies.push(message));
  loader.cancel();
  assert.deepEqual(calls.map(call => call.cancelled), [true, true]);
  const late = bitmap('en retard');
  calls[0].resolve(late);
  await later();
  assert.deepEqual(replies, [], 'rien n\'est rendu à un cadre qui n\'attend plus');
  assert.equal(late.closed, true, 'l\'image décodée est libérée');
  assert.equal(loader.request({ id: 3, z: 2, x: 0, y: 0 }, () => {}), true, 'après un simple abandon, le chargeur sert encore (le cadre rechargé redemande)');
  loader.close();
  assert.equal(loader.request({ id: 4, z: 2, x: 0, y: 0 }, () => {}), false);
});

test('un chargeur d\'images qui lève une exception rend l\'échec de la tuile sans casser le chargeur', () => {
  const loader = new TileLoader({ fetch: () => { throw new Error('image'); } });
  const replies = [];
  loader.request({ id: 6, z: 2, x: 0, y: 0 }, message => replies.push(message));
  assert.deepEqual(replies, [{ type: 'tile', id: 6, failed: true }]);
});

// ---------- le canal du cadre ----------

function channels() {
  const made = [];
  const channel = () => {
    const port1 = { posted: [], onmessage: null, closed: false, postMessage(message, transfer) { this.posted.push({ message, transfer }); }, close() { this.closed = true; } };
    made.push({ port1, port2: {} });
    return { port1, port2: made.at(-1).port2 };
  };
  return { made, channel };
}

test('le cadre demande une tuile par son canal : GFS la charge et la lui rend sur ce canal ; une tuile qui arrive après un rechargement du cadre n\'est plus rendue', async () => {
  const { calls, fetch } = fetcher();
  const set = channels();
  const frame = new GeoFrame({ doc: globalThis.document, url: 'https://x.example/carte/index.html', on: () => {}, channel: set.channel, tiles: new TileLoader({ fetch }) });
  frame.element.contentWindow = { postMessage() {} };
  frame.element.listeners.load.forEach(fn => fn());
  set.made[0].port1.onmessage({ data: { type: 'ready' } });
  set.made[0].port1.onmessage({ data: { type: 'tile', id: 11, z: 5, x: 3, y: 4 } });
  set.made[0].port1.onmessage({ data: { type: 'tile', id: 12, z: 5, x: 99, y: 4 } });
  assert.deepEqual(calls.map(call => call.url), ['https://tile.openstreetmap.org/5/3/4.png'], 'une seule demande valable');
  const tile = bitmap('t');
  calls[0].resolve(tile);
  await later();
  assert.deepEqual(set.made[0].port1.posted.map(each => each.message), [{ type: 'tile', id: 11, bitmap: tile }]);
  assert.deepEqual(set.made[0].port1.posted[0].transfer, [tile]);
  set.made[0].port1.onmessage({ data: { type: 'tile', id: 13, z: 5, x: 1, y: 1 } });
  frame.element.listeners.load.forEach(fn => fn()); // le cadre se recharge : un autre canal
  assert.equal(calls[1].cancelled, true, 'ce qui se chargeait pour l\'ancien canal est abandonné');
  calls[1].resolve(bitmap('en retard'));
  await later();
  assert.equal(set.made[0].port1.posted.length, 1);
  assert.equal(set.made[1].port1.posted.length, 0, 'rien pour le nouveau canal : il redemandera');
  frame.close();
});

test('une image de tuile se demande en mode CORS, avec l\'adresse du site pour Referer, et se rend décodée ; abandonnée, elle ne finit pas', async () => {
  const made = [];
  globalThis.document.createElement = tag => { const node = { tag, set src(value) { this.address = value; } }; made.push(node); return node; };
  globalThis.createImageBitmap = async image => ({ from: image.address, close() {} });
  const loader = new TileLoader();
  const replies = [];
  loader.request({ id: 1, z: 2, x: 1, y: 1 }, message => replies.push(message));
  const [image] = made;
  assert.equal(image.crossOrigin, 'anonymous', 'sans lui, l\'image décodée ne se transfère pas au cadre');
  assert.equal(image.referrerPolicy, 'strict-origin-when-cross-origin');
  assert.equal(image.address, 'https://tile.openstreetmap.org/2/1/1.png');
  image.onload();
  await later();
  assert.deepEqual(replies.map(each => [each.id, each.bitmap.from]), [[1, 'https://tile.openstreetmap.org/2/1/1.png']]);
  loader.request({ id: 2, z: 2, x: 0, y: 0 }, message => replies.push(message));
  loader.cancel();
  assert.equal(made[1].onload, null);
  assert.equal(made[1].address, '', 'l\'image abandonnée n\'est plus demandée');
  delete globalThis.createImageBitmap;
  installFakeDocument();
});

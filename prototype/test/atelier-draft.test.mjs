// Le brouillon de l'atelier PDF (js/atelier/atelier-draft.js ; règle absolue du porteur : aucun travail perdu) : le plan et les PDF sont gardés à chaque geste, repris
// tels quels, effacés quand on enregistre ou abandonne, et un navigateur qui refuse de garder le dit. Le fond du navigateur (IndexedDB) est une doublure en mémoire
// qui copie comme lui (`structuredClone`) ; ce que IndexedDB fait vraiment se mesure dans le labo (labo/run-atelier.mjs, « le brouillon survit au rechargement »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DraftStore, toRecord, revive, DRAFT_MAX_AGE_MS } from '../js/atelier/atelier-draft.js';
import * as plan from '../js/atelier/atelier-plan.js';
import { sweepDrafts, sweepOldDrafts } from '../js/atelier/atelier-draft-sweep.js';

function memoryBackend({ failPuts = false, failGets = false } = {}) {
  const stores = { plan: new Map(), blobs: new Map() };
  const log = [];
  const backend = {
    stores, log, failPuts, failGets,
    async get(store, key) { if (backend.failGets) throw new Error('lecture refusée'); const value = stores[store].get(key); return value === undefined ? null : structuredClone(value); },
    async put(store, key, value) { if (backend.failPuts) throw new Error('quota'); log.push(`put ${store} ${key}`); stores[store].set(key, structuredClone(value)); },
    async delete(store, key) { log.push(`delete ${store} ${key}`); stores[store].delete(key); },
    async keys(store, prefix) { return [...stores[store].keys()].filter(key => key.startsWith(prefix)); },
  };
  return backend;
}

const NOW = 1762000000000;
const KEPT_FILE = { key: 'k-a', id: 'aa', name: 'A.pdf' };

function sample() {
  const work = plan.newWork();
  plan.addSource(work, { id: plan.reserveSource(work), name: 'A.pdf', pages: 3, w: 600, h: 800, size: 3000, origin: { kind: 'kept', file: KEPT_FILE } });
  plan.addSource(work, { id: plan.reserveSource(work), name: 'B.pdf', pages: 2, w: 600, h: 800, size: 2000, origin: { kind: 'computer', blob: new Blob(['b']) } });
  plan.addFileLine(work, 1);
  plan.commit(work, { key: 'at.step.addLine', vars: { name: 'A.pdf' } });
  plan.addFileLine(work, 2);
  plan.commit(work, { key: 'at.step.addLine', vars: { name: 'B.pdf' } });
  plan.rotatePages(work, 'l3', [work.lines[0].pages[0].uid], 90);
  plan.commit(work, { key: 'at.step.rotate', vars: { n: 1 } });
  return work;
}

function store(backend, extra = {}) {
  const timers = [];
  const draft = new DraftStore({ backend, docKey: async () => 'doc1', now: () => NOW, delay: 400,
    setTimer: fn => timers.push(fn) && timers.length, clearTimer: id => { timers[id - 1] = null; }, ...extra });
  draft.fire = async () => { const last = timers.filter(Boolean).pop(); if (last) last(); await draft.flush(); };
  return draft;
}

test('un geste s\'écrit après un court délai, les PDF d\'abord puis le plan, et le brouillon se reprend tel quel', async () => {
  const backend = memoryBackend();
  const draft = store(backend);
  const work = sample();
  draft.hold(1, new Blob(['pdf A']));
  draft.hold(2, new Blob(['pdf B']));
  draft.save(work);
  assert.deepEqual(backend.log, [], 'rien ne s\'écrit avant le délai');
  await draft.fire();
  assert.deepEqual(backend.log, ['put blobs doc1/1', 'put blobs doc1/2', 'put plan doc1'], 'les octets sont écrits avant le plan qui les nomme');
  const back = await store(backend).load([KEPT_FILE]);
  assert.deepEqual(back.missing, []);
  assert.deepEqual(back.work.lines.map(line => [line.id, line.pages.map(page => page.rot)]), work.lines.map(line => [line.id, line.pages.map(page => page.rot)]));
  assert.equal(back.work.history.length, work.history.length, 'l\'historique est repris : annuler continue de marcher');
  assert.deepEqual([back.work.at, back.work.seq, back.work.finalId], [work.at, work.seq, work.finalId]);
  assert.equal(back.work.sources[1].origin.file, KEPT_FILE, 'un PDF du document retrouve son fichier dans l\'explorateur');
  assert.equal(back.work.sources[2].origin.kind, 'computer');
  assert.equal(await back.work.sources[2].origin.blob.text(), 'pdf B', 'un PDF de l\'ordinateur revient avec ses octets');
  assert.equal(await back.blobs[1].text(), 'pdf A');
});

test('plusieurs gestes de suite ne font qu\'une écriture, et un PDF déjà écrit ne se réécrit pas', async () => {
  const backend = memoryBackend();
  const draft = store(backend);
  const work = sample();
  draft.hold(1, new Blob(['a']));
  draft.hold(2, new Blob(['b']));
  draft.save(work);
  draft.save(work);
  draft.save(work);
  await draft.fire();
  assert.equal(backend.log.filter(line => line === 'put plan doc1').length, 1);
  backend.log.length = 0;
  draft.hold(1, new Blob(['a']));
  draft.save(work);
  await draft.fire();
  assert.deepEqual(backend.log, ['put plan doc1'], 'les octets ne repartent pas à chaque geste');
});

test('un PDF du document qui n\'y est plus devient un PDF de l\'ordinateur, avec les octets gardés', async () => {
  const backend = memoryBackend();
  const draft = store(backend);
  draft.hold(1, new Blob(['pdf A']));
  draft.hold(2, new Blob(['pdf B']));
  draft.save(sample());
  await draft.fire();
  for (const files of [[], [{ ...KEPT_FILE, trashed: { ts: 1 } }]]) {
    const back = await store(backend).load(files);
    assert.equal(back.work.sources[1].origin.kind, 'computer');
    assert.equal(await back.work.sources[1].origin.blob.text(), 'pdf A');
  }
});

test('des octets effacés par le navigateur : la source est dite manquante, et dropSources la retire partout (lignes, pages, historique)', async () => {
  const backend = memoryBackend();
  const draft = store(backend);
  draft.hold(1, new Blob(['pdf A']));
  draft.hold(2, new Blob(['pdf B']));
  draft.save(sample());
  await draft.fire();
  backend.stores.blobs.delete('doc1/2');
  const back = await store(backend).load([KEPT_FILE]);
  assert.deepEqual(back.missing, [2]);
  assert.deepEqual(plan.dropSources(back.work, back.missing), ['B.pdf']);
  assert.deepEqual(back.work.lines.map(line => line.src), [1]);
  assert.ok(back.work.history.every(point => point.lines.every(line => line.src !== 2)), 'annuler ne ramène pas un PDF qu\'on ne peut plus ouvrir');
  assert.equal(back.work.sources[2], undefined);
  assert.ok(back.work.lines.some(line => line.id === back.work.finalId), 'un document final existe toujours');
});

test('un brouillon trop vieux, ou qu\'on ne sait pas lire, est retiré : rien ne se reprend', async () => {
  const backend = memoryBackend();
  const draft = store(backend, { now: () => NOW });
  draft.hold(1, new Blob(['a']));
  draft.hold(2, new Blob(['b']));
  draft.save(sample());
  await draft.fire();
  const late = store(backend, { now: () => NOW + DRAFT_MAX_AGE_MS + 1 });
  assert.equal(await late.load([]), null);
  assert.equal(backend.stores.plan.size, 0);
  assert.equal(backend.stores.blobs.size, 0, 'les PDF partent avec lui');
  backend.stores.plan.set('doc1', { v: 99, at: NOW, work: {} });
  assert.equal(await store(backend).load([]), null);
  assert.equal(backend.stores.plan.size, 0);
});

test('clear efface le plan et les PDF de ce document, pas ceux d\'un autre', async () => {
  const backend = memoryBackend();
  backend.stores.blobs.set('doc2/1', new Blob(['autre']));
  backend.stores.plan.set('doc2', { v: 1 });
  const draft = store(backend);
  draft.hold(1, new Blob(['a']));
  draft.hold(2, new Blob(['b']));
  draft.save(sample());
  await draft.fire();
  await draft.clear();
  assert.deepEqual([...backend.stores.plan.keys()], ['doc2']);
  assert.deepEqual([...backend.stores.blobs.keys()], ['doc2/1']);
  draft.save(sample());
  await draft.clear();
  assert.equal(backend.log.filter(line => line === 'put plan doc1').length, 1, 'un geste qui attendait est effacé aussi : le brouillon ne revient pas');
});

test('un navigateur qui refuse d\'écrire le dit, et le dit de nouveau bien quand il reprend', async () => {
  const states = [];
  const backend = memoryBackend({ failPuts: true });
  const draft = store(backend, { onState: state => states.push(state) });
  draft.hold(1, new Blob(['a']));
  draft.hold(2, new Blob(['b']));
  draft.save(sample());
  await draft.fire();
  assert.deepEqual([draft.state, states], ['failed', ['failed']]);
  backend.failPuts = false;
  draft.save(sample());
  await draft.fire();
  assert.deepEqual([draft.state, states], ['ok', ['failed', 'ok']]);
});

test('un brouillon qu\'on n\'a pas pu lire n\'est jamais écrasé ni effacé : le navigateur le garde pour plus tard', async () => {
  const backend = memoryBackend();
  const first = store(backend);
  first.hold(1, new Blob(['a']));
  first.hold(2, new Blob(['b']));
  first.save(sample());
  await first.fire();
  backend.failGets = true;
  const states = [];
  const blind = store(backend, { onState: state => states.push(state) });
  assert.equal(await blind.load([]), null);
  assert.deepEqual(states, ['unavailable']);
  backend.log.length = 0;
  blind.save(sample());
  await blind.fire();
  await blind.clear();
  assert.deepEqual(backend.log, [], 'ni écriture ni effacement');
  assert.equal(backend.stores.plan.size, 1);
});

test('toRecord ne garde de l\'origine que la clé du fichier ; revive remet le fichier trouvé dans l\'explorateur', () => {
  const record = toRecord(sample(), NOW);
  assert.deepEqual(record.work.sources[1].origin, { kind: 'kept', key: 'k-a' });
  assert.deepEqual(record.work.sources[2].origin, { kind: 'computer' });
  const back = revive(record, { 1: new Blob(['a']), 2: new Blob(['b']) }, [KEPT_FILE]);
  assert.equal(back.work.sources[1].origin.file, KEPT_FILE);
  assert.doesNotThrow(() => structuredClone(record), 'ce qu\'on écrit se copie (IndexedDB)');
});

test('un travail qui n\'a plus rien à garder efface le brouillon, puis le retrouve en entier s\'il redevient à garder (les octets tenus le réécrivent)', async () => {
  const backend = memoryBackend();
  const draft = store(backend);
  draft.hold(1, new Blob(['pdf A']));
  draft.hold(2, new Blob(['pdf B']));
  draft.save(sample());
  await draft.fire();
  await draft.clear();
  assert.equal(backend.stores.plan.size + backend.stores.blobs.size, 0);
  draft.save(sample());
  await draft.fire();
  const back = await store(backend).load([KEPT_FILE]);
  assert.deepEqual(back.missing, [], 'les PDF sont revenus avec le plan');
  assert.equal(await back.blobs[1].text(), 'pdf A');
  draft.release();
  await draft.clear();
  draft.save(sample());
  await draft.fire();
  assert.deepEqual((await store(backend).load([])).missing, [1, 2], 'un travail fini a rendu ses octets : rien à écrire sans eux');
});

test('un brouillon repris tient ses octets : s\'il s\'efface puis revient, il se réécrit sans que la personne ait rien relu', async () => {
  const backend = memoryBackend();
  const first = store(backend);
  first.hold(1, new Blob(['pdf A']));
  first.hold(2, new Blob(['pdf B']));
  first.save(sample());
  await first.fire();
  const second = store(backend);
  const back = await second.load([KEPT_FILE]);
  await second.clear();
  second.save(back.work);
  await second.fire();
  assert.deepEqual((await store(backend).load([KEPT_FILE])).missing, []);
});

test('l\'origine « colonne Pièces jointes » se garde telle quelle et se reprend sans copie : l\'original ne devient pas un PDF de l\'ordinateur', () => {
  const work = plan.newWork();
  const origin = { kind: 'attachment', table: 'Dossiers', column: 'Piece', row: 1, attachment: 7 };
  const src = plan.addSource(work, { id: plan.reserveSource(work), name: 'contrat.pdf', pages: 2, w: 600, h: 800, size: 900, origin });
  plan.addFileLine(work, src);
  plan.commit(work, null);
  const record = toRecord(work, NOW);
  assert.deepEqual(record.work.sources[src].origin, origin);
  const back = revive(record, { [src]: new Blob(['a']) }, []);
  assert.deepEqual(back.work.sources[src].origin, origin);
});

test('ce que la personne a posé sur une page se garde avec le brouillon, dans le plan et dans l\'historique, et un ajout abîmé est écarté à la reprise', async () => {
  const backend = memoryBackend();
  const draft = store(backend);
  const work = sample();
  const line = work.lines[0];
  const uid = line.pages[1].uid;
  const good = { k: 'text', id: 'a', x: 10, y: 20, w: 200, size: 14, color: '#000000', text: 'Bonjour, tapé dès le premier caractère', bold: false, italic: false };
  plan.setEdits(work, line.id, uid, [good, { k: 'rect', id: 'b', x: 0, y: 0, w: 10, h: 10, stroke: '#d92d20', fill: '', width: 2 }]);
  plan.commit(work, { key: 'at.step.edit', vars: {} });
  draft.hold(1, new Blob(['pdf A']));
  draft.hold(2, new Blob(['pdf B']));
  draft.save(work);
  await draft.fire();
  const back = await store(backend).load([KEPT_FILE]);
  const page = back.work.lines[0].pages[1];
  assert.deepEqual(page.edits, plan.lineOf(work, line.id).pages[1].edits, 'les ajouts reviennent tels quels');
  assert.deepEqual(back.work.history.at(-1).lines[0].pages[1].edits.map(each => each.id), ['a', 'b'], 'et le point de retour les a aussi');
  assert.equal(back.work.history[0].lines[0] ? back.work.history[0].lines[0].pages[1].edits : undefined, undefined, 'un point de retour d\'avant n\'en a pas');
  // un brouillon abîmé (écrit par une autre version, ou à la main) : l'ajout invalide est écarté, jamais deviné
  const record = structuredClone(backend.stores.plan.get('doc1'));
  record.work.lines[0].pages[1].edits = [good, { k: 'rect', x: 'loin', y: 0, w: 10, h: 10, stroke: '#000000', fill: '', width: 2 }, { k: 'dessin' }];
  record.work.history.at(-1).lines[0].pages[1].edits = 'abîmé';
  backend.stores.plan.set('doc1', record);
  const damaged = await store(backend).load([KEPT_FILE]);
  assert.deepEqual(damaged.work.lines[0].pages[1].edits.map(each => each.id), ['a']);
  assert.equal(damaged.work.history.at(-1).lines[0].pages[1].edits, undefined, 'une liste qui n\'en est pas une disparaît, la page reste');
});

test('le balayage au démarrage : les brouillons de plus de 30 jours partent pour tous les documents, avec leurs PDF ; les récents et les indatables restent', async () => {
  const backend = memoryBackend();
  const old = NOW - DRAFT_MAX_AGE_MS - 1;
  for (const [key, at] of [['vieux', old], ['recent', NOW - 1000], ['limite', NOW - DRAFT_MAX_AGE_MS], ['sans-date', undefined]]) {
    await backend.put('plan', key, { at });
    await backend.put('blobs', `${key}/1`, 'pdf');
  }
  await backend.put('blobs', 'vieux/pic-a1', 'image');
  await backend.put('blobs', 'vieux2/1', 'sans plan : laissé, un autre onglet est peut-être en train de l\'écrire');
  assert.equal(await sweepDrafts(backend, NOW), 1);
  assert.deepEqual([...backend.stores.plan.keys()].sort(), ['limite', 'recent', 'sans-date']);
  assert.deepEqual([...backend.stores.blobs.keys()].sort(), ['limite/1', 'recent/1', 'sans-date/1', 'vieux2/1']);
});

test('le balayage n\'ouvre rien quand le navigateur dit qu\'il n\'y a pas de base, et un stockage refusé n\'arrête rien', async () => {
  let opened = 0;
  const backend = () => { opened += 1; return memoryBackend({ failGets: true }); };
  assert.equal(await sweepOldDrafts({ indexedDB: { databases: async () => [{ name: 'autre' }] } }, backend), 0);
  assert.equal(await sweepOldDrafts({}, backend), 0);
  assert.equal(opened, 0, 'aucune base créée pour rien');
  const warn = console.warn;
  console.warn = () => {};
  try {
    const win = { indexedDB: { databases: async () => [{ name: 'gfs-atelier' }] } };
    const failing = () => ({ keys: async () => { throw new Error('refusé'); } });
    assert.equal(await sweepOldDrafts(win, failing), 0);
  } finally { console.warn = warn; }
});

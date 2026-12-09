// Les images et la signature posées sur une page de l'atelier PDF (lot 4b, demande du porteur du 09/12). Les essais couvrent ce qui n'a pas besoin d'un navigateur : le modèle
// (une image se tire par un coin et garde ses proportions, elle se pose au milieu), le moteur (atelier/edits.js met l'image là où elle est, une seule fois par document),
// le cadre (chaque image part une fois par moteur, contrôlée), la réserve, le brouillon (les octets des images sont gardés, repris, et une image perdue n'est jamais
// dessinée), le tracé de la signature et la pose. Ce que le navigateur fait vraiment — décoder une photo, dessiner à la souris, le PDF enregistré — se mesure dans un vrai
// Grist : labo/run-atelier-picture.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';
import * as edits from '../js/atelier/atelier-edits.js';
import { AtelierFrame } from '../js/atelier/atelier-frame.js';
import { Pictures, PictureError, MAX_PICTURES, dataUrl } from '../js/atelier/atelier-pictures.js';
import { DraftStore, toRecord, revive, usedPictures, keepPictures } from '../js/atelier/atelier-draft.js';
import { boundsOfStrokes, pathOf, SIGN_SCALE } from '../js/atelier/atelier-sign-model.js';
import { Inserter } from '../js/atelier/atelier-edit-insert.js';
import { EditSession } from '../js/atelier/atelier-edit-session.js';
import * as plan from '../js/atelier/atelier-plan.js';

const PDFLib = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();
globalThis.window = { PDFLib };
new Function('window', readFileSync(new URL('../atelier/edits.js', import.meta.url), 'utf8'))(globalThis.window);
const { GfsEdits } = globalThis.window;

// Un PNG de 2 × 2 pixels, fait à la main (signature, IHDR, IDAT, IEND) : de quoi donner à pdf-lib une vraie image.
function png() {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(2, 0);
  head.writeUInt32BE(2, 4);
  head.set([8, 6, 0, 0, 0], 8); // 8 bits, RVBA
  const rows = Buffer.concat([0, 1].map(() => Buffer.concat([Buffer.from([0]), Buffer.from([255, 0, 0, 255, 0, 0, 255, 128])])));
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}

const picture = (props = {}) => edits.newEdit('image', { ref: 'pic1', x: 50, y: 60, w: 200, h: 100, ...props });

// ---------- le modèle ----------

test('une image valable est gardée telle quelle ; une référence abîmée ou une boîte sans taille est écartée', () => {
  const list = [picture(), picture({ ref: 'p1m2k3x0' })];
  assert.deepEqual(edits.cleanEdits(list), list);
  const kept = edits.cleanEdits([picture({ ref: 'PIC' }), picture({ ref: '' }), picture({ ref: 'a'.repeat(25) }), picture({ ref: 3 }), picture({ w: 0 }), picture({ h: Number.NaN }),
    picture({ ref: 'bonne' })]);
  assert.deepEqual(kept.map(one => one.ref), ['bonne'], 'seule l\'image à la référence courte, en minuscules et en chiffres, reste');
  assert.equal(edits.describe(picture(), key => key), 'at.ed.describe.image');
});

test('tirer une image par un coin garde ses proportions, le coin opposé reste en place, le plus grand des deux gestes décide', () => {
  const one = picture({ x: 50, y: 60, w: 200, h: 100 });
  const ratio = edit => edit.w / edit.h;
  const se = edits.resized(one, 'se', 100, 0);
  assert.deepEqual([se.x, se.y, se.w, se.h], [50, 60, 300, 150], 'le coin haut gauche ne bouge pas');
  const tall = edits.resized(one, 'se', 0, 100);
  assert.deepEqual([tall.w, tall.h], [400, 200], 'un geste surtout vertical agrandit aussi : (100 + 100) × 2 de large');
  const nw = edits.resized(one, 'nw', -40, 0);
  assert.deepEqual([nw.x, nw.y, nw.w, nw.h], [10, 40, 240, 120], 'le coin bas droit reste à (250, 160)');
  const ne = edits.resized(one, 'ne', 20, -10);
  assert.deepEqual([ne.x + ne.w, ne.y], [270, 50], 'le coin bas gauche reste en (50, 160)');
  assert.equal(ne.y + ne.h, 160);
  for (const edit of [se, tall, nw, ne]) assert.ok(Math.abs(ratio(edit) - 2) < 0.02, 'deux fois plus large que haute');
  const tiny = edits.resized(one, 'se', -500, -500);
  assert.ok(tiny.w >= 8 && tiny.h >= 4 && Math.abs(ratio(tiny) - 2) < 0.02, 'jamais plus petite que quelques points, ni retournée');
  assert.equal(one.w, 200, 'l\'ajout d\'origine ne change pas (les points de retour le partagent)');
  assert.deepEqual(edits.boundsOf(one), { x: 50, y: 60, w: 200, h: 100 });
  assert.deepEqual(edits.moved(one, 5, -5).x, 55);
});

test('une image se pose au milieu de la page, à la moitié de ses pixels, sans dépasser la moitié de la page', () => {
  const page = { w: 595, h: 842 };
  const small = edits.pictureBox(page, 200, 100);
  assert.deepEqual([small.w, small.h], [100, 50], '200 × 100 pixels : la moitié, en points');
  assert.deepEqual([small.x, small.y], [247.5, 396], 'au milieu');
  const photo = edits.pictureBox(page, 4000, 3000);
  assert.ok(photo.w <= 297.5 && photo.h <= 421, 'une photo tient dans la moitié de la page');
  assert.ok(Math.abs(photo.w / photo.h - 4 / 3) < 0.01, 'proportions gardées');
  const sign = edits.pictureBox(page, 400, 100, 100);
  assert.deepEqual([sign.w, sign.h], [100, 25], 'une largeur voulue');
  const huge = edits.pictureBox(page, 400, 100, 5000);
  assert.ok(huge.w <= 297.5, 'même une largeur voulue reste dans la moitié de la page');
  assert.ok(edits.pictureBox(page, 1, 1).w >= 12, 'jamais un point minuscule');
  assert.equal(edits.styleOf(picture()) && Object.keys(edits.styleOf(picture())).length, 0, 'une image ne retient aucun réglage pour la suivante');
});

// ---------- le moteur ----------

const view = { x: 0, y: 0, W: 595, H: 842, r: 0, w: 595, h: 842 };
const toUser = (v, x, y) => [v.x + x, v.y + y];

async function drawn(list, pics, { store = {}, doc = null, size = [595, 842] } = {}) {
  const out = doc || await PDFLib.PDFDocument.create();
  const page = out.addPage(size);
  const clean = GfsEdits.clean(list);
  assert.notEqual(clean, null, 'le moteur accepte la liste');
  await GfsEdits.draw(PDFLib, out, page, clean, view, toUser, store, pics);
  const again = await PDFLib.PDFDocument.load(await out.save());
  const pages = again.getPages();
  const last = pages[pages.length - 1];
  const list2 = last.node.Contents();
  const refs = !list2 ? [] : (list2.asArray ? list2.asArray() : [list2]);
  return { stream: refs.map(ref => inflateSync(again.context.lookup(ref).getContents()).toString('latin1')).join('\n'), again, out };
}

const imagesOf = doc => [...doc.context.enumerateIndirectObjects()].filter(([, object]) => object.dict && String(object.dict.get(PDFLib.PDFName.of('Subtype'))) === '/Image');

test('moteur : l\'image est écrite dans sa boîte, le bas à 842 − y − h, une seule fois par document même posée sur deux pages', async () => {
  const pics = { pic1: { bytes: png(), mime: 'image/png' } };
  const store = {};
  const first = await drawn([picture({ x: 50, y: 60, w: 200, h: 100 })], pics, { store });
  assert.match(first.stream, /200 0 0 100 50 682 cm|1 0 0 1 50 682 cm/, 'boîte de 200 × 100, bas à 842 − 60 − 100 = 682');
  assert.match(first.stream, /\/Image-?\d* Do|\/Image\S* Do/, 'l\'image est tracée');
  const before = imagesOf(first.again).length;
  assert.ok(before >= 1, 'une image (et son masque de transparence) dans le PDF');
  const second = await drawn([picture({ x: 10, y: 10, w: 40, h: 20 })], pics, { store, doc: first.out });
  assert.equal(imagesOf(second.again).length, before, 'le même PNG sur deux pages n\'est mis qu\'une fois dans le PDF');
  assert.ok(store['image:pic1'], 'l\'image posée est retenue dans le magasin du document');
});

test('moteur : une image dont les octets manquent ne dessine rien et ne fait rien échouer ; une référence abîmée est refusée en bloc', async () => {
  const { stream } = await drawn([picture({ ref: 'absente' })], {});
  assert.doesNotMatch(stream, / Do/, 'rien n\'est dessiné');
  assert.equal(GfsEdits.clean([{ k: 'image', ref: 'PIC', x: 0, y: 0, w: 10, h: 10 }]), null);
  assert.equal(GfsEdits.clean([{ k: 'image', ref: 'pic', x: 0, y: 0, w: 0, h: 10 }]), null);
  assert.equal(GfsEdits.clean([{ k: 'image', ref: 'pic', x: 0, y: 0, w: 10, h: 10 }])[0].ref, 'pic');
});

// ---------- le cadre ----------

const started = [];
after(() => { for (const one of started) { one.frame.close(); one.engine.close(); } });

function plainChannel() {
  const make = () => ({ onmessage: null, other: null, postMessage(data) { setTimeout(() => this.other.onmessage && this.other.onmessage({ data }), 0); }, close() {} });
  const port1 = make();
  const port2 = make();
  port1.other = port2;
  port2.other = port1;
  return { port1, port2 };
}

function startFrame(script) {
  const log = { frame: null, handshake: null, posted: [] };
  const doc = { createElement() {
    log.frame = { attrs: {}, listeners: {}, setAttribute(name, value) { this.attrs[name] = value; }, addEventListener(type, fn) { this.listeners[type] = fn; }, remove() {},
      contentWindow: { postMessage(message, target, ports) { log.handshake = { message, target, port: ports[0] }; } } };
    return log.frame;
  } };
  const frame = new AtelierFrame({ doc, url: 'http://x/atelier/index.html', timeout: 10000, channel: plainChannel });
  log.frame.listeners.load();
  const engine = log.handshake.port;
  engine.onmessage = event => { log.posted.push(event.data); script(event.data, reply => engine.postMessage(reply)); };
  started.push({ frame, engine });
  engine.postMessage({ type: 'ready' });
  return { frame, log };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

test('cadre : chaque image part avec la première demande qui la nomme, une seule fois par moteur, et seulement si on la connaît', async () => {
  const { frame, log } = startFrame((message, send) => { if (message.type === 'build') send({ type: 'built', req: message.req, bytes: new ArrayBuffer(4) }); });
  const bytes = new Uint8Array([1, 2, 3]).buffer;
  frame.usePictures(ref => (ref === 'pic1' ? { bytes, mime: 'image/png' } : null));
  const page = { src: 1, page: 0, rot: 0, edits: [picture({ ref: 'pic1' }), picture({ ref: 'inconnue', id: 'b' }), edits.newEdit('rect', { x: 0, y: 0, w: 5, h: 5 })] };
  await frame.build([page]);
  await frame.build([page]);
  await tick();
  const sent = log.posted.filter(message => message.type === 'build');
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].pics.map(one => [one.ref, one.mime, one.bytes.byteLength]), [['pic1', 'image/png', 3]], 'la première demande porte l\'image connue, pas l\'inconnue');
  assert.equal(sent[1].pics, undefined, 'la deuxième ne la redonne pas : le moteur l\'a déjà');
});

test('cadre : « préparer une image » rend ce que le moteur a fait, contrôlé ; une réponse abîmée est un refus', async () => {
  const good = { type: 'pictured', bytes: new Uint8Array([1]).buffer, mime: 'image/png', w: 10, h: 5, preview: new Uint8Array([2]).buffer, previewMime: 'image/png' };
  const { frame } = startFrame((message, send) => {
    if (message.type !== 'picture') return;
    if (message.bytes.byteLength === 1) send({ ...good, req: message.req });
    else if (message.bytes.byteLength === 2) send({ ...good, req: message.req, mime: 'text/html' });
    else send({ type: 'pictured', req: message.req, failed: true });
  });
  const made = await frame.prepare(new Uint8Array([9]).buffer);
  assert.deepEqual([made.mime, made.w, made.h, made.bytes.byteLength, made.preview.byteLength], ['image/png', 10, 5, 1, 1]);
  await assert.rejects(frame.prepare(new Uint8Array([9, 9]).buffer), error => error.kind === 'image');
  await assert.rejects(frame.prepare(new Uint8Array([9, 9, 9]).buffer), error => error.kind === 'image');
});

// ---------- la réserve ----------

function pool({ prepare, held = [] } = {}) {
  const frame = { prepare: prepare || (async buffer => ({ bytes: buffer, mime: 'image/png', w: 400, h: 200, preview: new Uint8Array([7]).buffer, previewMime: 'image/png' })) };
  return new Pictures({ frame: async () => frame, hold: (ref, blob, meta) => held.push({ ref, blob, meta }) });
}

test('réserve : une image prise reçoit une référence, garde ses octets pour le moteur, son aperçu pour la fenêtre et part au brouillon', async () => {
  const held = [];
  const pictures = pool({ held });
  const got = await pictures.add(new Blob([png()], { type: 'image/png' }), { name: 'logo.png' });
  assert.match(got.ref, /^[a-z0-9]{1,24}$/, 'une référence que le modèle accepte');
  assert.deepEqual([got.w, got.h], [400, 200]);
  assert.equal(pictures.has(got.ref), true);
  assert.match(pictures.url(got.ref), /^data:image\/png;base64,/, 'l\'aperçu est une adresse data: (la politique de GFS refuse blob: pour les images)');
  assert.equal(pictures.provide(got.ref).mime, 'image/png');
  assert.equal(pictures.provide('autre'), null);
  assert.deepEqual([held[0].ref, held[0].meta.name, held[0].meta.sign, held[0].blob.size > 0], [got.ref, 'logo.png', false, true]);
  const sign = await pictures.add(new Blob([png()]), { name: 'signature', sign: true });
  assert.equal(pictures.lastSignature(), sign.ref, 'la dernière signature dessinée se reprend sans la redessiner');
  assert.equal(pictures.count, 2);
  assert.notEqual(sign.ref, got.ref);
  assert.equal(dataUrl(new Uint8Array([104, 105]).buffer, 'text/plain'), 'data:text/plain;base64,aGk=');
});

test('réserve : trop d\'images, un fichier vide, une image que le moteur refuse ou un moteur muet donnent chacun leur raison', async () => {
  const pictures = pool();
  await assert.rejects(pictures.add(new Blob([])), error => error instanceof PictureError && error.kind === 'size');
  const refusing = pool({ prepare: async () => { const error = new Error('x'); error.kind = 'image'; throw error; } });
  await assert.rejects(refusing.add(new Blob([png()])), error => error.kind === 'read');
  const mute = pool({ prepare: async () => { const error = new Error('x'); error.kind = 'closed'; throw error; } });
  await assert.rejects(mute.add(new Blob([png()])), error => error.kind === 'engine');
  const full = pool();
  for (let i = 0; i < MAX_PICTURES; i++) await full.add(new Blob([new Uint8Array([i + 1, 2, 3])]));
  await assert.rejects(full.add(new Blob([new Uint8Array([200, 2, 3])])), error => error.kind === 'many');
});

test('réserve : la même image choisie une seconde fois est la même image (une référence, un envoi au brouillon) ; une autre image, ou une signature, reste à part', async () => {
  const held = [];
  const pictures = pool({ held });
  const bytes = () => new Blob([new Uint8Array([5, 6, 7, 8])]);
  const first = await pictures.add(bytes(), { name: 'logo.png' });
  const second = await pictures.add(bytes(), { name: 'logo-bis.png' });
  assert.deepEqual([second.ref, second.w, second.h], [first.ref, first.w, first.h], 'le logo posé sur la page 2 reprend la référence de la page 1');
  assert.deepEqual([pictures.count, held.length], [1, 1], 'une image dans la réserve, un envoi au brouillon');
  const other = await pictures.add(new Blob([new Uint8Array([5, 6, 7, 9])]));
  assert.notEqual(other.ref, first.ref);
  const sign = await pictures.add(bytes(), { name: 'signature', sign: true });
  assert.notEqual(sign.ref, first.ref, 'une signature dessinée n\'est jamais prise pour une image choisie');
  assert.equal(pictures.lastSignature(), sign.ref);
  // après un rechargement du brouillon, choisir le même fichier retrouve l'image reprise
  const again = pool();
  await again.restore([{ ref: 'gardee', blob: bytes(), meta: { name: 'logo.png' } }]);
  assert.equal((await again.add(bytes())).ref, 'gardee');
  assert.equal(again.count, 1);
});

test('réserve : reprendre le brouillon redonne les images sous leur référence ; celle que le moteur refuse est dite perdue', async () => {
  const pictures = pool({ prepare: async buffer => {
    if (new Uint8Array(buffer)[0] === 0) { const error = new Error('x'); error.kind = 'image'; throw error; }
    return { bytes: buffer, mime: 'image/png', w: 30, h: 30, preview: buffer, previewMime: 'image/png' };
  } });
  const lost = await pictures.restore([{ ref: 'bonne', blob: new Blob([new Uint8Array([1, 2])]), meta: { name: 'a.png', sign: true } },
    { ref: 'mauvaise', blob: new Blob([new Uint8Array([0, 2])]), meta: {} }]);
  assert.deepEqual(lost, ['mauvaise']);
  assert.deepEqual([pictures.has('bonne'), pictures.has('mauvaise'), pictures.lastSignature()], [true, false, 'bonne']);
  assert.equal(pictures.meta('bonne').name, 'a.png');
});

// ---------- le brouillon ----------

function memoryBackend() {
  const stores = { plan: new Map(), blobs: new Map() };
  const log = [];
  return { stores, log,
    async get(store, key) { const value = stores[store].get(key); return value === undefined ? null : structuredClone(value); },
    async put(store, key, value) { log.push(`put ${store} ${key}`); stores[store].set(key, structuredClone(value)); },
    async delete(store, key) { log.push(`delete ${store} ${key}`); stores[store].delete(key); },
    async keys(store, prefix) { return [...stores[store].keys()].filter(key => key.startsWith(prefix)); } };
}

function draftOf(backend) {
  const timers = [];
  const draft = new DraftStore({ backend, docKey: async () => 'doc1', now: () => 1762000000000, delay: 400, setTimer: fn => timers.push(fn) && timers.length,
    clearTimer: id => { timers[id - 1] = null; } });
  draft.fire = async () => { const last = timers.filter(Boolean).pop(); if (last) last(); await draft.flush(); };
  return draft;
}

function workWithPictures(...refs) {
  const work = plan.newWork();
  plan.addSource(work, { id: plan.reserveSource(work), name: 'A.pdf', pages: 2, w: 600, h: 800, size: 3000, origin: { kind: 'computer', blob: new Blob(['a']) } });
  plan.addFileLine(work, 1);
  plan.commit(work, { key: 'at.step.addLine', vars: { name: 'A.pdf' } });
  plan.setEdits(work, work.lines[0].id, work.lines[0].pages[0].uid, refs.map((ref, at) => picture({ ref, id: `i${at}` })));
  plan.commit(work, { key: 'at.step.edit', vars: {} });
  return work;
}

test('brouillon : les octets d\'une image posée sont écrits avant le plan qui la nomme, repris tels quels, et une image qu\'aucun point de retour ne pose plus s\'efface', async () => {
  const backend = memoryBackend();
  const draft = draftOf(backend);
  const work = workWithPictures('pic1');
  assert.deepEqual([...usedPictures(work)], ['pic1']);
  draft.hold(1, new Blob(['pdf']));
  draft.holdPicture('pic1', new Blob([png()], { type: 'image/png' }), { name: 'logo.png', sign: false, w: 2, h: 2, mime: 'image/png' });
  draft.holdPicture('inutile', new Blob(['x']), { name: 'x', sign: false, w: 1, h: 1, mime: 'image/png' });
  draft.save(work);
  await draft.fire();
  assert.deepEqual(backend.log, ['put blobs doc1/1', 'put blobs doc1/pic-pic1', 'put plan doc1'], 'les octets d\'abord, puis le plan ; l\'image que personne ne pose n\'est pas écrite');
  assert.deepEqual(backend.stores.plan.get('doc1').pics, { pic1: { name: 'logo.png', sign: false, w: 2, h: 2, mime: 'image/png' } });
  const back = await draftOf(backend).load([]);
  assert.deepEqual(Object.keys(back.pics), ['pic1']);
  assert.equal(back.pics.pic1.meta.name, 'logo.png');
  assert.equal(back.pics.pic1.blob.size > 0, true);
  assert.equal(back.lostPictures, 0);
  assert.equal(back.work.lines[0].pages[0].edits[0].ref, 'pic1', 'la modification est reprise');
  work.history.length = 0;
  plan.setEdits(work, work.lines[0].id, work.lines[0].pages[0].uid, []);
  plan.commit(work, { key: 'at.step.edit', vars: {} });
  work.history = work.history.slice(-1);
  draft.save(work);
  await draft.fire();
  assert.ok(backend.log.includes('delete blobs doc1/pic-pic1'), 'plus posée nulle part : ses octets s\'effacent');
});

test('brouillon : une image dont les octets ont disparu n\'est jamais reprise ; ses modifications sont retirées et comptées', async () => {
  const backend = memoryBackend();
  const draft = draftOf(backend);
  const work = workWithPictures('pic1', 'pic2');
  draft.hold(1, new Blob(['pdf']));
  draft.holdPicture('pic1', new Blob([png()]), { name: 'a', sign: false });
  draft.holdPicture('pic2', new Blob([png()]), { name: 'b', sign: false });
  draft.save(work);
  await draft.fire();
  backend.stores.blobs.delete('doc1/pic-pic2');
  const back = await draftOf(backend).load([]);
  assert.deepEqual(Object.keys(back.pics), ['pic1']);
  assert.equal(back.lostPictures, 1);
  assert.deepEqual(back.work.lines[0].pages[0].edits.map(edit => edit.ref), ['pic1'], 'seule l\'image qui a ses octets reste posée');
  assert.deepEqual([...usedPictures(back.work)], ['pic1'], 'ni dans les lignes ni dans l\'historique');
  const all = keepPictures(workWithPictures('pic1'), new Set());
  assert.equal(all.lines[0].pages[0].edits, undefined, 'sans plus aucune modification, la page n\'en porte plus');
  assert.deepEqual(toRecord(work, 5, { pic1: { name: 'a' } }).pics, { pic1: { name: 'a' } });
  assert.equal(revive(toRecord(work, 5), { 1: new Blob(['x']) }, []).lostPictures, 2, 'sans octets d\'image du tout, les deux sont perdues');
});

// ---------- la signature ----------

test('signature : le tracé est rogné sur ce qui est dessiné, stylo compris, sans sortir du cadre ; un point seul est un point', () => {
  assert.equal(boundsOfStrokes([], { w: 560, h: 150 }), null);
  const box = boundsOfStrokes([[{ x: 100, y: 50 }, { x: 300, y: 90 }]], { w: 560, h: 150 }, 4);
  assert.ok(box.x < 100 && box.x > 80 && box.y < 50 && box.y > 30, 'un peu de blanc autour');
  assert.ok(box.x + box.w > 300 && box.y + box.h > 90);
  const edge = boundsOfStrokes([[{ x: 1, y: 1 }, { x: 559, y: 149 }]], { w: 560, h: 150 }, 4);
  assert.deepEqual([edge.x, edge.y, edge.x + edge.w, edge.y + edge.h], [0, 0, 560, 150], 'jamais hors du cadre');
  assert.deepEqual(pathOf([{ x: 5, y: 6 }], 4), [['dot', 5, 6, 2]]);
  const steps = pathOf([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 10 }]);
  assert.deepEqual(steps.map(step => step[0]), ['move', 'curve', 'line'], 'des courbes qui passent par le milieu de deux points voisins');
  assert.deepEqual(steps[1], ['curve', 10, 0, 15, 5]);
  assert.deepEqual(pathOf([]), []);
});

// ---------- la pose ----------

function insertion({ pictures, signs = [], files = [] } = {}) {
  const page = { uid: 'u1', edits: [] };
  const log = { says: [], changed: 0 };
  const session = new EditSession({ pages: () => [page], change: (uid, list) => { page.edits = list; } });
  const stage = { size: { w: 600, h: 800 }, render() {} };
  const inserter = new Inserter({ doc: {}, container: {}, inertTargets: () => [], t: key => key, session, stage, pictures, say: text => log.says.push(text), changed: () => { log.changed++; },
    open: () => true, pick: async () => files.shift() || null, askSign: async opts => { log.asked = opts; return signs.shift() || null; } });
  return { inserter, session, page, log };
}

test('pose : une image choisie se pose au milieu de la page, devient l\'ajout choisi, et « Annuler » la retire', async () => {
  const { inserter, session, page, log } = insertion({ pictures: pool(), files: [new Blob([png()]), null] });
  session.use('rect');
  await inserter.image();
  assert.equal(page.edits.length, 1);
  const [edit] = page.edits;
  assert.equal(edit.k, 'image');
  assert.deepEqual([edit.w, edit.h], [200, 100], '400 × 200 pixels, à la moitié');
  assert.deepEqual([edit.x, edit.y], [200, 350], 'au milieu de 600 × 800');
  assert.equal(session.selected, edit.id);
  assert.equal(session.tool, 'select', 'l\'outil revient à « Choisir »');
  assert.ok(log.says.includes('at.ed.image.reading') && log.says.some(text => text === 'at.ed.said.added'), 'la phrase du pied dit ce qui se passe');
  await inserter.image();
  assert.equal(page.edits.length, 1, 'un choix annulé ne pose rien');
  session.undo();
  assert.equal(page.edits.length, 0, '« Annuler » défait la pose');
});

test('pose : une image refusée dit pourquoi et ne pose rien', async () => {
  const refusing = new Pictures({ frame: async () => ({ prepare: async () => { const error = new Error('x'); error.kind = 'image'; throw error; } }), hold() {} });
  const { inserter, page, log } = insertion({ pictures: refusing, files: [new Blob([png()])] });
  await inserter.image();
  assert.equal(page.edits.length, 0);
  assert.equal(log.says.at(-1), 'at.ed.image.read');
});

test('pose : la signature dessinée se pose à la moitié de sa largeur d\'écran ; la reprendre ne la redessine pas et ne la garde qu\'une fois', async () => {
  const pictures = pool({ prepare: async buffer => ({ bytes: buffer, mime: 'image/png', w: 400, h: 100, preview: buffer, previewMime: 'image/png' }) });
  const { inserter, session, page, log } = insertion({ pictures, signs: [{ blob: new Blob([png()]) }, { reuse: true }, null] });
  await inserter.signature();
  assert.equal(log.asked.previous, false, 'rien à reprendre la première fois');
  const first = page.edits[0];
  assert.deepEqual([first.w, first.h], [400 / SIGN_SCALE / 2, 100 / SIGN_SCALE / 2], 'la moitié de la largeur dessinée à l\'écran');
  assert.equal(pictures.meta(first.ref).sign, true);
  session.go(0);
  await inserter.signature();
  assert.equal(log.asked.previous, true, 'la dernière signature est proposée');
  assert.equal(page.edits.length, 2);
  assert.equal(page.edits[1].ref, first.ref, 'la même image, posée une seconde fois');
  assert.equal(pictures.count, 1, 'une seule image dans la réserve');
  await inserter.signature();
  assert.equal(page.edits.length, 2, 'un cadre fermé sans rien ne pose rien');
});

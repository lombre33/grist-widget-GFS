// Les images de l'atelier PDF (lot 2b, demande du porteur du 08/12) : quels fichiers sont des images, les noms (du PDF que des images font, des images que des pages font),
// le ZIP qui les range, le moteur vu de la page (`images`, `render`), la lecture d'images comme source (`Sources.fromImages`) et ce que « Tout conserver » en garde. Du code
// sans écran : essayé tel quel ; ce que pdf-lib et pdf.js font vraiment (une page A4 par image, le sens EXIF, un rendu en PNG) se mesure dans un vrai navigateur
// (labo/run-atelier-images.mjs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { isImageFile, pdfNameOf, imageNames, IMAGE_ACCEPT } from '../js/atelier/atelier-images.js';
import { makeZip, crc32 } from '../js/atelier/zip-store.js';
import { AtelierFrame, AtelierError } from '../js/atelier/atelier-frame.js';
import { Sources } from '../js/atelier/atelier-sources.js';
import { jobsOf, summaryOf, KEEP } from '../js/atelier/atelier-save-jobs.js';
import { toRecord, revive } from '../js/atelier/atelier-draft.js';
import * as plan from '../js/atelier/atelier-plan.js';

test('une image se reconnaît à son type, ou à défaut à son extension ; un PDF n\'en est pas une', () => {
  assert.equal(isImageFile({ name: 'a.bin', type: 'image/webp' }), true);
  assert.equal(isImageFile({ name: 'Photo.JPG', type: '' }), true);
  assert.equal(isImageFile({ name: 'scan.heic', type: '' }), true, 'reconnue pour être refusée avec une phrase, pas ignorée');
  assert.equal(isImageFile({ name: 'a.pdf', type: 'application/pdf' }), false);
  assert.equal(isImageFile(null), false);
  assert.match(IMAGE_ACCEPT, /image\/\*/);
});

test('le PDF que font des images porte le nom de l\'image seule, sinon « Images »', () => {
  assert.equal(pdfNameOf([{ name: 'Plan du site.png' }], 'Images'), 'Plan du site.pdf');
  assert.equal(pdfNameOf([{ name: 'a.jpg' }, { name: 'b.jpg' }], 'Images'), 'Images.pdf');
  assert.equal(pdfNameOf([{ name: '.png' }], 'Images'), 'Images.pdf');
});

test('les noms des images de pages : une seule telle quelle, plusieurs numérotées dans un ZIP (l\'ordre se garde au tri)', () => {
  const one = imageNames({ base: 'Rapport', ranks: [2], total: 12, format: 'png' });
  assert.deepEqual([one.single, one.names], [true, ['Rapport - page 3.png']]);
  const many = imageNames({ base: 'Rapport', ranks: [0, 1, 9], total: 12, format: 'jpeg', zipWord: 'images', pageWord: 'page' });
  assert.deepEqual(many.names, ['Rapport - page 01.jpg', 'Rapport - page 02.jpg', 'Rapport - page 10.jpg']);
  assert.equal(many.zip, 'Rapport - images.zip');
  assert.equal(many.single, false);
});

test('le ZIP : somme de contrôle connue, entrées stockées, noms en UTF-8, répertoire central cohérent', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const files = [{ name: 'A - page 1.png', bytes: new Uint8Array([1, 2, 3, 4, 5]) }, { name: 'é page 2.png', bytes: new TextEncoder().encode('bonjour') }];
  const zip = makeZip(files, new Date(2026, 11, 8, 14, 30, 10));
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2, 'deux entrées');
  let at = view.getUint32(end + 16, true);
  assert.equal(view.getUint32(end + 12, true), end - at, 'la taille du répertoire central');
  const decoder = new TextDecoder();
  files.forEach(file => {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    assert.equal(view.getUint16(at + 8, true) & 0x0800, 0x0800, 'noms en UTF-8');
    assert.equal(view.getUint16(at + 10, true), 0, 'stocké, sans compression');
    assert.equal(view.getUint32(at + 16, true), crc32(file.bytes));
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    assert.equal(decoder.decode(zip.slice(at + 46, at + 46 + nameLength)), file.name);
    assert.equal(view.getUint32(local, true), 0x04034b50);
    const dataAt = local + 30 + view.getUint16(local + 26, true);
    assert.deepEqual([...zip.slice(dataAt, dataAt + size)], [...file.bytes]);
    at += 46 + nameLength;
  });
  assert.equal(view.getUint16(10 + 0, true) >> 11, 14, 'l\'heure du premier fichier : 14 h');
});

// ---------- le moteur vu de la page ----------

function engineFrame(script) {
  const log = { frame: null, handshake: null, posted: [] };
  const doc = { createElement() {
    log.frame = { attrs: {}, className: '', tabIndex: 0, src: '', listeners: {}, setAttribute(name, value) { this.attrs[name] = value; },
      addEventListener(type, fn) { this.listeners[type] = fn; }, remove() {}, contentWindow: { postMessage(message, target, ports) { log.handshake = { port: ports[0] }; } } };
    return log.frame;
  } };
  const frame = new AtelierFrame({ doc, url: 'http://x/atelier/index.html', timeout: 10000 });
  log.frame.listeners.load();
  const engine = log.handshake.port;
  engine.onmessage = event => { log.posted.push(event.data); script(event.data, (reply, transfer) => engine.postMessage(reply, transfer || [])); };
  opened.push({ frame, engine });
  engine.postMessage({ type: 'ready' });
  return { frame, engine, log };
}
const opened = [];
after(() => { for (const one of opened) { one.frame.close(); one.engine.close(); } });

test('des images au moteur : les octets sont transférés, le PDF revient ; un échec dit le rang de l\'image refusée', async () => {
  const { frame, log } = engineFrame((message, send) => {
    if (message.type !== 'images') return;
    if (message.images.length === 2) { const bytes = new Uint8Array([37, 80, 68, 70]).buffer; send({ type: 'imaged', req: message.req, bytes }, [bytes]); }
    else send({ type: 'imaged', req: message.req, failed: true, index: 1 });
  });
  await frame.ready;
  const pdf = await frame.images([new Uint8Array([1]).buffer, new Uint8Array([2]).buffer]);
  assert.equal(pdf.byteLength, 4);
  const sent = log.posted.find(message => message.type === 'images');
  assert.equal(sent.images.length, 2);
  await assert.rejects(frame.images([new Uint8Array([1]).buffer, new Uint8Array([2]).buffer, new Uint8Array([3]).buffer]),
    error => error instanceof AtelierError && error.kind === 'image' && error.which === '1');
});

test('une page en image : le format, la netteté et le rang partent ; l\'image revient contrôlée ; un type inconnu ou une réponse vide refuse', async () => {
  const { frame, log } = engineFrame((message, send) => {
    if (message.type !== 'render') return;
    if (message.at === 0) { const bytes = new Uint8Array([137, 80]).buffer; send({ type: 'rendered', req: message.req, bytes, mime: 'image/png', w: 1240, h: 1754 }, [bytes]); }
    else if (message.at === 1) send({ type: 'rendered', req: message.req, bytes: new Uint8Array([1]).buffer, mime: 'text/html', w: 1, h: 1 });
    else send({ type: 'rendered', req: message.req, failed: true });
  });
  await frame.ready;
  const made = await frame.render({ src: 1, page: 0, rot: 0 }, null, { date: 'd', title: 't' }, 0, 5, 150, 'png');
  assert.deepEqual([made.mime, made.w, made.h, made.bytes.byteLength], ['image/png', 1240, 1754, 2]);
  const sent = log.posted.find(message => message.type === 'render');
  assert.deepEqual([sent.at, sent.total, sent.dpi, sent.format, sent.pages.length], [0, 5, 150, 'png', 1]);
  for (const at of [1, 2]) await assert.rejects(frame.render({ src: 1, page: 0, rot: 0 }, null, null, at, 5, 150, 'jpeg'), error => error instanceof AtelierError && error.kind === 'render');
});

// ---------- lire des images comme source ----------

function sourcesFor({ images }) {
  const work = plan.newWork();
  const notices = [];
  const kept = [];
  const frame = { images, async open(id) { return { pages: 2, w: 595.28, h: 841.89, id }; } };
  const sources = new Sources({ work: () => work, frame: async () => frame, t: (key, vars) => `${key}${vars ? JSON.stringify(vars) : ''}`, notice: text => notices.push(text),
    onRead: (id, blob) => kept.push([id, blob]), ask: async opts => { notices.push(`ask:${opts.title}`); return false; }, files: () => [], kept: { has: () => false }, locale: () => 'fr' });
  return { work, sources, notices, kept };
}

test('des images lues : une source « générée » de l\'ordinateur, nommée d\'après l\'image seule ; le brouillon en garde les octets', async () => {
  const { work, sources, kept } = sourcesFor({ images: async buffers => { assert.equal(buffers.length, 1); return new Uint8Array([37, 80, 68, 70, 45]).buffer; } });
  const got = await sources.fromImages([Object.assign(new Blob([new Uint8Array([255, 216, 255])]), { name: 'Plan.jpg' })]);
  assert.equal(got.name, 'Plan.pdf');
  assert.equal(got.pages, 2);
  const source = work.sources[got.src];
  assert.equal(source.origin.kind, 'computer');
  assert.equal(source.origin.generated, true);
  assert.equal(kept.length, 1);
});

test('une image que le moteur ne lit pas est nommée, avec un bouton ; rien n\'entre dans le plan', async () => {
  const { work, sources, notices } = sourcesFor({ images: async () => { throw new AtelierError('image', '1'); } });
  const files = [Object.assign(new Blob([new Uint8Array([1])]), { name: 'ok.png' }), Object.assign(new Blob([new Uint8Array([2])]), { name: 'scan.heic' })];
  assert.equal(await sources.fromImages(files), null);
  assert.deepEqual(notices.filter(text => text.startsWith('ask:')), ['ask:at.images.failTitle']);
  assert.deepEqual(Object.keys(work.sources), []);
});

// ---------- « Tout conserver » ----------

test('un PDF fait d\'images n\'a pas d\'original : « Tout conserver » ne garde pas son PDF d\'origine à part, mais garde les étapes', () => {
  const work = plan.newWork();
  const src = plan.addSource(work, { name: 'Images.pdf', pages: 3, size: 3000, w: 595, h: 842, origin: { kind: 'computer', blob: new Blob(['x']), generated: true } });
  const line = plan.addFileLine(work, src);
  plan.commit(work, { key: 'at.step.open', vars: {} });
  plan.removePages(work, line.id, [line.pages[0].uid]);
  plan.commit(work, { key: 'at.step.remove', vars: { n: 1 } });
  plan.rotatePages(work, line.id, [line.pages[0].uid], 90);
  plan.commit(work, { key: 'at.step.rotate', vars: { n: 1 } });
  const t = key => key;
  const jobs = jobsOf(work, { name: 'Final.pdf', keep: KEEP.all, t });
  assert.equal(jobs.original, null);
  assert.equal(jobs.steps.length, 1, 'l\'état après le retrait de la page ; le dernier état est le document final');
  assert.deepEqual(summaryOf(work, jobs, t).rows.map(row => row.kind), ['step', 'final']);
  const own = plan.newWork();
  const ownSrc = plan.addSource(own, { name: 'Scan.pdf', pages: 2, size: 2000, w: 595, h: 842, origin: { kind: 'computer', blob: new Blob(['y']) } });
  plan.addFileLine(own, ownSrc);
  plan.commit(own, { key: 'at.step.open', vars: {} });
  plan.removePages(own, own.lines[0].id, [own.lines[0].pages[0].uid]);
  plan.commit(own, { key: 'at.step.remove', vars: { n: 1 } });
  assert.ok(jobsOf(own, { name: 'Final.pdf', keep: KEEP.all, t }).original, 'un PDF venu de l\'ordinateur garde son original');
});

test('un PDF fait d\'images, tel que fabriqué, est un travail à enregistrer : il n\'est jamais « identique à l\'original »', () => {
  const generated = plan.newWork();
  plan.addFileLine(generated, plan.addSource(generated, { name: 'Images.pdf', pages: 2, size: 20, w: 595, h: 842, origin: { kind: 'computer', blob: new Blob(['x']), generated: true } }));
  plan.commit(generated, { key: 'at.step.open', vars: {} });
  assert.equal(plan.isUnchanged(generated), false);
  const opened = plan.newWork();
  plan.addFileLine(opened, plan.addSource(opened, { name: 'Scan.pdf', pages: 2, size: 20, w: 595, h: 842, origin: { kind: 'computer', blob: new Blob(['x']) } }));
  plan.commit(opened, { key: 'at.step.open', vars: {} });
  assert.equal(plan.isUnchanged(opened), true, 'un PDF ouvert tel quel reste « rien à enregistrer »');
});

test('le brouillon retient qu\'une source est générée (elle ne devient pas un « original » à la reprise)', () => {
  const work = plan.newWork();
  const src = plan.addSource(work, { name: 'Images.pdf', pages: 1, size: 10, w: 595, h: 842, origin: { kind: 'computer', blob: new Blob(['x']), generated: true } });
  plan.addFileLine(work, src);
  plan.commit(work, { key: 'at.step.open', vars: {} });
  const record = JSON.parse(JSON.stringify(toRecord(work, 1)));
  assert.deepEqual(record.work.sources[src].origin, { kind: 'computer', generated: true });
  const back = revive(record, { [src]: new Blob(['x']) }, []);
  assert.equal(back.work.sources[src].origin.generated, true);
  assert.equal(back.work.sources[src].origin.kind, 'computer');
});

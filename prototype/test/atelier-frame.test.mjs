// Le moteur de l'atelier PDF vu de la page (js/atelier/atelier-frame.js ; demande du porteur du 08/12) : le cadre isolé, le canal privé, ce que GFS demande et ce qu'il accepte en
// retour (rien n'est pris tel quel), les refus, l'annulation d'une vignette, la fermeture. Le cadre est joué sur une doublure ; ce que pdf-lib et pdf.js font vraiment se mesure
// dans un vrai navigateur (atelier/moteur.js, mesuré dans Chromium).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { AtelierFrame, AtelierError, buildFrame } from '../js/atelier/atelier-frame.js';

function page() {
  const log = { frame: null, handshake: null, posted: [] };
  const doc = { createElement() {
    const attrs = {};
    log.frame = { attrs, className: '', tabIndex: 0, src: '', removed: false, listeners: {}, setAttribute(name, value) { attrs[name] = value; },
      addEventListener(type, fn) { this.listeners[type] = fn; }, remove() { this.removed = true; },
      contentWindow: { postMessage(message, target, ports) { log.handshake = { message, target, port: ports[0] }; } } };
    return log.frame;
  } };
  return { doc, log };
}

// Le moteur joué : reçoit le port du cadre, répond à `script(message, send)`.
const started = [];
after(() => { for (const one of started) { one.frame.close(); one.engine.close(); } }); // un port ouvert garde Node en vie

// Un canal qui rend les objets tels quels (un vrai canal clone ce qu'il porte, et Node n'a pas d'ImageBitmap : une doublure avec une méthode `close` ne passerait pas).
function plainChannel() {
  const make = () => ({ onmessage: null, other: null, postMessage(data) { setTimeout(() => this.other.onmessage && this.other.onmessage({ data }), 0); }, close() {} });
  const port1 = make();
  const port2 = make();
  port1.other = port2;
  port2.other = port1;
  return { port1, port2 };
}

function start(script, options = {}) {
  const { doc, log } = page();
  const frame = new AtelierFrame({ doc, url: 'http://x/atelier/index.html', timeout: options.timeout || 10000, ...(options.plain ? { channel: plainChannel } : {}) });
  log.frame.listeners.load();
  const engine = log.handshake.port;
  engine.onmessage = event => { log.posted.push(event.data); script(event.data, (reply, transfer) => engine.postMessage(reply, transfer || [])); };
  started.push({ frame, engine });
  return { frame, engine, log };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 5));

test('le cadre : isolé (sandbox sans allow-same-origin), caché, sans tabulation ; le port est remis avec le seul mot « atelier », à la cible opaque', () => {
  const { log } = start(() => {});
  assert.equal(log.frame.attrs.sandbox, 'allow-scripts');
  assert.equal(log.frame.attrs['aria-hidden'], 'true');
  assert.equal(log.frame.tabIndex, -1);
  assert.equal(log.frame.className, 'at-frame');
  assert.deepEqual(log.handshake.message, { gfs: 'atelier' });
  assert.equal(log.handshake.target, '*');
  assert.ok(buildFrame({ createElement: () => ({ setAttribute() {}, addEventListener() {} }) }, 'u'));
});

test('lire un PDF : rien ne part avant « prêt » ; les octets sont transférés ; la réponse est contrôlée', async () => {
  const { frame, engine, log } = start((message, send) => { if (message.type === 'open') send({ type: 'opened', src: message.src, pages: 3, w: 300, h: 400 }); });
  const buffer = new Uint8Array([37, 80, 68, 70]).buffer;
  const opened = frame.open(7, buffer);
  await tick();
  assert.deepEqual(log.posted, [], 'le moteur n\'est pas prêt : aucune demande n\'est partie');
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  assert.deepEqual(await opened, { pages: 3, w: 300, h: 400 });
  assert.equal(buffer.byteLength, 0, 'les octets ont été transférés : l\'appelant n\'en dispose plus');
  assert.equal(log.posted[0].bytes.byteLength, 4);
});

test('un PDF refusé : protégé, abîmé, trop gros ; une raison inconnue devient « abîmé » ; une réponse sans pages aussi', async () => {
  const replies = { 1: { type: 'refused', src: 1, reason: 'password' }, 2: { type: 'refused', src: 2, reason: 'big' }, 3: { type: 'refused', src: 3, reason: 'bizarre' },
    4: { type: 'opened', src: 4, pages: 0, w: 1, h: 1 } };
  const { frame, engine } = start((message, send) => { if (message.type === 'open') send(replies[message.src]); });
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  const kinds = [];
  for (const src of [1, 2, 3, 4]) {
    await frame.open(src, new ArrayBuffer(8)).catch(error => { assert.ok(error instanceof AtelierError); kinds.push(error.kind); });
  }
  assert.deepEqual(kinds, ['password', 'big', 'damaged', 'damaged']);
});

test('une vignette : le bitmap et sa taille ; une vignette ratée ou annulée vaut null ; une réponse qui n\'est plus attendue est fermée', async () => {
  const closed = [];
  const bitmap = id => ({ close() { closed.push(id); } });
  const { frame, engine, log } = start((message, send) => {
    if (message.type !== 'thumb') return;
    if (message.page === 0) send({ type: 'thumb', req: message.req, bitmap: bitmap('a'), w: 120, h: 90 });
    else if (message.page === 1) send({ type: 'thumb', req: message.req, failed: true });
  }, { plain: true });
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  const ok = frame.thumb(1, 0, 90, 120.4);
  assert.equal((await ok.promise).w, 120);
  assert.equal(log.posted.find(message => message.type === 'thumb').width, 120, 'la largeur est entière');
  assert.equal(await frame.thumb(1, 1, 0, 120).promise, null);
  const late = frame.thumb(1, 2, 0, 120);
  await tick();
  late.cancel();
  assert.equal(await late.promise, null);
  await tick();
  assert.ok(log.posted.some(message => message.type === 'cancel'), 'le moteur est prévenu');
  engine.postMessage({ type: 'thumb', req: 9999, bitmap: bitmap('b'), w: 1, h: 1 });
  await tick();
  assert.deepEqual(closed, ['b'], 'un bitmap que personne n\'attend est fermé');
});

test('une vignette annulée avant « prêt » ne part jamais', async () => {
  const { frame, engine, log } = start(() => {});
  const early = frame.thumb(1, 0, 0, 100);
  early.cancel();
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  assert.equal(await early.promise, null);
  assert.equal(log.posted.filter(message => message.type === 'thumb').length, 0);
});

test('fabriquer : les octets reviennent ; une réponse vide ou un échec refuse avec « build »', async () => {
  const { frame, engine } = start((message, send) => {
    if (message.type !== 'build') return;
    if (message.meta.title === 'ok') { const bytes = new Uint8Array([1, 2, 3]).buffer; send({ type: 'built', req: message.req, bytes }, [bytes]); }
    else if (message.meta.title === 'vide') send({ type: 'built', req: message.req, bytes: new ArrayBuffer(0) });
    else send({ type: 'built', req: message.req, failed: 'pages' });
  });
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  assert.equal((await frame.build([{ src: 1, page: 0, rot: 0 }], { title: 'ok' })).byteLength, 3);
  for (const title of ['vide', 'raté']) {
    await assert.rejects(frame.build([], { title }), error => error instanceof AtelierError && error.kind === 'build');
  }
});

test('fabriquer avec des repères : ils partent avec le message, tels quels ; sans repère, `null`', async () => {
  const { frame, engine, log } = start((message, send) => { if (message.type === 'build') send({ type: 'built', req: message.req, bytes: new Uint8Array([1]).buffer }); });
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  const marks = { items: [{ text: '{n}', h: 'c', v: 'b', size: 10, gray: 0.1, from: 0, first: 1, row: 0 }], watermark: null };
  await frame.build([{ src: 1, page: 0, rot: 0 }], { title: 't', subject: 's' }, marks, { date: '8 décembre 2026', title: 't' });
  await frame.build([{ src: 1, page: 0, rot: 0 }], { title: 't' });
  const [withMarks, without] = log.posted.filter(message => message.type === 'build');
  assert.deepEqual(withMarks.marks, marks);
  assert.deepEqual(withMarks.tokens, { date: '8 décembre 2026', title: 't' });
  assert.equal(withMarks.meta.subject, 's');
  assert.equal(without.marks, null);
  assert.equal(without.tokens, null);
});

test('l\'aperçu d\'une page avec ses repères : la page, son rang et le nombre de pages partent ; le bitmap revient ; annuler le fait savoir au moteur', async () => {
  const closed = [];
  const { frame, engine, log } = start((message, send) => {
    if (message.type === 'preview' && message.at === 0) send({ type: 'preview', req: message.req, bitmap: { close() { closed.push('a'); } }, w: 380, h: 538, pw: 595.28, ph: 841.89 });
    else if (message.type === 'preview' && message.at === 1) send({ type: 'preview', req: message.req, failed: true });
  }, { plain: true });
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  const marks = { items: [], watermark: { text: 'COPIE', size: 80, opacity: 0.3, angle: 45, gray: 0.5 } };
  const first = frame.preview({ src: 1, page: 2, rot: 90 }, marks, { date: 'd', title: 't' }, 0, 12, 380.2);
  assert.deepEqual(await first.promise && { w: (await first.promise).w, h: (await first.promise).h }, { w: 380, h: 538 });
  assert.deepEqual([(await first.promise).pw, (await first.promise).ph], [595.28, 841.89], 'la taille de la page en points arrive avec l\'image (lot 4 : les ajouts se posent dans son repère)');
  const sent = log.posted.find(message => message.type === 'preview');
  assert.deepEqual([sent.pages, sent.at, sent.total, sent.width], [[{ src: 1, page: 2, rot: 90 }], 0, 12, 380]);
  assert.deepEqual(sent.marks, marks);
  assert.equal(await frame.preview({ src: 1, page: 0, rot: 0 }, null, null, 1, 12, 380).promise, null, 'un aperçu raté vaut null');
  const late = frame.preview({ src: 1, page: 0, rot: 0 }, null, null, 2, 12, 380);
  await tick();
  late.cancel();
  assert.equal(await late.promise, null);
  await tick();
  assert.ok(log.posted.some(message => message.type === 'cancel'));
  engine.postMessage({ type: 'preview', req: 9999, bitmap: { close() { closed.push('b'); } }, w: 1, h: 1 });
  await tick();
  assert.deepEqual(closed, ['b'], 'un aperçu que personne n\'attend est fermé');
});

test('une bibliothèque qui ne vient pas : « prêt » refuse avec la bibliothèque nommée ; un cadre qui ne répond pas, avec « frame » ; fermer refuse ce qui attend', async () => {
  const one = start(() => {});
  one.engine.postMessage({ type: 'fail', reason: 'library', which: 'pdfjs' });
  await assert.rejects(one.frame.ready, error => error.kind === 'library' && error.which === 'pdfjs');
  await assert.rejects(one.frame.open(1, new ArrayBuffer(4)), error => error.kind === 'library');
  one.frame.close();
  const two = start(() => {}, { timeout: 20 });
  await assert.rejects(two.frame.ready, error => error.kind === 'frame');
  const three = start(() => {});
  three.engine.postMessage({ type: 'ready' });
  await three.frame.ready;
  const waiting = three.frame.build([{ blank: true, w: 10, h: 10, rot: 0 }]);
  three.frame.close();
  await assert.rejects(waiting, error => error.kind === 'closed');
  assert.equal(three.log.frame.removed, true);
});

test('ce que le moteur envoie sans y avoir été invité est ignoré', async () => {
  const { frame, engine } = start(() => {});
  engine.postMessage({ type: 'ready' });
  await frame.ready;
  for (const junk of [null, 'x', 5, { type: 'opened', src: 99, pages: 3, w: 1, h: 1 }, { type: 'built', req: 42, bytes: new ArrayBuffer(3) }, { type: 'inconnu' }]) engine.postMessage(junk);
  await tick();
  frame.forget(1);
  frame.close();
});

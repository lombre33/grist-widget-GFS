// La compression de l'atelier PDF (lot 3, demande du porteur du 08/12) : le niveau de compression est un réglage du document final (`decor.compress`), le moteur le
// demande à la fabrication (`build`) et mesure le poids de chaque niveau (`measure`) ; le moteur lui-même (atelier/compress.js) refait les images d'un PDF de pdf-lib.
// Les essais jouent le moteur avec un faux codec (ce que le navigateur sait faire — décoder un JPEG, le refaire à la taille voulue — se mesure dans un vrai navigateur :
// labo/run-atelier-compress.mjs) ; ils vérifient le reste : quelles images sont refaites, à quelle taille, ce qui reste tel quel, le dictionnaire qui remplace l'ancien.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { cleanDecor, keyOf, isEmpty, partsOf, compressOf, weightFactor, defaultDecor } from '../js/atelier/atelier-marks.js';
import { AtelierFrame } from '../js/atelier/atelier-frame.js';
import { jobsOf, KEEP } from '../js/atelier/atelier-save-jobs.js';
import * as plan from '../js/atelier/atelier-plan.js';

const PDFLib = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();
globalThis.window = { PDFLib };
new Function('window', readFileSync(new URL('../atelier/compress.js', import.meta.url), 'utf8'))(globalThis.window);
const { GfsCompress } = globalThis.window;
const { PDFDocument, PDFName, PDFRawStream } = PDFLib;

// ---------- ce que le plan en sait ----------

test('un niveau de compression est un réglage du document final : ramené dans ses bornes, compté dans la clé, jamais « vide »', () => {
  assert.equal(defaultDecor().compress, '');
  assert.equal(cleanDecor({ compress: 'medium' }).compress, 'medium');
  assert.equal(cleanDecor({ compress: 'extreme' }).compress, '', 'un niveau inconnu (un brouillon d\'une autre version) est écarté');
  assert.equal(cleanDecor({ compress: 'medium', compressRatio: 7 }).compressRatio, 1, 'le rapport de poids reste entre 0 et 1');
  assert.equal(cleanDecor({ compress: '', compressRatio: 0.4 }).compressRatio, 0, 'sans niveau, pas de rapport');
  assert.equal(isEmpty(cleanDecor({ compress: 'light' })), false);
  assert.equal(isEmpty(cleanDecor({})), true);
  assert.notEqual(keyOf(cleanDecor({ compress: 'light' })), keyOf(cleanDecor({ compress: 'strong' })));
  assert.equal(keyOf(cleanDecor({ compress: '' })), '', 'sans repère ni compression, la clé reste vide (rien ne change)');
  assert.deepEqual(partsOf(cleanDecor({ compress: 'strong' })), ['compress']);
  assert.equal(compressOf(null), '');
  assert.equal(compressOf(cleanDecor({ compress: 'light' })), 'light');
});

test('le rapport mesuré sert aux poids estimés de l\'enregistrement, jamais plus de 1 ni moins de 2 %', () => {
  assert.equal(weightFactor(null), 1);
  assert.equal(weightFactor(cleanDecor({ compress: 'medium' })), 1, 'pas mesuré : l\'estimation reste celle du PDF tel quel');
  assert.equal(weightFactor(cleanDecor({ compress: 'medium', compressRatio: 0.25 })), 0.25);
  assert.equal(weightFactor(cleanDecor({ compress: 'strong', compressRatio: 0.001 })), 0.02);
});

function lined(decor = null) {
  const work = plan.newWork();
  work.sources[1] = { id: 1, name: 'A.pdf', pages: 4, size: 4000, origin: { kind: 'kept', file: { name: 'A.pdf' } } };
  const line = plan.addFileLine(work, 1, { final: true });
  plan.commit(work, { key: 'at.step.open', vars: { name: 'A.pdf' } });
  if (decor) { plan.setDecor(work, line.id, decor); plan.commit(work, { key: 'at.step.compress', vars: {} }); }
  return { work, line };
}

test('compresser un PDF intact n\'est pas « rien à enregistrer » ; la compression fait une version de « Tout conserver »', () => {
  const { work } = lined();
  assert.equal(plan.isUnchanged(work), true);
  const compressed = lined(cleanDecor({ compress: 'medium', compressRatio: 0.5 }));
  assert.equal(plan.isUnchanged(compressed.work), false);
  const versions = plan.versionsOf(lined(cleanDecor({ compress: 'light' })).work);
  assert.equal(versions.length, 0, 'seul état d\'origine puis le final : pas de version intermédiaire');
  const jobs = jobsOf(compressed.work, { name: 'A.pdf', keep: KEEP.temp, t: key => key });
  assert.equal(jobs.final.decor.compress, 'medium');
  assert.equal(jobs.final.bytes, 2000, 'le poids estimé suit le rapport mesuré (4 000 octets × 0,5)');
});

// ---------- le moteur vu de la page ----------

const opened = [];
after(() => { for (const one of opened) { one.frame.close(); one.engine.close(); } });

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
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

test('`build` porte le niveau de compression au moteur ; sans niveau il porte une chaîne vide', async () => {
  const { frame, log } = engineFrame((message, send) => {
    if (message.type === 'build') { const bytes = new Uint8Array([37, 80, 68, 70]).buffer; send({ type: 'built', req: message.req, bytes }, [bytes]); }
  });
  await frame.ready;
  await frame.build([{ src: 1, page: 0, rot: 0 }], {}, null, null, 'strong');
  await frame.build([{ src: 1, page: 0, rot: 0 }]);
  const builds = log.posted.filter(message => message.type === 'build');
  assert.deepEqual(builds.map(message => message.compress), ['strong', '']);
});

test('`measure` : un poids par niveau, dans l\'ordre ; ce qui est faux n\'est pas pris ; la fin dit « done »', async () => {
  const { frame, log } = engineFrame((message, send) => {
    if (message.type !== 'measure') return;
    send({ type: 'measured', req: message.req, level: 'none', size: 1000, images: 3, reduced: 0 });
    send({ type: 'measured', req: message.req, level: 'bogus', size: 10, images: 1, reduced: 1 });
    send({ type: 'measured', req: message.req, level: 'light', size: -4, images: 3, reduced: 3 });
    send({ type: 'measured', req: message.req, level: 'medium', size: 400, images: 3, reduced: 2 });
    send({ type: 'measured', req: message.req, done: true });
  });
  await frame.ready;
  const seen = [];
  const outcome = await frame.measure([{ src: 1, page: 0, rot: 0 }], null, { date: 'd', title: 't' }, level => seen.push(level)).promise;
  assert.equal(outcome, 'done');
  assert.deepEqual(seen, [{ level: 'none', size: 1000, images: 3, reduced: 0 }, { level: 'medium', size: 400, images: 3, reduced: 2 }]);
  assert.equal(log.posted.find(message => message.type === 'measure').pages.length, 1);
});

test('`measure` : un échec du moteur dit « failed », une annulation prévient le moteur et ne rend jamais de poids de plus', async () => {
  const failing = engineFrame((message, send) => { if (message.type === 'measure') send({ type: 'measured', req: message.req, failed: true }); });
  await failing.frame.ready;
  assert.equal(await failing.frame.measure([], null, null, () => {}).promise, 'failed');

  const slow = engineFrame(() => {});
  await slow.frame.ready;
  const seen = [];
  const job = slow.frame.measure([{ src: 1, page: 0, rot: 0 }], null, null, level => seen.push(level));
  await tick();
  job.cancel();
  assert.equal(await job.promise, 'cancelled');
  await tick();
  assert.ok(slow.log.posted.some(message => message.type === 'cancel'), 'le moteur est prévenu');
  const asked = slow.log.posted.find(message => message.type === 'measure');
  slow.engine.postMessage({ type: 'measured', req: asked.req, level: 'none', size: 5, images: 0, reduced: 0 });
  await tick();
  assert.deepEqual(seen, [], 'un poids qui arrive après l\'annulation est ignoré');
});

// ---------- le moteur de compression (atelier/compress.js) ----------

// Un PNG de `w` × `h` pixels en rouge-vert-bleu (un dégradé, pour que les lignes diffèrent), filtré « Sub » ligne à ligne.
function png(w, h, { alpha = false } = {}) {
  const channels = alpha ? 4 : 3;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * channels);
    row[0] = 0;
    for (let x = 0; x < w * channels; x++) row[1 + x] = (x * 7 + y * 3) & 255;
    rows.push(row);
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    let c;
    let value = 0xffffffff;
    for (const byte of body) { c = (value ^ byte) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; value = (value >>> 8) ^ c; }
    crc.writeUInt32BE((value ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = alpha ? 6 : 2;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]));
}

// Un JPEG qui n'en est pas un : pdf-lib ne lit que son en-tête (dimensions, composantes) pour le poser dans un PDF.
function jpegHeader(w, h, components = 3, filler = 6000) {
  const sof = Buffer.from([0xff, 0xc0, 0, 8 + components * 3, 8, h >> 8, h & 255, w >> 8, w & 255, components, ...Array.from({ length: components }, (_, i) => [i + 1, 0x11, 0]).flat()]);
  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.alloc(filler, 7), Buffer.from([0xff, 0xd9])]));
}

async function docWith(draw) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage([595.28, 841.89]);
  await draw(doc, page);
  await doc.flush(); // pdf-lib n'écrit une image dans le PDF qu'à l'enregistrement : on la veut déjà là
  return doc;
}

const imageDicts = doc => doc.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))
  .map(([ref, object]) => ({ ref, dict: object.dict, bytes: object.getContents() }));
const nameOf = (dict, key) => { const value = dict.get(PDFName.of(key)); return value && value.decodeText ? value.decodeText() : ''; };
const numberOf = (dict, key) => { const value = dict.get(PDFName.of(key)); return value && value.asNumber ? value.asNumber() : null; };

// Un codec qui rend un JPEG de `size` octets, et note ce qu'on lui a demandé.
function fakeCodec(size) {
  const calls = [];
  return { calls, reduce: async (job, target) => { calls.push({ info: job.info, target }); return size ? new Uint8Array(size).fill(9) : null; } };
}

test('une image brute (PNG) est refaite en JPEG aux niveaux moyen et fort ; au niveau léger, sans perte tant qu\'elle ne dépasse pas les points par pouce', async () => {
  const bytes = png(300, 200);
  const make = () => docWith(async (doc, page) => page.drawImage(await doc.embedPng(bytes), { x: 10, y: 10, width: 200, height: 133 }));
  const light = await make();
  const lightCodec = fakeCodec(500);
  const lightStats = await GfsCompress.squeeze(light, 'light', { codec: lightCodec });
  assert.deepEqual([lightStats.images, lightStats.reduced, lightCodec.calls.length], [1, 0, 0], 'léger : une image sans perte qui n\'est pas trop grosse reste sans perte');
  const medium = await make();
  const codec = fakeCodec(500);
  const stats = await GfsCompress.squeeze(medium, 'medium', { codec });
  assert.equal(stats.reduced, 1);
  assert.deepEqual([codec.calls[0].target.w, codec.calls[0].target.h, codec.calls[0].target.scaled], [300, 200, false], 'plus petite que ce que la page demande : jamais agrandie, ni réduite');
  assert.deepEqual([codec.calls[0].info.filter, codec.calls[0].info.color], ['FlateDecode', 'rgb']);
  const [image] = imageDicts(medium);
  assert.equal(nameOf(image.dict, 'Filter'), 'DCTDecode');
  assert.equal(numberOf(image.dict, 'BitsPerComponent'), 8);
  assert.equal(image.dict.get(PDFName.of('DecodeParms')), undefined, 'les paramètres du prédicteur partent avec le filtre');
  assert.equal(image.bytes.length, 500);
  const saved = await PDFDocument.load(await medium.save());
  assert.equal(imageDicts(saved).length, 1, 'le PDF enregistré se relit');
});

test('une image plus grande que les points par pouce du niveau est ramenée à la page (jamais agrandie) ; plus le niveau est fort, plus elle est petite', async () => {
  const bytes = png(2400, 1700);
  const sizes = {};
  for (const level of ['light', 'medium', 'strong']) {
    const doc = await docWith(async (d, page) => page.drawImage(await d.embedPng(bytes), { x: 0, y: 0, width: 595, height: 421 }));
    const codec = fakeCodec(2000);
    const stats = await GfsCompress.squeeze(doc, level, { codec });
    assert.equal(stats.reduced, 1, level);
    const [image] = imageDicts(doc);
    sizes[level] = [numberOf(image.dict, 'Width'), numberOf(image.dict, 'Height')];
    assert.equal(codec.calls[0].target.scaled, true);
    assert.equal(image.bytes.length, 2000);
  }
  // la plus grande page fait 841,89 points : 200, 150 et 100 points par pouce valent 2339, 1754 et 1169 pixels de grand côté
  assert.deepEqual(sizes, { light: [2339, 1657], medium: [1754, 1242], strong: [1169, 828] });
});

test('un JPEG est refait même sans changer de taille ; il reste tel quel quand le gain est de moins de 10 % ou que le navigateur ne le lit pas', async () => {
  const jpeg = jpegHeader(800, 600, 3, 6000);
  const make = () => docWith(async (doc, page) => page.drawImage(await doc.embedJpg(jpeg), { x: 0, y: 0, width: 300, height: 225 }));
  const doc = await make();
  assert.equal((await GfsCompress.squeeze(doc, 'light', { codec: fakeCodec(3000) })).reduced, 1, 'moitié moins lourd : refait');
  const [image] = imageDicts(doc);
  assert.equal(image.bytes.length, 3000);
  assert.deepEqual([numberOf(image.dict, 'Width'), numberOf(image.dict, 'Height')], [800, 600]);
  const near = await make();
  assert.equal((await GfsCompress.squeeze(near, 'medium', { codec: fakeCodec(5900) })).reduced, 0, 'à peine plus léger : tel quel');
  assert.equal(imageDicts(near)[0].bytes.length, jpeg.length);
  const unreadable = await make();
  assert.equal((await GfsCompress.squeeze(unreadable, 'strong', { codec: fakeCodec(0) })).reduced, 0, 'le codec n\'a pas su lire : tel quel');
  assert.equal(imageDicts(unreadable)[0].bytes.length, jpeg.length);
});

test('un JPEG en quatre composantes (CMJN) n\'est pas touché ; une image en gris devient une image en couleur du même gris', async () => {
  const cmyk = await docWith(async (doc, page) => page.drawImage(await doc.embedJpg(jpegHeader(400, 300, 4, 6000)), { x: 0, y: 0, width: 100, height: 75 }));
  const codec = fakeCodec(100);
  assert.deepEqual([(await GfsCompress.squeeze(cmyk, 'strong', { codec })).reduced, codec.calls.length], [0, 0]);
  const gray = await docWith(async (doc, page) => page.drawImage(await doc.embedJpg(jpegHeader(400, 300, 1, 6000)), { x: 0, y: 0, width: 100, height: 75 }));
  assert.equal((await GfsCompress.squeeze(gray, 'strong', { codec: fakeCodec(100) })).reduced, 1);
  assert.equal(nameOf(imageDicts(gray)[0].dict, 'ColorSpace'), 'DeviceRGB');
});

test('le masque de transparence d\'une image n\'est jamais refait (son gris est un taux de transparence), et l\'image qui le porte l\'est', async () => {
  const doc = await docWith(async (d, page) => page.drawImage(await d.embedPng(png(300, 200, { alpha: true })), { x: 0, y: 0, width: 200, height: 133 }));
  const before = imageDicts(doc);
  assert.equal(before.length, 2, 'l\'image et son masque');
  const mask = before.find(image => nameOf(image.dict, 'ColorSpace') === 'DeviceGray');
  const codec = fakeCodec(400);
  const stats = await GfsCompress.squeeze(doc, 'medium', { codec });
  assert.equal(stats.images, 2);
  assert.equal(stats.reduced, 1);
  assert.equal(codec.calls.length, 1, 'le codec n\'a vu que l\'image');
  const after = imageDicts(doc);
  assert.equal(nameOf(after.find(image => image.ref.tag === mask.ref.tag).dict, 'Filter'), 'FlateDecode', 'le masque garde son filtre');
  const base = after.find(image => image.ref.tag !== mask.ref.tag);
  assert.equal(nameOf(base.dict, 'Filter'), 'DCTDecode');
  assert.ok(base.dict.get(PDFName.of('SMask')), 'l\'image garde son masque');
});

test('les flux sans filtre (contenu, polices) se compressent sans perte ; les petits, les métadonnées et les flux déjà filtrés restent tels quels', async () => {
  const doc = await docWith(async () => {});
  const context = doc.context;
  const text = Buffer.from('BT /F1 12 Tf 72 700 Td (Bonjour le monde) Tj ET\n'.repeat(200));
  const big = context.register(context.stream(text));
  const small = context.register(context.stream(Buffer.from('BT ET')));
  const meta = context.register(context.stream(text, { Type: 'Metadata', Subtype: 'XML' }));
  const filtered = context.register(context.stream(text, { Filter: 'FlateDecode' }));
  doc.catalog.set(PDFName.of('Extra'), context.obj([big, small, meta, filtered]));
  const stats = await GfsCompress.squeeze(doc, 'light', { codec: fakeCodec(1) });
  assert.equal(stats.streams, 1);
  const packed = context.lookup(big);
  assert.equal(nameOf(packed.dict, 'Filter'), 'FlateDecode');
  assert.ok(packed.getContents().length < text.length / 5);
  assert.equal(context.lookup(small).dict.get(PDFName.of('Filter')), undefined);
  assert.equal(context.lookup(meta).dict.get(PDFName.of('Filter')), undefined, 'les métadonnées gardent leur texte clair');
  assert.equal(context.lookup(filtered).getContents().length, text.length, 'un flux déjà filtré n\'est pas retouché');
  const again = await PDFDocument.load(await doc.save());
  assert.equal(again.getPageCount(), 1);
});

test('un niveau inconnu ou « none » ne change rien ; une annulation arrête avant l\'image suivante', async () => {
  const doc = await docWith(async (d, page) => page.drawImage(await d.embedPng(png(300, 200)), { x: 0, y: 0, width: 100, height: 66 }));
  const codec = fakeCodec(100);
  assert.deepEqual(await GfsCompress.squeeze(doc, 'none', { codec }), { images: 0, reduced: 0, streams: 0 });
  assert.deepEqual(await GfsCompress.squeeze(doc, undefined, { codec }), { images: 0, reduced: 0, streams: 0 });
  assert.equal(codec.calls.length, 0);
  await assert.rejects(GfsCompress.squeeze(doc, 'medium', { codec, cancelled: () => true }), error => error.name === 'Cancelled');
  assert.equal(codec.calls.length, 0);
});

test('les prédicteurs PNG se défont : Sub, Up, Moyenne et Paeth rendent les pixels d\'origine', () => {
  const colors = 3;
  const columns = 4;
  const rows = [Array.from({ length: 12 }, (_, i) => i * 9 % 256), Array.from({ length: 12 }, (_, i) => (i * 31 + 5) % 256), Array.from({ length: 12 }, (_, i) => (200 - i * 13) & 255),
    Array.from({ length: 12 }, (_, i) => (i * i) & 255)];
  const filter = (type, row, previous) => row.map((value, i) => {
    const left = i >= colors ? row[i - colors] : 0;
    const up = previous ? previous[i] : 0;
    const corner = previous && i >= colors ? previous[i - colors] : 0;
    const paeth = (() => { const p = left + up - corner; const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)]; return pa <= pb && pa <= pc ? left : (pb <= pc ? up : corner); })();
    return (value - [0, left, up, (left + up) >> 1, paeth][type] + 256) & 255;
  });
  const data = new Uint8Array(rows.flatMap((row, r) => [r + 1, ...filter(r + 1, row, rows[r - 1])]));
  assert.deepEqual([...GfsCompress.unpredict(data, colors, columns)], rows.flat());
  assert.equal(GfsCompress.unpredict(new Uint8Array([9, 1, 2, 3]), 1, 3), null, 'un type de ligne inconnu : tel quel');
});

test('les dimensions d\'une image refaite ne dépassent jamais celles d\'origine', () => {
  assert.deepEqual(GfsCompress.targetOf(300, 200, 1754), { w: 300, h: 200, scaled: false });
  assert.deepEqual(GfsCompress.targetOf(3508, 2480, 1754), { w: 1754, h: 1240, scaled: true });
  assert.equal(GfsCompress.capOf(150, 842), 1754);
  assert.deepEqual(Object.keys(GfsCompress.LEVELS), ['light', 'medium', 'strong']);
});

// Un flux d'image fait à la main : de quoi essayer ce que `describe` accepte et refuse.
function imageStream(extra) {
  const doc = PDFLib.PDFContext.create();
  return doc.stream(Buffer.alloc(10), { Type: 'XObject', Subtype: 'Image', Width: 40, Height: 30, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, ...extra });
}

test('ce qu\'une image doit être pour être refaite : 8 bits, rouge-vert-bleu ou gris, sans masque ni tableau Decode, en JPEG ou en Flate (avec ou sans prédicteur PNG)', () => {
  const ok = extra => GfsCompress.describe(imageStream(extra));
  assert.deepEqual(ok({ Filter: 'DCTDecode' }), { w: 40, h: 30, color: 'rgb', filter: 'DCTDecode', predictor: 1, columns: 40 });
  assert.equal(ok({ Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: 3, Columns: 40, BitsPerComponent: 8 } }).predictor, 15);
  assert.equal(ok({ ColorSpace: 'DeviceGray' }).color, 'gray', 'sans filtre : des pixels bruts');
  for (const [why, extra] of [['un masque d\'image', { ImageMask: true }], ['un masque de couleur', { Mask: [0, 5, 0, 5, 0, 5] }], ['un tableau Decode', { Decode: [1, 0, 1, 0, 1, 0] }],
    ['16 bits', { BitsPerComponent: 16 }], ['des couleurs indexées', { ColorSpace: 'DeviceCMYK' }], ['JBIG2', { Filter: 'JBIG2Decode' }], ['CCITT', { Filter: 'CCITTFaxDecode' }],
    ['JPEG 2000', { Filter: 'JPXDecode' }], ['plusieurs filtres', { Filter: ['ASCIIHexDecode', 'DCTDecode'] }], ['le prédicteur TIFF', { Filter: 'FlateDecode', DecodeParms: { Predictor: 2 } }],
    ['un décompte de couleurs qui ne colle pas', { Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: 4 } }], ['une image trop grande', { Width: 20000, Height: 20000 }]]) {
    assert.equal(GfsCompress.describe(imageStream(extra)), null, why);
  }
});

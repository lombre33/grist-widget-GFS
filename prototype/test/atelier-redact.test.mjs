// Le caviardage de l'atelier PDF (lot 4b-2). Les essais couvrent ce qui n'a pas besoin d'un navigateur : le modèle d'une zone (un rectangle sans réglage), la séance (l'outil
// « Caviarder » pose une zone), le comptage des pages caviardées de la fenêtre d'enregistrement, le moteur (atelier/edits.js dessine le noir des aperçus ; atelier/redact.js peint
// le noir sur l'image de la page, arrondi vers l'extérieur, et ne refait pas deux fois la même page). Ce que le navigateur fait vraiment — pdf.js dessine la page, le PDF
// enregistré ne contient plus rien de ce qui est sous le noir — se mesure dans un vrai Grist : labo/run-atelier-redact.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import * as edits from '../js/atelier/atelier-edits.js';
import { EditSession, TOOLS } from '../js/atelier/atelier-edit-session.js';

const PDFLib = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();
globalThis.window = { PDFLib };
for (const name of ['edits', 'redact']) new Function('window', readFileSync(new URL(`../atelier/${name}.js`, import.meta.url), 'utf8'))(globalThis.window);
const { GfsEdits, GfsRedact } = globalThis.window;

const zone = (props = {}) => edits.newEdit('redact', { x: 100, y: 200, w: 50, h: 20, ...props });

// ---------- le modèle ----------

test('une zone caviardée est un rectangle sans réglage ; une zone sans taille ou hors des bornes est écartée', () => {
  const [kept] = edits.cleanEdits([zone()]);
  assert.deepEqual([kept.k, kept.x, kept.y, kept.w, kept.h], ['redact', 100, 200, 50, 20]);
  assert.deepEqual(Object.keys(kept).sort(), ['h', 'id', 'k', 'w', 'x', 'y'], 'aucun réglage de couleur : le noir est le noir');
  assert.deepEqual(edits.cleanEdits([zone({ w: 0 }), zone({ h: 20000 }), zone({ x: Number.NaN }), zone({ y: 'a' })]), [], 'rien de faux n\'est deviné');
  assert.equal(edits.styleOf(zone()) && Object.keys(edits.styleOf(zone())).length, 0, 'une zone ne retient aucun réglage pour la suivante');
  assert.equal(edits.describe(zone(), key => key), 'at.ed.describe.redact');
  assert.equal(edits.REDACT_FILL, '#000000');
});

test('une zone se trace, se pose d\'un clic, se déplace et se tire comme un rectangle', () => {
  assert.deepEqual(edits.dragged('redact', 10, 10, 90, 30), { x: 10, y: 10, w: 80, h: 20 });
  assert.equal(edits.dragged('redact', 10, 10, 12, 12), null, 'un geste trop petit est un clic');
  const clicked = edits.placed('redact', 100, 100);
  assert.deepEqual([clicked.w, clicked.h], [160, 16], 'la hauteur d\'une ligne de texte');
  assert.deepEqual([clicked.x, clicked.y], [20, 92], 'centrée sur le clic');
  const moved = edits.moved(zone(), 5, -5);
  assert.deepEqual([moved.x, moved.y], [105, 195]);
  const stretched = edits.resized(zone(), 'se', 10, 10);
  assert.deepEqual([stretched.x, stretched.y, stretched.w, stretched.h], [100, 200, 60, 30]);
  assert.deepEqual(edits.boundsOf(zone()), { x: 100, y: 200, w: 50, h: 20 });
});

test('pages caviardées : le nombre de pages dont une zone est à caviarder', () => {
  assert.equal(edits.redactedPages([]), 0);
  assert.equal(edits.redactedPages(undefined), 0);
  const pages = [{ edits: [zone(), zone({ x: 5 })] }, { edits: [edits.newEdit('rect', { x: 1, y: 1, w: 9, h: 9 })] }, {}, { edits: [zone()] }];
  assert.equal(edits.redactedPages(pages), 2, 'une page compte une fois, quel que soit le nombre de ses zones');
});

test('séance : l\'outil « Caviarder » pose une zone, qui se choisit et se retire comme un ajout', () => {
  assert.ok(TOOLS.includes('redact'), 'l\'outil est dans la barre');
  const page = { uid: 'u1', edits: [] };
  const session = new EditSession({ pages: () => [page], change: (uid, list) => { page.edits = list; } });
  session.use('redact');
  assert.equal(session.tool, 'redact');
  const added = session.add(session.make({ x: 40, y: 50, w: 100, h: 14 }));
  assert.equal(added.k, 'redact');
  assert.deepEqual(page.edits.map(edit => edit.k), ['redact']);
  assert.equal(session.undo(), true);
  assert.deepEqual(page.edits, [], '« Annuler » retire la zone');
});

// ---------- le moteur : le noir des aperçus ----------

const view = { x: 0, y: 0, W: 595, H: 842, r: 0, w: 595, h: 842 };
const toUser = (v, x, y) => [v.x + x, v.y + y];

async function drawn(list) {
  const out = await PDFLib.PDFDocument.create();
  const page = out.addPage([595, 842]);
  const clean = GfsEdits.clean(list);
  assert.notEqual(clean, null, 'le moteur accepte la liste');
  await GfsEdits.draw(PDFLib, out, page, clean, view, toUser, {}, {});
  const again = await PDFLib.PDFDocument.load(await out.save());
  const contents = again.getPage(0).node.Contents();
  const refs = !contents ? [] : (contents.asArray ? contents.asArray() : [contents]);
  return refs.map(ref => inflateSync(again.context.lookup(ref).getContents()).toString('latin1')).join('\n');
}

test('moteur : une zone est contrôlée, et l\'aperçu la dessine en noir plein dans sa boîte (le bas à 842 − y − h)', async () => {
  assert.notEqual(GfsEdits.clean([{ k: 'redact', id: 'a', x: 1, y: 2, w: 3, h: 4 }]), null);
  assert.equal(GfsEdits.clean([{ k: 'redact', id: 'a', x: 1, y: 2, w: 0, h: 4 }]), null, 'une zone sans largeur refuse la fabrication entière');
  assert.equal(GfsEdits.clean([{ k: 'redact', id: 'a', x: 1, y: 2, w: 3 }]), null);
  const stream = await drawn([zone({ x: 100, y: 200, w: 50, h: 20 })]);
  assert.match(stream, /0 0 0 rg/, 'noir');
  assert.match(stream, /100 622 50 20 re|1 0 0 1 100 622 cm/, 'boîte de 50 × 20, bas à 842 − 200 − 20 = 622');
  assert.doesNotMatch(stream, /BM|\/Multiply/, 'plein, jamais mélangé à ce qui est dessous (ce n\'est pas un surlignage)');
});

// ---------- le moteur : la page refaite en image ----------

// Un navigateur de poche : un canevas qui note ce qu'on y peint, un pdf.js qui « dessine » une page de 595 × 842 points, un pdf-lib qui note ce qu'on y met.
function pocket({ base = [595, 842] } = {}) {
  const log = { fills: [], made: 0, canvases: [], embedded: 0, pages: [] };
  globalThis.document = { createElement: () => {
    const canvas = { width: 0, height: 0, getContext: () => ({ set fillStyle(value) { this.ink = value; }, fillRect(...rect) { log.fills.push({ ink: this.ink, rect }); } }),
      toBlob: done => done(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })) };
    log.canvases.push(canvas);
    return canvas;
  } };
  const pdfjs = { getDocument: () => ({ promise: Promise.resolve({ getPage: async () => ({ getViewport: ({ scale }) => ({ width: base[0] * scale, height: base[1] * scale }),
    render: () => ({ promise: Promise.resolve() }) }) }), destroy() {} }) };
  const out = { embedJpg: async bytes => { log.embedded++; return { bytes }; }, addPage: size => { const page = { size, images: [], drawImage(image, opts) { this.images.push(opts); } }; log.pages.push(page); return page; } };
  const ctx = { pdfjs, maxSide: 9000, makeOne: async () => { log.made++; return new Uint8Array([1]); } };
  return { log, out, ctx };
}

const plain = (extra = {}) => ({ src: 1, page: 0, rot: 0, edits: [], retexts: [], ...extra });

test('redact : la page devient une image de la taille de la page, à 200 points par pouce, le noir peint sur la zone et arrondi vers l\'extérieur', async () => {
  const { log, out, ctx } = pocket();
  const page = await GfsRedact.addPage(out, ctx, plain(), [{ x: 100.3, y: 200.6, w: 50.2, h: 19.7 }]);
  assert.deepEqual(page.size, [595, 842], 'la page garde sa taille en points');
  assert.deepEqual(page.images, [{ x: 0, y: 0, width: 595, height: 842 }], 'l\'image remplit la page');
  const canvas = log.canvases[0];
  assert.deepEqual([canvas.width, canvas.height], [Math.round(595 * 200 / 72), Math.round(842 * 200 / 72)]);
  const black = log.fills.find(fill => fill.ink === '#000000');
  assert.ok(black, 'du noir est peint');
  const [left, top, width, height] = black.rect;
  const sx = canvas.width / 595;
  const sy = canvas.height / 842;
  assert.ok(left <= 100.3 * sx && top <= 200.6 * sy, 'le coin haut gauche n\'est jamais plus loin que la zone');
  assert.ok(left + width >= (100.3 + 50.2) * sx && top + height >= (200.6 + 19.7) * sy, 'le coin bas droit non plus : pas un pixel de moins');
  assert.ok(width < (50.2 + 2) * sx && height < (19.7 + 2) * sy, 'et pas de beaucoup plus');
  assert.equal(log.fills[0].ink, '#ffffff', 'le fond est blanc avant de dessiner la page');
});

test('redact : une grande page est réduite pour ne pas dépasser la taille de côté permise, une zone au bord de la page ne sort pas du dessin', async () => {
  const { log, out, ctx } = pocket({ base: [1000, 2000] });
  ctx.maxSide = 1500;
  await GfsRedact.addPage(out, ctx, plain(), [{ x: 900, y: 1900, w: 500, h: 500 }, { x: -50, y: -50, w: 100, h: 100 }]);
  const canvas = log.canvases[0];
  assert.ok(Math.max(canvas.width, canvas.height) <= 1500, 'réduite');
  const blacks = log.fills.filter(fill => fill.ink === '#000000').map(fill => fill.rect);
  assert.equal(blacks.length, 2);
  for (const [left, top, width, height] of blacks) {
    assert.ok(left >= 0 && top >= 0 && left + width <= canvas.width && top + height <= canvas.height && width > 0 && height > 0, 'dans le dessin');
  }
});

test('redact : une page déjà refaite avec les mêmes zones n\'est pas refaite (le cache de la mesure des poids) ; d\'autres zones la refont', async () => {
  const { log, out, ctx } = pocket();
  ctx.cache = { items: {}, bytes: 0 };
  const boxes = [{ x: 1, y: 2, w: 30, h: 10 }];
  await GfsRedact.addPage(out, ctx, plain(), boxes);
  await GfsRedact.addPage(out, ctx, plain(), boxes);
  assert.equal(log.made, 1, 'la page n\'est fabriquée et dessinée qu\'une fois');
  assert.equal(log.embedded, 2, 'mais chaque PDF fabriqué a son image');
  await GfsRedact.addPage(out, ctx, plain(), [{ x: 1, y: 2, w: 31, h: 10 }]);
  await GfsRedact.addPage(out, ctx, plain({ edits: [{ k: 'rect' }] }), boxes);
  assert.equal(log.made, 3, 'une zone ou un ajout qui change refait la page');
  const sans = pocket();
  await GfsRedact.addPage(sans.out, sans.ctx, plain(), boxes);
  await GfsRedact.addPage(sans.out, sans.ctx, plain(), boxes);
  assert.equal(sans.log.made, 2, 'sans cache (l\'enregistrement), chaque page est refaite');
});

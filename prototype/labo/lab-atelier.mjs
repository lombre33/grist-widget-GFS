// Ce que les essais de l'atelier PDF (run-atelier.mjs, run-atelier-decor.mjs) ont en commun : lire un PDF enregistré avec pdf-lib, les nœuds de la fenêtre, ce que le
// navigateur garde du brouillon, recharger GFS, ouvrir l'atelier, importer un PDF, et les deux PDF de départ (`seed`).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { say, check } from './lab-common.mjs';
import { pdfFile, waitForNames, waitForToast } from './lab-pdf.mjs';

// pdf-lib (la copie que GFS sert) est un fichier UMD : le dossier est en modules (`type: module`), il se charge donc à la main.
export const { PDFDocument, PDFName, PDFArray, PDFDict, PDFRawStream, StandardFonts, decodePDFRawStream, rgb } = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();

// Les pages d'un PDF enregistré : le texte de chaque page (« Alpha numero 2 ») et sa rotation.
export async function pagesOf(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map(page => {
    const contents = doc.context.lookup(page.node.get(PDFName.of('Contents')));
    const streams = contents instanceof PDFArray ? contents.asArray().map(ref => doc.context.lookup(ref)) : [contents];
    const text = streams.map(stream => Buffer.from(stream.getContents()).toString('latin1')).join('');
    return { text: (text.match(/\((\w+ numero \d+)\)/) || [])[1] || '', rot: page.getRotation().angle };
  });
}

export const attachmentBytes = (run, number) => run.page.evaluate(async ([id, n]) => Array.from(new Uint8Array(await (await fetch(`/api/docs/${id}/attachments/${n}/download`)).arrayBuffer())), [run.docId, number])
  .then(list => Buffer.from(list));
export const rowsByName = async run => Object.fromEntries((await run.rest.rows('GFS_Files')).map(row => [row.Name, row]));

export const atelier = frame => frame.locator('.mod.at');

// La fenêtre `selector` tient dans le panneau et son cadre (titre, outils, pied) ne déborde pas ni ne se coupe : ce qui défile (le corps) est hors de la mesure.
export const chromeFits = (frame, selector) => frame.evaluate(rootSelector => {
  const root = document.querySelector(rootSelector);
  if (!root) return { shown: false };
  const box = root.getBoundingClientRect();
  const chrome = [...root.querySelectorAll('.mod-head, .mod-foot, .mod-head *, .mod-foot *')].filter(node => node.getClientRects().length > 0);
  const out = chrome.filter(node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1 || at.bottom > box.bottom + 1 || at.top < box.top - 1); });
  const cut = [...root.querySelectorAll('.mod-head, .mod-foot')].filter(node => node.scrollWidth > node.clientWidth + 1);
  return { shown: true, inPanel: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight, overflowing: out.map(node => node.className || node.tagName).slice(0, 5),
    cut: cut.map(node => node.className).slice(0, 3) };
}, selector);
export const tiles = (frame, line = 0) => frame.locator('.at-line').nth(line).locator('.at-page');
export const tool = (frame, name) => frame.locator(`[data-tool="${name}"]`);
export const lineNames = frame => frame.locator('.at-line-name').allTextContents();

// Les vignettes sont dessinées : chaque canevas porte de l'encre (un PDF d'essai a un cadre plein).
export const painted = frame => frame.evaluate(() => [...document.querySelectorAll('.at-page canvas.at-th')].map(canvas => {
  if (canvas.width < 2) return 0;
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) count += 1;
  return count;
}));

// Ce que le navigateur de GFS garde du brouillon : le nombre de plans et de PDF dans sa base (js/atelier/atelier-draft-idb.js).
export const draftCounts = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve({ error: String(request.error) });
  request.onsuccess = () => {
    const db = request.result;
    const count = store => new Promise(done => { const one = db.transaction(store).objectStore(store).count(); one.onsuccess = () => done(one.result); });
    Promise.all([count('plan'), count('blobs')]).then(([plan, blobs]) => { db.close(); resolve({ plan, blobs }); });
  };
}));

// La page de Grist se recharge : Grist reconstruit le cadre de GFS, qui repart de zéro (seul le navigateur a gardé quelque chose).
export async function reloadGfs(run) {
  await run.page.reload({ waitUntil: 'load' });
  await run.page.waitForTimeout(1500);
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    frame = run.page.frames().find(each => /prototype\/index\.html/.test(each.url()) && /access=full/.test(each.url())) || null;
    if (!frame) await run.page.waitForTimeout(250);
  }
  await frame.waitForFunction(() => document.body && document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
  await run.page.waitForTimeout(1200);
  run.frame = frame;
  return frame;
}

export async function openFromToolbar(frame) {
  await frame.locator('[data-fk="atelier"]').click();
  await atelier(frame).waitFor();
}

// « Nouveau > Importer > PDF » : le bouton du bandeau (un document vide a aussi le sien, dans l'écran vide).
export async function importPdf(page, frame, file) {
  await frame.locator('.ex-head .btn.primary').click();
  await frame.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.locator('.menu-sub').getByRole('menuitem', { name: /^PDF/ }).click()]);
  await chooser.setFiles(file);
}


// Les textes qu'un PDF écrit page par page (`Tj`, en chaîne entre parenthèses ou en hexadécimal : pdf-lib écrit en hexadécimal), décodés comme du latin 1 (les polices de base du PDF sont
// en Windows-1252, qui s'y confond pour les caractères des essais). Un flux compressé est décodé d'abord.
export async function drawnTexts(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.getPages().map(page => {
    const contents = doc.context.lookup(page.node.get(PDFName.of('Contents')));
    const streams = (contents instanceof PDFArray ? contents.asArray().map(ref => doc.context.lookup(ref)) : [contents])
      .map(stream => (stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents()));
    const text = streams.map(bytesOf => Buffer.from(bytesOf).toString('latin1')).join('\n');
    const shown = [];
    for (const [, hex, plain] of text.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj|\(((?:\\.|[^\\)])*)\)\s*Tj/g)) {
      shown.push(hex !== undefined ? Buffer.from(hex.replace(/\s+/g, ''), 'hex').toString('latin1') : plain);
    }
    return shown;
  });
}

// Les pixels « encre » d'une zone de l'aperçu de la fenêtre des repères : `box` = [x0, y0, x1, y1] en fractions de l'aperçu ; un pixel compte quand ses trois canaux sont sous `below`.
export const ink = (frame, box, below = 128) => frame.evaluate(([area, limit]) => {
  const canvas = document.querySelector('.at-dc-canvas');
  if (!canvas || canvas.hidden || canvas.width < 2) return -1;
  const [x0, y0, x1, y1] = [area[0] * canvas.width, area[1] * canvas.height, area[2] * canvas.width, area[3] * canvas.height].map(Math.round);
  const data = canvas.getContext('2d').getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] && data[i] < limit && data[i + 1] < limit && data[i + 2] < limit) count += 1;
  return count;
}, [box, below]);

// ----- 0. Deux PDF dans le document
export async function seed(run) {
  const { page, frame } = run;
  say('--- 0. deux PDF dans GFS ---');
  run.a = pdfFile('A.pdf', 4, 'Alpha');
  run.b = pdfFile('B.pdf', 2, 'Beta');
  await importPdf(page, frame, run.a.file);
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitForNames(frame, ['A.pdf']);
  await importPdf(page, frame, run.b.file);
  check('A.pdf et B.pdf sont dans l\'explorateur', JSON.stringify(await waitForNames(frame, ['A.pdf', 'B.pdf'])) === '["A.pdf","B.pdf"]');
  await waitForToast(frame, /B\.pdf/);
}


// Déposer des fichiers de l'ordinateur dans la fenêtre. Un glisser de fichiers du système ne se fait pas à la souris dans un
// navigateur piloté : les événements de dépôt sont envoyés au cadre avec un vrai `DataTransfer` et de vrais `File` (les coordonnées sont celles de l'écran).
export async function dragFiles(frame, { files, at, drop = false, leave = false }) {
  return frame.evaluate(async ({ files: list, at: where, drop: dropped, leave: left }) => {
    const transfer = new DataTransfer();
    for (const file of list) transfer.items.add(new File([Uint8Array.from(atob(file.base64), char => char.charCodeAt(0))], file.name, { type: file.type }));
    const point = typeof where === 'string' ? (() => { const box = document.querySelector(where).getBoundingClientRect(); return [box.left + 3, box.top + box.height / 2]; })() : where;
    const fire = (type, extra = {}) => document.elementFromPoint(...point).dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true,
      clientX: point[0], clientY: point[1], dataTransfer: transfer, ...extra }));
    fire('dragenter');
    if (where === '.at-drop-new') fire('dragover');
    fire('dragover');
    const strip = document.querySelector('.at-drop-new');
    const seen = { strip: Boolean(strip) && !strip.hidden, bar: Boolean(document.querySelector('.at-pages .at-ins:not([hidden])')), hint: document.querySelector('.at-foot-note').textContent };
    if (left) document.elementFromPoint(...point).dispatchEvent(new DragEvent('dragleave', { bubbles: true, relatedTarget: document.body, dataTransfer: transfer }));
    if (dropped) fire('drop');
    return seen;
  }, { files, at, drop, leave });
}

// Tout ce que le brouillon garde (le plan, en texte) : pour y chercher ce que la personne vient de taper.
export const draftText = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve('');
  request.onsuccess = () => {
    const db = request.result;
    const all = db.transaction('plan').objectStore('plan').getAll();
    all.onsuccess = () => { db.close(); resolve(JSON.stringify(all.result)); };
  };
}));

// La page 1 d'un PDF dessinée par pdftoppm à 72 points par pouce (un pixel = un point).
export function drawPdf(bytes, pageNumber = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-edit-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    spawnSync('pdftoppm', ['-r', '72', '-f', String(pageNumber), '-l', String(pageNumber), '-png', '-singlefile', join(dir, 'a.pdf'), join(dir, 'a')]);
    return readFileSync(join(dir, 'a.png'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ---------- la fenêtre « Modifier la page » contre le PDF fabriqué (partagé par run-atelier-edit.mjs et run-atelier-picture.mjs) ----------

// ---------- la géométrie de la page dans la fenêtre ----------

// La page telle qu'elle est à l'écran : sa boîte, sa taille en points, et le passage d'un point du PDF à un pixel de l'écran (et retour).
export async function geometry(frame) {
  const box = await frame.locator('.at-ed-sheet').boundingBox();
  const [, , W, H] = (await frame.locator('.at-ed-layer').getAttribute('viewBox')).split(' ').map(Number);
  return { box, W, H, at: (x, y) => [box.x + (x / W) * box.width, box.y + (y / H) * box.height], pt: (px, py) => [((px - box.x) / box.width) * W, ((py - box.y) / box.height) * H] };
}

// Un glisser à la vraie souris, d'un point de la page à un autre (en points).
export async function drag(page, g, from, to) {
  const [x0, y0] = g.at(...from);
  const [x1, y1] = g.at(...to);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 3 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
}

export const click = async (page, g, point) => { const [x, y] = g.at(...point); await page.mouse.click(x, y); };

export const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;

// ---------- les pixels : la fenêtre contre le PDF fabriqué ----------

// La boîte (en pixels de l'image) des pixels proches de `color` dans un PNG, et leur nombre : python avec PIL.
export function colorBox(png, color, tolerance = 45, crop = null) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-edit-'));
  try {
    writeFileSync(join(dir, 'a.png'), png);
    const run = spawnSync('python3', ['-I', '-c', `
import sys, json
import numpy as np
from PIL import Image
image = np.asarray(Image.open(sys.argv[1]).convert('RGB'), dtype=np.int32)
crop = json.loads(sys.argv[4]) or [0, 0, image.shape[1], image.shape[0]]
part = image[crop[1]:crop[3], crop[0]:crop[2]]
target = np.array(json.loads(sys.argv[2]))
mask = (np.abs(part - target).max(axis=2) <= int(sys.argv[3]))
ys, xs = np.nonzero(mask)
print(json.dumps({'n': int(mask.sum()), 'w': int(image.shape[1]), 'h': int(image.shape[0]), 'box': [int(xs.min()) + crop[0], int(ys.min()) + crop[1], int(xs.max()) + 1 + crop[0], int(ys.max()) + 1 + crop[1]] if len(xs) else None}))
`, join(dir, 'a.png'), JSON.stringify(color), String(tolerance), JSON.stringify(crop)], { encoding: 'utf8' });
    return JSON.parse(run.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}


export const hex = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16));
// Une capture de la page de la fenêtre, à la taille de l'écran.
export const sheetPng = async (frame, page) => page.screenshot({ clip: await frame.locator('.at-ed-sheet').boundingBox() });
// La boîte (en points) des pixels d'une couleur dans la capture de la fenêtre.
export function boxInSheet(png, color, W, H) {
  const found = colorBox(png, hex(color));
  return found.box ? { n: found.n, box: [found.box[0] * W / found.w, found.box[1] * H / found.h, found.box[2] * W / found.w, found.box[3] * H / found.h] } : { n: 0, box: null };
}
export const boxInPdf = (png, color, crop = null) => { const found = colorBox(png, hex(color), 45, crop); return found.box ? { n: found.n, box: found.box } : { n: 0, box: null }; };
export const sameBox = (a, b, tolerance) => Boolean(a && b) && a.every((value, i) => near(value, b[i], tolerance));

// Prend une couleur dans le sélecteur de GFS (le menu du kit sous le bouton de couleur), à la vraie souris : ouvre le bouton `key`, clique la pastille de `color`
// (#rrggbb) ou, avec null, « sans couleur ». Le menu se referme de lui-même.
export async function pickColor(frame, key, color) {
  await frame.locator(`[data-fk="${key}"]`).click();
  const panel = frame.locator('.menu-panel .cp-body');
  await panel.waitFor();
  await (color === null ? panel.locator('.cp-none') : panel.locator(`.cp-grid .cp-swatch[data-color="${color}"]`)).click();
  await panel.waitFor({ state: 'detached' });
}

// Ce que les essais de « Modifier le texte » (run-atelier-retext.mjs, run-atelier-retext-deplacer.mjs) ont en commun : le PDF d'essai (un titre et douze lignes de texte noir), la
// fenêtre vue de la souris (les boîtes, le champ, la page dessinée), l'encre que la page montre dans une bande de lignes, les pixels qui changent entre deux PDF dessinés, et
// « Enregistrer sous ».
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { waitFor } from './lab-pdf.mjs';
import { PDFDocument, StandardFonts, rgb, atelier, tiles, tool } from './lab-atelier.mjs';

export const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
export const rt = frame => frame.locator('.mod.at-rt');
export const A4 = [595.28, 841.89];
export const LINE_TOP = i => 110 + 22 * i; // le haut de la ligne i, en points depuis le haut de la page

export async function typeInto(page, locator, text) {
  await locator.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text);
}

// Le PDF d'essai : un titre et douze lignes de texte noir en Helvetica (une opération par ligne) ; la page 2 n'a aucun texte, seulement un cadre gris (comme un scan).
export async function makeContract() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage(A4);
  first.drawText('Contrat de prestation', { x: 50, y: A4[1] - 60 - 22, size: 22, font });
  for (let i = 0; i < 12; i++) first.drawText(`Ligne ${i + 1} : le prestataire s'engage a livrer les documents convenus.`, { x: 50, y: A4[1] - LINE_TOP(i) - 11.4, size: 12, font });
  const second = doc.addPage(A4);
  second.drawRectangle({ x: 60, y: 200, width: 400, height: 300, color: rgb(0.8, 0.8, 0.8) });
  return { name: 'Contrat.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

// ---------- ce que la fenêtre montre ----------

export const boxes = frame => frame.locator('.at-rt-box');
export const boxLabelled = (frame, text) => frame.locator(`.at-rt-box[aria-label*="${text}"]`).first();
export const keyOf = box => box.getAttribute('data-key');
export const boxOf = (frame, key) => frame.locator(`.at-rt-box[data-key="${key}"]`);
export const hasClass = async (box, name) => new RegExp(`(^| )${name}( |$)`).test(await box.getAttribute('class') || '');
export const isChanged = box => hasClass(box, 'is-changed');
export const isSelected = box => hasClass(box, 'is-selected');
export const pressed = (frame, key) => fk(frame, key).getAttribute('aria-pressed');
export const off = (frame, key) => fk(frame, key).getAttribute('aria-disabled').then(value => value === 'true');
export const note = frame => fk(frame, 'at-rt-note').textContent();
export const editor = frame => frame.locator('[data-fk="at-rt-field"]');
export const editorIsFocused = frame => frame.evaluate(() => Boolean(document.activeElement) && document.activeElement.classList.contains('at-rt-editor'));
export const boxIsFocused = frame => frame.evaluate(() => Boolean(document.activeElement) && document.activeElement.classList.contains('at-rt-box'));
export const sheetBox = frame => frame.locator('.at-rt .at-ed-sheet').boundingBox();
export const retype = async (page, text) => { await page.keyboard.press('Control+a'); await page.keyboard.type(text); };

// Un clic de la vraie souris dans la boîte d'un texte (à `at` de sa largeur) : la page s'agrandit dessus et le champ s'y pose, le curseur à l'endroit cliqué.
export async function chooseBox(page, frame, box, at = 0.5) {
  await box.scrollIntoViewIfNeeded();
  const where = await box.boundingBox();
  await page.mouse.click(where.x + where.width * at, where.y + where.height / 2);
  return waitFor(page, 'le champ est posé sur le texte', async () => await editor(frame).isVisible() && await editorIsFocused(frame));
}

// L'encre (pixels sombres) de l'image de la page dans une bande de lignes, en points : combien, et de quel x à quel x. L'image est celle que le moteur dessine, avec les retouches.
export const ink = (frame, y0, y1) => frame.evaluate(([top, bottom]) => {
  const canvas = document.querySelector('.at-rt .at-ed-base');
  const [, , W, H] = document.querySelector('.at-rt .at-ed-layer').getAttribute('viewBox').split(' ').map(Number);
  const kx = canvas.width / W;
  const ky = canvas.height / H;
  const data = canvas.getContext('2d').getImageData(0, Math.floor(top * ky), canvas.width, Math.max(1, Math.ceil((bottom - top) * ky))).data;
  let n = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] && data[i] < 110 && data[i + 1] < 110 && data[i + 2] < 110) {
      n += 1;
      const x = ((i / 4) % canvas.width) / kx;
      if (x < min) min = x;
      if (x > max) max = x;
    }
  }
  return { n, min, max };
}, [y0, y1]);
export const band = i => [LINE_TOP(i) - 3, LINE_TOP(i) + 17];
export const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;

// Les pixels qui changent entre deux PDF dessinés à 72 points par pouce (un pixel = un point) : les bandes de lignes (y de haut en bas, jointes à moins de 5 points) où quelque chose a bougé.
export function changedBands(before, after) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-retext-'));
  try {
    writeFileSync(join(dir, 'a.png'), before);
    writeFileSync(join(dir, 'b.png'), after);
    const run = spawnSync('python3', ['-I', '-c', `
import sys, json
import numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB'), dtype=np.int32)
b = np.asarray(Image.open(sys.argv[2]).convert('RGB'), dtype=np.int32)
if a.shape != b.shape:
    print(json.dumps({'size': [list(a.shape), list(b.shape)]})); sys.exit(0)
mask = np.abs(a - b).max(axis=2) > 24
rows = np.nonzero(mask.any(axis=1))[0]
bands = []
for y in rows:
    if bands and y - bands[-1][1] <= 5:
        bands[-1][1] = int(y)
    else:
        bands.append([int(y), int(y)])
out = []
for y0, y1 in bands:
    xs = np.nonzero(mask[y0:y1 + 1].any(axis=0))[0]
    out.append([y0, y1 + 1, int(xs.min()), int(xs.max()) + 1])
print(json.dumps({'bands': out}))
`, join(dir, 'a.png'), join(dir, 'b.png')], { encoding: 'utf8' });
    return JSON.parse(run.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export const textOf = (bytes, args = ['-layout']) => {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-retext-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    return spawnSync('pdftotext', [...args, join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout;
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

export async function openWindow(run, pageIndex = 0) {
  const { page, frame } = run;
  await tiles(frame).nth(pageIndex).click();
  await tool(frame, 'retext').click();
  await rt(frame).waitFor();
  await waitFor(page, 'la page est lue', async () => await boxes(frame).count() > 0 || await frame.locator('[data-fk="at-rt-add"]').count() > 0, 40000);
}

export async function save(run, name) {
  const { page, frame } = run;
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await typeInto(page, frame.locator('[data-fk="at-save-name"]'), name);
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
}

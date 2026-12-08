// Une sonde de la compression de l'atelier PDF (lot 3 ; atelier/compress.js) : le moteur de compression est joué tel quel dans Chromium (le vrai navigateur : le vrai décodage
// JPEG, le vrai canevas) sur des PDF d'essai, aux trois niveaux. Elle mesure le poids avant et après, le temps, le nombre d'images refaites, et la fidélité (chaque page est dessinée
// avant et après par pdftoppm, puis comparée : PSNR en décibels, à 100 points par pouce ; au-dessus de 35 dB la différence ne se voit pas).
//   python3 des images d'essai dans CORPUS (photo.jpg, scan.jpg, capture.png, logo.png) puis : CORPUS=/tmp/corpus node sonde-compression.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium, say } from './lab-common.mjs';
import { PDFDocument, StandardFonts } from './lab-atelier.mjs';

const CORPUS = process.env.CORPUS || '/tmp/corpus';
const OUT = join(CORPUS, 'out');
mkdirSync(OUT, { recursive: true });
const read = name => readFileSync(join(CORPUS, name));
const A4 = [595.28, 841.89];

async function pdfOf(name, build) {
  const doc = await PDFDocument.create();
  await build(doc);
  const bytes = await doc.save();
  writeFileSync(join(OUT, `${name}.pdf`), bytes);
  return bytes;
}

const fit = (image, box) => { const k = Math.min(box[0] / image.width, box[1] / image.height); return [image.width * k, image.height * k]; };

const corpus = {
  scans: await pdfOf('scans', async doc => {
    const image = await doc.embedJpg(read('scan.jpg'));
    for (let i = 0; i < 3; i++) doc.addPage(A4).drawImage(image, { x: 0, y: 0, width: A4[0], height: A4[1] });
  }),
  photos: await pdfOf('photos', async doc => {
    const image = await doc.embedJpg(read('photo.jpg'));
    for (let i = 0; i < 2; i++) { const page = doc.addPage([A4[1], A4[0]]); const [w, h] = fit(image, [A4[1] - 40, A4[0] - 40]); page.drawImage(image, { x: 20, y: 20, width: w, height: h }); }
  }),
  bureau: await pdfOf('bureau', async doc => {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const capture = await doc.embedPng(read('capture.png'));
    const logo = await doc.embedPng(read('logo.png'));
    const page = doc.addPage(A4);
    page.drawText('Compte rendu de la réunion', { x: 50, y: 790, size: 20, font });
    const [w, h] = fit(capture, [500, 300]);
    page.drawImage(capture, { x: 50, y: 440, width: w, height: h });
    const second = doc.addPage(A4);
    second.drawText('Annexe : logo', { x: 50, y: 790, size: 20, font });
    second.drawImage(logo, { x: 100, y: 400, width: 300, height: 200 });
  }),
  texte: await pdfOf('texte', async doc => {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let p = 0; p < 20; p++) { const page = doc.addPage(A4); for (let l = 0; l < 50; l++) page.drawText(`Page ${p + 1} ligne ${l + 1} : le texte seul ne pèse presque rien.`, { x: 50, y: 800 - l * 15, size: 11, font }); }
  }),
};

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<!doctype html><title>sonde</title>');
await page.addScriptTag({ path: new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url).pathname });
await page.addScriptTag({ path: new URL('../atelier/compress.js', import.meta.url).pathname });

for (const [name, bytes] of Object.entries(corpus)) {
  say(`--- ${name} : ${(bytes.length / 1024).toFixed(0)} Ko ---`);
  for (const level of ['light', 'medium', 'strong']) {
    const done = await page.evaluate(async ([base64, which]) => {
      const source = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
      const doc = await window.PDFLib.PDFDocument.load(source, { updateMetadata: false });
      const out = await window.PDFLib.PDFDocument.create({ updateMetadata: false });
      const pages = await out.copyPages(doc, doc.getPageIndices());
      pages.forEach(each => out.addPage(each));
      const started = performance.now();
      const stats = await window.GfsCompress.squeeze(out, which, {});
      const saved = await out.save();
      let text = '';
      for (let i = 0; i < saved.length; i += 0x8000) text += String.fromCharCode(...saved.subarray(i, i + 0x8000));
      return { stats, ms: Math.round(performance.now() - started), size: saved.length, base64: btoa(text) };
    }, [Buffer.from(bytes).toString('base64'), level]);
    const file = join(OUT, `${name}-${level}.pdf`);
    writeFileSync(file, Buffer.from(done.base64, 'base64'));
    const gain = Math.round((1 - done.size / bytes.length) * 100);
    say(`${level.padEnd(7)} ${(done.size / 1024).toFixed(0).padStart(6)} Ko (${gain >= 0 ? '−' : '+'}${Math.abs(gain)} %)  ${done.ms} ms  images ${done.stats.reduced}/${done.stats.images}  flux ${done.stats.streams}`);
  }
}
await browser.close();

// La fidélité : chaque page avant / après, à 100 points par pouce, comparée par PSNR.
const check = spawnSync('python3', ['-I', '-c', `
import subprocess, glob, os, sys
import numpy as np
from PIL import Image
out = sys.argv[1]
def render(pdf, tag):
    subprocess.run(['pdftoppm', '-r', '100', '-png', pdf, tag], check=True)
    return sorted(glob.glob(tag + '-*.png'))
for name in ['scans', 'photos', 'bureau']:
    base = render(os.path.join(out, name + '.pdf'), os.path.join(out, 'r-' + name + '-0'))
    for level in ['light', 'medium', 'strong']:
        made = render(os.path.join(out, name + '-' + level + '.pdf'), os.path.join(out, 'r-' + name + '-' + level))
        worst = 99.0
        for a, b in zip(base, made):
            x = np.asarray(Image.open(a).convert('RGB'), dtype=np.float64); y = np.asarray(Image.open(b).convert('RGB'), dtype=np.float64)
            if x.shape != y.shape: print(name, level, 'taille différente', x.shape, y.shape); continue
            mse = ((x - y) ** 2).mean(); worst = min(worst, 99.0 if mse == 0 else 10 * np.log10(255 * 255 / mse))
        print('%-7s %-7s pire page : PSNR %.1f dB' % (name, level, worst))
`, OUT], { encoding: 'utf8' });
say(check.stdout || check.stderr);

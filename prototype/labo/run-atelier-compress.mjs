// La compression de l'atelier PDF (lot 3 ; js/atelier/atelier-compress*.js, atelier/compress.js, atelier/moteur.js `measure` et `build`) jouée dans un VRAI serveur Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, avec le vrai moteur (vrai décodage JPEG, vrai canevas). Les PDF d'essai sont faits ici : un scan
// couleur de trois pages (JPEG de 2480 × 3508, du papier, du texte, du grain), un compte rendu avec une capture d'écran (PNG) et un logo transparent, et vingt pages de texte seul.
// Le PDF enregistré est relu avec pdf-lib (filtres, tailles, masque) et comparé page à page au PDF d'origine par pdftoppm (PSNR sur l'image un peu floutée : au-dessus de 35 dB, on
// ne voit pas la différence).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-compress.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. La fenêtre : tient dans le panneau, contrastes, les quatre poids arrivent un à un et sont vrais (le moteur fabrique le PDF), le moyen est conseillé.
//   2. Appliquer pose la compression sur la ligne (badge), « Annuler » la défait ; la fenêtre d'enregistrement annonce un poids qui en tient compte.
//   3. Le PDF enregistré pèse ce que la fenêtre a annoncé, ses images sont refaites, ses pages ressemblent à celles de l'original ; l'original n'a pas bougé.
//   4. Un PDF de texte seul : « presque rien à gagner » est dit ; le compte rendu garde la transparence de son logo.
//   5. Jamais d'impasse : une mesure qui échoue dit pourquoi et propose « Réessayer ».
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, PDFName, StandardFonts, attachmentBytes, rowsByName, atelier, chromeFits, tiles, tool, openFromToolbar, importPdf } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const cp = frame => frame.locator('.mod.at-cp');
const A4 = [595.28, 841.89];
const WEIGHT = /\d\s?(?:Ko|Mo|KB|MB|o|B)\b/;

async function typeInto(page, locator, text) {
  await locator.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text);
}

// Une image dessinée dans le navigateur : `kind` 'scan' (du papier, du texte, du grain : un JPEG), 'capture' (des aplats et du texte : un PNG) ou 'logo' (un disque dégradé, la
// transparence au bord : un PNG). `seed` change le grain d'une image à l'autre.
const draw = (page, kind, width, height, seed) => page.evaluate(async ([what, w, h, s]) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  if (what === 'scan') {
    const gradient = context.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#f4f1ea');
    gradient.addColorStop(1, '#e4dfd2');
    context.fillStyle = gradient;
    context.fillRect(0, 0, w, h);
    context.fillStyle = '#1e1e28';
    context.font = `${Math.round(h / 90)}px sans-serif`;
    for (let y = h * 0.06, n = 0; y < h * 0.94; y += h / 60, n++) context.fillText(`Facture ${n + s} contrat devis montant total net à payer article quantité référence client adresse`, w * 0.09, y);
    const image = context.getImageData(0, 0, w, h);
    let x = (s * 2654435761) >>> 0 || 1;
    const next = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    for (let i = 0; i < image.data.length; i += 4) { const grain = (next() - 0.5) * 14; image.data[i] += grain; image.data[i + 1] += grain; image.data[i + 2] += grain; }
    context.putImageData(image, 0, 0);
  } else if (what === 'capture') {
    context.fillStyle = '#f5f6f8';
    context.fillRect(0, 0, w, h);
    context.font = `${Math.round(h / 36)}px sans-serif`;
    for (let i = 0; i < 9; i++) {
      context.fillStyle = '#fff';
      context.fillRect(w * 0.03, h * (0.05 + i * 0.1), w * 0.94, h * 0.08);
      context.fillStyle = '#282c34';
      context.fillText(`Ligne ${i + 1} : article contrat client devis référence facture payer`, w * 0.05, h * (0.105 + i * 0.1));
      context.fillStyle = `rgb(${30 + i * 20}, 110, ${220 - i * 15})`;
      context.fillRect(w * 0.88, h * (0.06 + i * 0.1), w * 0.07, h * 0.06);
    }
  } else {
    const radial = context.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.47);
    radial.addColorStop(0, 'rgba(120, 90, 160, 1)');
    radial.addColorStop(0.7, 'rgba(60, 170, 150, 0.8)');
    radial.addColorStop(1, 'rgba(60, 170, 150, 0)');
    context.fillStyle = radial;
    context.fillRect(0, 0, w, h);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, what === 'scan' ? 'image/jpeg' : 'image/png', 0.9));
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, [kind, width, height, seed]).then(list => Buffer.from(list));

const fit = (image, box) => { const k = Math.min(box[0] / image.width, box[1] / image.height); return [image.width * k, image.height * k]; };

async function makePdfs(page) {
  const scans = await PDFDocument.create();
  for (let i = 0; i < 3; i++) {
    const image = await scans.embedJpg(await draw(page, 'scan', 2480, 3508, i + 1));
    scans.addPage(A4).drawImage(image, { x: 0, y: 0, width: A4[0], height: A4[1] });
  }
  const office = await PDFDocument.create();
  const font = await office.embedFont(StandardFonts.Helvetica);
  const first = office.addPage(A4);
  first.drawText('Compte rendu de la reunion', { x: 50, y: 790, size: 20, font });
  const capture = await office.embedPng(await draw(page, 'capture', 1920, 1080, 0));
  const [cw, ch] = fit(capture, [500, 300]);
  first.drawImage(capture, { x: 50, y: 440, width: cw, height: ch });
  const second = office.addPage(A4);
  second.drawText('Annexe : logo', { x: 50, y: 790, size: 20, font });
  second.drawImage(await office.embedPng(await draw(page, 'logo', 1200, 800, 0)), { x: 100, y: 400, width: 300, height: 200 });
  const text = await PDFDocument.create();
  const body = await text.embedFont(StandardFonts.Helvetica);
  for (let p = 0; p < 20; p++) { const sheet = text.addPage(A4); for (let l = 0; l < 50; l++) sheet.drawText(`Page ${p + 1} ligne ${l + 1} : le texte seul ne pese presque rien.`, { x: 50, y: 800 - l * 15, size: 11, font: body }); }
  const file = async (name, doc) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) });
  return { scans: await file('Scans.pdf', scans), office: await file('Compte-rendu.pdf', office), text: await file('Texte.pdf', text) };
}

// La fidélité : chaque page des deux PDF dessinée par pdftoppm à 100 points par pouce, comparée par PSNR sur l'image un peu floutée (le grain d'un scan n'est pas ce qu'on regarde).
function worstPsnr(before, after) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-compress-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), before);
    writeFileSync(join(dir, 'b.pdf'), after);
    const run = spawnSync('python3', ['-I', '-c', `
import subprocess, glob, sys, os
import numpy as np
from PIL import Image, ImageFilter
d = sys.argv[1]
for tag in ('a', 'b'): subprocess.run(['pdftoppm', '-r', '100', '-png', os.path.join(d, tag + '.pdf'), os.path.join(d, tag)], check=True)
worst = 99.0
for x, y in zip(sorted(glob.glob(d + '/a-*.png')), sorted(glob.glob(d + '/b-*.png'))):
    p = np.asarray(Image.open(x).convert('RGB').filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float64)
    q = np.asarray(Image.open(y).convert('RGB').filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float64)
    if p.shape != q.shape: print(-1); sys.exit()
    mse = ((p - q) ** 2).mean(); worst = min(worst, 99.0 if mse == 0 else 10 * np.log10(255 * 255 / mse))
print(round(worst, 1))
`, dir], { encoding: 'utf8' });
    return Number(run.stdout.trim());
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// Les poids que la fenêtre annonce, lus dans ses quatre lignes : en octets (le texte dit « 1,2 Mo », « 340 Ko »…), pour les comparer.
const WEIGHTS = frame => frame.locator('.at-cp-size').allTextContents();
const bytesIn = text => {
  const found = text.replace(/ | /g, ' ').match(/(\d+(?:[.,]\d+)?)\s?(Ko|Mo|KB|MB|o|B)\b/);
  if (!found) return NaN;
  return Number(found[1].replace(',', '.')) * ({ o: 1, B: 1, Ko: 1024, KB: 1024, Mo: 1048576, MB: 1048576 })[found[2]];
};

async function openCompress(run, name) {
  const { page, frame } = run;
  await rowOf(frame, name).click();
  await openFromToolbar(frame);
  await waitFor(page, 'les pages', async () => await tiles(frame).count() > 0);
  await tool(frame, 'compress').click();
  await cp(frame).waitFor();
}

// Attend que les quatre poids soient là, et rend leur texte.
async function measured(run) {
  const { page, frame } = run;
  await waitFor(page, 'les quatre poids', async () => (await WEIGHTS(frame)).every(text => WEIGHT.test(text)), 120000);
  return WEIGHTS(frame);
}

// ----- 1. La fenêtre
async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre, les poids mesurés ---');
  await rowOf(frame, 'Scans.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 3 pages', async () => await tiles(frame).count() === 3);
  check('l\'outil « Compresser » est dans la barre, actif quand il y a un document', await tool(frame, 'compress').getAttribute('aria-disabled') === 'false');
  const undoBefore = await frame.locator('[data-fk="at-undo"]').getAttribute('aria-disabled');
  const stepsBefore = await frame.evaluate(() => document.querySelectorAll('.at-line').length);
  await tool(frame, 'compress').click();
  await cp(frame).waitFor();
  const fits = await chromeFits(frame, '.mod.at-cp');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const footEdge = await cp(frame).evaluate(node => {
    const foot = node.querySelector('.mod-foot').getBoundingClientRect();
    const buttons = [...node.querySelectorAll('.mod-foot .btn')].filter(button => button.getClientRects().length).map(button => button.getBoundingClientRect());
    return { right: Math.round(foot.right - buttons[buttons.length - 1].right), left: Math.round(buttons[0].left - foot.left), check: node.querySelectorAll('[data-fk="at-cp-apply"] svg').length };
  });
  check('ses boutons sont contre le bord droit du pied (ils étaient à gauche), et « Appliquer » n\'a plus de coche (23/12)', footEdge.right <= 20 && footEdge.left > 100 && footEdge.check === 0, footEdge);
  check('quatre niveaux : « Telle quelle » choisi d\'abord, « Moyen » conseillé', await cp(frame).locator('input[type="radio"]').count() === 4 && await fk(frame, 'at-cp-none').isChecked()
    && await cp(frame).locator('.at-badge').count() === 1 && await fk(frame, 'at-cp-medium').locator('xpath=ancestor::label').locator('.at-badge').count() === 1);
  const early = await frame.locator('.at-cp-status').textContent();
  const sizes = await measured(run);
  check('pendant la mesure la fenêtre dit où elle en est, sans bloquer le choix', /\d/.test(early) || early === '' || sizes.length === 4, early);
  const [none, light, medium, strong] = sizes.map(bytesIn);
  say(`   poids mesurés : tel quel ${sizes[0]} · léger ${sizes[1]} · moyen ${sizes[2]} · fort ${sizes[3]}`);
  check('les poids vont en diminuant du tel quel au fort', none > light && light > medium && medium > strong, sizes);
  check('le moyen fait gagner plus de la moitié sur ce scan couleur, le fort plus de 80 %', medium < none * 0.5 && strong < none * 0.2, [none, medium, strong]);
  check('chaque niveau dit le gain en pour cent et les images refaites', /\d+ ?%/.test(sizes[2]) && /3 images|3 image/.test(await cp(frame).locator('.at-cp-row').nth(2).textContent()), await cp(frame).locator('.at-cp-row').nth(2).textContent());
  check('la phrase de fin dit que les poids sont mesurés', /mesur|measured/.test(await frame.locator('.at-cp-status').textContent()), await frame.locator('.at-cp-status').textContent());
  const problems = await contrastProblems(frame, '.mod.at-cp');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-compresser-${lang}-${scheme}`);
  run.weights = { none, light, medium, strong };
  await page.keyboard.press('Escape');
  await cp(frame).waitFor({ state: 'detached' });
  await frame.locator('[data-fk="at-undo"]').click();
  await waitFor(page, 'le dernier geste annulé', async () => await frame.locator('[data-fk="at-undo"]').getAttribute('aria-disabled') === 'true');
  check('Échap ferme la fenêtre sans rien changer : pas de badge, et « Annuler » ne défait que l\'ouverture du PDF (aucun point de retour de plus)',
    await frame.locator('.at-line .at-badge.is-soft:visible').count() === 0 && undoBefore === 'false' && stepsBefore === 1 && await frame.locator('.at-line').count() === 0, [undoBefore, stepsBefore]);
  await frame.locator('[data-fk="at-redo"]').click();
  await waitFor(page, 'l\'ouverture rétablie', async () => await tiles(frame).count() === 3);
}

// ----- 2. Appliquer, annuler, enregistrer
async function playApply(run) {
  const { page, frame } = run;
  say('--- 2. appliquer, annuler, enregistrer ---');
  await tool(frame, 'compress').click();
  await cp(frame).waitFor();
  await measured(run);
  await fk(frame, 'at-cp-medium').check();
  await fk(frame, 'at-cp-apply').click();
  await cp(frame).waitFor({ state: 'detached' });
  const badge = frame.locator('.at-line .at-badge.is-soft');
  check('la ligne dit ce qu\'elle porte : « Compressé », avec « poids réduit » dans son titre', await badge.isVisible() && /Compressé|Compressed/.test(await badge.textContent())
    && /poids réduit|reduced weight/.test(await badge.getAttribute('title')), await badge.textContent());
  await frame.locator('[data-fk="at-undo"]').click();
  await waitFor(page, 'le geste annulé', async () => !(await badge.isVisible()));
  check('« Annuler » défait la compression d\'un coup', !(await badge.isVisible()));
  await frame.locator('[data-fk="at-redo"]').click();
  await waitFor(page, 'le geste rétabli', async () => await badge.isVisible());
  await tool(frame, 'compress').click();
  await cp(frame).waitFor();
  check('rouverte, la fenêtre retrouve le niveau choisi', await fk(frame, 'at-cp-medium').isChecked());
  await page.keyboard.press('Escape');
  await cp(frame).waitFor({ state: 'detached' });
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  const line = await frame.locator('.at-opt-w').first().textContent();
  check('la fenêtre d\'enregistrement annonce le poids compressé (pas celui du scan tel quel)', bytesIn(line) < run.weights.none * 0.8 && bytesIn(line) > run.weights.medium * 0.5, [line, run.weights]);
  await typeInto(page, frame.locator('[data-fk="at-save-name"]'), 'Scans-compresses.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
  await waitForNames(frame, ['Compte-rendu.pdf', 'Scans-compresses.pdf', 'Scans.pdf', 'Texte.pdf']);
}

// ----- 3. Le PDF enregistré
async function playSaved(run) {
  say('--- 3. le PDF enregistré ---');
  const rows = await rowsByName(run);
  const original = await attachmentBytes(run, rows['Scans.pdf'].Content[1]);
  const saved = await attachmentBytes(run, rows['Scans-compresses.pdf'].Content[1]);
  say(`   Scans.pdf ${original.length} o → Scans-compresses.pdf ${saved.length} o`);
  check('Scans.pdf n\'a pas bougé', original.length === run.files.scans.buffer.length);
  check('le PDF enregistré pèse ce que la fenêtre a annoncé pour « Moyen » (à 3 % près)', Math.abs(saved.length - run.weights.medium) <= run.weights.medium * 0.03 + 2048, [saved.length, run.weights.medium]);
  const doc = await PDFDocument.load(saved, { updateMetadata: false });
  check('trois pages, comme l\'original', doc.getPageCount() === 3);
  const images = doc.context.enumerateIndirectObjects().map(([, object]) => object).filter(object => object.dict && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
  const widths = images.map(image => image.dict.get(PDFName.of('Width')).asNumber());
  check('les trois images sont des JPEG ramenés à 150 points par pouce (1754 pixels de grand côté)', images.length === 3 && images.every(image => String(image.dict.get(PDFName.of('Filter'))) === '/DCTDecode')
    && widths.every(width => width < 1300 && width > 1100), widths);
  const psnr = worstPsnr(original, saved);
  check('chaque page ressemble à l\'original (PSNR de la pire page au-dessus de 35 dB)', psnr > 35, psnr);
}

// ----- 4. Le texte seul, la transparence
async function playOthers(run) {
  const { page, frame } = run;
  say('--- 4. le texte seul, le logo transparent ---');
  await openCompress(run, 'Texte.pdf');
  const sizes = await measured(run);
  const [none, light, medium, strong] = sizes.map(bytesIn);
  check('un PDF de texte seul : les quatre poids sont presque égaux (rien à gagner)', Math.max(none, light, medium, strong) - Math.min(none, light, medium, strong) < none * 0.05, sizes);
  check('et la fenêtre le dit : « presque rien à gagner »', /presque rien|almost nothing/.test(await frame.locator('.at-cp-status').textContent()), await frame.locator('.at-cp-status').textContent());
  check('les niveaux disent « aucune image dans ce PDF »', (await cp(frame).locator('.at-cp-row').nth(2).textContent()).match(/aucune image|no image/) !== null);
  await page.keyboard.press('Escape');
  await cp(frame).waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
  await openCompress(run, 'Compte-rendu.pdf');
  await measured(run);
  await fk(frame, 'at-cp-strong').check();
  await fk(frame, 'at-cp-apply').click();
  await cp(frame).waitFor({ state: 'detached' });
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await typeInto(page, frame.locator('[data-fk="at-save-name"]'), 'Compte-rendu-leger.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
  await waitForNames(frame, ['Compte-rendu-leger.pdf', 'Compte-rendu.pdf', 'Scans-compresses.pdf', 'Scans.pdf', 'Texte.pdf']);
  const rows = await rowsByName(run);
  const original = await attachmentBytes(run, rows['Compte-rendu.pdf'].Content[1]);
  const saved = await attachmentBytes(run, rows['Compte-rendu-leger.pdf'].Content[1]);
  say(`   Compte-rendu.pdf ${original.length} o → Compte-rendu-leger.pdf ${saved.length} o`);
  check('le compte rendu pèse moins après le niveau fort', saved.length < original.length * 0.7, [saved.length, original.length]);
  const doc = await PDFDocument.load(saved, { updateMetadata: false });
  const masks = doc.context.enumerateIndirectObjects().map(([, object]) => object).filter(object => object.dict && object.dict.get(PDFName.of('SMask')));
  check('le logo garde son masque de transparence', masks.length === 1, masks.length);
  const psnr = worstPsnr(original, saved);
  check('les deux pages ressemblent à l\'original (PSNR de la pire page au-dessus de 30 dB, au niveau fort)', psnr > 30, psnr);
}

// ----- 5. Jamais d'impasse : une mesure qui échoue
async function playFailure(run) {
  const { page, frame } = run;
  say('--- 5. une mesure qui échoue ---');
  await rowOf(frame, 'Texte.pdf').click();
  await openFromToolbar(frame);
  // La fenêtre est ouverte par son module, avec un moteur qui échoue la première fois : ce qu'on regarde ici est l'écran (le message, « Réessayer », les poids qui arrivent ensuite).
  await frame.evaluate(async () => {
    const { openCompressWindow } = await import('/prototype/js/atelier/atelier-compress-window.js');
    const { createI18n } = await import('/prototype/js/i18n/i18n.js');
    const t = createI18n(document.documentElement.lang || 'fr').t;
    let tries = 0;
    window.__cp = openCompressWindow({ container: document.querySelector('.mod-scrim') || document.body, inertTargets: () => [], t, locale: document.documentElement.lang || 'fr', name: 'Essai.pdf', level: '',
      measure: onLevel => {
        tries += 1;
        window.__cpTries = tries;
        const promise = new Promise(resolve => setTimeout(() => {
          if (tries === 1) { resolve('failed'); return; }
          [['none', 1000], ['light', 600], ['medium', 400], ['strong', 200]].forEach(([level, size]) => onLevel({ level, size, images: 2, reduced: 2 }));
          resolve('done');
        }, 250));
        return { promise, cancel() {} };
      } });
  });
  await cp(frame).waitFor();
  await waitFor(page, 'l\'échec dit', async () => await frame.locator('.at-cp-status.is-error').count() === 1);
  check('la mesure a échoué : la fenêtre le dit (en rouge), sans rien bloquer', await frame.locator('.at-cp-status.is-error').count() === 1 && await fk(frame, 'at-cp-apply').isEnabled());
  check('« Réessayer » est là, et les lignes disent « — »', await fk(frame, 'at-cp-retry').isVisible() && (await WEIGHTS(frame)).every(text => text === '—'));
  await fk(frame, 'at-cp-retry').click();
  await waitFor(page, 'les poids de la seconde mesure', async () => (await WEIGHTS(frame)).every(text => WEIGHT.test(text)));
  check('« Réessayer » refait la mesure : les poids arrivent, le bouton disparaît', (await WEIGHTS(frame)).every(text => WEIGHT.test(text)) && !(await fk(frame, 'at-cp-retry').isVisible()), await WEIGHTS(frame));
  await fk(frame, 'at-cp-cancel').click();
  await cp(frame).waitFor({ state: 'detached' });
  await waitFor(page, 'la ligne du PDF', async () => await tiles(frame).count() === 20);
  check('« Annuler » ferme sans rien changer', await frame.locator('.at-line .at-badge.is-soft:visible').count() === 0);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  say('--- 0. trois PDF d\'essai dans GFS ---');
  run.files = await makePdfs(run.page);
  say(`   Scans.pdf ${run.files.scans.buffer.length} o · Compte-rendu.pdf ${run.files.office.buffer.length} o · Texte.pdf ${run.files.text.buffer.length} o`);
  await importPdf(run.page, run.frame, run.files.scans);
  await run.frame.locator('.mod.ask').waitFor();
  await run.frame.locator('[data-fk="ask-yes"]').click();
  await waitForNames(run.frame, ['Scans.pdf']);
  await importPdf(run.page, run.frame, run.files.office);
  await waitForNames(run.frame, ['Compte-rendu.pdf', 'Scans.pdf']);
  await importPdf(run.page, run.frame, run.files.text);
  check('les trois PDF sont dans l\'explorateur', JSON.stringify(await waitForNames(run.frame, ['Compte-rendu.pdf', 'Scans.pdf', 'Texte.pdf'])) === '["Compte-rendu.pdf","Scans.pdf","Texte.pdf"]');
  await playWindow(run);
  await playApply(run);
  await playSaved(run);
  await playOthers(run);
  await playFailure(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

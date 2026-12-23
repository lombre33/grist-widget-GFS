// Les images de l'atelier PDF (lot 2b ; js/atelier/atelier-images.js, atelier-export*.js, atelier/images.js, atelier/moteur.js) jouées dans un VRAI serveur Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier. Les images d'essai sont dessinées dans le navigateur (JPEG, PNG avec transparence, WebP) ; le
// PDF enregistré est relu avec pdf-lib, les images téléchargées sont lues (signature, taille, ZIP par Python).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-images.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Des images de l'ordinateur deviennent un PDF : une page A4 par image dans le sens de l'image, le JPEG passe tel quel, WebP par un canevas, le sens EXIF devient la rotation.
//   2. Jamais d'impasse : une image illisible est nommée, avec un bouton ; le dépôt d'images dans la fenêtre fait une ligne.
//   3. Pages en images : une page = un PNG, plusieurs = un ZIP ; les numéros du document sont dessinés sur les images.
import { createServer } from 'node:http';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, PDFName, PDFDict, attachmentBytes, rowsByName, chromeFits, tiles, tool, lineNames, painted, openFromToolbar, seed, dragFiles } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const typeInto = async (page, locator, text) => { await locator.click(); await page.keyboard.press('Control+a'); await page.keyboard.type(text); };

// Une image dessinée dans le navigateur : `kind` 'jpeg' | 'png' | 'webp', largeur, hauteur, couleur. Rend ses octets.
const draw = (page, kind, width, height, color) => page.evaluate(async ([type, w, h, fill]) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  if (type !== 'png') { context.fillStyle = '#ffffff'; context.fillRect(0, 0, w, h); }
  context.fillStyle = fill;
  context.fillRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, `image/${type}`, 0.9));
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, [kind, width, height, color]).then(list => Buffer.from(list));

// Un JPEG qui porte l'étiquette EXIF « sens 6 » (la photo d'un téléphone tenu droit : les pixels sont couchés, il faut tourner d'un quart de tour pour la voir debout).
function withOrientation(jpeg, orientation) {
  const tiff = Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

const asFile = (name, type, bytes) => ({ name, mimeType: type, buffer: bytes });
const asDrag = file => ({ name: file.name, type: file.mimeType, base64: file.buffer.toString('base64') });

// Ce que la page `index` d'un PDF enregistré montre : sa taille, sa rotation, et le filtre de l'image qu'elle porte.
function pageFacts(doc, index) {
  const page = doc.getPages()[index];
  const xobjects = page.node.Resources().lookupMaybe(PDFName.of('XObject'), PDFDict);
  const first = xobjects ? doc.context.lookup(xobjects.values()[0]) : null;
  const filter = first && first.dict.get(PDFName.of('Filter'));
  return { w: Math.round(page.getWidth() * 100) / 100, h: Math.round(page.getHeight() * 100) / 100, rotation: page.getRotation().angle, images: xobjects ? xobjects.keys().length : 0,
    filter: filter ? String(filter) : '' };
}

async function addImages(run, files) {
  const { page, frame } = run;
  await fk(frame, 'at-add').click();
  await frame.locator('.wk-item').first().waitFor();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.locator('.wk-item', { hasText: /Des images|Images from/ }).click()]);
  check('le sélecteur de fichiers accepte plusieurs images', chooser.isMultiple());
  await chooser.setFiles(files);
}

// ----- 1. Des images deviennent un PDF
async function playImages(run) {
  const { page, frame } = run;
  say('--- 1. des images deviennent un PDF ---');
  await openFromToolbar(frame);
  await frame.locator('.at-empty').waitFor();
  check('l\'atelier vide propose trois départs, dont « Des images de mon ordinateur… »', await fk(frame, 'at-from-images').isVisible() && await frame.locator('.at-empty .empty-btns button').count() === 3);
  const jpeg = await draw(page, 'jpeg', 800, 500, '#c0392b');
  const png = await draw(page, 'png', 500, 800, '#27ae60');
  const webp = await draw(page, 'webp', 600, 600, '#2980b9');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), fk(frame, 'at-from-images').click()]);
  await chooser.setFiles([asFile('Plan.jpg', 'image/jpeg', jpeg), asFile('Logo.png', 'image/png', png), asFile('Carte.webp', 'image/webp', webp)]);
  await waitFor(page, 'les trois pages', async () => await tiles(frame).count() === 3);
  check('trois images : une ligne « Images.pdf » de trois pages', (await lineNames(frame)).join() === (lang === 'en' ? 'Images.pdf' : 'Images.pdf') && await tiles(frame).count() === 3, await lineNames(frame));
  await waitFor(page, 'les vignettes', async () => (await painted(frame)).length === 3 && (await painted(frame)).every(count => count > 0));
  check('les trois pages sont dessinées', (await painted(frame)).every(count => count > 0), await painted(frame));
  const shape = await frame.evaluate(() => [...document.querySelectorAll('.at-page')].map(tile => { const box = tile.getBoundingClientRect(); return box.width / box.height; }));
  check('la 1re page est en largeur (image en largeur), la 2e et la 3e en hauteur', shape[0] > 1 && shape[1] < 1 && shape[2] < 1, shape);
  const fits = await chromeFits(frame, '.mod.at');
  check('la fenêtre tient dans le panneau avec le nouvel outil dans la barre', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);

  await fk(frame, 'at-save').click();
  await frame.locator('.at-save').waitFor({ timeout: 8000 }).catch(async () => { say('Fenêtre vue :', await frame.locator('body').innerText()); await shot(frame, 'atelier-images-debug'); throw new Error('pas de fenêtre d\'enregistrement'); });
  check('la fenêtre d\'enregistrement propose « Images.pdf »', await fk(frame, 'at-save-name').inputValue() === 'Images.pdf');
  await frame.locator('.at-detail summary').click();
  const details = await frame.locator('.at-detail-list li').allTextContents();
  check('« Tout conserver » ne garde pas d\'« original » : ce PDF n\'existe qu\'ici', !details.some(text => /original/i.test(text)), details);
  await fk(frame, 'at-save-confirm').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 60000 });
  await frame.locator('.mod.at').waitFor({ state: 'detached', timeout: 20000 });
  check('Images.pdf est dans l\'explorateur', (await waitForNames(frame, ['A.pdf', 'B.pdf', 'Images.pdf'])).includes('Images.pdf'));
  const rows = await rowsByName(run);
  const doc = await PDFDocument.load(await attachmentBytes(run, rows['Images.pdf'].Content[1]), { updateMetadata: false });
  const facts = [0, 1, 2].map(index => pageFacts(doc, index));
  check('trois pages A4 : en largeur pour l\'image en largeur, en hauteur pour les deux autres', facts[0].w > facts[0].h && Math.abs(facts[0].w - 841.89) < 0.1 && facts[1].h > facts[1].w && facts[2].h > facts[2].w, facts);
  check('chaque page porte une image ; le JPEG est repris tel quel (DCTDecode), le PNG et le WebP sont compressés sans perte', facts.every(one => one.images === 1) && /DCTDecode/.test(facts[0].filter)
    && /FlateDecode/.test(facts[1].filter) && /FlateDecode/.test(facts[2].filter), facts.map(one => one.filter));
}

// ----- 2. Le sens EXIF, l'image illisible, le dépôt
async function playOrientationAndErrors(run) {
  const { page, frame } = run;
  say('--- 2. sens EXIF, image illisible, dépôt ---');
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 4 pages de A', async () => await tiles(frame).count() === 4);
  const upright = withOrientation(await draw(page, 'jpeg', 800, 500, '#8e44ad'), 6);
  await addImages(run, [asFile('Photo.jpg', 'image/jpeg', upright)]);
  await waitFor(page, 'la ligne de la photo', async () => (await lineNames(frame)).includes('Photo.pdf'));
  await waitFor(page, 'la vignette de la photo', async () => (await painted(frame)).every(count => count > 0));
  const shape = await frame.evaluate(() => { const box = document.querySelectorAll('.at-line')[1].querySelector('.at-page').getBoundingClientRect(); return box.width / box.height; });
  check('une photo aux pixels couchés mais au sens EXIF 6 s\'affiche debout (la page est tournée d\'un quart de tour)', shape < 1, shape);

  const before = await tiles(frame).count();
  const junk = asFile('scan.heic', 'image/heic', Buffer.from('ceci n\'est pas une image'));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), (async () => {
    await fk(frame, 'at-add').click();
    await frame.locator('.wk-item').first().waitFor();
    await frame.locator('.wk-item', { hasText: /Des images|Images from/ }).click();
  })()]);
  await chooser.setFiles([junk]);
  await frame.locator('.ask').waitFor();
  const message = await frame.locator('.ask').textContent();
  check('une image que le navigateur ne lit pas est nommée (« scan.heic »), avec le bouton « Choisir d\'autres images »', /scan\.heic/.test(message) && /autres images|other images/i.test(await fk(frame, 'ask-yes').textContent()), message);
  check('rien n\'est entré dans l\'atelier', await tiles(frame).count() === before && (await lineNames(frame)).length === 2);
  const ok = asFile('Fond.png', 'image/png', await draw(page, 'png', 400, 400, '#f39c12'));
  const [again] = await Promise.all([page.waitForEvent('filechooser'), fk(frame, 'ask-yes').click()]);
  await again.setFiles([ok]);
  await waitFor(page, 'la ligne de Fond.pdf', async () => (await lineNames(frame)).includes('Fond.pdf'));
  check('« Choisir d\'autres images » rouvre le choix : l\'image valable fait sa ligne', (await lineNames(frame)).includes('Fond.pdf'), await lineNames(frame));

  const dropped = [asDrag(asFile('un.png', 'image/png', await draw(page, 'png', 300, 200, '#16a085'))), asDrag(asFile('deux.jpg', 'image/jpeg', await draw(page, 'jpeg', 300, 200, '#d35400')))];
  const lines = (await lineNames(frame)).length;
  await dragFiles(frame, { files: dropped, at: '.at-drop-new', drop: true });
  await waitFor(page, 'la ligne des images déposées', async () => (await lineNames(frame)).length === lines + 1);
  check('deux images déposées sur la bande « nouvelle ligne » : une ligne de plus, deux pages', (await lineNames(frame)).length === lines + 1
    && await frame.locator('.at-line').last().locator('.at-page').count() === 2, await lineNames(frame));
}

// ----- 3. Pages en images
async function playToImages(run) {
  const { page, frame } = run;
  say('--- 3. pages en images ---');
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await fk(frame, 'ask-yes').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await frame.locator('.mod.at').waitFor({ state: 'detached' });
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 4 pages de A', async () => await tiles(frame).count() === 4);
  check('« Pages en images » est grisé sans page choisie (jamais masqué)', await tool(frame, 'toImages').getAttribute('aria-disabled') === 'true');
  await tool(frame, 'toImages').click({ force: true });
  await page.waitForTimeout(300);
  check('son clic dit de choisir des pages (aucune fenêtre ne s\'ouvre à vide)', await frame.locator('.mod.at-img').count() === 0
    && /Choisissez d.abord|Choose one or more/.test(await frame.locator('body').innerText()));

  // d'abord des numéros sur le document (ils doivent se retrouver sur les images)
  await tool(frame, 'decor').click();
  await frame.locator('.mod.at-decor').waitFor();
  await fk(frame, 'at-dc-numbers-on').check();
  await fk(frame, 'at-dc-pos-br').check();
  await page.waitForTimeout(500);
  await fk(frame, 'at-dc-done').click();
  await frame.locator('.mod.at-decor').waitFor({ state: 'detached' });

  await tiles(frame).nth(1).click();
  await tool(frame, 'toImages').click();
  await frame.locator('.mod.at-img').waitFor();
  const fits = await chromeFits(frame, '.mod.at-img');
  check('la fenêtre « Pages en images » tient dans le panneau', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  check('contrastes de la fenêtre (4,5:1)', (await contrastProblems(frame, '.mod.at-img')).length === 0, await contrastProblems(frame, '.mod.at-img'));
  check('elle dit que les numéros du document sont dessinés sur les images', await frame.locator('.mod.at-img .mod-note').count() === 1);
  await shot(frame, `atelier-images-${lang}-${scheme}`);
  const [download] = await Promise.all([page.waitForEvent('download'), fk(frame, 'at-img-confirm').click()]);
  const file = join(mkdtempSync(join(tmpdir(), 'gfs-img-')), download.suggestedFilename());
  await download.saveAs(file);
  check('une page : un seul PNG, « A - page 2.png »', download.suggestedFilename() === 'A - page 2.png', download.suggestedFilename());
  const png = (await import('node:fs')).readFileSync(file);
  const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
  check('c\'est un vrai PNG de la page à 150 ppp (1240 × 1754)', png.subarray(1, 4).toString() === 'PNG' && Math.abs(size[0] - 1240) <= 2 && Math.abs(size[1] - 1754) <= 2, size);
  const ink = await page.evaluate(async base64 => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), char => char.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const count = (x0, y0, x1, y1) => {
      const data = context.getImageData(Math.round(x0 * bitmap.width), Math.round(y0 * bitmap.height), Math.round((x1 - x0) * bitmap.width), Math.round((y1 - y0) * bitmap.height)).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 100 && data[i + 1] < 100 && data[i + 2] < 100) n += 1;
      return n;
    };
    return { corner: count(0.78, 0.94, 0.96, 0.985), center: count(0.4, 0.94, 0.6, 0.985) };
  }, png.toString('base64'));
  check('le numéro du document (« 2 », en bas à droite) est dessiné sur l\'image', ink.corner > 0 && ink.center === 0, ink);

  await tiles(frame).nth(0).click();
  await tiles(frame).nth(2).click({ modifiers: ['Shift'] });
  await tool(frame, 'toImages').click();
  await frame.locator('.mod.at-img').waitFor();
  await fk(frame, 'at-img-format-jpeg').check();
  await fk(frame, 'at-img-dpi-96').check();
  const [zipDownload] = await Promise.all([page.waitForEvent('download'), fk(frame, 'at-img-confirm').click()]);
  const zipPath = join(mkdtempSync(join(tmpdir(), 'gfs-zip-')), zipDownload.suggestedFilename());
  await zipDownload.saveAs(zipPath);
  const listing = spawnSync('python3', ['-I', '-c', 'import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); print(z.testzip()); print("|".join(z.namelist())); print(",".join(str(z.read(n)[:2].hex()) for n in z.namelist()))', zipPath], { encoding: 'utf8' });
  const [bad, names, heads] = listing.stdout.trim().split('\n');
  check('plusieurs pages : un ZIP « A - images.zip » valable', zipDownload.suggestedFilename() === 'A - images.zip' && bad === 'None', [zipDownload.suggestedFilename(), listing.stdout, listing.stderr]);
  check('le ZIP range une image par page, numérotées, en JPEG', names === 'A - page 1.jpg|A - page 2.jpg|A - page 3.jpg' && heads.split(',').every(head => head === 'ffd8'), [names, heads]);
  await page.keyboard.press('Escape');
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await playImages(run);
  await playOrientationAndErrors(run);
  await playToImages(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

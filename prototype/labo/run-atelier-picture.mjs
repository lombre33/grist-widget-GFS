// Les images et la signature posées sur une page (lot 4b de l'atelier PDF ; js/atelier/atelier-edit-insert.js, atelier-sign-*.js, atelier-pictures.js, atelier/pictures.js,
// atelier/edits.js) jouées dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier (jamais d'événement fabriqué : le choix du
// fichier passe par le vrai sélecteur du navigateur), avec le vrai moteur. Les images d'essai sont faites ici (PIL) : un PNG dont la moitié droite est transparente, une photo
// de téléphone couchée (étiquette EXIF « tourner d'un quart de tour »), un WebP, un faux HEIC. Le PDF enregistré est relu (images, une seule fois chacune) et DESSINÉ par pdftoppm.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-picture.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_UPTO=window|images|signature|draft)
//   1. La fenêtre : huit outils (dont « Caviarder », lot 4b-2) et deux gestes (image, signature), tout tient à 700 × 400, contrastes.
//   2. Les images : un PNG transparent, une photo droite après l'EXIF, un WebP, un fichier illisible (refusé avec sa raison) ; tirer un coin garde les proportions ; déplacer,
//      flèches, Suppr, Annuler, raccourci « I ».
//   3. La signature : le cadre (grisé tant qu'il est vide, un clic dit pourquoi), tracée à la souris, rognée sur son tracé, transparente ; reprise sans la redessiner.
//   4. Le brouillon : les octets des images sont gardés par le navigateur, les images reviennent après rechargement, une image dont les octets ont disparu n'est jamais reprise.
//   5. Le PDF enregistré : chaque image est là où la fenêtre la montrait (page tournée comprise), le transparent laisse lire le texte dessous, la photo est droite, la signature
//      posée deux fois n'est dans le PDF qu'une fois.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve } from './lab-server.mjs';
import { chromium, say, check as report } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, PDFName, StandardFonts, attachmentBytes, rowsByName, atelier, chromeFits, tiles, tool, openFromToolbar, importPdf, reloadGfs, draftText, drawPdf,
  geometry, drag, near, colorBox, hex, boxInPdf, sameBox } from './lab-atelier.mjs';

// Les adresses data: d'une image remplissent le journal sans rien dire : on les raccourcit dans le détail d'un contrôle.
const shorten = value => JSON.parse(JSON.stringify(value, (key, item) => (typeof item === 'string' && item.length > 90 ? `${item.slice(0, 40)}… (${item.length} car.)` : item)) ?? 'null');
const check = (label, ok, detail = '') => report(label, ok, detail === '' || typeof detail === 'string' ? detail : shorten(detail));

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const upto = process.env.LAB_UPTO || 'saved';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const ed = frame => frame.locator('.mod.at-ed');
const A4 = [595.28, 841.89];
const TOL = 6;
const LINE_TOP = i => 110 + 22 * i;
const stops = name => ['window', 'images', 'signature', 'draft', 'saved'].indexOf(upto) < ['window', 'images', 'signature', 'draft', 'saved'].indexOf(name);

// ---------- les fichiers d'essai ----------

function makeFixtures() {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-pics-'));
  const made = spawnSync('python3', ['-I', '-c', `
import sys
from PIL import Image
d = sys.argv[1]
logo = Image.new('RGBA', (300, 150), (0, 0, 0, 0))
logo.paste((255, 0, 0, 255), (0, 0, 150, 150))
logo.save(d + '/logo.png')
photo = Image.new('RGB', (1200, 800), (255, 255, 0))
photo.paste((0, 160, 0), (0, 0, 600, 800))
exif = Image.Exif()
exif[0x0112] = 6
photo.save(d + '/photo.jpg', exif=exif, quality=92)
Image.new('RGB', (120, 60), (126, 34, 206)).save(d + '/violet.webp')
open(d + '/faux.heic', 'wb').write(b'ceci n est pas une image')
`, dir], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(`PIL : ${made.stderr}`);
  return { dir, logo: join(dir, 'logo.png'), photo: join(dir, 'photo.jpg'), webp: join(dir, 'violet.webp'), fake: join(dir, 'faux.heic') };
}

// Le PDF d'essai : deux pages ; la première a un titre et douze lignes de texte noir à des endroits connus.
async function makeContract() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage(A4);
  first.drawText('Contrat de prestation', { x: 50, y: A4[1] - 60 - 22, size: 22, font });
  for (let i = 0; i < 12; i++) first.drawText(`Ligne ${i + 1} : le prestataire s'engage a livrer les documents convenus.`, { x: 50, y: A4[1] - LINE_TOP(i) - 11.4, size: 12, font });
  const second = doc.addPage(A4);
  second.drawText('Annexe', { x: 50, y: A4[1] - 82, size: 22, font });
  return { name: 'Contrat.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

// ---------- ce que la fenêtre montre ----------

const pressedOf = (frame, key) => fk(frame, key).getAttribute('aria-pressed');
const itemsOf = frame => frame.evaluate(() => [...document.querySelectorAll('.at-ed-item')].map(group => {
  const visual = group.firstElementChild;
  return { id: group.dataset.id, label: group.getAttribute('aria-label'), tag: visual.tagName, attrs: Object.fromEntries([...visual.attributes].map(each => [each.name, each.value])),
    selected: group.classList.contains('is-selected') };
}));
const images = async frame => (await itemsOf(frame)).filter(item => item.tag === 'image');
const num = (item, name) => Number(item.attrs[name]);
const foot = frame => frame.locator('.mod-foot .mod-note').last().textContent();

// Ce que le navigateur de GFS garde : le plan (en objet) et les clés des octets d'images (casier `blobs`, `…/pic-<référence>`).
const draftKeys = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve(null);
  request.onsuccess = () => {
    const db = request.result;
    const keys = db.transaction('blobs').objectStore('blobs').getAllKeys();
    keys.onsuccess = () => { db.close(); resolve(keys.result.filter(key => /\/pic-/.test(key))); };
  };
}));
const draftWork = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve(null);
  request.onsuccess = () => {
    const db = request.result;
    const all = db.transaction('plan').objectStore('plan').getAll();
    all.onsuccess = () => { db.close(); resolve(all.result[0] || null); };
  };
}));
const placedModel = async frame => {
  const record = await draftWork(frame);
  return record ? record.work.lines.flatMap(line => line.pages.map(page => (page.edits || []).filter(edit => edit.k === 'image'))) : null;
};
const dropBlob = (frame, ref) => frame.evaluate(refName => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onsuccess = () => {
    const db = request.result;
    const keys = db.transaction('blobs').objectStore('blobs').getAllKeys();
    keys.onsuccess = () => {
      const key = keys.result.find(each => each.endsWith(`/pic-${refName}`));
      if (!key) { db.close(); resolve(false); return; }
      const tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').delete(key);
      tx.oncomplete = () => { db.close(); resolve(true); };
    };
  };
}), ref);

// L'image d'une adresse `data:` décodée par le navigateur : sa taille et ce qu'elle a de transparent et de coloré.
const decode = (frame, href) => frame.evaluate(url => new Promise(resolve => {
  const image = new Image();
  image.onerror = () => resolve(null);
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let clear = 0;
    let blue = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i + 3] === 0) clear += 1; else if (data[i + 2] > 150 && data[i] < 100) blue += 1; }
    resolve({ w: canvas.width, h: canvas.height, clear, blue, total: data.length / 4, corner: data[3] });
  };
  image.src = url;
}), href);

// Choisir un fichier par le vrai sélecteur du navigateur.
async function choose(run, how, file) {
  const { page, frame } = run;
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), how()]);
  await chooser.setFiles(file);
  await page.waitForTimeout(300);
}

async function openEditor(run, at = 0) {
  const { page, frame } = run;
  await tiles(frame).nth(at).click();
  await tool(frame, 'edit').click();
  await ed(frame).waitFor();
  await waitFor(page, 'la page est dessinée', async () => await frame.locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
}

// ---------- 1. la fenêtre ----------

async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre ---');
  await rowOf(frame, 'Contrat.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 2 pages', async () => await tiles(frame).count() === 2);
  await openEditor(run);
  check('huit outils et deux gestes (poser une image, poser sa signature)', await frame.locator('.at-ed-tool').count() === 8 && await frame.locator('.at-ed-act').count() === 2);
  const names = await frame.locator('.at-ed-act').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  check('chaque geste a son nom accessible', names.every(name => name && name.length > 6), names);
  check('les deux icônes se voient (un dessin dans chaque bouton)', await frame.locator('.at-ed-act svg').count() === 2 && await frame.locator('.at-ed-act').evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().width >= 30)));
  const rail = await frame.evaluate(() => {
    const box = document.querySelector('.at-ed-tools').getBoundingClientRect();
    const body = document.querySelector('.at-ed-body').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.at-ed-tools .btn')].map(node => node.getBoundingClientRect());
    const overlaps = buttons.some((a, i) => buttons.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    return { inside: buttons.every(each => each.left >= box.left - 1 && each.right <= box.right + 1 && each.bottom <= body.bottom + 1 && each.top >= body.top - 1), overlaps, n: buttons.length, rows: new Set(buttons.map(each => Math.round(each.top))).size };
  });
  check('dix boutons sur deux colonnes, dans la fenêtre, sans se chevaucher', rail.n === 10 && rail.inside && !rail.overlaps && rail.rows === 5, rail);
  const fits = await chromeFits(frame, '.mod.at-ed');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const g = await geometry(frame);
  check('la page reste montrée entière, à une taille où l\'on vise (au moins 200 points de haut à l\'écran)', g.box.height > 200 && g.box.width > 140, g.box);
  const problems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-image-fenetre-${lang}-${scheme}`);
}

// ---------- 2. les images ----------

async function playImages(run) {
  const { page, frame } = run;
  say('--- 2. les images ---');
  let g = await geometry(frame);
  await choose(run, () => fk(frame, 'at-ed-act-image').click(), run.files.logo);
  await waitFor(page, 'l\'image est posée', async () => (await images(frame)).length === 1, 20000);
  let list = await images(frame);
  const logo = list[0];
  check('le PNG est posé : son aperçu est une adresse data: (la politique de GFS refuse blob:)', /^data:image\/png;base64,/.test(logo.attrs.href), logo.attrs.href.slice(0, 40));
  check('à la moitié de ses pixels (300 × 150 → 150 × 75 points), au milieu de la page', near(num(logo, 'width'), 150, 0.5) && near(num(logo, 'height'), 75, 0.5)
    && near(num(logo, 'x'), (A4[0] - 150) / 2, 1) && near(num(logo, 'y'), (A4[1] - 75) / 2, 1), logo.attrs);
  check('l\'image est choisie (cadre et quatre poignées), l\'outil est « Choisir », le pied dit « Ajouté »', logo.selected && await frame.locator('.at-ed-handle').count() === 4
    && await pressedOf(frame, 'at-ed-tool-select') === 'true' && /Image/.test(await foot(frame)), await foot(frame));
  check('les réglages disent comment la tirer et offrent de la retirer', await frame.locator('.at-ed-props .mod-note').count() === 1 && await fk(frame, 'at-ed-delete').count() === 1);
  check('« Annuler » est actif', await fk(frame, 'at-ed-undo').getAttribute('aria-disabled') === 'false');
  const seen = await decode(frame, logo.attrs.href);
  check('l\'image décodée garde ses 300 × 150 pixels et sa moitié transparente', seen && seen.w === 300 && seen.h === 150 && seen.clear > 0.45 * seen.total && seen.clear < 0.55 * seen.total, seen);
  // tirer le coin bas droit : les proportions restent (deux fois plus large que haute), le coin haut gauche ne bouge pas
  const handle = await frame.locator('.at-ed-handle[data-handle="se"]').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  const to = g.at(logo.attrs.x * 1 + 150 + 80, num(logo, 'y') + 75 + 10);
  await page.mouse.move(to[0], to[1], { steps: 6 });
  await page.mouse.up();
  list = await images(frame);
  check('tirer le coin garde les proportions (2 pour 1) et le coin haut gauche en place', near(num(list[0], 'width') / num(list[0], 'height'), 2, 0.05) && near(num(list[0], 'x'), num(logo, 'x'), 0.5)
    && near(num(list[0], 'y'), num(logo, 'y'), 0.5) && num(list[0], 'width') > 200, list[0].attrs);
  // la poser sur les lignes 2 à 6 du texte : le glisser prend l'image par son milieu
  const now = list[0];
  const cx = num(now, 'x') + num(now, 'width') / 2;
  const cy = num(now, 'y') + num(now, 'height') / 2;
  const wantX = 50 + num(now, 'width') / 2;
  const wantY = LINE_TOP(1) - 6 + num(now, 'height') / 2;
  await drag(page, g, [cx, cy], [wantX, wantY]);
  list = await images(frame);
  check('glissée par son milieu, elle se pose sur le texte (coin haut gauche à (50, ligne 2))', near(num(list[0], 'x'), 50, TOL) && near(num(list[0], 'y'), LINE_TOP(1) - 6, TOL), list[0].attrs);
  // une photo de téléphone couchée : l'image posée est droite
  await choose(run, () => fk(frame, 'at-ed-act-image').click(), run.files.photo);
  await waitFor(page, 'la photo est posée', async () => (await images(frame)).length === 2, 20000);
  list = await images(frame);
  const photo = list.find(item => item.selected);
  const ratio = num(photo, 'width') / num(photo, 'height');
  check('la photo couchée (1200 × 800, EXIF « tourner ») est posée DROITE : 800 × 1200, proportions 2 pour 3', near(ratio, 2 / 3, 0.02), [ratio, photo.attrs]);
  const sawPhoto = await decode(frame, photo.attrs.href);
  check('son aperçu est droit lui aussi : plus haut que large, vert au-dessus et jaune dessous', Boolean(sawPhoto) && sawPhoto.h > sawPhoto.w, sawPhoto);
  check('une photo de 12 Mo à 800 × 1200 reste dans la moitié de la page', num(photo, 'width') <= A4[0] / 2 + 1 && num(photo, 'height') <= A4[1] / 2 + 1, photo.attrs);
  await drag(page, g, [num(photo, 'x') + num(photo, 'width') / 2, num(photo, 'y') + num(photo, 'height') / 2], [440, 620]);
  // un WebP : devient un PNG
  await choose(run, () => fk(frame, 'at-ed-act-image').click(), run.files.webp);
  await waitFor(page, 'le WebP est posé', async () => (await images(frame)).length === 3, 20000);
  list = await images(frame);
  const webp = list.find(item => item.selected);
  check('un WebP est posé (devenu un PNG, que pdf-lib sait mettre dans un PDF)', /^data:image\/png;base64,/.test(webp.attrs.href) && near(num(webp, 'width'), 60, 0.5) && near(num(webp, 'height'), 30, 0.5), webp.attrs);
  run.violetId = webp.id;
  // un fichier que le navigateur ne lit pas : refusé, avec sa raison, rien n'est posé
  await choose(run, () => fk(frame, 'at-ed-act-image').click(), run.files.fake);
  await waitFor(page, 'la raison du refus', async () => /JPEG|WebP/.test(await foot(frame)), 15000);
  check('un fichier qui n\'est pas une image est refusé avec sa raison (formats lus), rien n\'est posé', (await images(frame)).length === 3 && /JPEG/.test(await foot(frame)), await foot(frame));
  // le clavier : « I » ouvre le choix du fichier ; le fermer sans choisir ne pose rien
  await frame.locator('.at-ed-sheet').focus();
  // Playwright met un instant à intercepter la fenêtre de choix : la touche, plus rapide que le clic, partait avant (mesuré : « rien » sans cette pause).
  const waiting = page.waitForEvent('filechooser');
  await page.waitForTimeout(250);
  await page.keyboard.press('i');
  const chooser = await waiting;
  await chooser.setFiles([]);
  await page.waitForTimeout(300);
  check('« I » ouvre le choix d\'une image ; sans choix, rien n\'est posé', (await images(frame)).length === 3);
  // flèches, Suppr, Annuler
  list = await images(frame);
  const target = list.find(item => item.id === run.violetId);
  await frame.locator(`.at-ed-item[data-id="${target.id}"]`).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const moved = (await images(frame)).find(item => item.id === target.id);
  check('les flèches déplacent l\'image choisie (1 point, 10 avec Maj)', near(num(moved, 'x'), num(target, 'x') + 1, 0.2) && near(num(moved, 'y'), num(target, 'y') + 10, 0.2), [target.attrs, moved.attrs]);
  await page.keyboard.press('Delete');
  check('Suppr retire l\'image choisie', (await images(frame)).length === 2);
  await page.keyboard.press('Control+z');
  check('Ctrl + Z la ramène, à la place où elle était', (await images(frame)).length === 3);
  run.bodyBefore = (await items(frame)).length;
  const problems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes avec une image choisie (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-image-posee-${lang}-${scheme}`);
}

const items = frame => itemsOf(frame);

// ---------- 3. la signature ----------

async function signatureWindow(run) {
  const { page, frame } = run;
  await fk(frame, 'at-ed-act-signature').click();
  await frame.locator('.mod.at-sg').waitFor();
}

async function playSignature(run) {
  const { page, frame } = run;
  say('--- 3. la signature ---');
  await frame.locator('.at-ed-sheet').focus();
  await signatureWindow(run);
  const fits = await chromeFits(frame, '.mod.at-sg');
  check('le cadre de la signature tient dans le panneau à 700 × 400', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const section = await frame.locator('.mod.at-sg').boundingBox();
  const padBox = await fk(frame, 'at-sg-pad').boundingBox();
  check('le cadre du dessin est assez grand pour signer (au moins 300 × 80 pixels) et tient sans défiler', padBox.width >= 300 && padBox.height >= 80 && fits.inPanel, [padBox, section]);
  check('« Placer » et « Effacer » sont grisés tant que rien n\'est dessiné, « Reprendre » aussi (rien à reprendre)', await fk(frame, 'at-sg-place').getAttribute('aria-disabled') === 'true'
    && await fk(frame, 'at-sg-clear').getAttribute('aria-disabled') === 'true' && await fk(frame, 'at-sg-reuse').getAttribute('aria-disabled') === 'true');
  check('le cadre dit que ce n\'est pas une signature électronique au sens légal', /légal|legal/i.test(await frame.locator('.at-sg-body').textContent()));
  await fk(frame, 'at-sg-place').click({ force: true }); // grisé : Playwright refuse un bouton aria-disabled, la souris, elle, clique
  check('grisé, « Placer » dit comment faire (dessiner d\'abord)', /Dessinez|Draw/.test(await frame.locator('.at-sg-status').textContent()) && await frame.locator('.mod.at-sg').count() === 1);
  await fk(frame, 'at-sg-reuse').click({ force: true });
  check('grisé, « Reprendre » dit pourquoi (aucune signature dans ce travail)', /pas encore|not drawn/.test(await frame.locator('.at-sg-status').textContent()));
  const problems = await contrastProblems(frame, '.mod.at-sg');
  check('contrastes du cadre (4,5:1)', problems.length === 0, problems);
  // dessiner à la vraie souris : une boucle et un trait dessous
  const stroke = async points => {
    await page.mouse.move(padBox.x + points[0][0] * padBox.width, padBox.y + points[0][1] * padBox.height);
    await page.mouse.down();
    for (const [x, y] of points.slice(1)) await page.mouse.move(padBox.x + x * padBox.width, padBox.y + y * padBox.height, { steps: 2 });
    await page.mouse.up();
  };
  await stroke([[0.15, 0.6], [0.2, 0.3], [0.28, 0.7], [0.36, 0.25], [0.45, 0.75], [0.55, 0.35], [0.65, 0.65], [0.78, 0.4], [0.85, 0.55]]);
  await stroke([[0.2, 0.85], [0.5, 0.82], [0.82, 0.86]]);
  check('une fois dessinée, « Placer » et « Effacer » sont actifs', await fk(frame, 'at-sg-place').getAttribute('aria-disabled') === 'false' && await fk(frame, 'at-sg-clear').getAttribute('aria-disabled') === 'false');
  const inked = await fk(frame, 'at-sg-pad').evaluate(canvas => { const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i]) n += 1; return n; });
  check('le dessin est sur le cadre (de l\'encre, pas tout le cadre)', inked > 300 && inked < 560 * 150 * 0.4, inked);
  await fk(frame, 'at-sg-ink-blue').click();
  check('l\'encre bleue est prise (aria-pressed)', await pressedOf(frame, 'at-sg-ink-blue') === 'true' && await pressedOf(frame, 'at-sg-ink-black') === 'false');
  await shot(frame, `atelier-signature-${lang}-${scheme}`);
  const before = (await images(frame)).length;
  await fk(frame, 'at-sg-place').click();
  await frame.locator('.mod.at-sg').waitFor({ state: 'detached' });
  await waitFor(page, 'la signature est posée', async () => (await images(frame)).length === before + 1, 20000);
  const sign = (await images(frame)).find(item => item.selected);
  const seen = await decode(frame, sign.attrs.href);
  check('la signature est un PNG rogné sur son tracé, transparent autour, bleu (l\'encre choisie)', seen && seen.clear > 0.5 * seen.total && seen.blue > 200 && seen.corner === 0, seen);
  check('elle est posée à la moitié de sa largeur d\'écran, avec les proportions de son image', sign.attrs.width > 40 && sign.attrs.width < 220 && near(num(sign, 'width') / num(sign, 'height'), seen.w / seen.h, 0.03), [sign.attrs, seen]);
  run.signHref = sign.attrs.href;
  run.signId = sign.id;
  // la reprendre : la même image, une seule fois dans la réserve
  await frame.locator('.at-ed-sheet').focus();
  await signatureWindow(run);
  check('la signature déjà dessinée peut se reprendre (le bouton est actif)', await fk(frame, 'at-sg-reuse').getAttribute('aria-disabled') === 'false');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.at-sg').waitFor({ state: 'detached' });
  check('Échap ferme le cadre sans rien poser, la fenêtre « Modifier la page » reste ouverte', (await images(frame)).length === before + 1 && await ed(frame).isVisible());
  await frame.locator('.at-ed-sheet').focus();
  await page.keyboard.press('s');
  await frame.locator('.mod.at-sg').waitFor();
  check('« S » ouvre aussi le cadre de la signature', true);
  await fk(frame, 'at-sg-reuse').click();
  await frame.locator('.mod.at-sg').waitFor({ state: 'detached' });
  await waitFor(page, 'la signature reprise est posée', async () => (await images(frame)).length === before + 2, 20000);
  const again = (await images(frame)).find(item => item.selected);
  check('reprise, c\'est la même image (même aperçu), posée une seconde fois, à la même largeur', again.id !== run.signId && again.attrs.href === run.signHref && near(num(again, 'width'), num(sign, 'width'), 0.5), [again.attrs.width, sign.attrs.width]);
  const keys = await draftKeys(frame);
  await page.waitForTimeout(900);
  check('le brouillon garde les octets de chaque image une seule fois (logo, photo, WebP, signature : quatre)', (await draftKeys(frame)).length === 4, [keys, await draftKeys(frame)]);
  // une image posée sur la page 2, qui sera tournée dans l'atelier
  await fk(frame, 'at-ed-next').click();
  await waitFor(page, 'la page 2 dessinée', async () => /2/.test(await frame.locator('.at-dc-where').textContent()) && await frame.locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
  await choose(run, () => fk(frame, 'at-ed-act-image').click(), run.files.logo);
  await waitFor(page, 'l\'image de la page 2', async () => (await images(frame)).length === 1, 20000);
  check('la page 2 a son image à elle, la page 1 garde les siennes', (await images(frame)).length === 1);
  await fk(frame, 'at-ed-prev').click();
  await waitFor(page, 'les images de la page 1', async () => (await images(frame)).length === before + 2, 20000);
  run.expected = await placedModel(frame);
  await fk(frame, 'at-ed-done').click();
  await ed(frame).waitFor({ state: 'detached' });
}

// ---------- 4. le brouillon ----------

async function playDraft(run) {
  const { page, frame } = run;
  say('--- 4. le brouillon ---');
  await waitFor(page, 'les vignettes redessinées', async () => await frame.evaluate(() => document.querySelectorAll('.at-page canvas.at-th').length) === 2);
  await page.waitForTimeout(1500);
  const colored = await frame.evaluate(() => [...document.querySelectorAll('.at-page canvas.at-th')].map(canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) n++;
    return n;
  }));
  check('les deux vignettes de la grille montrent les images (de la couleur), preuve que le moteur les a reçues avec la demande', colored.every(n => n > 30), colored);
  const model = await placedModel(frame);
  check('le brouillon garde les images des deux pages (5 sur la page 1, 1 sur la page 2)', model.length === 2 && model[0].length === 5 && model[1].length === 1, model.map(list => list.length));
  check('le brouillon ne garde que des références (jamais les octets dans le plan)', !(await draftText(frame)).includes('base64') && (await draftText(frame)).includes('"k":"image"'));
  await reloadGfs(run);
  await openFromToolbar(run.frame);
  await waitFor(run.page, 'les 2 pages reprises', async () => await tiles(run.frame).count() === 2);
  check('après rechargement l\'atelier reprend le travail sans rien dire de perdu', /repris|back/i.test(await run.frame.locator('#toast').textContent()) && !/image/i.test(await run.frame.locator('#toast').textContent()), await run.frame.locator('#toast').textContent());
  await openEditor(run, 0);
  const back = await images(run.frame);
  check('les cinq images de la page 1 sont revenues, avec leur aperçu', back.length === 5 && back.every(item => /^data:image\/(png|jpeg);base64,/.test(item.attrs.href)), back.length);
  const model2 = await placedModel(run.frame);
  check('à la même place et à la même taille qu\'avant le rechargement', JSON.stringify(model2) === JSON.stringify(run.expected) || JSON.stringify(model2[0].map(e => [e.x, e.y, e.w, e.h])) === JSON.stringify(run.expected[0].map(e => [e.x, e.y, e.w, e.h])));
  const gone = (await images(run.frame)).find(item => /^data:image\/png/.test(item.attrs.href) && near(num(item, 'width'), 60, 1) && near(num(item, 'height'), 30, 1));
  await run.page.keyboard.press('Escape');
  await ed(run.frame).waitFor({ state: 'detached' });
  // une image dont les octets ont disparu du navigateur (le WebP) : jamais reprise, dite, retirée du plan
  const refs = (await placedModel(run.frame))[0].map(edit => edit.ref);
  const violetRef = (await placedModel(run.frame))[0].find(edit => Math.abs(edit.w - 60) < 1.5 && Math.abs(edit.h - 30) < 1.5).ref;
  check('les octets du WebP étaient bien gardés', await dropBlob(run.frame, violetRef));
  check('un autre appel ne retrouve plus ses octets', (await draftKeys(run.frame)).every(key => !key.endsWith(`/pic-${violetRef}`)) && refs.length === 5 && Boolean(gone));
  await reloadGfs(run);
  await openFromToolbar(run.frame);
  await waitFor(run.page, 'les 2 pages reprises', async () => await tiles(run.frame).count() === 2);
  await waitFor(run.page, 'la phrase de reprise', async () => /image/i.test(await run.frame.locator('#toast').textContent()), 20000);
  check('l\'atelier dit qu\'une image posée n\'a pas pu être reprise', /1 (image posée|placed image)/.test(await run.frame.locator('#toast').textContent()), await run.frame.locator('#toast').textContent());
  await openEditor(run, 0);
  const left = await images(run.frame);
  check('l\'image perdue n\'est pas dessinée (jamais un cadre vide) : il en reste quatre', left.length === 4 && left.every(item => /^data:image/.test(item.attrs.href)), left.length);
  await run.page.keyboard.press('Escape');
  await ed(run.frame).waitFor({ state: 'detached' });
  run.expected = await placedModel(run.frame);
}

// ---------- 5. le PDF enregistré ----------

async function playSaved(run) {
  const { page, frame } = run;
  say('--- 5. le PDF enregistré ---');
  await tiles(frame).nth(1).click();
  await tool(frame, 'rotateRight').click();
  await page.waitForTimeout(500);
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await frame.locator('[data-fk="at-save-name"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Contrat-images.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
  await waitForNames(frame, ['Contrat-images.pdf', 'Contrat.pdf']);
  const rows = await rowsByName(run);
  const saved = await attachmentBytes(run, rows['Contrat-images.pdf'].Content[1]);
  const doc = await PDFDocument.load(saved, { updateMetadata: false });
  const objects = [...doc.context.enumerateIndirectObjects()].map(([, object]) => object).filter(object => object.dict && String(object.dict.get(PDFName.of('Subtype'))) === '/Image');
  writeFileSync(`/tmp/pic-saved-${lang}-${scheme}.pdf`, saved);
  const dims = objects.map(object => `${object.dict.get(PDFName.of('Width'))}x${object.dict.get(PDFName.of('Height'))}${object.dict.get(PDFName.of('SMask')) ? '+masque' : ''}`);
  check('le PDF porte les images : logo (×2 pages), photo, signature (posée deux fois, une seule image) et leurs masques de transparence : 5 objets, pas 8', objects.length === 5, dims);
  const [one, two] = run.expected;
  const png = drawPdf(saved, 1);
  const red = one.find(edit => edit.w > edit.h * 1.9 && edit.w < edit.h * 2.1);
  const redBox = boxInPdf(png, '#ff0000');
  check('le rouge du logo (sa moitié gauche) est dans le PDF, là où la fenêtre le plaçait (à deux points près)', sameBox(redBox.box, [red.x, red.y, red.x + red.w / 2, red.y + red.h], 2.5), [redBox.box, red]);
  const dark = colorBox(png, [0, 0, 0], 60, [Math.round(red.x + red.w / 2 + 2), Math.round(red.y + 2), Math.round(red.x + red.w - 2), Math.round(red.y + red.h - 2)]);
  const hidden = colorBox(png, [0, 0, 0], 60, [Math.round(red.x + 2), Math.round(red.y + 2), Math.round(red.x + red.w / 2 - 2), Math.round(red.y + red.h - 2)]);
  check('la moitié transparente laisse lire le texte dessous, la moitié rouge le cache', dark.n > 150 && hidden.n === 0, [dark.n, hidden.n]);
  const photo = one.find(edit => edit.h > edit.w);
  const green = boxInPdf(png, '#00a000');
  const yellow = boxInPdf(png, '#ffff00');
  check('la photo est droite dans le PDF : le vert au-dessus, le jaune dessous, dans sa boîte', sameBox(green.box, [photo.x, photo.y, photo.x + photo.w, photo.y + photo.h / 2], 3)
    && sameBox(yellow.box, [photo.x, photo.y + photo.h / 2, photo.x + photo.w, photo.y + photo.h], 3), [green.box, yellow.box, photo]);
  check('le WebP perdu n\'est pas dans le PDF (pas de violet)', boxInPdf(png, '#7e22ce').n === 0);
  const signs = one.filter(edit => edit.w / edit.h > 3); // les signatures sont les seules images trois fois plus larges que hautes (410 × 109)
  const blues = boxInPdf(png, '#1d4ed8');
  const union = [Math.min(...signs.map(e => e.x)), Math.min(...signs.map(e => e.y)), Math.max(...signs.map(e => e.x + e.w)), Math.max(...signs.map(e => e.y + e.h))];
  const inks = signs.map(sign => colorBox(png, [0x1d, 0x4e, 0xd8], 60, [Math.round(sign.x), Math.round(sign.y), Math.round(sign.x + sign.w), Math.round(sign.y + sign.h)]).n);
  check('la signature, posée deux fois, est dans le PDF aux deux endroits : de l\'encre bleue dans chacune des deux boîtes, et nulle part ailleurs', signs.length === 2 && inks.every(n => n > 80)
    && blues.box[0] >= union[0] - 1 && blues.box[1] >= union[1] - 1 && blues.box[2] <= union[2] + 1 && blues.box[3] <= union[3] + 1, [inks, blues.n, blues.box, union, signs.length]);
  // la page 2, tournée à droite dans l'atelier : l'image la suit (le logo, sa moitié gauche rouge)
  const second = boxInPdf(drawPdf(saved, 2), '#ff0000');
  const up = [two[0].x, two[0].y, two[0].x + two[0].w / 2, two[0].y + two[0].h];
  const turned = [A4[1] - up[3], up[0], A4[1] - up[1], up[2]]; // un quart de tour à droite : (x, y) devient (H − y, x)
  check('sur la page 2 tournée dans l\'atelier, l\'image est tournée avec elle, au point près (2,5)', sameBox(second.box, turned, 2.5), [second.box, turned]);
  const original = await attachmentBytes(run, rows['Contrat.pdf'].Content[1]);
  check('Contrat.pdf n\'a pas bougé et n\'a aucune image', original.length === run.file.buffer.length && boxInPdf(drawPdf(original, 1), '#ff0000').n === 0);
}

// ---------- 0. ----------

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const fixtures = makeFixtures();
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  run.files = fixtures;
  run.file = await makeContract();
  await importPdf(run.page, run.frame, run.file);
  await run.frame.locator('.mod.ask').waitFor();
  await run.frame.locator('[data-fk="ask-yes"]').click();
  check('Contrat.pdf est dans l\'explorateur', JSON.stringify(await waitForNames(run.frame, ['Contrat.pdf'])) === '["Contrat.pdf"]');
  await playWindow(run);
  if (!stops('images')) await playImages(run);
  if (!stops('signature')) await playSignature(run);
  if (!stops('draft')) await playDraft(run);
  if (!stops('saved')) await playSaved(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
  rmSync(fixtures.dir, { recursive: true, force: true });
}

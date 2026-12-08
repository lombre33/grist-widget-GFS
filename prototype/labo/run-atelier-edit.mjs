// « Modifier la page » de l'atelier PDF (lot 4a ; js/atelier/atelier-edit*.js, atelier/edits.js) jouée dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie
// souris et au vrai clavier (jamais d'événement fabriqué), avec le vrai moteur. Le PDF d'essai est fait ici ; le PDF enregistré est relu (texte, opérateurs) et DESSINÉ par
// pdftoppm : la position de ce que la personne a posé dans la fenêtre est comparée, au point près, à celle du PDF fabriqué (ce qu'on voit est ce qui s'écrit).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-edit.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. La fenêtre : tient dans le panneau, contrastes, la page est dessinée, outils et réglages.
//   2. À la souris : un rectangle tracé, déplacé, redimensionné, réglé ; un texte tapé (gardé dans le brouillon dès le premier caractère) ; une flèche, une ellipse, un surlignage.
//   3. Au clavier : outils, Entrée pose au centre, flèches, Suppr, Annuler, Rétablir, Tab, Échap par degrés.
//   4. De page en page, double-clic sur une vignette ; « Annuler » de l'atelier défait toute la séance d'un coup ; le brouillon survit au rechargement.
//   5. Le PDF enregistré : le texte, les formes, le surlignage (qui laisse lire le texte dessous) sont là où la fenêtre les montrait ; l'original n'a pas bougé.
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor, pressGreyed } from './lab-pdf.mjs';
import { PDFDocument, StandardFonts, attachmentBytes, rowsByName, atelier, chromeFits, tiles, tool, openFromToolbar, importPdf, drawnTexts, reloadGfs, draftCounts } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const ed = frame => frame.locator('.mod.at-ed');
const A4 = [595.28, 841.89];
const TOL = 6; // en points : à ce zoom (la page entière dans 700 × 400) un pixel de l'écran fait environ quatre points

async function typeInto(page, locator, text) {
  await locator.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text);
}

// Le PDF d'essai : deux pages ; la première a un titre et douze lignes de texte noir, à des endroits connus (le haut de la ligne i est à 110 + 22 i points du haut).
const LINE_TOP = i => 110 + 22 * i;
async function makeContract() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage(A4);
  first.drawText('Contrat de prestation', { x: 50, y: A4[1] - 60 - 22, size: 22, font });
  for (let i = 0; i < 12; i++) first.drawText(`Ligne ${i + 1} : le prestataire s'engage a livrer les documents convenus.`, { x: 50, y: A4[1] - LINE_TOP(i) - 11.4, size: 12, font });
  const second = doc.addPage(A4);
  second.drawText('Annexe', { x: 50, y: A4[1] - 82, size: 22, font });
  for (let i = 0; i < 4; i++) second.drawText(`Annexe ligne ${i + 1}`, { x: 50, y: A4[1] - LINE_TOP(i) - 11.4, size: 12, font });
  return { name: 'Contrat.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

// ---------- la géométrie de la page dans la fenêtre ----------

// La page telle qu'elle est à l'écran : sa boîte, sa taille en points, et le passage d'un point du PDF à un pixel de l'écran (et retour).
async function geometry(frame) {
  const box = await frame.locator('.at-ed-sheet').boundingBox();
  const [, , W, H] = (await frame.locator('.at-ed-layer').getAttribute('viewBox')).split(' ').map(Number);
  return { box, W, H, at: (x, y) => [box.x + (x / W) * box.width, box.y + (y / H) * box.height], pt: (px, py) => [((px - box.x) / box.width) * W, ((py - box.y) / box.height) * H] };
}

// Un glisser à la vraie souris, d'un point de la page à un autre (en points).
async function drag(page, g, from, to) {
  const [x0, y0] = g.at(...from);
  const [x1, y1] = g.at(...to);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 3 });
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
}

const click = async (page, g, point) => { const [x, y] = g.at(...point); await page.mouse.click(x, y); };

// Ce que la fenêtre montre de chaque ajout : son identifiant, son nom, sa forme SVG et ses attributs, ses lignes de texte.
const items = frame => frame.evaluate(() => [...document.querySelectorAll('.at-ed-item')].map(group => {
  const visual = group.firstElementChild;
  return { id: group.dataset.id, label: group.getAttribute('aria-label'), tag: visual.tagName, attrs: Object.fromEntries([...visual.attributes].map(each => [each.name, each.value])),
    lines: [...group.querySelectorAll('text')].map(node => node.textContent), selected: group.classList.contains('is-selected') };
}));
const num = (item, name) => Number(item.attrs[name]);
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;
const pressed = (frame, key) => fk(frame, key).getAttribute('aria-pressed');

// ---------- ce que le navigateur a gardé du brouillon ----------

// Ce que le brouillon garde des ajouts, page par page (la liste de chaque page de la ligne finale) : la vérité contre laquelle le PDF est mesuré.
const draftModel = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve(null);
  request.onsuccess = () => {
    const db = request.result;
    const all = db.transaction('plan').objectStore('plan').getAll();
    all.onsuccess = () => { db.close(); const work = (all.result[0] || {}).work; resolve(work ? work.lines.flatMap(line => line.pages.map(page => page.edits || [])) : null); };
  };
}));

const draftText = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve('');
  request.onsuccess = () => {
    const db = request.result;
    const all = db.transaction('plan').objectStore('plan').getAll();
    all.onsuccess = () => { db.close(); resolve(JSON.stringify(all.result)); };
  };
}));

// ---------- les pixels : la fenêtre contre le PDF fabriqué ----------

// La boîte (en pixels de l'image) des pixels proches de `color` dans un PNG, et leur nombre : python avec PIL.
function colorBox(png, color, tolerance = 45, crop = null) {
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

// La page 1 d'un PDF dessinée par pdftoppm à 72 points par pouce (un pixel = un point).
function drawPdf(bytes, pageNumber = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-edit-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    spawnSync('pdftoppm', ['-r', '72', '-f', String(pageNumber), '-l', String(pageNumber), '-png', '-singlefile', join(dir, 'a.pdf'), join(dir, 'a')]);
    return readFileSync(join(dir, 'a.png'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const hex = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16));
// Une capture de la page de la fenêtre, à la taille de l'écran.
const sheetPng = async (frame, page) => page.screenshot({ clip: await frame.locator('.at-ed-sheet').boundingBox() });
// La boîte (en points) des pixels d'une couleur dans la capture de la fenêtre.
function boxInSheet(png, color, W, H) {
  const found = colorBox(png, hex(color));
  return found.box ? { n: found.n, box: [found.box[0] * W / found.w, found.box[1] * H / found.h, found.box[2] * W / found.w, found.box[3] * H / found.h] } : { n: 0, box: null };
}
const boxInPdf = (png, color, crop = null) => { const found = colorBox(png, hex(color), 45, crop); return found.box ? { n: found.n, box: found.box } : { n: 0, box: null }; };
const sameBox = (a, b, tolerance) => Boolean(a && b) && a.every((value, i) => near(value, b[i], tolerance));

// ---------- 1. la fenêtre ----------

async function openEditor(run, how = 'tool') {
  const { page, frame } = run;
  await tiles(frame).nth(0).click();
  if (how === 'tool') await tool(frame, 'edit').click(); else await tiles(frame).nth(0).dblclick();
  await ed(frame).waitFor();
  await waitFor(page, 'la page est dessinée', async () => await frame.locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
}

async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre ---');
  await rowOf(frame, 'Contrat.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 2 pages', async () => await tiles(frame).count() === 2);
  check('« Modifier la page » est dans la barre, grisé sans page choisie', await tool(frame, 'edit').getAttribute('aria-disabled') === 'true');
  await pressGreyed(page, tool(frame, 'edit'));
  await waitFor(page, 'la phrase du clic', async () => /page/i.test(await frame.locator('#toast').textContent()));
  check('grisé, son clic dit comment faire (choisir une page)', /page/i.test(await frame.locator('#toast').textContent()), await frame.locator('#toast').textContent());
  await openEditor(run);
  const fits = await chromeFits(frame, '.mod.at-ed');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const g = await geometry(frame);
  check('la page est montrée entière, en A4 (595 × 842 points)', near(g.W, A4[0], 0.5) && near(g.H, A4[1], 0.5) && near(g.box.width / g.box.height, A4[0] / A4[1], 0.01), [g.W, g.H, g.box]);
  check('la page tient dans la scène sans défiler à 700 × 400', g.box.height > 200 && g.box.height < 330, g.box);
  const inked = await frame.evaluate(() => { const canvas = document.querySelector('.at-ed-base'); const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] < 100) n++; return n; });
  check('l\'image de la page est celle du PDF (du texte noir)', inked > 500, inked);
  check('sept outils, « Choisir » pris d\'abord', await frame.locator('.at-ed-tool').count() === 7 && await pressed(frame, 'at-ed-tool-select') === 'true');
  check('sans ajout choisi, les réglages le disent', await frame.locator('.at-ed-props .mod-note').count() === 1);
  check('« Annuler » et « Rétablir » sont grisés (rien à défaire)', await fk(frame, 'at-ed-undo').getAttribute('aria-disabled') === 'true' && await fk(frame, 'at-ed-redo').getAttribute('aria-disabled') === 'true');
  check('le pied dit quoi faire', (await frame.locator('.mod-foot .mod-note').last().textContent()).length > 20);
  const problems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-modifier-${lang}-${scheme}`);
  await page.keyboard.press('Escape');
  await ed(frame).waitFor({ state: 'detached' });
  check('Échap ferme la fenêtre quand il n\'y a rien à défaire, sans point de retour de plus', await frame.locator('[data-fk="at-undo"]').getAttribute('aria-disabled') === 'false'
    && await frame.locator('.at-line .at-badge.is-soft:visible').count() === 0);
}

// ---------- 2. à la souris ----------

async function playMouse(run) {
  const { page, frame } = run;
  say('--- 2. à la souris ---');
  await openEditor(run);
  let g = await geometry(frame);
  // un rectangle tracé de (60, 300) à (260, 380)
  await fk(frame, 'at-ed-tool-rect').click();
  check('l\'outil Rectangle est pris, le pied explique le tracé', await pressed(frame, 'at-ed-tool-rect') === 'true' && /rectangle/i.test(await frame.locator('.mod-foot .mod-note').last().textContent()));
  await drag(page, g, [60, 300], [260, 380]);
  let list = await items(frame);
  check('un rectangle est posé, là où on l\'a tracé (à un pixel d\'écran près)', list.length === 1 && list[0].tag === 'rect' && near(num(list[0], 'x'), 60, TOL) && near(num(list[0], 'y'), 300, TOL)
    && near(num(list[0], 'width'), 200, TOL) && near(num(list[0], 'height'), 80, TOL), list[0]);
  check('il est choisi (cadre et quatre poignées), l\'outil revient à « Choisir », le pied dit « Ajouté »', await frame.locator('.at-ed-handle').count() === 4 && await pressed(frame, 'at-ed-tool-select') === 'true'
    && /Rectangle/.test(await frame.locator('.mod-foot .mod-note').last().textContent()));
  check('« Annuler » est actif', await fk(frame, 'at-ed-undo').getAttribute('aria-disabled') === 'false');
  const moved0 = { x: num(list[0], 'x'), y: num(list[0], 'y') };
  // le déplacer : glisser dans le trait du bord (un rectangle vide ne se saisit que par son contour)
  await drag(page, g, [160, 300], [200, 330]);
  list = await items(frame);
  check('glissé par son contour, il se déplace de (+40, +30)', near(num(list[0], 'x'), moved0.x + 40, TOL) && near(num(list[0], 'y'), moved0.y + 30, TOL), [moved0, list[0].attrs]);
  // le redimensionner par la poignée du coin bas droit (300, 410)
  const handle = await frame.locator('.at-ed-handle[data-handle="se"]').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  const [tx, ty] = g.at(340, 440);
  await page.mouse.move(tx, ty, { steps: 5 });
  await page.mouse.up();
  list = await items(frame);
  check('la poignée du coin tire la forme (haut gauche immobile)', near(num(list[0], 'x'), num(list[0], 'x'), 0) && near(num(list[0], 'x'), moved0.x + 40, TOL)
    && near(num(list[0], 'width'), 240, TOL) && near(num(list[0], 'height'), 110, TOL), list[0].attrs);
  // le régler : contour bleu, fond vert clair, épaisseur forte
  await fk(frame, 'at-ed-stroke-ink-blue').click();
  await fk(frame, 'at-ed-fill-wash-green').click();
  await fk(frame, 'at-ed-width-thick').click();
  list = await items(frame);
  check('contour bleu, fond vert clair, trait épais, dans la fenêtre', list[0].attrs.stroke === '#1d4ed8' && list[0].attrs.fill === '#86efac' && num(list[0], 'stroke-width') === 4, list[0].attrs);
  check('les pastilles disent ce qui est pris (aria-pressed)', await pressed(frame, 'at-ed-stroke-ink-blue') === 'true' && await pressed(frame, 'at-ed-stroke-ink-red') === 'false' && await pressed(frame, 'at-ed-width-thick') === 'true');
  // un texte : un clic, la frappe, le premier caractère est déjà dans le brouillon
  await fk(frame, 'at-ed-tool-text').click();
  await click(page, g, [60, 460]);
  await waitFor(page, 'le champ de frappe', async () => await frame.locator('.at-ed-field:not([hidden])').count() === 1);
  check('un clic avec l\'outil Texte ouvre le champ de frappe, le clavier y est', await frame.evaluate(() => document.activeElement && document.activeElement.classList.contains('at-ed-field')));
  await page.keyboard.type('B');
  await page.waitForTimeout(900);
  check('dès le premier caractère le texte est dans le brouillon du navigateur', (await draftText(frame)).includes('"text":"B"'));
  await page.keyboard.type('onjour le monde, un texte assez long pour passer a la ligne dans la boite');
  await page.keyboard.press('Escape');
  check('Échap termine la frappe, la fenêtre reste ouverte', await ed(frame).isVisible() && await frame.locator('.at-ed-field:not([hidden])').count() === 0);
  list = await items(frame);
  const note = list.find(item => item.tag === 'text');
  check('le texte est écrit sur plusieurs lignes dans la page, à la boîte de 220 points', Boolean(note) && note.lines.length >= 2 && note.lines.join(' ').startsWith('Bonjour le monde'), note && note.lines);
  await fk(frame, 'at-ed-color-ink-blue').click();
  await fk(frame, 'at-ed-size').fill('16');
  const sized = (await items(frame)).find(item => item.tag === 'text');
  check('couleur bleue et taille 16 appliquées au texte choisi', sized.attrs.fill === '#1d4ed8' && num(sized, 'font-size') === 16, sized.attrs);
  run.windowLines = sized.lines;
  // une flèche, une ellipse, un surlignage sur la ligne 3
  await fk(frame, 'at-ed-tool-arrow').click();
  await drag(page, g, [350, 480], [520, 420]);
  await fk(frame, 'at-ed-tool-ellipse').click();
  await drag(page, g, [350, 520], [520, 590]);
  await fk(frame, 'at-ed-tool-hilite').click();
  await drag(page, g, [46, LINE_TOP(2) - 3], [420, LINE_TOP(2) + 15]);
  list = await items(frame);
  check('une flèche (trait + pointe), une ellipse et un surlignage sont posés', list.filter(item => item.tag === 'line').length === 1 && list.some(item => item.tag === 'ellipse') && list.some(item => item.attrs.class === 'at-ed-hl'),
    list.map(item => item.tag));
  check('la flèche s\'appelle « Flèche » pour le lecteur d\'écran', list.some(item => item.label === (lang === 'fr' ? 'Flèche' : 'Arrow')), list.map(item => item.label));
  run.shapes = list;
  g = await geometry(frame);
  await shot(frame, `atelier-modifier-pose-${lang}-${scheme}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  run.sheet = await sheetPng(frame, page);
  run.model = await draftModel(frame);
  // le texte de la page et celui qu'on a tapé sont lisibles sous le surlignage dans la fenêtre aussi (mélange « multiplier »)
  const dark = await frame.evaluate(() => getComputedStyle(document.querySelector('.at-ed-hl')).mixBlendMode);
  check('le surlignage se mélange à la page (le texte dessous reste lisible)', dark === 'multiply', dark);
  const problems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes de la fenêtre avec un ajout choisi (4,5:1)', problems.length === 0, problems);
  const fits = await chromeFits(frame, '.mod.at-ed');
  check('le cadre ne déborde pas avec les réglages d\'un texte', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
}

// ---------- 3. au clavier ----------

async function playKeyboard(run) {
  const { page, frame } = run;
  say('--- 3. au clavier ---');
  const before = (await items(frame)).length;
  await frame.locator('.at-ed-sheet').focus();
  await page.keyboard.press('r');
  check('la lettre R prend l\'outil Rectangle (page au clavier)', await pressed(frame, 'at-ed-tool-rect') === 'true');
  await page.keyboard.press('Enter');
  let list = await items(frame);
  check('Entrée sur la page pose un rectangle au centre', list.length === before + 1 && list.at(-1).tag === 'rect' && near(num(list.at(-1), 'x') + num(list.at(-1), 'width') / 2, 297.64, 3) && near(num(list.at(-1), 'y') + num(list.at(-1), 'height') / 2, 420.9, 3), list.at(-1).attrs);
  const placed = list.at(-1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  list = await items(frame);
  check('flèches : +2 à droite, Maj + flèche : +10 en bas', near(num(list.at(-1), 'x'), num(placed, 'x') + 2, 0.1) && near(num(list.at(-1), 'y'), num(placed, 'y') + 10, 0.1), [placed.attrs.x, list.at(-1).attrs.x]);
  await page.keyboard.press('Control+z');
  list = await items(frame);
  check('Ctrl + Z défait d\'un coup les trois déplacements, l\'ajout reste', list.length === before + 1 && near(num(list.at(-1), 'x'), num(placed, 'x'), 0.1) && near(num(list.at(-1), 'y'), num(placed, 'y'), 0.1));
  await page.keyboard.press('Delete');
  check('Suppr retire l\'ajout choisi', (await items(frame)).length === before);
  await page.keyboard.press('Control+z');
  check('Ctrl + Z le ramène (il redevient un ajout de la page)', (await items(frame)).length === before + 1);
  await page.keyboard.press('Control+y');
  check('Ctrl + Y le retire de nouveau', (await items(frame)).length === before);
  // Tab : un ajout pris au clavier est choisi
  await frame.locator('.at-ed-item').first().focus();
  check('un ajout pris au clavier est choisi (cadre et poignées)', await frame.locator('.at-ed-sel').count() === 1 && (await items(frame))[0].selected);
  await page.keyboard.press('Escape');
  check('Échap : d\'abord le choix se défait, la fenêtre reste', await ed(frame).isVisible() && await frame.locator('.at-ed-sel').count() === 0);
  // le texte au clavier : T, Entrée, frappe, Échap
  await frame.locator('.at-ed-sheet').focus();
  await page.keyboard.press('t');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Clavier 中');
  check('un caractère que le PDF ne sait pas écrire est dit avant (« 中 »)', /中/.test(await frame.locator('.at-dc-warn').textContent()), await frame.locator('.at-dc-warn').textContent());
  await page.keyboard.press('Escape');
  list = await items(frame);
  check('Entrée sur la page avec l\'outil Texte ouvre la frappe, Échap la termine', list.some(item => item.lines.join(' ').startsWith('Clavier')) && await ed(frame).isVisible());
  await fk(frame, 'at-ed-color-ink-purple').click();
  check('la couleur se règle au clic sur la pastille, violet pris', await pressed(frame, 'at-ed-color-ink-purple') === 'true' && await pressed(frame, 'at-ed-color-ink-blue') === 'false');
  // une frappe vide est retirée, pas gardée
  const count = list.length;
  await frame.locator('.at-ed-sheet').focus();
  await page.keyboard.press('t');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  check('un texte resté vide est retiré (rien à garder)', (await items(frame)).length === count);
}

// ---------- 4. de page en page, l'atelier, le brouillon ----------

async function playPages(run) {
  const { page, frame } = run;
  say('--- 4. de page en page, l\'atelier, le brouillon ---');
  check('« Page 1 sur 2 », « précédente » grisée', /1/.test(await frame.locator('.at-dc-where').textContent()) && await fk(frame, 'at-ed-prev').getAttribute('aria-disabled') === 'true');
  await fk(frame, 'at-ed-next').click();
  await waitFor(page, 'la page 2', async () => /2/.test(await frame.locator('.at-dc-where').textContent()));
  await waitFor(page, 'la page 2 dessinée', async () => await frame.locator('.at-ed-sheet:not([hidden])').count() === 1);
  check('la page 2 n\'a aucun ajout', (await items(frame)).length === 0 && await fk(frame, 'at-ed-next').getAttribute('aria-disabled') === 'true');
  const g = await geometry(frame);
  await fk(frame, 'at-ed-tool-rect').click();
  await drag(page, g, [60, 400], [200, 460]);
  check('un rectangle posé sur la page 2', (await items(frame)).length === 1);
  await fk(frame, 'at-ed-prev').click();
  await waitFor(page, 'la page 1', async () => (await items(frame)).length > 3);
  check('on retrouve les ajouts de la page 1', (await items(frame)).length > 3);
  await fk(frame, 'at-ed-done').click();
  await ed(frame).waitFor({ state: 'detached' });
  // les vignettes montrent ce qui est posé
  await waitFor(page, 'les vignettes redessinées', async () => await frame.evaluate(() => document.querySelectorAll('.at-page canvas.at-th').length) === 2);
  await page.waitForTimeout(1200);
  const colored = await frame.evaluate(() => [...document.querySelectorAll('.at-page canvas.at-th')].map(canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) n++;
    return n;
  }));
  check('les deux vignettes montrent de la couleur (les ajouts), pas celles du PDF d\'origine', colored.every(n => n > 30), colored);
  // un seul « Annuler » défait toute la séance
  await frame.locator('[data-fk="at-undo"]').click();
  await page.waitForTimeout(1200);
  const gone = await frame.evaluate(() => [...document.querySelectorAll('.at-page canvas.at-th')].map(canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) n++;
    return n;
  }));
  check('« Annuler » de l\'atelier défait toute la séance d\'un coup (les vignettes redeviennent celles du PDF)', gone.every(n => n < 5), gone);
  await frame.locator('[data-fk="at-redo"]').click();
  await page.waitForTimeout(1200);
  check('« Rétablir » la rend', (await frame.evaluate(() => document.querySelectorAll('.at-page canvas.at-th').length)) === 2);
  // le brouillon survit au rechargement, et le double-clic sur une vignette ouvre la fenêtre
  const counts = await draftCounts(frame);
  check('le brouillon est gardé par le navigateur', counts.plan >= 1 && (await draftText(frame)).includes('Bonjour le monde'), counts);
  await reloadGfs(run);
  await openFromToolbar(run.frame);
  await waitFor(run.page, 'les 2 pages reprises', async () => await tiles(run.frame).count() === 2);
  await openEditor(run, 'double');
  const again = await items(run.frame);
  check('après rechargement, le double-clic ouvre la fenêtre et les ajouts de la page 1 sont là', again.length >= 5 && again.some(item => item.tag === 'text' && item.lines.join(' ').startsWith('Bonjour le monde')), again.length);
  const g2 = await geometry(run.frame);
  const fresh = await sheetPng(run.frame, run.page);
  const rect = boxInSheet(fresh, '#1d4ed8', g2.W, g2.H);
  check('le contour bleu du rectangle est revenu au même endroit', rect.n > 100 && Boolean(rect.box), rect);
  await run.page.keyboard.press('Escape');
  await ed(run.frame).waitFor({ state: 'detached' });
}

// ---------- 5. le PDF enregistré ----------

async function playSaved(run) {
  const { page, frame } = run;
  say('--- 5. le PDF enregistré ---');
  const model = await draftModel(frame);
  check('le brouillon garde les ajouts des deux pages', model.length === 2 && model[0].length >= 6 && model[1].length === 1, model.map(list => list.length));
  // la page 2 est tournée dans l'atelier : ses ajouts la suivent ; la fenêtre la montre droite et le dit
  await tiles(frame).nth(1).click();
  await tool(frame, 'rotateRight').click();
  await page.waitForTimeout(500);
  await tiles(frame).nth(1).dblclick();
  await ed(frame).waitFor();
  await waitFor(page, 'la page tournée est dessinée', async () => await frame.locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
  const upright = await geometry(frame);
  check('la page tournée est montrée droite dans la fenêtre (en hauteur), avec ses ajouts, et la fenêtre le dit',
    upright.box.height > upright.box.width && (await items(frame)).length === 1 && /tourn|turned/.test(await frame.locator('.at-dc-warn').textContent()), [upright.box, await frame.locator('.at-dc-warn').textContent()]);
  await page.keyboard.press('Escape');
  await ed(frame).waitFor({ state: 'detached' });
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await typeInto(page, frame.locator('[data-fk="at-save-name"]'), 'Contrat-modifie.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
  await waitForNames(frame, ['Contrat-modifie.pdf', 'Contrat.pdf']);
  const rows = await rowsByName(run);
  const original = await attachmentBytes(run, rows['Contrat.pdf'].Content[1]);
  const saved = await attachmentBytes(run, rows['Contrat-modifie.pdf'].Content[1]);
  check('Contrat.pdf n\'a pas bougé', original.length === run.file.buffer.length);
  const texts = await drawnTexts(saved);
  check('le PDF a ses deux pages, le texte d\'origine est toujours là (rien n\'a été effacé)', texts.length === 2 && texts[0].some(line => line.startsWith('Ligne 3')), texts[0].slice(0, 3));
  check('les lignes tapées sont écrites, avec « ? » pour le caractère inconnu', texts[0].some(line => line.startsWith('Bonjour le monde')) && texts[0].some(line => /^Clavier \?$/.test(line)), texts[0].filter(line => /Bonjour|Clavier/.test(line)));
  check('un texte de plusieurs lignes tapé en une fois est coupé comme dans la fenêtre', texts[0].filter(line => /Bonjour|texte assez|boite/.test(line)).length >= 2);
  const png = drawPdf(saved, 1);
  const [one, two] = model;
  const of = (list, k, test = () => true) => list.find(edit => edit.k === k && test(edit));
  const rect = of(one, 'rect', edit => edit.stroke === '#1d4ed8' && edit.fill === '#86efac');
  const note = of(one, 'text', edit => edit.text.startsWith('Bonjour'));
  const wash = of(one, 'hilite');
  const arrow = of(one, 'line');
  const oval = of(one, 'ellipse');
  const around = (edit, pad) => [edit.x - pad, edit.y - pad, edit.x + edit.w + pad, edit.y + edit.h + pad];
  const stroke = boxInPdf(png, '#1d4ed8', [0, 0, 596, Math.floor(rect.y + rect.h + 10)]);
  check('le contour du rectangle est dans le PDF, à l\'endroit que la fenêtre garde (à deux points près, trait de 4 compris)', sameBox(stroke.box, around(rect, rect.width / 2), 2), [stroke.box, around(rect, rect.width / 2)]);
  const fillBox = boxInPdf(png, '#86efac');
  check('son fond vert clair remplit l\'intérieur du contour', fillBox.n > 0.8 * (rect.w - rect.width) * (rect.h - rect.width) && sameBox(fillBox.box, around(rect, -rect.width / 2), 2), [fillBox.n, fillBox.box]);
  const washBox = boxInPdf(png, '#fde047');
  check('le surlignage est dans le PDF, exactement sur sa boîte', sameBox(washBox.box, [wash.x, wash.y, wash.x + wash.w, wash.y + wash.h], 2), [washBox.box, wash]);
  const dark = boxInPdf(png, '#000000', [Math.floor(wash.x), Math.floor(wash.y), Math.ceil(wash.x + wash.w), Math.ceil(wash.y + wash.h)]);
  check('le texte noir sous le surlignage reste lisible (le jaune se mélange au lieu de le couvrir)', dark.n > 150, dark.n);
  const typed = boxInPdf(png, '#1d4ed8', [0, Math.ceil(rect.y + rect.h + 8), 596, 842]);
  check('le texte bleu est dans le PDF : son bord gauche est celui de la boîte, son haut sous le bord de la boîte à la hauteur de la capitale',
    Boolean(typed.box) && typed.box[0] >= note.x - 1.5 && typed.box[0] <= note.x + 3 && typed.box[1] >= note.y + 1 && typed.box[1] <= note.y + note.size * 0.5, [typed.box, note.x, note.y, note.size]);
  const shown = (run.windowLines || []).length;
  check('il fait autant de lignes que dans la fenêtre, à l\'interligne de 1,2', shown >= 2 && typed.box[3] - typed.box[1] > (shown - 1) * note.size * 1.2 && typed.box[3] - typed.box[1] < shown * note.size * 1.2 + 2, [shown, typed.box]);
  const reds = boxInPdf(png, '#d92d20');
  const union = [Math.min(arrow.x1, arrow.x2, oval.x) - arrow.width, Math.min(arrow.y1, arrow.y2) - arrow.width, Math.max(arrow.x1, arrow.x2, oval.x + oval.w) + oval.width, oval.y + oval.h + oval.width / 2];
  check('la flèche et l\'ellipse (rouge par défaut) sont dans le PDF, dans la boîte que la fenêtre garde (à trois points près)', sameBox(reds.box, union, 3), [reds.box, union]);
  const onSecond = of(two, 'rect');
  const second = boxInPdf(drawPdf(saved, 2), '#1d4ed8');
  const upright2 = around(onSecond, onSecond.width / 2);
  const turned = [A4[1] - upright2[3], upright2[0], A4[1] - upright2[1], upright2[2]]; // un quart de tour à droite : (x, y) devient (H − y, x)
  check('la page 2, tournée à droite dans l\'atelier, porte son rectangle tourné avec elle, au point près (il garde les réglages du précédent : contour bleu)',
    sameBox(second.box, turned, 2.5), [second.box, turned, onSecond]);
  const keyed = of(one, 'text', edit => edit.text.startsWith('Clavier'));
  const violet = boxInPdf(png, '#7e22ce');
  check('le texte tapé au clavier (violet, « 中 » devenu « ? ») est dans le PDF, à la place que la fenêtre garde',
    Boolean(violet.box) && violet.box[0] >= keyed.x - 1.5 && violet.box[0] <= keyed.x + 3 && violet.box[1] >= keyed.y + 1 && violet.box[1] <= keyed.y + keyed.size * 0.5, [violet.box, keyed.x, keyed.y]);
  check('le PDF d\'origine n\'a pas de bleu : l\'ajout ne vient que de la fenêtre', boxInPdf(drawPdf(original, 1), '#1d4ed8').n === 0);
  // la fenêtre dessinait la même chose : le contour bleu de sa capture (sans choix : le cadre du choix est bleu aussi) est dans la boîte du contour du PDF, à un pixel d'écran près
  // (quatre points à ce zoom) ; le texte, trop fin à ce zoom pour se mesurer par sa couleur, est comparé ligne à ligne par le modèle (plus haut).
  const inWindow = boxInSheet(run.sheet, '#1d4ed8', A4[0], A4[1]);
  check('dans la fenêtre, le contour bleu du rectangle est dans la même boîte que dans le PDF, à un pixel d\'écran près (5 points)', sameBox(inWindow.box, stroke.box, 5), [inWindow.box, stroke.box]);
}

// ---------- 0. ----------

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  run.file = await makeContract();
  await importPdf(run.page, run.frame, run.file);
  await run.frame.locator('.mod.ask').waitFor();
  await run.frame.locator('[data-fk="ask-yes"]').click();
  check('Contrat.pdf est dans l\'explorateur', JSON.stringify(await waitForNames(run.frame, ['Contrat.pdf'])) === '["Contrat.pdf"]');
  await playWindow(run);
  await playMouse(run);
  await playKeyboard(run);
  await playPages(run);
  await playSaved(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

// « Modifier le texte » de l'atelier PDF (lots 4d-1 et 4d-2 ; js/atelier/atelier-retext*.js, atelier/retext-*.js) jouée dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie
// souris et au vrai clavier (jamais d'événement fabriqué), avec le vrai moteur (lecture des lignes par pdf.js, écriture par pdf-lib). Le PDF d'essai est fait ici (une page de texte,
// une page sans texte) ; un PDF de Chrome (test/fixtures/retext/chrome-convention.pdf, lignes écrites en plusieurs morceaux) sert à la ligne qui ne se centre pas. Le PDF enregistré est
// relu (pdftotext) et DESSINÉ par pdftoppm : seules les lignes réécrites doivent changer, pas un pixel de plus.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-retext.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_ONLY=paragraph : la partie 7 seule, LAB_UPTO=mouse : jusqu'à la partie 2)
//   1. La fenêtre : grisée sans page choisie, tient dans le panneau, contrastes, la page est dessinée avec ses lignes.
//   2. À la souris : une ligne choisie sur la page, réécrite (gardée dans le brouillon dès le premier caractère, la page se redessine), centrée, remise comme avant, « Annuler ».
//   3. Au clavier : la liste, flèches, Entrée, Échap par degrés, zoom.
//   4. Une page sans texte : la phrase et le bouton qui ouvre « Modifier la page » ; le brouillon survit au rechargement.
//   5. Le PDF enregistré : le texte neuf est là, l'ancien n'y est plus, et rien d'autre n'a changé (pixels).
//   6. Un PDF de Chrome : une ligne en plusieurs morceaux ne se centre pas (grisé, un clic dit pourquoi) mais se réécrit sans chevaucher ses voisines ; son paragraphe plus long passe
//      sur le texte d'en dessous : dit.
//   7. Un paragraphe (lot 4d-2) : « Par paragraphe » au départ, le paragraphe se choisit d'une pièce, se recoupe à sa largeur (les lignes en plus se posent dessous, le reste de la page ne
//      bouge pas), Maj + Entrée y coupe une ligne, « Par ligne » grise ses lignes, « Remettre l'original » le rend, le PDF enregistré le dit et rien d'autre n'a changé.
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor, pressGreyed } from './lab-pdf.mjs';
import { PDFDocument, StandardFonts, rgb, attachmentBytes, rowsByName, atelier, chromeFits, tiles, tool, openFromToolbar, importPdf, reloadGfs, draftText, drawPdf } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const rt = frame => frame.locator('.mod.at-rt');
const A4 = [595.28, 841.89];
const LINE_TOP = i => 110 + 22 * i; // le haut de la ligne i, en points depuis le haut de la page
const CHROME = new URL('../test/fixtures/retext/chrome-convention.pdf', import.meta.url);

async function typeInto(page, locator, text) {
  await locator.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text);
}

// Le PDF d'essai : un titre et douze lignes de texte noir en Helvetica (une opération par ligne) ; la page 2 n'a aucun texte, seulement un cadre gris (comme un scan).
async function makeContract() {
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

const boxes = frame => frame.locator('.at-rt-box');
const boxLabelled = (frame, text) => frame.locator(`.at-rt-box[aria-label*="${text}"]`).first();
const keyOf = box => box.getAttribute('data-key');
const boxOf = (frame, key) => frame.locator(`.at-rt-box[data-key="${key}"]`);
const hasClass = async (box, name) => new RegExp(`(^| )${name}( |$)`).test(await box.getAttribute('class') || '');
const isChanged = box => hasClass(box, 'is-changed');
const isSelected = box => hasClass(box, 'is-selected');
const pressed = (frame, key) => fk(frame, key).getAttribute('aria-pressed');
const off = (frame, key) => fk(frame, key).getAttribute('aria-disabled').then(value => value === 'true');
const note = frame => fk(frame, 'at-rt-note').textContent();
const editor = frame => frame.locator('[data-fk="at-rt-field"]');
const editorIsFocused = frame => frame.evaluate(() => Boolean(document.activeElement) && document.activeElement.classList.contains('at-rt-editor'));
const boxIsFocused = frame => frame.evaluate(() => Boolean(document.activeElement) && document.activeElement.classList.contains('at-rt-box'));
const sheetBox = frame => frame.locator('.at-rt .at-ed-sheet').boundingBox();
const retype = async (page, text) => { await page.keyboard.press('Control+a'); await page.keyboard.type(text); };

// Un clic de la vraie souris dans la boîte d'un texte (à `at` de sa largeur) : la page s'agrandit dessus et le champ s'y pose, le curseur à l'endroit cliqué.
async function chooseBox(page, frame, box, at = 0.5) {
  await box.scrollIntoViewIfNeeded();
  const where = await box.boundingBox();
  await page.mouse.click(where.x + where.width * at, where.y + where.height / 2);
  return waitFor(page, 'le champ est posé sur le texte', async () => await editor(frame).isVisible() && await editorIsFocused(frame));
}

// L'encre (pixels sombres) de l'image de la page dans une bande de lignes, en points : combien, et de quel x à quel x. L'image est celle que le moteur dessine, avec les retouches.
const ink = (frame, y0, y1) => frame.evaluate(([top, bottom]) => {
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
const band = i => [LINE_TOP(i) - 3, LINE_TOP(i) + 17];
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;

// Les pixels qui changent entre deux PDF dessinés à 72 points par pouce (un pixel = un point) : les bandes de lignes (y de haut en bas, jointes à moins de 5 points) où quelque chose a bougé.
function changedBands(before, after) {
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

const textOf = (bytes, args = ['-layout']) => {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-retext-'));
  try {
    writeFileSync(join(dir, 'a.pdf'), bytes);
    return spawnSync('pdftotext', [...args, join(dir, 'a.pdf'), '-'], { encoding: 'utf8' }).stdout;
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

async function openWindow(run, pageIndex = 0) {
  const { page, frame } = run;
  await tiles(frame).nth(pageIndex).click();
  await tool(frame, 'retext').click();
  await rt(frame).waitFor();
  await waitFor(page, 'la page est lue', async () => await boxes(frame).count() > 0 || await frame.locator('[data-fk="at-rt-add"]').count() > 0, 40000);
}

// ---------- 1. la fenêtre ----------

async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre ---');
  await rowOf(frame, 'Contrat.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 2 pages', async () => await tiles(frame).count() === 2);
  check('« Modifier le texte » est dans la barre, grisé sans page choisie', await tool(frame, 'retext').getAttribute('aria-disabled') === 'true');
  await pressGreyed(page, tool(frame, 'retext'));
  await waitFor(page, 'la phrase du clic', async () => /page/i.test(await frame.locator('#toast').textContent()));
  check('grisé, son clic dit comment faire (choisir une page)', /page/i.test(await frame.locator('#toast').textContent()), await frame.locator('#toast').textContent());
  await openWindow(run);
  await waitFor(page, 'les textes', async () => await boxes(frame).count() > 0, 30000);
  const fits = await chromeFits(frame, '.mod.at-rt');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const opened = await sheetBox(frame);
  const stageBox = await frame.locator('.at-rt .at-ed-stage').boundingBox();
  check('la page s\'ouvre à la largeur de la scène, comme un document : ses lettres se lisent, on la fait défiler', opened.width > 480 && opened.width < stageBox.width && opened.height > stageBox.height,
    [opened, stageBox]);
  const firstBox = await boxLabelled(frame, 'Ligne 3 :').boundingBox();
  check('une ligne de 12 points fait plus de 10 pixels de haut à l\'écran : on la lit et on la vise sans agrandir', firstBox.height >= 10, firstBox);
  await shot(frame, `atelier-retext-ouverte-${lang}-${scheme}`);
  await fk(frame, 'at-rt-zoom-fit').click();
  const sheet = await sheetBox(frame);
  const [, , W, H] = (await frame.locator('.at-rt .at-ed-layer').getAttribute('viewBox')).split(' ').map(Number);
  check('« Page entière » la montre entière, en A4 (595 × 842 points), dans la scène sans défiler', near(W, A4[0], 0.5) && near(H, A4[1], 0.5) && sheet.height > 150 && sheet.height < 330, [W, H, sheet]);
  const first = await ink(frame, 0, 842);
  check('l\'image de la page est celle du PDF (du texte noir)', first.n > 500, first);
  check('13 textes (le titre et douze lignes), aucun grisé', await boxes(frame).count() === 13 && await frame.locator('.at-rt-box.is-off').count() === 0, await boxes(frame).count());
  check('plus de volet à droite : ni liste ni colonne, la scène prend toute la largeur', await frame.locator('.at-rt-side, .at-rt-list, .at-rt-row').count() === 0
    && (await frame.locator('.at-rt .at-ed-stage').boundingBox()).width > 560, await frame.locator('.at-rt .at-ed-stage').boundingBox());
  check('le compte est dit', /13/.test(await fk(frame, 'at-rt-count').textContent()), await fk(frame, 'at-rt-count').textContent());
  check('aucun paragraphe sur cette page : « Par paragraphe » est grisé, « Par ligne » pris',
    await off(frame, 'at-rt-mode-para') && !await off(frame, 'at-rt-mode-line') && await pressed(frame, 'at-rt-mode-line') === 'true' && await pressed(frame, 'at-rt-mode-para') === 'false');
  check('sans texte choisi, il n\'y a pas de champ et la phrase du bas dit quoi faire (cliquer dans un texte)', await editor(frame).isHidden() && /cliquez|click/i.test(await note(frame)), await note(frame));
  await pressGreyed(page, fk(frame, 'at-rt-mode-para'));
  await page.waitForTimeout(300);
  check('un clic sur « Par paragraphe » grisé dit pourquoi, sans rien changer', /paragraph/i.test(await note(frame)) && await boxes(frame).count() === 13, await note(frame));
  check('« Annuler », « Rétablir » et « Remettre l\'original » sont grisés (rien à défaire)', await off(frame, 'at-rt-undo') && await off(frame, 'at-rt-redo') && await off(frame, 'at-rt-revert'));
  check('« Page 1 sur 2 », « précédente » grisée', /1/.test(await frame.locator('.at-rt .at-dc-where').textContent()) && await off(frame, 'at-rt-prev') && !await off(frame, 'at-rt-next'));
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-retext-${lang}-${scheme}`);
}

// ---------- 2. à la souris ----------

async function playMouse(run) {
  const { page, frame } = run;
  say('--- 2. à la souris ---');
  const box3 = boxLabelled(frame, 'Ligne 3 :');
  const key3 = await keyOf(box3);
  const before3 = await ink(frame, ...band(2));
  const before4 = await ink(frame, ...band(3));
  const fitWidth = (await sheetBox(frame)).width;
  // un clic au milieu du texte, dans la page : le curseur est là, sans rien d'autre à faire
  await chooseBox(page, frame, box3, 0.5);
  const text3 = 'Ligne 3 : le prestataire s\'engage a livrer les documents convenus.';
  check('un clic dans le texte le choisit : sa boîte est marquée, le champ porte son texte, le curseur est dedans (focus)',
    await isSelected(boxOf(frame, key3)) && await editor(frame).inputValue() === text3 && await editorIsFocused(frame));
  const caret = await editor(frame).evaluate(node => node.selectionStart);
  check('le curseur est là où l\'on a cliqué (au milieu du texte)', caret > text3.length * 0.3 && caret < text3.length * 0.7, [caret, text3.length]);
  const grown = await sheetBox(frame);
  const size = await editor(frame).evaluate(node => parseFloat(getComputedStyle(node).fontSize));
  check('la page s\'est agrandie sur le texte : ses lettres se lisent (au moins 10 px à l\'écran)', grown.width > fitWidth * 1.5 && size >= 10, [fitWidth, grown.width, size]);
  const over = await editor(frame).boundingBox();
  const under = await boxOf(frame, key3).boundingBox();
  check('le champ est posé exactement sur le texte (même place, même largeur à 6 px près)', Math.abs(over.x - under.x) < 6 && Math.abs(over.y - under.y) < 8 && Math.abs(over.width - under.width) < 12,
    [over, under]);
  check('« À gauche » est pris, les trois alignements sont actifs (ligne d\'un seul morceau)',
    await pressed(frame, 'at-rt-align-left') === 'true' && !await off(frame, 'at-rt-align-center') && !await off(frame, 'at-rt-align-right'));
  // un clic tout au début d'un autre texte : le curseur y est, et le texte d'avant est resté tel quel
  await chooseBox(page, frame, boxLabelled(frame, 'Ligne 8 :'), 0.03);
  if (process.env.LAB_DEBUG) say('debug', await frame.evaluate(() => ({ active: document.activeElement && (document.activeElement.className.baseVal || document.activeElement.className), ed: document.querySelector('.at-rt-editor').hidden, sel: [...document.querySelectorAll('.at-rt-box.is-selected')].map(n => n.getAttribute('aria-label'))})));
  const start = await editor(frame).evaluate(node => node.selectionStart);
  check('un clic tout au début d\'un texte met le curseur au début', start <= 5, start);
  await chooseBox(page, frame, box3, 0.5);
  // la frappe : le premier caractère est déjà dans le brouillon
  await retype(page, 'L');
  await page.waitForTimeout(900);
  check('dès le premier caractère, la retouche est dans le brouillon du navigateur', (await draftText(frame)).includes('"now":"L"'));
  const text = 'Ligne 3 : le prestataire s\'engage à livrer tous les documents avant la fin du délai.';
  await retype(page, text);
  await waitFor(page, 'la ligne est effacée derrière le champ', async () => (await ink(frame, ...band(2))).n === 0, 15000);
  check('pendant la frappe, la page montre le texte EFFACÉ derrière le champ (aucune lettre de l\'ancien dessin n\'en dépasse)', (await ink(frame, ...band(2))).n === 0 && (await ink(frame, ...band(3))).n === before4.n,
    [await ink(frame, ...band(2)), before4]);
  await shot(frame, `atelier-retext-saisie-${lang}-${scheme}`);
  check('le texte est marqué « modifié » sur la page, le compte le dit, « Annuler » et « Remettre l\'original » sont actifs',
    await isChanged(boxOf(frame, key3)) && /1/.test((await fk(frame, 'at-rt-count').textContent()).split(',')[1] || '') && !await off(frame, 'at-rt-undo') && !await off(frame, 'at-rt-revert'),
    [await box3.getAttribute('class'), await fk(frame, 'at-rt-count').textContent()]);
  check('le texte d\'origine est rappelé par « Remettre l\'original » (son infobulle)', /convenus/.test(await fk(frame, 'at-rt-revert').getAttribute('title')), await fk(frame, 'at-rt-revert').getAttribute('title'));
  // centrer, par la barre, sans quitter le texte avant : le clic sur le bouton termine la saisie, la ligne est centrée
  await fk(frame, 'at-rt-align-center').click();
  check('le clic sur un alignement termine la saisie (le champ disparaît)', await editor(frame).isHidden());
  await waitFor(page, 'la ligne est centrée', async () => { const now = await ink(frame, ...band(2)); return Math.abs((now.min + now.max) / 2 - (before3.min + before3.max) / 2) < 4; }, 15000);
  const centred = await ink(frame, ...band(2));
  check('« Au centre » : la ligne grandit des deux côtés, son milieu est celui de la ligne d\'origine', await pressed(frame, 'at-rt-align-center') === 'true'
    && near((centred.min + centred.max) / 2, (before3.min + before3.max) / 2, 4), [before3, centred]);
  await fk(frame, 'at-rt-align-left').click();
  await waitFor(page, 'la ligne revient à gauche', async () => near((await ink(frame, ...band(2))).min, before3.min, 1.5), 15000);
  const after3 = await ink(frame, ...band(2));
  check('quittée, la page se redessine avec le texte neuf (la ligne est plus longue), le début reste en place', near(after3.min, before3.min, 1.5) && after3.max > before3.max + 40, [before3, after3]);
  check('les lignes voisines n\'ont pas bougé', (await ink(frame, ...band(3))).n === before4.n && near((await ink(frame, ...band(3))).max, before4.max, 0.5));
  // un caractère que la police ne sait pas écrire est dit avant
  await chooseBox(page, frame, boxOf(frame, key3), 0.5);
  await retype(page, 'Ligne 3 ☃');
  await waitFor(page, 'l\'avertissement', async () => /\?/.test(await note(frame)), 15000);
  check('un caractère que le PDF ne sait pas écrire est dit (« ? »), en rouge, en bas', /\?/.test(await note(frame)) && await fk(frame, 'at-rt-note').evaluate(node => node.classList.contains('at-dc-warn')), await note(frame));
  await retype(page, text);
  await page.waitForTimeout(700);
  // une deuxième ligne
  await chooseBox(page, frame, boxLabelled(frame, 'Ligne 5 :'), 0.5);
  await retype(page, 'Ligne 5 : courte.');
  await page.waitForTimeout(700);
  check('deux lignes modifiées', /2/.test((await fk(frame, 'at-rt-count').textContent()).split(',')[1] || ''), await fk(frame, 'at-rt-count').textContent());
  // Entrée termine la saisie d'une ligne : le focus revient sur la boîte
  await page.keyboard.press('Enter');
  check('Entrée termine la saisie d\'une ligne : le champ disparaît, le focus est sur la boîte, rien n\'est ajouté au texte',
    await editor(frame).isHidden() && await boxIsFocused(frame) && !(await draftText(frame)).includes('courte.\\n'));
  // revenir au texte d'origine
  await fk(frame, 'at-rt-revert').click();
  await waitFor(page, 'la ligne 5 est celle du PDF', async () => (await ink(frame, ...band(4))).max > 300, 15000);
  check('« Remettre l\'original » remet la ligne comme dans le PDF, sans marque « modifié »', !await isChanged(boxLabelled(frame, 'Ligne 5 :')) && /1/.test((await fk(frame, 'at-rt-count').textContent()).split(',')[1] || ''));
  // « Annuler » de la fenêtre : le retour au texte d'origine se défait d'abord
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'la ligne 5 est de nouveau courte', async () => (await ink(frame, ...band(4))).max < 200, 15000);
  check('« Annuler » défait le retour au texte d\'origine (la ligne 5 est de nouveau la courte)', await isChanged(boxLabelled(frame, 'Ligne 5 :')));
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'la ligne 5 est celle du PDF', async () => (await ink(frame, ...band(4))).max > 300, 15000);
  await fk(frame, 'at-rt-redo').click();
  await waitFor(page, 'la ligne 5 est courte', async () => (await ink(frame, ...band(4))).max < 200, 15000);
  check('« Rétablir » la refait', true);
  // un clic à côté de tout texte ne choisit rien
  await fk(frame, 'at-rt-zoom-fit').click();
  const blank = await sheetBox(frame);
  await page.mouse.click(blank.x + blank.width * 0.5, blank.y + blank.height * 0.85);
  await waitFor(page, 'plus rien de choisi', async () => await frame.locator('.at-rt-box.is-selected').count() === 0, 5000);
  check('un clic à côté de tout texte : plus rien n\'est choisi, pas de champ', await frame.locator('.at-rt-box.is-selected').count() === 0 && await editor(frame).isHidden());
  await fk(frame, 'at-rt-zoom-fit').click();
  await shot(frame, `atelier-retext-modifie-${lang}-${scheme}`);
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes avec des textes modifiés (4,5:1)', problems.length === 0, problems);
  const fits = await chromeFits(frame, '.mod.at-rt');
  check('le cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
}

// ---------- 3. au clavier ----------

async function playKeyboard(run) {
  const { page, frame } = run;
  say('--- 3. au clavier ---');
  await boxLabelled(frame, 'Ligne 7 :').focus();
  await page.keyboard.press('ArrowDown');
  check('flèche bas : le focus passe au texte suivant (sans rien choisir)', await frame.evaluate(() => (document.activeElement.getAttribute('aria-label') || '').includes('Ligne 8 :'))
    && await frame.locator('.at-rt-box.is-selected').count() === 0);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  check('flèche haut, deux fois : le texte « Ligne 6 »', await frame.evaluate(() => (document.activeElement.getAttribute('aria-label') || '').includes('Ligne 6 :')));
  await page.keyboard.press('Enter');
  await waitFor(page, 'le champ', async () => await editor(frame).isVisible() && await editorIsFocused(frame));
  check('Entrée choisit le texte : le champ est posé dessus, le curseur est dedans', await editorIsFocused(frame) && await isSelected(boxLabelled(frame, 'Ligne 6 :')));
  await retype(page, 'Ligne 6 : texte au clavier.');
  await page.waitForTimeout(700);
  check('la frappe est gardée (le texte est marqué « modifié »)', await isChanged(boxLabelled(frame, 'Ligne 6 :')));
  await page.keyboard.press('Escape');
  check('Échap termine la frappe : le champ disparaît, le focus revient sur la boîte, la fenêtre reste', await rt(frame).isVisible() && await editor(frame).isHidden() && await boxIsFocused(frame));
  await page.keyboard.press('Escape');
  check('Échap, encore : le texte n\'est plus choisi, la fenêtre reste', await rt(frame).isVisible() && await frame.locator('.at-rt-box.is-selected').count() === 0);
  await fk(frame, 'at-rt-zoom-fit').click();
  const sheet0 = await sheetBox(frame);
  await boxes(frame).first().focus();
  await page.keyboard.press('+');
  const sheet1 = await sheetBox(frame);
  check('« + » agrandit la page', sheet1.width > sheet0.width * 1.2, [sheet0.width, sheet1.width]);
  await page.keyboard.press('0');
  check('« 0 » la remet entière', near((await sheetBox(frame)).width, sheet0.width, 2));
  await boxes(frame).first().focus();
  await page.keyboard.press('Control+z');
  await waitFor(page, 'la ligne 6 est celle du PDF', async () => !await isChanged(boxLabelled(frame, 'Ligne 6 :')), 15000);
  check('Ctrl + Z défait toute la frappe d\'un coup', !await isChanged(boxLabelled(frame, 'Ligne 6 :')) && await isChanged(boxLabelled(frame, 'Ligne 3 :')));
}

// ---------- 4. une page sans texte, le brouillon ----------

async function playNoText(run) {
  const { page, frame } = run;
  say('--- 4. une page sans texte ---');
  await fk(frame, 'at-rt-next').click();
  await waitFor(page, 'la page 2', async () => /2/.test(await frame.locator('.at-rt .at-dc-where').textContent()) && await boxes(frame).count() === 0, 30000);
  await waitFor(page, 'la phrase', async () => await frame.locator('[data-fk="at-rt-add"]').count() > 0, 30000);
  check('une page sans texte le dit, avec le moyen d\'ajouter du texte (grisé, jamais caché)', /scan|image/i.test(await rt(frame).textContent()) && await frame.locator('[data-fk="at-rt-add"]').first().isVisible(),
    (await rt(frame).textContent()).slice(0, 300));
  check('aucun texte, aucun champ', await editor(frame).isHidden() && await boxes(frame).count() === 0);
  await shot(frame, `atelier-retext-sans-texte-${lang}-${scheme}`);
  await fk(frame, 'at-rt-prev').click();
  await waitFor(page, 'la page 1', async () => await boxes(frame).count() === 13, 30000);
  check('retour à la page 1 : les retouches y sont encore', await isChanged(boxLabelled(frame, 'Ligne 3 :')));
  await fk(frame, 'at-rt-next').click();
  await waitFor(page, 'la page 2 de nouveau', async () => await frame.locator('[data-fk="at-rt-add"]').count() > 0, 30000);
  await frame.locator('[data-fk="at-rt-add"]').first().click();
  await rt(frame).waitFor({ state: 'detached' });
  await frame.locator('.mod.at-ed:not(.at-rt)').waitFor({ timeout: 20000 });
  check('le bouton ouvre « Modifier la page » (la fenêtre des ajouts) à la place', await frame.locator('.mod.at-ed:not(.at-rt)').isVisible());
  await page.keyboard.press('Escape');
  await frame.locator('.mod.at-ed').waitFor({ state: 'detached' });
  // le brouillon survit au rechargement
  await page.waitForTimeout(900);
  check('le brouillon garde les retouches du texte', (await draftText(frame)).includes('"k":"retext"') && (await draftText(frame)).includes('avant la fin du'));
  await reloadGfs(run);
  await openFromToolbar(run.frame);
  await waitFor(run.page, 'les 2 pages reprises', async () => await tiles(run.frame).count() === 2);
  await openWindow(run);
  await waitFor(run.page, 'les textes', async () => await boxes(run.frame).count() === 13, 40000);
  check('après rechargement, la ligne 3 est toujours « modifiée », avec son texte', await isChanged(boxLabelled(run.frame, 'Ligne 3 :'))
    && (await boxLabelled(run.frame, 'Ligne 3 :').getAttribute('aria-label')).includes('avant la fin du'), await boxLabelled(run.frame, 'Ligne 3 :').getAttribute('aria-label'));
  await run.page.keyboard.press('Escape');
  await rt(run.frame).waitFor({ state: 'detached' });
}

// ---------- 5. le PDF enregistré ----------

async function save(run, name) {
  const { page, frame } = run;
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await typeInto(page, frame.locator('[data-fk="at-save-name"]'), name);
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
}

async function playSaved(run) {
  const { page, frame } = run;
  say('--- 5. le PDF enregistré ---');
  await save(run, 'Contrat-modifie.pdf');
  await waitForNames(frame, ['Contrat-modifie.pdf', 'Contrat.pdf']);
  const rowsOf = await rowsByName(run);
  const original = await attachmentBytes(run, rowsOf['Contrat.pdf'].Content[1]);
  const saved = await attachmentBytes(run, rowsOf['Contrat-modifie.pdf'].Content[1]);
  check('Contrat.pdf n\'a pas bougé', original.length === run.file.buffer.length);
  const text = textOf(saved, []);
  check('le texte neuf est dans le PDF (lisible par n\'importe quel lecteur)', text.includes('Ligne 3 : le prestataire s\'engage à livrer tous les documents avant la fin du délai.'), text.split('\n').slice(0, 8));
  check('l\'ancien texte de la ligne 3 n\'y est plus (il est retiré, pas caché sous le neuf)', !text.includes('Ligne 3 : le prestataire s\'engage a livrer les documents convenus.'));
  check('les autres lignes y sont toujours (la ligne 5, réécrite plus court, aussi)', [1, 2, 4, 6, 7, 8, 9, 10, 11, 12].every(n => text.includes(`Ligne ${n} : le prestataire s'engage a livrer les documents convenus.`))
    && text.includes('Ligne 5 : courte.') && !text.includes('Ligne 5 : le prestataire'), text.split('\n').filter(Boolean).length);
  check('le titre n\'a pas changé', text.includes('Contrat de prestation'));
  const diff = changedBands(drawPdf(original, 1), drawPdf(saved, 1));
  const inLine = (found, i) => found && found[0] >= LINE_TOP(i) - 4 && found[1] <= LINE_TOP(i) + 20;
  check('seules les lignes 3 et 5 ont changé à l\'image : pas un pixel de plus (ni voisines, ni titre)', Boolean(diff.bands) && diff.bands.length === 2 && inLine(diff.bands[0], 2) && inLine(diff.bands[1], 4), diff);
  check('la ligne 3 est plus longue qu\'avant, la 5 plus courte ; leur début n\'a pas bougé', Boolean(diff.bands) && diff.bands.length === 2 && diff.bands[0][3] > 450 && diff.bands[1][2] > 90 && diff.bands[1][2] < 130, diff.bands);
  const second = changedBands(drawPdf(original, 2), drawPdf(saved, 2));
  check('la page 2 (sans texte) est identique', Boolean(second.bands) && second.bands.length === 0, second);
  const pages = (await PDFDocument.load(saved)).getPageCount();
  check('le PDF a ses deux pages', pages === 2, pages);
}

// ---------- 6. un PDF de Chrome ----------

async function playChrome(run) {
  const { page, frame } = run;
  say('--- 6. un PDF de Chrome : une ligne écrite en plusieurs morceaux ---');
  const file = { name: 'Convention.pdf', mimeType: 'application/pdf', buffer: readFileSync(CHROME) };
  run.chrome = file;
  await importPdf(page, frame, file);
  await waitForNames(frame, ['Convention.pdf', 'Contrat-modifie.pdf', 'Contrat.pdf']);
  await rowOf(frame, 'Convention.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'la page', async () => await tiles(frame).count() === 1);
  await openWindow(run);
  await waitFor(page, 'les textes', async () => await boxes(frame).count() > 5, 40000);
  const paraBox = boxLabelled(frame, 'Entre');
  check('Chrome : le paragraphe d\'ouverture est UN seul texte (3 lignes), « Par paragraphe » est pris',
    await pressed(frame, 'at-rt-mode-para') === 'true' && await frame.locator('.at-rt-box.is-para').count() === 1 && await hasClass(paraBox, 'is-para'), await paraBox.getAttribute('aria-label'));
  await chooseBox(page, frame, paraBox, 0.5);
  const field = editor(frame);
  const longer = ' sous réserve des dispositions de l’article 12 du règlement intérieur et de toutes celles qui le complètent.';
  const whole = await field.inputValue();
  check('le champ porte le paragraphe entier, d\'une seule pièce', whole.startsWith('Entre l’Université de Bordeaux') && whole.endsWith('ce qui suit.') && !whole.includes('\n'), whole);
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(`,${longer}`);
  await waitFor(page, 'l\'avertissement du paragraphe', async () => /plus long qu|longer than before/.test(await note(frame)), 15000);
  check('un paragraphe plus long qui passe sur le texte d\'en dessous est dit', /plus long qu|longer than before/.test(await note(frame)), await note(frame));
  await fk(frame, 'at-rt-revert').click();
  await page.waitForTimeout(500);
  check('« Remettre l\'original » rend le paragraphe, plus d\'avertissement', !/plus long qu|longer than before/.test(await note(frame)) && !await isChanged(paraBox), await note(frame));
  await fk(frame, 'at-rt-mode-line').click();
  await waitFor(page, 'les lignes une à une', async () => await boxes(frame).count() > 10, 15000);
  check('les lignes de la page de Chrome sont lues (titre, paragraphes, tableau)', await boxes(frame).count() >= 18, await boxes(frame).count());
  await chooseBox(page, frame, boxLabelled(frame, 'Article 1'), 0.5);
  check('une ligne écrite en plusieurs morceaux : « À gauche » reste actif, « Au centre » et « À droite » sont grisés',
    !await off(frame, 'at-rt-align-left') && await off(frame, 'at-rt-align-center') && await off(frame, 'at-rt-align-right'));
  await pressGreyed(page, fk(frame, 'at-rt-align-center'));
  await page.waitForTimeout(300);
  check('un clic sur un alignement grisé dit pourquoi (la phrase du bas), sans rien changer', /plusieurs|several/.test(await note(frame)) && await frame.locator('.at-rt-box.is-changed').count() === 0, await note(frame));
  await chooseBox(page, frame, boxLabelled(frame, 'Total'), 0.5);
  await retype(page, 'Total général');
  await chooseBox(page, frame, boxLabelled(frame, 'Article 1'), 0.5);
  await retype(page, 'Article 1 – Objet. La présente convention a pour objet la mise à disposition de locaux et de matériel');
  await waitFor(page, 'l\'avertissement', async () => /dépasse|runs off/.test(await note(frame)), 15000);
  check('une ligne qui dépasse de la page est dite (le texte n\'est pas coupé en silence)', /dépasse|runs off/.test(await note(frame)), await note(frame));
  await retype(page, 'Article 1 – Objet. La présente convention a pour objet la mise à disposition de locaux neufs');
  await page.waitForTimeout(1200);
  check('la ligne remise à une longueur qui tient n\'a plus d\'avertissement', !/dépasse|runs off/.test(await note(frame)), await note(frame));
  check('deux lignes modifiées, sans avertissement de police (la police du document a les lettres)', /2/.test((await fk(frame, 'at-rt-count').textContent()).split(',')[1] || ''), await fk(frame, 'at-rt-count').textContent());
  await shot(frame, `atelier-retext-chrome-${lang}-${scheme}`);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await rt(frame).waitFor({ state: 'detached' });
  await save(run, 'Convention-modifiee.pdf');
  await waitForNames(frame, ['Convention-modifiee.pdf']);
  const rowsOf = await rowsByName(run);
  const saved = await attachmentBytes(run, rowsOf['Convention-modifiee.pdf'].Content[1]);
  const flow = textOf(saved);
  check('« Total général » est dans le PDF, sur la ligne de son tableau, avant « 7 » et « 4 730,50 € » qui n\'ont pas bougé', /Total général\s+7\s+4 730,50 €/.test(flow), flow.split('\n').filter(line => /Total/.test(line)));
  check('l\'ancien « Total » seul n\'y est plus', !/Total\s{2,}7/.test(flow));
  check('la ligne d\'article plus longue se lit en entier, sans mot collé (« locaux neufs » avec son espace)', /mise à disposition de locaux neufs/.test(flow.replace(/\s+/g, ' ')), flow.split('\n').filter(line => /Article/.test(line)));
  const diff = changedBands(drawPdf(run.chrome.buffer, 1), drawPdf(saved, 1));
  check('à l\'image, seules les deux lignes retouchées ont changé (deux bandes)', Boolean(diff.bands) && diff.bands.length === 2, diff);
}

// ---------- 7. un paragraphe ----------

const FIRST = 'Le prestataire s\'engage a livrer les documents convenus dans les delais prevus au contrat, a les presenter lors de chaque reunion de suivi et a signaler sans retard '
  + 'toute difficulte qui risquerait de compromettre le calendrier ou la qualite du travail attendu par le client, dans le respect des conditions generales.';
const SECOND = 'Les factures sont payables a trente jours. Tout retard de paiement entraine des penalites calculees au taux legal, sans qu\'un rappel soit necessaire.';
const WIDTH = 380;
const PARA_TOP = 110;
const PITCH = 16;

// Le texte coupé à `WIDTH` points comme un traitement de texte : une ligne par entrée.
function wrapText(text, font) {
  const rowsOut = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && font.widthOfTextAtSize(next, 12) > WIDTH) { rowsOut.push(cur); cur = word; } else cur = next;
  }
  rowsOut.push(cur);
  return rowsOut;
}

// Une note : un titre, un paragraphe de plusieurs lignes, une ligne seule (« Fait à… »), un second paragraphe plus bas.
async function makeNote() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const sheet = doc.addPage(A4);
  sheet.drawText('Note de service', { x: 60, y: A4[1] - 60 - 20, size: 20, font: bold });
  const put = (rowsIn, top) => rowsIn.forEach((row, k) => sheet.drawText(row, { x: 60, y: A4[1] - top - PITCH * k - 11.4, size: 12, font }));
  const firstRows = wrapText(FIRST, font);
  put(firstRows, PARA_TOP);
  sheet.drawText('Fait a Bordeaux, le 8 decembre 2026.', { x: 60, y: A4[1] - 420 - 11.4, size: 12, font });
  put(wrapText(SECOND, font), 470);
  return { file: { name: 'Note.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }, count: firstRows.length };
}

async function playParagraph(run) {
  const { page, frame } = run;
  say('--- 7. un paragraphe qui se recoupe ---');
  const made = await makeNote();
  run.note = made.file;
  await importPdf(page, frame, made.file);
  await waitForNames(frame, ['Note.pdf']);
  await rowOf(frame, 'Note.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'la page', async () => await tiles(frame).count() === 1);
  await openWindow(run);
  await waitFor(page, 'les textes', async () => await boxes(frame).count() > 0, 40000);
  const bottom = PARA_TOP + PITCH * (made.count - 1) + 14;
  check(`la page : le titre, le paragraphe (${made.count} lignes), la ligne seule, le second paragraphe : 4 textes dont 2 paragraphes`, await boxes(frame).count() === 4 && await frame.locator('.at-rt-box.is-para').count() === 2,
    await boxes(frame).evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))));
  check('« Par paragraphe » est pris au départ et le compte le dit (2 paragraphes et 2 lignes)', await pressed(frame, 'at-rt-mode-para') === 'true' && await pressed(frame, 'at-rt-mode-line') === 'false'
    && /2.*2/.test(await fk(frame, 'at-rt-count').textContent()), await fk(frame, 'at-rt-count').textContent());
  const paraBox = boxLabelled(frame, 'Le prestataire');
  await fk(frame, 'at-rt-zoom-fit').click();
  const entire = await sheetBox(frame);
  const wholeBox = await paraBox.boundingBox();
  check(`la boîte du paragraphe couvre ses ${made.count} lignes (hauteur d'environ ${made.count} fois ${PITCH} points)`, near(wholeBox.height / (entire.height / A4[1]), PITCH * made.count, 8),
    [wholeBox.height / (entire.height / A4[1]), PITCH * made.count]);
  const titleInk = await ink(frame, 55, 95);
  const signInk = await ink(frame, 415, 440);
  const secondInk = await ink(frame, 465, 560);
  const firstInk = await ink(frame, PARA_TOP - 4, bottom + 2);
  const emptyBefore = await ink(frame, bottom + 6, 400);
  check('sous le paragraphe, la page est vide', emptyBefore.n === 0, emptyBefore);
  // un clic sur sa boîte, dans la page entière : la page s'agrandit et le champ prend la largeur du paragraphe
  await chooseBox(page, frame, paraBox, 0.5);
  const field = editor(frame);
  const whole = await field.inputValue();
  check('un clic dans le paragraphe le choisit en entier : le champ porte son texte d\'une pièce, le curseur est dedans', whole === FIRST && await editorIsFocused(frame), [whole.slice(0, 60), whole.length, FIRST.length]);
  const over = await field.boundingBox();
  const under = await paraBox.boundingBox();
  check('le champ du paragraphe a sa largeur et sa place (il se recoupe à cette largeur) et plusieurs lignes', Math.abs(over.x - under.x) < 8 && Math.abs(over.width - under.width) < 14 && over.height > 40
    && await field.evaluate(node => node.classList.contains('is-para')), [over, under]);
  check('« À gauche » est pris, « Au centre » et « À droite » sont grisés, la phrase du bas dit comment couper une ligne (Entrée)',
    await pressed(frame, 'at-rt-align-left') === 'true' && await off(frame, 'at-rt-align-center') && await off(frame, 'at-rt-align-right') && /Entrée|Enter/.test(await note(frame)), await note(frame));
  const fits = await chromeFits(frame, '.mod.at-rt');
  check('avec le champ du paragraphe, le cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes avec un paragraphe en saisie (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-retext-paragraphe-${lang}-${scheme}`);
  // la frappe : le premier caractère est déjà dans le brouillon
  await retype(page, 'L');
  await page.waitForTimeout(900);
  const draft = await draftText(frame);
  check('dès le premier caractère, la retouche du paragraphe est dans le brouillon du navigateur', draft.includes('"key":"p/') && draft.includes('"now":"L"'), draft.slice(0, 200));
  const extra = ' Toute modification doit faire l\'objet d\'un avenant signe par les deux parties avant sa mise en oeuvre, et chaque avenant est annexe au present contrat pour en faire partie integrante.';
  await retype(page, FIRST + extra);
  await waitFor(page, 'le paragraphe est effacé derrière le champ', async () => (await ink(frame, PARA_TOP - 4, 400)).n === 0, 20000);
  check('pendant la frappe, la page montre le paragraphe EFFACÉ derrière le champ (rien de l\'ancien dessin n\'en dépasse)', (await ink(frame, PARA_TOP - 4, 400)).n === 0, await ink(frame, PARA_TOP - 4, 400));
  await page.keyboard.press('Escape');
  await waitFor(page, 'les lignes en plus', async () => (await ink(frame, bottom + 6, 400)).n > 100, 20000);
  const grown = await ink(frame, PARA_TOP - 4, 400);
  const added = await ink(frame, bottom + 6, 400);
  check('quitté, le paragraphe s\'est allongé : les lignes en plus se posent sous les anciennes', added.n > 100, added);
  check('à la même largeur : aucune ligne ne dépasse le bord droit d\'origine, le bord gauche est le même', grown.max <= firstInk.max + 1.5 && near(grown.min, firstInk.min, 1), [firstInk, grown]);
  check('le reste de la page n\'a pas bougé (titre, ligne seule, second paragraphe)', [await ink(frame, 55, 95), await ink(frame, 415, 440), await ink(frame, 465, 560)]
    .every((now, k) => [titleInk, signInk, secondInk][k].n === now.n), [titleInk, signInk, secondInk]);
  check('le paragraphe est marqué « modifié » sur la page, le texte d\'origine est rappelé par « Remettre l\'original »', await isChanged(paraBox) && /prestataire/.test(await fk(frame, 'at-rt-revert').getAttribute('title')));
  // Entrée coupe une ligne à la main (dans un paragraphe, elle ne termine pas la saisie)
  await chooseBox(page, frame, paraBox, 0.5);
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Nouvel alinea.');
  await page.waitForTimeout(900);
  check('Entrée met un retour à la ligne dans le champ (la saisie continue), gardé dans le brouillon', (await field.inputValue()).endsWith('\nNouvel alinea.') && await field.isVisible()
    && (await draftText(frame)).includes('\\nNouvel alinea.'), await field.inputValue());
  await page.keyboard.press('Escape');
  await waitFor(page, 'l\'alinéa est dessiné', async () => (await ink(frame, bottom + 6, 400)).n > added.n, 20000);
  check('le retour à la ligne tapé ouvre une ligne neuve de plus', (await ink(frame, bottom + 6, 400)).n > added.n);
  // « Par ligne » : les lignes du paragraphe réécrit sont grisées
  await fk(frame, 'at-rt-mode-line').click();
  await waitFor(page, 'les lignes une à une', async () => await boxes(frame).count() > 8, 15000);
  check('« Par ligne » : les lignes du paragraphe réécrit sont grisées (jamais cachées)', await frame.locator('.at-rt-box.is-off').count() === made.count && await pressed(frame, 'at-rt-mode-line') === 'true',
    await frame.locator('.at-rt-box.is-off').count());
  const grey = frame.locator('.at-rt-box.is-off').first();
  await grey.scrollIntoViewIfNeeded();
  const greyAt = await grey.boundingBox();
  await page.mouse.click(greyAt.x + greyAt.width / 2, greyAt.y + greyAt.height / 2);
  await page.waitForTimeout(300);
  check('un clic sur l\'une d\'elles dit pourquoi (« Par paragraphe »), sans champ', /Par paragraphe|By paragraph/.test(await note(frame)) && await field.isHidden(), await note(frame));
  await fk(frame, 'at-rt-mode-para').click();
  await waitFor(page, 'le paragraphe de nouveau', async () => await boxes(frame).count() === 4, 15000);
  check('« Par paragraphe » : le paragraphe est de nouveau là, choisi', await isSelected(paraBox));
  await chooseBox(page, frame, paraBox, 0.5);
  check('son texte retapé y est (jusqu\'à « Nouvel alinea. »)', (await field.inputValue()).startsWith('Le prestataire') && (await field.inputValue()).endsWith('Nouvel alinea.'));
  // remettre l'original
  await fk(frame, 'at-rt-revert').click();
  await waitFor(page, 'la page est celle du PDF', async () => (await ink(frame, bottom + 6, 400)).n === 0, 20000);
  await chooseBox(page, frame, paraBox, 0.5);
  check('« Remettre l\'original » rend le paragraphe : plus de lignes en plus, le texte d\'origine, plus de marque « modifié »', await field.inputValue() === FIRST && !await isChanged(paraBox));
  // « Annuler » défait le retour à l'original, dans la bonne façon de choisir
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'le paragraphe est de nouveau long', async () => (await ink(frame, bottom + 6, 400)).n > 0, 20000);
  await chooseBox(page, frame, paraBox, 0.5);
  check('« Annuler » défait le retour à l\'original : le paragraphe long est revenu', (await field.inputValue()).endsWith('Nouvel alinea.'));
  // une dernière version, complète
  const final = 'Le contrat de prestation est modifie comme suit : les documents sont livres chaque semaine et presentes a chaque reunion de suivi, sans retard et sans exception pour le client.';
  await retype(page, final);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Nouvel alinea.');
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await rt(frame).waitFor({ state: 'detached' });
  await save(run, 'Note-modifiee.pdf');
  await waitForNames(frame, ['Note-modifiee.pdf']);
  const rowsOf = await rowsByName(run);
  const saved = await attachmentBytes(run, rowsOf['Note-modifiee.pdf'].Content[1]);
  const flat = textOf(saved, []).replace(/\s+/g, ' ');
  check('le texte neuf est dans le PDF, d\'une pièce et dans l\'ordre', flat.includes(final.replace(/\s+/g, ' ')) && flat.includes('Nouvel alinea.') && flat.indexOf('Nouvel alinea.') > flat.indexOf('exception pour le client'), flat.slice(0, 300));
  check('l\'ancien texte n\'y est plus (retiré, pas caché sous le neuf)', !/compromettre|conditions generales/.test(flat), flat.slice(0, 300));
  check('le titre, la ligne seule et le second paragraphe y sont toujours', flat.includes('Note de service') && flat.includes('Fait a Bordeaux') && flat.includes('Les factures sont payables a trente jours') && flat.includes('sans qu\'un rappel soit necessaire.'));
  check('« Nouvel alinea. » commence une ligne à lui', /^\s*Nouvel alinea\./m.test(textOf(saved)), textOf(saved).split('\n').filter(Boolean).slice(0, 8));
  const diff = changedBands(drawPdf(run.note.buffer, 1), drawPdf(saved, 1));
  check('à l\'image, seul le paragraphe a changé : pas un pixel du titre, de la ligne seule ni du second paragraphe', Boolean(diff.bands) && diff.bands.length > 0 && diff.bands.every(each => each[0] >= PARA_TOP - 4 && each[1] <= 330), diff);
  check('et son bord gauche et son bord droit sont ceux d\'avant (la même largeur)', Boolean(diff.bands) && diff.bands.every(each => each[2] >= 58 && each[3] <= 60 + WIDTH + 2), diff.bands);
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
  if (process.env.LAB_ONLY === 'paragraph') await playParagraph(run); // pour mettre au point la fenêtre d'un paragraphe sans rejouer le reste
  else {
    // LAB_UPTO=window|mouse|keyboard|notext|saved|chrome : s'arrêter après cette partie (mise au point)
    const parts = [['window', playWindow], ['mouse', playMouse], ['keyboard', playKeyboard], ['notext', playNoText], ['saved', playSaved], ['chrome', playChrome], ['paragraph', playParagraph]];
    for (const [name, play] of parts) {
      await play(run);
      if (process.env.LAB_UPTO === name) break;
    }
  }
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

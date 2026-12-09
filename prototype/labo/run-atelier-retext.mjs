// « Modifier le texte » de l'atelier PDF (lots 4d-1 et 4d-2 ; js/atelier/atelier-retext*.js, atelier/retext-*.js) jouée dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie
// souris et au vrai clavier (jamais d'événement fabriqué), avec le vrai moteur (lecture des lignes par pdf.js, écriture par pdf-lib). Le PDF d'essai est fait ici (une page de texte,
// une page sans texte) ; un PDF de Chrome (test/fixtures/retext/chrome-convention.pdf, lignes écrites en plusieurs morceaux) sert à la ligne qui ne se centre pas. Le PDF enregistré est
// relu (pdftotext) et DESSINÉ par pdftoppm : seules les lignes réécrites doivent changer, pas un pixel de plus.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-retext.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_ONLY=paragraph : la partie 7 seule)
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

const rows = frame => frame.locator('.at-rt-row');
const rowOfLine = (frame, prefix) => rows(frame).filter({ hasText: prefix }).first();
const keyOf = row => row.getAttribute('data-key');
const boxOf = (frame, key) => frame.locator(`.at-rt-box[data-key="${key}"]`);
const pressed = (frame, key) => fk(frame, key).getAttribute('aria-pressed');
const off = (frame, key) => fk(frame, key).getAttribute('aria-disabled').then(value => value === 'true');
const note = frame => fk(frame, 'at-rt-note').textContent();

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
  await waitFor(page, 'la page est lue', async () => await frame.locator('.at-rt .at-ed-sheet:not([hidden])').count() === 1 || await frame.locator('.at-rt .at-ed-msg button').count() > 0
    || await frame.locator('[data-fk="at-rt-add"]').count() > 0, 40000);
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
  await waitFor(page, 'les lignes', async () => await rows(frame).count() > 0, 30000);
  const fits = await chromeFits(frame, '.mod.at-rt');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const sheet = await frame.locator('.at-rt .at-ed-sheet').boundingBox();
  const [, , W, H] = (await frame.locator('.at-rt .at-ed-layer').getAttribute('viewBox')).split(' ').map(Number);
  check('la page est montrée entière, en A4 (595 × 842 points), dans la scène sans défiler', near(W, A4[0], 0.5) && near(H, A4[1], 0.5) && sheet.height > 150 && sheet.height < 330, [W, H, sheet]);
  const first = await ink(frame, 0, 842);
  check('l\'image de la page est celle du PDF (du texte noir)', first.n > 500, first);
  check('13 lignes de texte (le titre et douze lignes), aucune grisée', await rows(frame).count() === 13 && await frame.locator('.at-rt-row.is-off').count() === 0, await rows(frame).count());
  check('le compte est dit', /13/.test(await frame.locator('.at-rt-count').textContent()), await frame.locator('.at-rt-count').textContent());
  check('aucun paragraphe sur cette page : « Par paragraphe » est grisé, « Par ligne » pris',
    await off(frame, 'at-rt-mode-para') && !await off(frame, 'at-rt-mode-line') && await pressed(frame, 'at-rt-mode-line') === 'true' && await pressed(frame, 'at-rt-mode-para') === 'false');
  await pressGreyed(page, fk(frame, 'at-rt-mode-para'));
  await page.waitForTimeout(300);
  check('un clic sur « Par paragraphe » grisé dit pourquoi, sans rien changer', /paragraph/i.test(await frame.locator('.at-rt .mod-foot').textContent()) && await rows(frame).count() === 13,
    await frame.locator('.at-rt .mod-foot').textContent());
  check('sans ligne choisie, le champ est grisé et la note dit quoi faire', await frame.locator('[data-fk="at-rt-field"]').isDisabled() && (await note(frame)).length > 20, await note(frame));
  check('« Annuler », « Rétablir » et « Rétablir le texte d\'origine » sont grisés (rien à défaire)', await off(frame, 'at-rt-undo') && await off(frame, 'at-rt-redo') && await off(frame, 'at-rt-revert'));
  check('« Page 1 sur 2 », « précédente » grisée', /1/.test(await frame.locator('.at-rt .at-dc-where').textContent()) && await off(frame, 'at-rt-prev') && !await off(frame, 'at-rt-next'));
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-retext-${lang}-${scheme}`);
}

// ---------- 2. à la souris ----------

async function playMouse(run) {
  const { page, frame } = run;
  say('--- 2. à la souris ---');
  const row3 = rowOfLine(frame, 'Ligne 3 :');
  const key3 = await keyOf(row3);
  const before3 = await ink(frame, ...band(2));
  const before4 = await ink(frame, ...band(3));
  // un clic sur la boîte de la ligne, dans la page
  const box = await boxOf(frame, key3).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await waitFor(page, 'la ligne est choisie', async () => await row3.getAttribute('aria-selected') === 'true');
  check('un clic sur la page choisit la ligne : sa boîte, sa ligne de la liste et le champ la montrent',
    await boxOf(frame, key3).getAttribute('class').then(value => /is-selected/.test(value)) && await frame.locator('[data-fk="at-rt-field"]').inputValue() === 'Ligne 3 : le prestataire s\'engage a livrer les documents convenus.');
  check('le champ est ouvert, « À gauche » est pris, les trois alignements sont actifs (ligne d\'un seul morceau)',
    !await frame.locator('[data-fk="at-rt-field"]').isDisabled() && await pressed(frame, 'at-rt-align-left') === 'true' && !await off(frame, 'at-rt-align-center') && !await off(frame, 'at-rt-align-right'));
  // la frappe : le premier caractère est déjà dans le brouillon
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), 'L');
  await page.waitForTimeout(900);
  check('dès le premier caractère, la retouche est dans le brouillon du navigateur', (await draftText(frame)).includes('"now":"L"'));
  const text = 'Ligne 3 : le prestataire s\'engage à livrer tous les documents avant la fin du délai.';
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), text);
  await waitFor(page, 'la page est redessinée', async () => (await ink(frame, ...band(2))).max > before3.max + 40, 15000);
  const after3 = await ink(frame, ...band(2));
  check('la page se redessine avec le texte neuf (la ligne est plus longue), le début reste en place', near(after3.min, before3.min, 1.5) && after3.max > before3.max + 40, [before3, after3]);
  check('les lignes voisines n\'ont pas bougé', (await ink(frame, ...band(3))).n === before4.n && near((await ink(frame, ...band(3))).max, before4.max, 0.5));
  check('la ligne porte « modifiée » dans la liste, le compte le dit, « Annuler » et « Rétablir le texte d\'origine » sont actifs',
    (await row3.textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited') && /1/.test((await frame.locator('.at-rt-count').textContent()).split(',')[1] || '') && !await off(frame, 'at-rt-undo') && !await off(frame, 'at-rt-revert'),
    [await row3.textContent(), await frame.locator('.at-rt-count').textContent()]);
  check('le texte d\'origine est rappelé sous le champ', /convenus/.test(await frame.locator('.at-rt-original').textContent()), await frame.locator('.at-rt-original').textContent());
  // centrer : le milieu de la ligne d'origine reste en place
  await fk(frame, 'at-rt-align-center').click();
  await waitFor(page, 'la ligne est centrée', async () => { const now = await ink(frame, ...band(2)); return Math.abs((now.min + now.max) / 2 - (before3.min + before3.max) / 2) < 4; }, 15000);
  const centred = await ink(frame, ...band(2));
  check('« Au centre » : la ligne grandit des deux côtés, son milieu est celui de la ligne d\'origine', await pressed(frame, 'at-rt-align-center') === 'true' && near((centred.min + centred.max) / 2, (before3.min + before3.max) / 2, 4), [before3, centred]);
  await fk(frame, 'at-rt-align-left').click();
  await waitFor(page, 'la ligne revient à gauche', async () => near((await ink(frame, ...band(2))).min, before3.min, 1.5), 15000);
  // un caractère que la police ne sait pas écrire est dit avant
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), 'Ligne 3 ☃');
  await waitFor(page, 'l\'avertissement', async () => /\?/.test(await note(frame)), 15000);
  check('un caractère que le PDF ne sait pas écrire est dit (« ? »)', /\?/.test(await note(frame)), await note(frame));
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), text);
  await page.waitForTimeout(700);
  // une deuxième ligne, par la liste
  await rowOfLine(frame, 'Ligne 5 :').click();
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), 'Ligne 5 : courte.');
  await page.waitForTimeout(700);
  check('deux lignes modifiées', /2/.test((await frame.locator('.at-rt-count').textContent()).split(',')[1] || ''), await frame.locator('.at-rt-count').textContent());
  // revenir au texte d'origine
  await fk(frame, 'at-rt-revert').click();
  await waitFor(page, 'la ligne 5 est celle du PDF', async () => (await ink(frame, ...band(4))).max > 300, 15000);
  check('« Rétablir le texte d\'origine » remet la ligne comme dans le PDF, sans « modifiée »', !(await rowOfLine(frame, 'Ligne 5 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited')
    && await frame.locator('[data-fk="at-rt-field"]').inputValue() === 'Ligne 5 : le prestataire s\'engage a livrer les documents convenus.' && /1/.test((await frame.locator('.at-rt-count').textContent()).split(',')[1] || ''));
  // « Annuler » de la fenêtre : le retour au texte d'origine se défait d'abord
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'la ligne 5 est de nouveau courte', async () => (await ink(frame, ...band(4))).max < 200, 15000);
  check('« Annuler » défait le retour au texte d\'origine (la ligne 5 est de nouveau la courte)', await frame.locator('[data-fk="at-rt-field"]').inputValue() === 'Ligne 5 : courte.');
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'la ligne 5 est celle du PDF', async () => (await ink(frame, ...band(4))).max > 300, 15000);
  await fk(frame, 'at-rt-redo').click();
  await waitFor(page, 'la ligne 5 est courte', async () => (await ink(frame, ...band(4))).max < 200, 15000);
  check('« Rétablir » la refait', true);
  await shot(frame, `atelier-retext-modifie-${lang}-${scheme}`);
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes avec une ligne choisie et modifiée (4,5:1)', problems.length === 0, problems);
  const fits = await chromeFits(frame, '.mod.at-rt');
  check('le cadre ne déborde pas avec la ligne choisie', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
}

// ---------- 3. au clavier ----------

async function playKeyboard(run) {
  const { page, frame } = run;
  say('--- 3. au clavier ---');
  await rowOfLine(frame, 'Ligne 7 :').focus();
  await page.keyboard.press('ArrowDown');
  check('flèche bas : la ligne suivante est choisie, le focus la suit', await rowOfLine(frame, 'Ligne 8 :').getAttribute('aria-selected') === 'true' && await frame.evaluate(() => document.activeElement.textContent.includes('Ligne 8')));
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  check('flèche haut, deux fois : la ligne 6', await rowOfLine(frame, 'Ligne 6 :').getAttribute('aria-selected') === 'true');
  await page.keyboard.press('Enter');
  check('Entrée met le focus dans le champ de la ligne', await frame.evaluate(() => document.activeElement.classList.contains('at-rt-field')));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Ligne 6 : texte au clavier.');
  await page.waitForTimeout(700);
  check('la frappe est gardée (la ligne est « modifiée »)', (await rowOfLine(frame, 'Ligne 6 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited'));
  await page.keyboard.press('Escape');
  check('Échap termine la frappe : le focus revient à la liste, la fenêtre reste', await rt(frame).isVisible() && await frame.evaluate(() => document.activeElement.classList.contains('at-rt-row')));
  await page.keyboard.press('Escape');
  check('Échap, encore : la ligne n\'est plus choisie, la fenêtre reste', await rt(frame).isVisible() && await frame.locator('.at-rt-row[aria-selected="true"]').count() === 0);
  const sheet0 = await frame.locator('.at-rt .at-ed-sheet').boundingBox();
  await frame.locator('.at-rt-row').first().focus();
  await page.keyboard.press('+');
  const sheet1 = await frame.locator('.at-rt .at-ed-sheet').boundingBox();
  check('« + » agrandit la page', sheet1.width > sheet0.width * 1.2, [sheet0.width, sheet1.width]);
  await page.keyboard.press('0');
  check('« 0 » la remet entière', near((await frame.locator('.at-rt .at-ed-sheet').boundingBox()).width, sheet0.width, 2));
  await frame.locator('.at-rt-row').first().focus();
  await page.keyboard.press('Control+z');
  await waitFor(page, 'la ligne 6 est celle du PDF', async () => !(await rowOfLine(frame, 'Ligne 6 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited'), 15000);
  check('Ctrl + Z défait toute la frappe d\'un coup', !(await rowOfLine(frame, 'Ligne 6 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited') && (await rowOfLine(frame, 'Ligne 3 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited'));
}

// ---------- 4. une page sans texte, le brouillon ----------

async function playNoText(run) {
  const { page, frame } = run;
  say('--- 4. une page sans texte ---');
  await fk(frame, 'at-rt-next').click();
  await waitFor(page, 'la page 2', async () => /2/.test(await frame.locator('.at-rt .at-dc-where').textContent()) && await frame.locator('.at-rt-row').count() === 0, 30000);
  await waitFor(page, 'la phrase', async () => await frame.locator('[data-fk="at-rt-add"]').count() > 0, 30000);
  check('une page sans texte le dit, avec le moyen d\'ajouter du texte (grisé, jamais caché)', /scan|image/i.test(await rt(frame).textContent()) && await frame.locator('[data-fk="at-rt-add"]').first().isVisible(), (await rt(frame).textContent()).slice(0, 300));
  check('le champ est grisé, la liste est vide', await frame.locator('[data-fk="at-rt-field"]').isDisabled() && await frame.locator('.at-rt-row').count() === 0);
  await shot(frame, `atelier-retext-sans-texte-${lang}-${scheme}`);
  await fk(frame, 'at-rt-prev').click();
  await waitFor(page, 'la page 1', async () => await frame.locator('.at-rt-row').count() === 13, 30000);
  check('retour à la page 1 : les retouches y sont encore', (await rowOfLine(frame, 'Ligne 3 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited'));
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
  await waitFor(run.page, 'les lignes', async () => await rows(run.frame).count() === 13, 40000);
  check('après rechargement, la ligne 3 est toujours « modifiée », avec son texte', (await rowOfLine(run.frame, 'Ligne 3 :').textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited')
    && (await rowOfLine(run.frame, 'Ligne 3 :').textContent()).includes('avant la fin du'), await rowOfLine(run.frame, 'Ligne 3 :').textContent());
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
  await waitFor(page, 'les lignes', async () => await rows(frame).count() > 5, 40000);
  const paraRow = rowOfLine(frame, 'Entre');
  check('Chrome : le paragraphe d\'ouverture est UNE entrée de la liste (3 lignes), « Par paragraphe » est pris',
    await pressed(frame, 'at-rt-mode-para') === 'true' && /3/.test(await paraRow.textContent()) && await frame.locator('.at-rt-tag.is-para').count() === 1, await paraRow.textContent());
  await paraRow.click();
  const field = frame.locator('[data-fk="at-rt-field"]');
  const longer = ' sous réserve des dispositions de l’article 12 du règlement intérieur et de toutes celles qui le complètent.';
  const whole = await field.inputValue();
  check('le champ porte le paragraphe entier, d\'une seule pièce', whole.startsWith('Entre l’Université de Bordeaux') && whole.endsWith('ce qui suit.') && !whole.includes('\n'), whole);
  await field.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(`,${longer}`);
  await waitFor(page, 'l\'avertissement du paragraphe', async () => /plus long qu|longer than before/.test(await note(frame)), 15000);
  check('un paragraphe plus long qui passe sur le texte d\'en dessous est dit', /plus long qu|longer than before/.test(await note(frame)), await note(frame));
  await fk(frame, 'at-rt-revert').click();
  await page.waitForTimeout(500);
  check('« Remettre l\'original » rend le paragraphe, plus d\'avertissement', !/plus long qu|longer than before/.test(await note(frame)) && await frame.locator('.at-rt-tag:not(.is-para):not(.is-off)').count() === 0, await note(frame));
  await fk(frame, 'at-rt-mode-line').click();
  await waitFor(page, 'les lignes une à une', async () => await rows(frame).count() > 10, 15000);
  check('les lignes de la page de Chrome sont lues (titre, paragraphes, tableau)', await rows(frame).count() >= 18, await rows(frame).count());
  await rowOfLine(frame, 'Article 1').click();
  check('une ligne écrite en plusieurs morceaux : « À gauche » reste actif, « Au centre » et « À droite » sont grisés',
    !await off(frame, 'at-rt-align-left') && await off(frame, 'at-rt-align-center') && await off(frame, 'at-rt-align-right'));
  await pressGreyed(page, fk(frame, 'at-rt-align-center'));
  await page.waitForTimeout(300);
  check('un clic sur un alignement grisé dit pourquoi (la note), sans rien changer', /plusieurs|several/.test(await frame.locator('.at-rt .mod-foot').textContent()) && await frame.locator('.at-rt-tag').count() === 0, await frame.locator('.at-rt .mod-foot').textContent());
  await rowOfLine(frame, 'Total').click();
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), 'Total général');
  await rowOfLine(frame, 'Article 1').click();
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), 'Article 1 – Objet. La présente convention a pour objet la mise à disposition de locaux et de matériel');
  await waitFor(page, 'l\'avertissement', async () => /dépasse|runs off/.test(await note(frame)), 15000);
  check('une ligne qui dépasse de la page est dite (le texte n\'est pas coupé en silence)', /dépasse|runs off/.test(await note(frame)), await note(frame));
  await typeInto(page, frame.locator('[data-fk="at-rt-field"]'), 'Article 1 – Objet. La présente convention a pour objet la mise à disposition de locaux neufs');
  await page.waitForTimeout(1200);
  check('la ligne remise à une longueur qui tient n\'a plus d\'avertissement', !/dépasse|runs off/.test(await note(frame)), await note(frame));
  check('deux lignes modifiées, sans avertissement de police (la police du document a les lettres)', /2/.test((await frame.locator('.at-rt-count').textContent()).split(',')[1] || ''), await frame.locator('.at-rt-count').textContent());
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
  await waitFor(page, 'les lignes', async () => await rows(frame).count() > 0, 40000);
  const bottom = PARA_TOP + PITCH * (made.count - 1) + 14;
  check(`la liste : le titre, le paragraphe (${made.count} lignes), la ligne seule, le second paragraphe`, await rows(frame).count() === 4 && await frame.locator('.at-rt-tag.is-para').count() === 2,
    await rows(frame).allTextContents());
  check('« Par paragraphe » est pris au départ et le compte le dit (2 paragraphes et 2 lignes)', await pressed(frame, 'at-rt-mode-para') === 'true' && await pressed(frame, 'at-rt-mode-line') === 'false'
    && /2.*2/.test(await frame.locator('.at-rt-count').textContent()), await frame.locator('.at-rt-count').textContent());
  const para = rowOfLine(frame, 'Le prestataire');
  check(`le paragraphe dit son nombre de lignes (${made.count})`, (await para.textContent()).includes(String(made.count)), await para.textContent());
  const titleInk = await ink(frame, 55, 95);
  const signInk = await ink(frame, 415, 440);
  const secondInk = await ink(frame, 465, 560);
  const firstInk = await ink(frame, PARA_TOP - 4, bottom + 2);
  const emptyBefore = await ink(frame, bottom + 6, 400);
  check('sous le paragraphe, la page est vide', emptyBefore.n === 0, emptyBefore);
  // un clic sur sa boîte, dans la page
  const key = await keyOf(para);
  const box = await boxOf(frame, key).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await waitFor(page, 'le paragraphe est choisi', async () => await para.getAttribute('aria-selected') === 'true');
  const field = frame.locator('[data-fk="at-rt-field"]');
  const whole = await field.inputValue();
  check('un clic sur la page choisit le paragraphe entier : le champ porte son texte d\'une pièce', whole === FIRST, [whole.slice(0, 60), whole.length, FIRST.length]);
  check('« À gauche » est pris, « Au centre » et « À droite » sont grisés, la note dit comment couper une ligne (Maj + Entrée)',
    await pressed(frame, 'at-rt-align-left') === 'true' && await off(frame, 'at-rt-align-center') && await off(frame, 'at-rt-align-right') && /Maj|Shift/.test(await note(frame)), await note(frame));
  const fits = await chromeFits(frame, '.mod.at-rt');
  check('avec le champ de paragraphe (4 lignes), le cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const over = await frame.locator('.at-rt-side').evaluate(node => ({ over: node.scrollHeight - node.clientHeight, side: node.clientHeight, w: node.clientWidth,
    parts: [...node.children].map(child => Math.round(child.getBoundingClientRect().height)), edit: [...node.querySelector('.at-rt-edit').children].map(child => Math.round(child.getBoundingClientRect().height)),
    tools: [...node.querySelector('.at-rt-tools').querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().width)) }));
  check('la colonne de droite tient sans défiler quand un paragraphe est choisi (liste, champ, alignements, note)', over.over <= 2, over);
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes avec un paragraphe choisi (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-retext-paragraphe-${lang}-${scheme}`);
  // la frappe : le premier caractère est déjà dans le brouillon
  await typeInto(page, field, 'L');
  await page.waitForTimeout(900);
  const draft = await draftText(frame);
  check('dès le premier caractère, la retouche du paragraphe est dans le brouillon du navigateur', draft.includes('"key":"p/') && draft.includes('"now":"L"'), draft.slice(0, 200));
  const extra = ' Toute modification doit faire l\'objet d\'un avenant signe par les deux parties avant sa mise en oeuvre, et chaque avenant est annexe au present contrat pour en faire partie integrante.';
  await typeInto(page, field, FIRST + extra);
  await waitFor(page, 'les lignes en plus', async () => (await ink(frame, bottom + 6, 400)).n > 100, 20000);
  const grown = await ink(frame, PARA_TOP - 4, 400);
  const added = await ink(frame, bottom + 6, 400);
  check('le paragraphe s\'est allongé : les lignes en plus se posent sous les anciennes', added.n > 100, added);
  check('à la même largeur : aucune ligne ne dépasse le bord droit d\'origine, le bord gauche est le même', grown.max <= firstInk.max + 1.5 && near(grown.min, firstInk.min, 1), [firstInk, grown]);
  check('le reste de la page n\'a pas bougé (titre, ligne seule, second paragraphe)', [await ink(frame, 55, 95), await ink(frame, 415, 440), await ink(frame, 465, 560)]
    .every((now, k) => [titleInk, signInk, secondInk][k].n === now.n), [titleInk, signInk, secondInk]);
  check('la ligne porte « modifiée » dans la liste, le texte d\'origine est rappelé', (await para.textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited') && /prestataire/.test(await frame.locator('.at-rt-original').textContent()));
  // Maj + Entrée coupe une ligne à la main
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('Nouvel alinea.');
  await page.waitForTimeout(900);
  check('Maj + Entrée met un retour à la ligne dans le champ, gardé dans le brouillon', (await field.inputValue()).endsWith('\nNouvel alinea.') && (await draftText(frame)).includes('\\nNouvel alinea.'), await field.inputValue());
  await waitFor(page, 'l\'alinéa est dessiné', async () => (await ink(frame, bottom + 6, 400)).n > added.n, 20000);
  check('le retour à la ligne tapé ouvre une ligne neuve de plus', (await ink(frame, bottom + 6, 400)).n > added.n);
  // « Par ligne » : les lignes du paragraphe réécrit sont grisées
  await fk(frame, 'at-rt-mode-line').click();
  await waitFor(page, 'les lignes une à une', async () => await rows(frame).count() > 8, 15000);
  check('« Par ligne » : les lignes du paragraphe réécrit sont grisées (jamais cachées)', await frame.locator('.at-rt-row.is-off').count() === made.count && await pressed(frame, 'at-rt-mode-line') === 'true',
    await frame.locator('.at-rt-row.is-off').count());
  await frame.locator('.at-rt-row.is-off').first().click();
  check('un clic sur l\'une d\'elles dit pourquoi (« Par paragraphe »)', /Par paragraphe|By paragraph/.test(await note(frame)) && await frame.locator('[data-fk="at-rt-field"]').isDisabled(), await note(frame));
  await fk(frame, 'at-rt-mode-para').click();
  await waitFor(page, 'le paragraphe de nouveau', async () => await rows(frame).count() === 4, 15000);
  check('« Par paragraphe » : le paragraphe est de nouveau là, choisi, avec son texte retapé',
    await para.getAttribute('aria-selected') === 'true' && (await field.inputValue()).startsWith('Le prestataire') && (await field.inputValue()).endsWith('Nouvel alinea.'));
  // remettre l'original
  await fk(frame, 'at-rt-revert').click();
  await waitFor(page, 'la page est celle du PDF', async () => (await ink(frame, bottom + 6, 400)).n === 0, 20000);
  check('« Remettre l\'original » rend le paragraphe : plus de lignes en plus, le texte d\'origine, plus de « modifiée »',
    await field.inputValue() === FIRST && !(await para.textContent()).includes(lang === 'fr' ? 'modifiée' : 'edited') && await frame.locator('.at-rt-original').isHidden());
  // « Annuler » défait le retour à l'original, dans la bonne façon de choisir
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'le paragraphe est de nouveau long', async () => (await ink(frame, bottom + 6, 400)).n > 0, 20000);
  check('« Annuler » défait le retour à l\'original : le paragraphe long est revenu', (await field.inputValue()).endsWith('Nouvel alinea.'));
  // une dernière version, complète
  const final = 'Le contrat de prestation est modifie comme suit : les documents sont livres chaque semaine et presentes a chaque reunion de suivi, sans retard et sans exception pour le client.';
  await typeInto(page, field, final);
  await page.keyboard.press('Shift+Enter'); // Entrée seule termine la saisie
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
    await playWindow(run);
    await playMouse(run);
    await playKeyboard(run);
    await playNoText(run);
    await playSaved(run);
    await playChrome(run);
    await playParagraph(run);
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

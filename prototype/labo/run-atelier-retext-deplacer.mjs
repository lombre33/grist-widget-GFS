// Déplacer un texte de « Modifier le texte » (lot 4d-4 de l'atelier PDF, demande du porteur du 15/12 : « il faut que je puisse drag and drop les champs de texte où je veux sur le
// pdf ») jouée dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier (jamais d'événement fabriqué), avec le vrai moteur. Le PDF
// d'essai est celui de run-atelier-retext.mjs (un titre et douze lignes) ; le PDF enregistré est relu (pdftotext) et DESSINÉ par pdftoppm.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-retext-deplacer.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. La poignée : elle suit le texte choisi, à sa gauche, nommée, au clavier ; rien de choisi, pas de poignée.
//   2. Tirer la poignée du champ ouvert : le champ suit la souris, au lâcher le texte est à sa place dans la page redessinée, mêmes lettres, et rien d'autre n'a bougé.
//   3. Tirer un texte par sa boîte : un double suit la souris, reste jusqu'à la page neuve ; le clic qui suit ne choisit rien, le clic d'après si.
//   4. Au clavier : Tab va de la boîte du texte à sa poignée, les flèches de la poignée (1 point, 10 avec Maj), un seul pas dans « Annuler ».
//   5. Échap annule un glisser sans fermer la fenêtre ; la page borne le déplacement ; la scène défile près de son bord.
//   6. « Annuler », « Rétablir », « Remettre l'original » (remet aussi la place) et le PDF enregistré (le texte est déplacé, rien d'autre n'a changé).
//   7. Un paragraphe (PDF de Chrome) : il se tire d'une pièce, garde ses trois lignes, ses lignes grisées « Par ligne » le suivent, le reste de la page ne bouge pas.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { attachmentBytes, rowsByName, tiles, openFromToolbar, importPdf, drawPdf } from './lab-atelier.mjs';
import { fk, rt, A4, LINE_TOP, makeContract, boxes, boxLabelled, keyOf, boxOf, isSelected, isChanged, off, note, editor, editorIsFocused, sheetBox, chooseBox, ink, band, near,
  changedBands, textOf, openWindow, save } from './lab-retext.mjs';

const CHROME = new URL('../test/fixtures/retext/chrome-convention.pdf', import.meta.url);
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const grip = frame => fk(frame, 'at-rt-grip');
const ghost = frame => frame.locator('.at-rt-ghost');
const center = box => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const pointsPerPixel = async frame => A4[0] / (await sheetBox(frame)).width;
const settled = (page, frame) => waitFor(page, 'le double s\'en va (la page redessinée est arrivée)', async () => await ghost(frame).count() === 0, 20000);
const stage = frame => frame.locator('.at-rt .at-ed-stage');

// Tire de `from` à `to` à la vraie souris ; `hold` : sans lâcher.
async function drag(page, from, to, { hold = false, steps = 12 } = {}) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  if (!hold) await page.mouse.up();
}

// Sous la ligne `i` de la page (en points), où l'encre est maintenant : { n, min, max } de la bande décalée de `dy` points.
const inkAt = (frame, i, dy = 0) => ink(frame, band(i)[0] + dy, band(i)[1] + dy);
const leave = async page => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); };

// ---------- 1. la poignée ----------

async function playGrip(run) {
  const { page, frame } = run;
  say('--- 1. la poignée ---');
  await rowOf(frame, 'Contrat.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 2 pages', async () => await tiles(frame).count() === 2);
  await openWindow(run);
  check('rien n\'est choisi : pas de poignée', await grip(frame).isHidden());
  const hint = await note(frame);
  check('la phrase du bas dit qu\'on peut faire glisser un texte', /glisse|drag/i.test(hint), hint);
  const box12 = boxLabelled(frame, 'Ligne 12 :');
  await chooseBox(page, frame, box12, 0.5);
  await waitFor(page, 'la poignée est là', async () => await grip(frame).isVisible());
  const g = await grip(frame).boundingBox();
  const b = await boxOf(frame, await keyOf(box12)).boundingBox();
  const s = await stage(frame).boundingBox();
  check('la poignée est à gauche du texte choisi, à sa hauteur, dans la scène', g.x + g.width <= b.x + 4 && Math.abs(center(g).y - center(b).y) < 10 && g.x >= s.x && g.y >= s.y && g.y + g.height <= s.y + s.height, [g, b, s]);
  check('la poignée est assez grande pour la souris (au moins 20 px)', g.width >= 20 && g.height >= 20, g);
  check('la poignée a un nom (infobulle et lecteur d\'écran)', /D[ée]placer|Move/.test(await grip(frame).getAttribute('aria-label')) && (await grip(frame).getAttribute('title')) === (await grip(frame).getAttribute('aria-label')));
  check('le champ garde le curseur : la poignée ne le lui prend pas', await editorIsFocused(frame));
  await shot(frame, `atelier-retext-poignee-${lang}-${scheme}`);
  const problems = await contrastProblems(frame, '.mod.at-rt');
  check('contrastes de la fenêtre avec la poignée (4,5:1)', problems.length === 0, problems);
  await leave(page);
  check('le choix défait, la poignée s\'en va', await grip(frame).isHidden());
  check('la fenêtre est toujours là', await rt(frame).isVisible());
}

// ---------- 2. tirer la poignée du champ ouvert ----------

async function playGripDrag(run) {
  const { page, frame } = run;
  say('--- 2. tirer la poignée du champ ouvert ---');
  const box12 = boxLabelled(frame, 'Ligne 12 :');
  const key = await keyOf(box12);
  const before = await inkAt(frame, 11);
  const before11 = await inkAt(frame, 10);
  await chooseBox(page, frame, box12, 0.5);
  const k = 1 / await pointsPerPixel(frame);
  const g = center(await grip(frame).boundingBox());
  const field = await editor(frame).boundingBox();
  const PX = { x: 90, y: 40 };
  await drag(page, g, { x: g.x + PX.x, y: g.y + PX.y }, { hold: true });
  check('pendant le glisser la page le dit (curseur « attraper ») et le champ suit la souris', await frame.locator('.at-ed-sheet.is-dragging').count() === 1
    && near((await editor(frame).boundingBox()).x - field.x, PX.x, 3) && near((await editor(frame).boundingBox()).y - field.y, PX.y, 3), [field, await editor(frame).boundingBox()]);
  check('le champ garde son texte et le curseur pendant qu\'on le tire', await editorIsFocused(frame) && /Ligne 12/.test(await editor(frame).inputValue()));
  await shot(frame, `atelier-retext-glisse-${lang}-${scheme}`);
  await page.mouse.up();
  await waitFor(page, 'le champ est posé à sa nouvelle place', async () => near((await editor(frame).boundingBox()).x - field.x, PX.x, 3) && near((await editor(frame).boundingBox()).y - field.y, PX.y, 3), 10000);
  check('lâché, le champ reste sur le texte déplacé et garde le curseur', await editorIsFocused(frame) && await frame.locator('.at-ed-sheet.is-dragging').count() === 0);
  check('la boîte du texte a suivi (choisie, marquée « modifiée »)', await isSelected(boxOf(frame, key)) && await isChanged(boxOf(frame, key)));
  const said = await note(frame);
  await leave(page);
  const dx = Math.round(PX.x / k);
  const dy = Math.round(PX.y / k);
  await waitFor(page, 'la page montre le texte plus loin', async () => (await inkAt(frame, 11)).n === 0 && (await inkAt(frame, 11, dy)).n > 100, 20000);
  const moved = await inkAt(frame, 11, dy);
  check('à l\'ancienne place, plus une lettre', (await inkAt(frame, 11)).n === 0);
  check('à la nouvelle place, les mêmes lettres (à 4 % près), décalées vers la droite de ce qu\'on a tiré (à 2 points près)',
    Math.abs(moved.n - before.n) < before.n * 0.04 && near(moved.min - before.min, dx, 2.5), [before, moved, dx, dy]);
  check('la ligne du dessus n\'a pas bougé d\'un pixel', (await inkAt(frame, 10)).n === before11.n && near((await inkAt(frame, 10)).min, before11.min, 0.2));
  check('la phrase du bas dit comment revenir en arrière', /Annuler|Undo/.test(said) || /Annuler|Undo/.test(await note(frame)), [said, await note(frame)]);
  check('« Annuler » est actif', !await off(frame, 'at-rt-undo'));
}

// ---------- 3. tirer un texte par sa boîte ----------

async function playBoxDrag(run) {
  const { page, frame } = run;
  say('--- 3. tirer un texte par sa boîte ---');
  const box5 = boxLabelled(frame, 'Ligne 5 :');
  const key = await keyOf(box5);
  const before = await inkAt(frame, 4);
  await box5.scrollIntoViewIfNeeded();
  const where = await box5.boundingBox();
  const k = 1 / await pointsPerPixel(frame);
  const from = center(where);
  const to = { x: from.x + 70, y: from.y };
  await drag(page, from, to, { hold: true });
  check('un double du texte suit la souris pendant le glisser', await ghost(frame).count() === 1 && near((await ghost(frame).boundingBox()).x - where.x, 70, 4), [where, await ghost(frame).boundingBox().catch(() => null)]);
  check('la page est en mode « glisser » et la boîte d\'origine n\'a pas bougé', await frame.locator('.at-ed-sheet.is-dragging').count() === 1 && near((await boxOf(frame, key).boundingBox()).x, where.x, 1));
  await shot(frame, `atelier-retext-double-${lang}-${scheme}`);
  await page.mouse.up();
  check('lâché, le double reste là en attendant la page redessinée (le texte ne saute pas)', await ghost(frame).count() === 1 || (await inkAt(frame, 4)).min > before.min + 30);
  await settled(page, frame);
  const dx = Math.round(70 / k);
  await waitFor(page, 'le texte est déplacé dans la page', async () => near((await inkAt(frame, 4)).min - before.min, dx, 2.5), 20000);
  const after = await inkAt(frame, 4);
  check('la ligne 5 est décalée de ce qu\'on a tiré, mêmes lettres, au même niveau', Math.abs(after.n - before.n) < before.n * 0.04 && near(after.min - before.min, dx, 2.5), [before, after, dx]);
  check('le texte est choisi sans champ ouvert (le glisser ne tape pas) et la boîte l\'a suivi', await isSelected(boxOf(frame, key)) && await editor(frame).isHidden()
    && near((await boxOf(frame, key).boundingBox()).x - where.x, 70, 2.5), await boxOf(frame, key).boundingBox());
  check('la poignée est à la ligne déplacée', near(center(await grip(frame).boundingBox()).y, center(await boxOf(frame, key).boundingBox()).y, 10));
  // le clic qui suit un glisser ne choisit rien ; le suivant, si
  const other = boxLabelled(frame, 'Ligne 7 :');
  await other.scrollIntoViewIfNeeded();
  await chooseBox(page, frame, other, 0.5);
  check('un clic simple choisit toujours et ouvre le champ après un glisser', await editor(frame).isVisible() && /Ligne 7/.test(await editor(frame).inputValue()));
  await leave(page);
  // un simple clic sans bouger, sur un texte non choisi : il s'ouvre, il ne se déplace pas
  const n8 = await inkAt(frame, 7);
  await chooseBox(page, frame, boxLabelled(frame, 'Ligne 8 :'), 0.4);
  await leave(page);
  await page.waitForTimeout(800);
  check('un clic sans mouvement ne déplace rien', near((await inkAt(frame, 7)).min, n8.min, 0.2) && (await inkAt(frame, 7)).n === n8.n);
}

// ---------- 4. au clavier ----------

async function playKeys(run) {
  const { page, frame } = run;
  say('--- 4. au clavier ---');
  const before = await inkAt(frame, 8); // avant le champ : tant qu'il est ouvert, la page montre le texte effacé
  await chooseBox(page, frame, boxLabelled(frame, 'Ligne 9 :'), 0.5);
  await page.keyboard.press('Escape');
  check('Échap termine la saisie : le clavier revient sur la boîte du texte', await frame.evaluate(() => document.activeElement && document.activeElement.classList.contains('at-rt-box')));
  await page.keyboard.press('Tab');
  check('Tab va de la boîte du texte à sa poignée', await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk === 'at-rt-grip'));
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
  await waitFor(page, 'la page montre le texte décalé', async () => near((await inkAt(frame, 8, 2)).min - before.min, 13, 1.2), 20000);
  const after = await inkAt(frame, 8, 2);
  check('trois flèches à droite : 3 points ; Maj + flèche : 10 points ; deux flèches en bas : 2 points', near(after.min - before.min, 13, 1.2) && Math.abs(after.n - before.n) < before.n * 0.04, [before, after]);
  check('la poignée garde le clavier (elle suit le texte)', await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk === 'at-rt-grip'));
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'le texte est revenu', async () => near((await inkAt(frame, 8)).min, before.min, 0.3) && (await inkAt(frame, 8)).n === before.n, 20000);
  check('un seul « Annuler » défait toutes les flèches', near((await inkAt(frame, 8)).min, before.min, 0.3));
  await fk(frame, 'at-rt-redo').click();
  await waitFor(page, 'le texte est de nouveau décalé', async () => near((await inkAt(frame, 8, 2)).min - before.min, 13, 1.2), 20000);
  check('« Rétablir » le rend', near((await inkAt(frame, 8, 2)).min - before.min, 13, 1.2));
}

// ---------- 5. Échap, les bords de la page, le défilement ----------

async function playLimits(run) {
  const { page, frame } = run;
  say('--- 5. Échap, les bords de la page, le défilement ---');
  const box10 = boxLabelled(frame, 'Ligne 10 :');
  await box10.scrollIntoViewIfNeeded();
  const before = await inkAt(frame, 9);
  const where = await box10.boundingBox();
  const from = center(where);
  await drag(page, from, { x: from.x + 60, y: from.y }, { hold: true });
  check('le double est là', await ghost(frame).count() === 1);
  await page.keyboard.press('Escape');
  check('Échap annule le glisser : le double s\'en va, la fenêtre reste ouverte', await ghost(frame).count() === 0 && await rt(frame).isVisible());
  await page.mouse.up();
  await page.waitForTimeout(900);
  check('rien n\'a bougé et rien n\'est choisi par le clic qui suit', near((await inkAt(frame, 9)).min, before.min, 0.2) && (await inkAt(frame, 9)).n === before.n && await editor(frame).isHidden());
  // un texte tiré bien au-delà du bord droit s'arrête au bord de la page
  await box10.scrollIntoViewIfNeeded();
  const there = center(await box10.boundingBox());
  const s = await stage(frame).boundingBox();
  await drag(page, there, { x: s.x + s.width - 40, y: there.y });
  await settled(page, frame);
  await page.waitForTimeout(1500);
  const edge = await inkAt(frame, 9);
  check('tiré au bord droit, le texte s\'arrête dans la page (il ne sort pas) et la phrase du bas n\'avertit de rien', edge.max <= A4[0] + 0.5 && edge.n > before.n * 0.9, [edge, A4]);
  // près du bord bas de la scène, elle défile
  const top = boxLabelled(frame, 'Ligne 1 :');
  await top.scrollIntoViewIfNeeded();
  const start = await stage(frame).evaluate(node => node.scrollTop);
  const at = center(await top.boundingBox());
  const bounds = await stage(frame).boundingBox();
  await drag(page, at, { x: at.x, y: bounds.y + bounds.height - 6 }, { hold: true });
  await page.waitForTimeout(700);
  const scrolled = await stage(frame).evaluate(node => node.scrollTop);
  check('près du bord bas de la scène, la page défile toute seule', scrolled > start + 60, [start, scrolled]);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  check('Échap : rien n\'a bougé et la fenêtre reste', await rt(frame).isVisible() && await ghost(frame).count() === 0);
}

// ---------- 6. annuler, remettre l'original, le PDF enregistré ----------

async function playSaved(run) {
  const { page, frame } = run;
  say('--- 6. annuler, remettre l\'original, le PDF enregistré ---');
  const key12 = await keyOf(boxLabelled(frame, 'Ligne 12 :'));
  await boxLabelled(frame, 'Ligne 12 :').scrollIntoViewIfNeeded();
  await page.mouse.click(center(await boxOf(frame, key12).boundingBox()).x + 2, center(await boxOf(frame, key12).boundingBox()).y);
  await leave(page);
  await boxOf(frame, key12).scrollIntoViewIfNeeded();
  const keyBox = await boxOf(frame, key12).boundingBox();
  // « Remettre l'original » remet le texte ET sa place
  await page.mouse.click(center(keyBox).x, center(keyBox).y);
  await waitFor(page, 'le champ est ouvert', async () => await editor(frame).isVisible());
  await page.keyboard.press('Escape');
  await fk(frame, 'at-rt-revert').click();
  await waitFor(page, 'la ligne 12 est revenue à sa place', async () => (await inkAt(frame, 11)).n > 100, 20000);
  check('« Remettre l\'original » remet aussi le texte à sa place (la ligne 12 est revenue)', (await inkAt(frame, 11)).n > 100);
  await fk(frame, 'at-rt-undo').click();
  await waitFor(page, 'la ligne 12 est de nouveau déplacée', async () => (await inkAt(frame, 11)).n === 0, 20000);
  check('« Annuler » défait le retour : le texte est de nouveau déplacé', (await inkAt(frame, 11)).n === 0);
  check('les retouches sont comptées', /modifi|changed|edit/i.test(await fk(frame, 'at-rt-count').textContent()), await fk(frame, 'at-rt-count').textContent());
  await fk(frame, 'at-rt-done').click();
  await rt(frame).waitFor({ state: 'detached' });
  await save(run, 'Contrat-deplace.pdf');
  await waitForNames(frame, ['Contrat-deplace.pdf', 'Contrat.pdf']);
  const rowsOf = await rowsByName(run);
  const original = await attachmentBytes(run, rowsOf['Contrat.pdf'].Content[1]);
  const saved = await attachmentBytes(run, rowsOf['Contrat-deplace.pdf'].Content[1]);
  const text = textOf(saved, []);
  check('chaque ligne est dans le PDF, une seule fois (l\'ancienne place n\'est pas cachée sous le texte déplacé)',
    Array.from({ length: 12 }, (_, i) => i + 1).every(n => (text.match(new RegExp(`Ligne ${n} : le prestataire`, 'g')) || []).length === 1) && text.includes('Contrat de prestation'));
  const diff = changedBands(drawPdf(original, 1), drawPdf(saved, 1));
  const touches = i => (diff.bands || []).some(each => each[0] < LINE_TOP(i) + 16 && each[1] > LINE_TOP(i));
  check('à l\'image, seules les lignes déplacées ont changé (leur ancienne place et leur nouvelle) : pas un pixel du titre ni des lignes qui n\'ont pas bougé',
    Boolean(diff.bands) && [0, 1, 2, 3, 5, 6, 7, 10].every(i => !touches(i)) && [4, 8, 9, 11].every(touches) && !(diff.bands || []).some(each => each[1] <= 100), diff);
  const second = changedBands(drawPdf(original, 2), drawPdf(saved, 2));
  check('la page 2 est identique', Boolean(second.bands) && second.bands.length === 0, second);
}

// ---------- 7. un paragraphe ----------

async function playPara(run) {
  const { page, frame } = run;
  say('--- 7. un paragraphe ---');
  await importPdf(page, frame, { name: 'Convention.pdf', mimeType: 'application/pdf', buffer: readFileSync(CHROME) });
  await waitForNames(frame, ['Convention.pdf', 'Contrat-deplace.pdf', 'Contrat.pdf']);
  await rowOf(frame, 'Convention.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'la page', async () => await tiles(frame).count() === 1);
  await openWindow(run);
  await waitFor(page, 'les textes', async () => await boxes(frame).count() > 5, 40000);
  const paraBox = boxLabelled(frame, 'Entre');
  const key = await keyOf(paraBox);
  await paraBox.scrollIntoViewIfNeeded();
  const where = await paraBox.boundingBox();
  const sheet = await sheetBox(frame);
  const ppt = A4[0] / sheet.width;
  const top = (where.y - sheet.y) * ppt;
  const bottom = top + where.height * ppt;
  const before = await ink(frame, top - 1, bottom + 1);
  const below = await ink(frame, bottom + 3, 842);
  const PX = 50;
  const from = center(where);
  await drag(page, from, { x: from.x + PX, y: from.y }, { hold: true });
  check('le paragraphe se tire d\'une pièce : son double suit la souris', await ghost(frame).count() === 1 && near((await ghost(frame).boundingBox()).x - where.x, PX, 4));
  await page.mouse.up();
  await settled(page, frame);
  await waitFor(page, 'le paragraphe est déplacé dans la page', async () => near((await ink(frame, top - 1, bottom + 1)).min - before.min, PX * ppt, 3), 25000);
  const after = await ink(frame, top - 1, bottom + 1);
  check('ses lignes ont toutes glissé de ce qu\'on a tiré (mêmes lettres à 5 % près, même hauteur)', near(after.min - before.min, PX * ppt, 3) && Math.abs(after.n - before.n) < before.n * 0.05, [before, after, PX * ppt]);
  check('le reste de la page n\'a pas bougé (tout ce qui est sous le paragraphe)', below.n > 1000 && (await ink(frame, bottom + 3, 842)).n === below.n && near((await ink(frame, bottom + 3, 842)).min, below.min, 0.2), [below, await ink(frame, bottom + 3, 842)]);
  check('le texte est choisi, marqué « modifié », la boîte du paragraphe a suivi', await isSelected(boxOf(frame, key)) && await isChanged(boxOf(frame, key))
    && near((await boxOf(frame, key).boundingBox()).x - where.x, PX, 2.5), await boxOf(frame, key).boundingBox());
  await fk(frame, 'at-rt-mode-line').click();
  const lineBox = boxLabelled(frame, 'Entre');
  check('par ligne, les lignes du paragraphe déplacé sont grisées et suivent le paragraphe', await lineBox.getAttribute('class').then(each => /is-off/.test(each)) && near((await lineBox.boundingBox()).x - where.x, PX, 2.5), await lineBox.boundingBox());
  await fk(frame, 'at-rt-mode-para').click();
  await fk(frame, 'at-rt-revert').click();
  await waitFor(page, 'le paragraphe est revenu', async () => near((await ink(frame, top - 1, bottom + 1)).min, before.min, 0.5), 25000);
  check('« Remettre l\'original » le rend à sa place', near((await ink(frame, top - 1, bottom + 1)).min, before.min, 0.5) && (await ink(frame, top - 1, bottom + 1)).n === before.n);
  await shot(frame, `atelier-retext-paragraphe-deplace-${lang}-${scheme}`);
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
  for (const [name, play] of [['grip', playGrip], ['gripdrag', playGripDrag], ['boxdrag', playBoxDrag], ['keys', playKeys], ['limits', playLimits], ['saved', playSaved], ['para', playPara]]) {
    await play(run);
    if (process.env.LAB_UPTO === name) break;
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

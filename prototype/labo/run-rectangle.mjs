// Choisir plusieurs lignes en tirant un rectangle à la souris (demande du porteur, 08/12 ; cartes « Seulement dans le vide » et « Marge à droite », 09/12 ; lot 2 de
// docs/etude-selection-multiple.md ; js/explorer/explorer-lasso.js), dans un VRAI Grist (grist-static), sous Chromium, à 700 × 400, à la vraie souris et au vrai clavier.
// La sonde ZF (labo/sondes/zf-composite/) apporte N fichiers (LAB_FILES, 30 par défaut ; 230 pour la liste fenêtrée, qui ne construit qu'une trentaine de lignes).
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
//   1. la marge : les lignes laissent 18 px de vide à droite ;
//   2. un rectangle tiré de la marge choisit les lignes qu'il coupe (les mêmes que celles qu'un calcul indépendant tire des boîtes de l'écran), Ctrl l'ajoute au choix,
//      un clic dans le vide le vide, Échap rend le choix d'avant ;
//   3. tirer une ligne déplace toujours le fichier : aucun rectangle ne part d'une ligne ;
//   4. au bord bas de la liste, elle défile et le rectangle va jusqu'à la dernière ligne ;
//   5. en vignettes : le rectangle part de la marge ou de l'espace entre deux vignettes.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { collectWarnings, waiter, seedProbeFiles, reopenGfs, probeTools } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const COUNT = Number(process.env.LAB_FILES || 30);
const { t } = createI18n(lang);
const run = `rectangle-${COUNT}-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme, probes: ['zf'] });
await lab.fitPanel(undefined, 700, 400);
const { page } = lab;
const warnings = collectWarnings(page, text => text.startsWith('GFS'));

const NAMES = Array.from({ length: COUNT }, (unused, i) => `Fichier ${String(i + 1).padStart(3, '0')}`);
await seedProbeFiles(lab, { SondeZf_Fichiers: NAMES.map((name, index) => [name, 'formulaire', 60 * (index + 1)]) });
const frame = await reopenGfs(lab);

const ZF = /zf-composite\//;
const { frameOf, readProbe } = probeTools(page);
const waitFor = waiter(page, 80);
const scroll = frame.locator('.ex-scroll');
const items = () => frame.locator('.ex-list [data-key]');
const chosen = () => frame.locator('.ex-list [aria-selected="true"] .t, .ex-list [aria-selected="true"] .tn').allInnerTexts();
const info = () => frame.locator('.ex-info').innerText();
const shot = name => lab.shotPanel(run, name, frame);
const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ready = () => waitFor('le contexte de la sonde ZF', async () => { const each = frameOf(ZF); return Boolean(each) && (await readProbe(each)).contexte === true; }, 120);
const showFiles = async name => {
  if (!(await frame.locator('.ex').isVisible())) await frame.locator('#floater-files').click();
  await frame.locator('.tr-row[data-path=""]').click();
  await frame.locator('.ls-row .t', { hasText: name }).first().waitFor({ timeout: 15000 });
};
// Les boîtes à l'écran de chaque ligne construite (nom, boîte), le calcul indépendant de ce que touche un rectangle tiré à l'écran.
const boxes = async () => {
  const nodes = await items().elementHandles();
  const out = [];
  for (const node of nodes) {
    const box = await node.boundingBox();
    const name = await node.evaluate(each => (each.querySelector('.t, .tn') || each).textContent.trim());
    if (box) out.push({ name, ...box });
  }
  return out;
};
const touched = async (from, to) => {
  const left = Math.min(from.x, to.x); const right = Math.max(from.x, to.x); const top = Math.min(from.y, to.y); const bottom = Math.max(from.y, to.y);
  return (await boxes()).filter(box => box.x < right && box.x + box.width > left && box.y < bottom && box.y + box.height > top).map(box => box.name);
};
const lassoBox = () => frame.locator('.ex-lasso').boundingBox().catch(() => null);

// ---------------------------------------------------------------------------------------------------------------------------------
say(`=== 1. la marge de 18 px (${COUNT} fichiers) ===`);
await lab.openApp('sonde-zf', ZF, frame);
await ready();
await showFiles(NAMES[0]);
const area = await scroll.boundingBox();
const first = (await boxes())[0];
check('les lignes laissent 18 px de vide à droite du conteneur', Math.abs(area.x + area.width - (first.x + first.width) - 18) <= 1.5, { conteneur: area, ligne: first });
const margin = area.x + area.width - 9;

say('=== 2. un rectangle tiré de la marge ===');
const rows = await boxes();
const from = { x: margin, y: rows[1].y + rows[1].height / 2 };
const to = { x: rows[0].x + 120, y: rows[4].y + 8 };
await page.mouse.move(from.x, from.y);
await page.mouse.down();
await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
await page.mouse.move(to.x, to.y, { steps: 6 });
await page.waitForTimeout(250);
const drawn = await lassoBox();
check('le rectangle est dessiné, dans la liste, de la marge au pointeur', Boolean(drawn) && drawn.x <= to.x + 1.5 && drawn.x + drawn.width >= margin - 1.5 && drawn.y <= from.y + 1.5 && drawn.y + drawn.height >= to.y - 1.5, { dessin: drawn, from, to });
await shot('2-rectangle');
const expected = await touched(from, to);
check('les lignes choisies sont celles que le rectangle coupe', sameList(await chosen(), expected) && expected.length >= 3, { choisies: await chosen(), attendues: expected });
await page.mouse.up();
await page.waitForTimeout(200);
check('lâcher garde le choix, retire le rectangle, et le pied dit le nombre', sameList(await chosen(), expected) && !(await lassoBox()) && (await info()).includes(t('multi.info', { n: expected.length })), { choisies: await chosen(), pied: await info() });
check('le clavier est à la liste', await frame.evaluate(() => document.activeElement && document.activeElement.classList.contains('ex-list')), '');

const before = await chosen();
const ctrlFrom = { x: margin, y: rows[6].y + rows[6].height / 2 };
await page.keyboard.down('Control');
await page.mouse.move(ctrlFrom.x, ctrlFrom.y);
await page.mouse.down();
await page.mouse.move(rows[0].x + 100, rows[7].y + 8, { steps: 8 });
await page.mouse.up();
await page.keyboard.up('Control');
await page.waitForTimeout(200);
const added = await touched(ctrlFrom, { x: rows[0].x + 100, y: rows[7].y + 8 });
check('avec Ctrl, le rectangle ajoute à ce qui était choisi', sameList(await chosen(), [...new Set([...before, ...added])].sort()) || sameList((await chosen()).sort(), [...new Set([...before, ...added])].sort()), { choisies: await chosen(), avant: before, ajoutées: added });

await page.mouse.click(margin, rows[3].y + 8);
await page.waitForTimeout(200);
check('un clic dans le vide vide le choix', (await chosen()).length === 0, await chosen());

await page.mouse.move(margin, rows[1].y + 8);
await page.mouse.down();
await page.mouse.move(rows[0].x + 100, rows[2].y + 8, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(150);
const kept = await chosen();
await page.keyboard.down('Control');
await page.mouse.move(margin, rows[5].y + 8);
await page.mouse.down();
await page.mouse.move(rows[0].x + 100, rows[6].y + 8, { steps: 6 });
await page.waitForTimeout(150);
check('en cours de tirage avec Ctrl : le choix d\'avant et les nouvelles lignes', (await chosen()).length > kept.length, await chosen());
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
check('Échap rend le choix d\'avant, retire le rectangle et ne ferme pas l\'explorateur', sameList(await chosen(), kept) && !(await lassoBox()) && (await frame.locator('.ex').isVisible()), { choisies: await chosen(), avant: kept });
await page.mouse.up();
await page.keyboard.up('Control');
await page.waitForTimeout(150);
check('lâcher après Échap ne change plus rien', sameList(await chosen(), kept), await chosen());

say('=== 3. tirer une ligne déplace le fichier : aucun rectangle ===');
await page.mouse.click(margin, rows[3].y + 8);
const line = (await boxes())[2];
await page.mouse.move(line.x + 60, line.y + line.height / 2);
await page.mouse.down();
await page.mouse.move(line.x + 70, line.y + line.height / 2 + 20, { steps: 4 });
await page.mouse.move(line.x + 80, line.y + line.height / 2 + 40, { steps: 4 });
await page.waitForTimeout(250);
check('tirer une ligne ne dessine aucun rectangle, la ligne se met à glisser', !(await lassoBox()) && (await frame.locator('.is-dragging').count()) >= 1, { rectangle: await lassoBox(), glisse: await frame.locator('.is-dragging').count() });
await page.mouse.move(line.x + 60, line.y + line.height / 2, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(300);

say('=== 4. au bord bas de la liste ===');
await page.mouse.click(margin, rows[3].y + 8);
await scroll.evaluate(node => { node.scrollTop = 0; });
const top = await scroll.boundingBox();
const start = { x: margin, y: top.y + 60 };
await page.mouse.move(start.x, start.y);
await page.mouse.down();
await page.mouse.move(start.x - 60, top.y + top.height - 40, { steps: 6 });
await page.mouse.move(start.x - 60, top.y + top.height - 5, { steps: 4 });
const reached = await waitFor('la liste est au bout', async () => scroll.evaluate(node => node.scrollTop + node.clientHeight >= node.scrollHeight - 2), 200);
await page.waitForTimeout(200);
await shot('4-bord-bas');
const lastDrawn = await lassoBox();
await page.mouse.up();
await page.waitForTimeout(250);
const after = await chosen();
check('la liste a défilé jusqu\'au bout sous le pointeur', reached, await scroll.evaluate(node => [node.scrollTop, node.clientHeight, node.scrollHeight]));
check('le rectangle est resté dans la liste en grandissant avec elle', Boolean(lastDrawn) && lastDrawn.height > top.height, lastDrawn);
const footer = await info();
check(`le choix va de la 2e ligne à la dernière : ${COUNT - 1} éléments, dont ceux qui ne sont pas construits`, footer.includes(t('multi.info', { n: COUNT - 1 })) && after.length <= COUNT - 1 && after.includes(NAMES[COUNT - 1]), { pied: footer, construites: after.length });
if (COUNT > 200) check('la liste fenêtrée n\'avait construit qu\'une partie des lignes que le choix prend', (await items().count()) < COUNT - 1, await items().count());
await page.keyboard.press('Escape');
await page.mouse.click(margin, rows[3].y + 8);
await scroll.evaluate(node => { node.scrollTop = 0; });

say('=== 5. en vignettes ===');
await frame.locator('.ex-foot .tb-group button').nth(1).click();
await frame.locator('.th').first().waitFor({ timeout: 8000 });
await page.waitForTimeout(300);
const tiles = await boxes();
const tileArea = await scroll.boundingBox();
const tileMargin = tileArea.x + tileArea.width - 9;
const gapFrom = { x: tiles[0].x + tiles[0].width + 4, y: tiles[0].y + tiles[0].height / 2 };
check('entre deux vignettes, il y a du vide', tiles[1].x - (tiles[0].x + tiles[0].width) >= 6, { t0: tiles[0], t1: tiles[1] });
const gapTo = { x: tiles[Math.min(5, tiles.length - 1)].x + 30, y: tiles[Math.min(5, tiles.length - 1)].y + 30 };
await page.mouse.move(gapFrom.x, gapFrom.y);
await page.mouse.down();
await page.mouse.move((gapFrom.x + gapTo.x) / 2, (gapFrom.y + gapTo.y) / 2, { steps: 6 });
await page.mouse.move(gapTo.x, gapTo.y, { steps: 6 });
await page.waitForTimeout(250);
const tileExpected = await touched(gapFrom, gapTo);
await shot('5-vignettes');
check('un rectangle parti de l\'espace entre deux vignettes choisit celles qu\'il coupe', sameList(await chosen(), tileExpected) && tileExpected.length >= 2, { choisies: await chosen(), attendues: tileExpected });
await page.mouse.up();
await page.mouse.click(tileMargin, tiles[0].y + 10);
await page.waitForTimeout(200);
check('un clic dans la marge, en vignettes, vide le choix', (await chosen()).length === 0, await chosen());
const marginFrom = { x: tileMargin, y: tiles[0].y + 20 };
const marginTo = { x: tiles[0].x + 20, y: tiles[Math.min(4, tiles.length - 1)].y + 30 };
await page.mouse.move(marginFrom.x, marginFrom.y);
await page.mouse.down();
await page.mouse.move(marginTo.x, marginTo.y, { steps: 10 });
await page.waitForTimeout(250);
const marginExpected = await touched(marginFrom, marginTo);
check('de la marge, en vignettes : celles que le rectangle coupe', sameList(await chosen(), marginExpected) && marginExpected.length >= 2, { choisies: await chosen(), attendues: marginExpected });
await page.mouse.up();

check('aucun avertissement de GFS', warnings.length === 0, warnings);
await lab.browser.close();

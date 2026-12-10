// Ce que montre l'atelier PDF pendant qu'un PDF se lit (retour du porteur du 10/12 : « quand on ouvre l'atelier PDF depuis un document, on voit en fond la page d'accueil de
// l'atelier, c'est assez perturbant ») joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. Le téléchargement des PDF est ralenti (4 s) pour que la
// lecture se voie, comme sur un Grist chargé.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-fond.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Un PDF choisi, puis « Atelier PDF » : « Ouverture de A.pdf… » (avec son tourniquet) à la place de l'accueil ; l'accueil et ses boutons ne se voient pas ; puis la ligne de A.
//   2. L'atelier ouvert sans PDF : l'accueil (rien ne se lit : il dit la vérité).
//   3. « Un PDF de ce document… » : l'accueil pendant qu'on choisit, « Ouverture de B.pdf… » pendant la lecture, puis la ligne.
//   4. Deux PDF choisis : « Ouverture de … » pendant la lecture, jamais l'accueil, puis une ligne assemblée.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check as report } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { chromeFits, tiles, lineNames, openFromToolbar, reloadGfs, seed } from './lab-atelier.mjs';
import { PAGE_PORT, openGfs, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';

const check = (label, ok, detail = '') => report(label, ok, detail);
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const opening = name => (lang === 'fr' ? `Ouverture de ${name}…` : `Opening ${name}…`);
const waiting = frame => frame.locator('.at-waiting');
const welcome = frame => frame.locator('.at-empty');
const visible = locator => locator.evaluate(node => !node.hidden && getComputedStyle(node).display !== 'none');
const state = frame => frame.evaluate(() => ({
  waiting: !document.querySelector('.at-waiting').hidden, welcome: !document.querySelector('.at-empty').hidden,
  buttons: [...document.querySelectorAll('[data-fk^="at-from-"]')].filter(node => node.offsetParent !== null).length,
  text: document.querySelector('.at-waiting h3').textContent, lines: document.querySelectorAll('.at-line').length }));
const discard = async frame => {
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
};

let delay = 0;
async function slowDownloads(page) {
  await page.route(/\/attachments\/\d+\/download/, async route => { if (delay) await new Promise(resolve => setTimeout(resolve, delay)); await route.continue(); });
}

async function playOne(run) {
  const { page, frame } = run;
  say('--- 1. un PDF choisi, puis « Atelier PDF » ---');
  delay = 4000;
  await rowOf(frame, 'A.pdf').click();
  await frame.locator('[data-fk="atelier"]').click();
  await frame.locator('.mod.at').waitFor();
  await page.waitForTimeout(700);
  const during = await state(frame);
  check('pendant la lecture, « ' + opening('A.pdf') + ' » est dit', during.waiting && during.text === opening('A.pdf'), during);
  check('l\'accueil et ses boutons ne se voient pas (il dirait « aucun PDF » et proposerait d\'en ajouter un)', !during.welcome && during.buttons === 0, during);
  check('le tourniquet tourne', await frame.locator('.at-spin').evaluate(node => getComputedStyle(node).animationName === 'at-spin'));
  const fits = await chromeFits(frame, '.mod.at');
  check('la fenêtre tient dans le panneau à 700 × 400', fits.shown && fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at');
  check('contrastes (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-lecture-${lang}-${scheme}`);
  await waitFor(page, 'les 4 pages', async () => await tiles(frame).count() === 4, 60000);
  const after = await state(frame);
  check('une fois lu : la ligne de A, ni phrase de lecture ni accueil', !after.waiting && !after.welcome && JSON.stringify(await lineNames(frame)) === '["A.pdf"]', after);
}

async function playEmpty(run) {
  const { page } = run;
  say('--- 2. l\'atelier ouvert sans PDF ---');
  delay = 0;
  await discard(run.frame);
  await page.keyboard.press('Escape');
  await run.frame.locator('.mod.at').waitFor({ state: 'detached' });
  await page.waitForTimeout(900);
  await reloadGfs(run); // la liste n'a plus de ligne choisie : le bouton ouvre l'atelier sans fichier
  const { frame } = run;
  await openFromToolbar(frame);
  const empty = await state(frame);
  check('rien ne se lit : l\'accueil est là, avec ses boutons, sans phrase de lecture', empty.welcome && !empty.waiting && empty.buttons === 3, empty);
}

async function playPicker(run) {
  const { page } = run;
  const { frame } = run;
  say('--- 3. « Un PDF de ce document… » ---');
  await frame.locator('[data-fk="at-from-doc"]').click();
  await frame.locator('.pk').waitFor();
  check('pendant qu\'on choisit, l\'accueil reste derrière la fenêtre de choix', (await state(frame)).welcome);
  delay = 4000;
  await frame.locator('.wk-item', { hasText: 'B.pdf' }).click();
  await frame.locator('.pk').waitFor({ state: 'detached' });
  await page.waitForTimeout(700);
  const during = await state(frame);
  check('le choix fait : « ' + opening('B.pdf') + ' » à la place de l\'accueil', during.waiting && during.text === opening('B.pdf') && !during.welcome && during.buttons === 0, during);
  await waitFor(page, 'les 2 pages', async () => await tiles(frame).count() === 2, 60000);
  check('puis la ligne de B', JSON.stringify(await lineNames(frame)) === '["B.pdf"]' && !(await state(frame)).waiting);
}

async function playMany(run) {
  const { page } = run;
  const { frame } = run;
  say('--- 4. deux PDF choisis ---');
  delay = 3000;
  await discard(frame);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.at').waitFor({ state: 'detached' });
  await rowOf(frame, 'A.pdf').click();
  await rowOf(frame, 'B.pdf').click({ modifiers: ['Control'] });
  await frame.locator('[data-fk="atelier"]').click();
  await frame.locator('.mod.at').waitFor();
  await page.waitForTimeout(700);
  const during = await state(frame);
  check('pendant la lecture, jamais l\'accueil : la phrase du premier PDF', during.waiting && !during.welcome && during.buttons === 0 && during.text === opening('A.pdf'), during);
  await waitFor(page, 'les 6 pages', async () => await tiles(frame).count() === 6, 90000);
  const after = await state(frame);
  check('une ligne assemblée, plus de phrase de lecture ni d\'accueil', after.lines === 1 && !after.waiting && !after.welcome, after);
}

const server = await requireServer();
const pagesServer = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  await seed(run);
  await slowDownloads(run.page);
  await playOne(run);
  await playEmpty(run);
  await playPicker(run);
  await playMany(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pagesServer.close();
}

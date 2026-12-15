// « J'ouvre un PDF d'une page et là elle a disparu » (retour du porteur du 15/12, capture : une ligne au nom du PDF, « 0 page · environ 0 o », « Ligne vierge : glissez-y des pages… »). Un PDF
// qu'on demande à l'atelier depuis l'explorateur doit s'y montrer AVEC ses pages, même quand le travail gardé sur le navigateur (le brouillon) le connaît déjà comme une ligne vidée de ses
// pages, ou comme un PDF dont la ligne a été retirée. Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-reouvrir.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Toutes les pages retirées (Ctrl+A, Suppr), l'atelier fermé : le travail est gardé ; rouvrir le PDF depuis l'explorateur lui rend ses pages (dans la ligne vidée, pas dans une de plus).
//   2. Sa ligne retirée (avec une ligne vierge à côté, pour que le travail soit gardé), l'atelier fermé : rouvrir le PDF lui rend une ligne et ses pages, sans toucher à l'autre.
//   3. Le même après un rechargement de GFS (le travail vient du navigateur) ; et un PDF dont les pages sont là n'est pas ajouté deux fois.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { atelier, tiles, lineNames, painted, draftCounts, reloadGfs, openFromToolbar, seed } from './lab-atelier.mjs';
import { PAGE_PORT, openGfs, rowOf, waitFor, shot } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';

// Le PDF A de l'explorateur demandé à l'atelier (son bouton de la barre, A.pdf choisi), comme le porteur.
async function openA(run) {
  await rowOf(run.frame, 'A.pdf').click();
  await openFromToolbar(run.frame);
  await run.page.waitForTimeout(900);
}

const close = async run => { await run.page.keyboard.press('Escape'); await atelier(run.frame).waitFor({ state: 'detached' }); await run.page.waitForTimeout(900); };

async function discard(run) {
  await openFromToolbar(run.frame);
  await waitFor(run.page, 'l\'atelier a fini de s\'ouvrir', async () => await run.frame.locator('.at-line').count() > 0);
  const button = run.frame.locator('[data-fk="at-discard"]');
  if (await button.getAttribute('aria-disabled') !== 'true') {
    await button.click();
    await run.frame.locator('.ask').waitFor();
    await run.frame.locator('[data-fk="ask-yes"]').click();
    await run.frame.locator('.ask').waitFor({ state: 'detached' });
  }
  await close(run);
  const left = await draftCounts(run.frame);
  check('le brouillon est effacé du navigateur avant l\'essai suivant', left.plan === 0, left);
}

async function playEmptied(run) {
  const { page, frame } = run;
  say('--- 1. toutes les pages retirées, l\'atelier fermé, le PDF rouvert ---');
  await openA(run);
  await waitFor(page, 'les 4 pages', async () => await tiles(frame).count() === 4);
  await tiles(frame).first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  check('Suppr retire les 4 pages : la ligne est vide', await tiles(frame).count() === 0 && await frame.locator('.at-line-empty').isVisible());
  await close(run);
  const kept = await draftCounts(frame);
  check('fermé avec ce travail : il est gardé sur le navigateur', kept.plan === 1, kept);
  await openA(run);
  await shot(frame, 'atelier-reouvrir-videe');
  const names = await lineNames(frame);
  check('A.pdf demandé à l\'atelier : ses 4 pages sont là (pas une ligne « 0 page »)', await tiles(frame).count() === 4, { names, tiles: await tiles(frame).count() });
  check('elles sont rendues dans la ligne qui portait son nom, pas dans une ligne de plus', JSON.stringify(names) === '["A.pdf"]', names);
  await waitFor(page, 'les vignettes se dessinent', async () => (await painted(frame)).length === 4 && (await painted(frame)).every(count => count > 0));
  check('les 4 vignettes sont dessinées par le moteur', (await painted(frame)).every(count => count > 0), await painted(frame));
  check('la ligne est le document final', await frame.locator('.at-line.is-final').count() === 1);
  await page.keyboard.press('Control+z');
  await waitFor(page, 'le geste annulé', async () => await tiles(frame).count() === 0);
  check('« Annuler » défait la réouverture : on retrouve la ligne vidée (rien n\'est perdu)', await tiles(frame).count() === 0);
  await page.keyboard.press('Control+y');
  await waitFor(page, 'le geste refait', async () => await tiles(frame).count() === 4);
  await close(run);
  await discard(run);
}

async function playRemoved(run) {
  const { page, frame } = run;
  say('--- 2. sa ligne retirée, l\'atelier fermé, le PDF rouvert ---');
  await openA(run);
  await waitFor(page, 'les 4 pages', async () => await tiles(frame).count() === 4);
  await frame.locator('[data-fk="at-addBlank"]').click();
  await waitFor(page, 'deux lignes', async () => (await lineNames(frame)).length === 2);
  await frame.locator('.at-line').first().hover();
  await frame.locator('[data-fk^="at-line-x-"]').first().click();
  await waitFor(page, 'la ligne de A retirée', async () => (await lineNames(frame)).length === 1 && await tiles(frame).count() === 0);
  check('A.pdf retiré : il ne reste que la ligne vierge', (await lineNames(frame)).length === 1 && !/A\.pdf/.test((await lineNames(frame))[0]), await lineNames(frame));
  await close(run);
  const kept = await draftCounts(frame);
  check('fermé avec ce travail : il est gardé', kept.plan === 1, kept);
  await openA(run);
  await shot(frame, 'atelier-reouvrir-retiree');
  const names = await lineNames(frame);
  check('A.pdf demandé à l\'atelier : une ligne « A.pdf » de 4 pages est là', names.some(name => /A\.pdf/.test(name)) && await tiles(frame, names.findIndex(name => /A\.pdf/.test(name))).count() === 4, names);
  check('la ligne vierge de la personne est toujours là', names.length === 2, names);
  await close(run);
  await openA(run);
  check('rouvrir A.pdf quand ses pages sont déjà là n\'ajoute pas une ligne de plus', (await lineNames(frame)).length === 2, await lineNames(frame));
  await close(run);
  await discard(run);
}

async function playReload(run) {
  const { page } = run;
  say('--- 3. le même après un rechargement de GFS ---');
  await openA(run);
  await waitFor(page, 'les 4 pages', async () => await tiles(run.frame).count() === 4);
  await tiles(run.frame).first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await close(run);
  const frame = await reloadGfs(run);
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await page.waitForTimeout(1500);
  const names = await lineNames(frame);
  check('après le rechargement, A.pdf demandé à l\'atelier : ses 4 pages sont là', await tiles(frame).count() === 4, { names, tiles: await tiles(frame).count() });
  await close(run);
  await discard(run);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await playEmptied(run);
  await playRemoved(run);
  await playReload(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console :', run.problems);
    say('fenêtres ouvertes :', await run.frame.locator('.mod').evaluateAll(nodes => nodes.map(node => `${node.className} | ${(node.textContent || '').slice(0, 120)}`)).catch(() => null));
    await shot(run.frame, 'reouvrir-echec').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}

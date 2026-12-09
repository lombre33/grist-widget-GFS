// L'Atelier PDF sur plusieurs PDF choisis (lot 3 du choix de plusieurs fichiers, demande du porteur du 08/12 : « Ranger, plus Atelier PDF » ; js/explorer/explorer-atelier.js,
// explorer-pick.js `atelierFiles`, explorer-batch.js, js/shell/atelier-entry.js, js/atelier/atelier-control.js `assemble`, atelier-sources.js `fromMany`) joué dans un VRAI serveur Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, avec le vrai moteur. Les PDF d'essai sont ceux de `pdf-fixture.mjs` (« Alpha numero 2 » par page) ;
// le PDF enregistré est relu avec pdf-lib.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-merge.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Un seul PDF choisi : une ligne à son nom, comme avant.
//   2. Trois PDF choisis (dans le désordre) : le bouton « Atelier PDF » les assemble en UNE ligne, dans l'ordre de la liste, document final ; la phrase dit tout ; tout tient à 700 × 400.
//   3. Le menu du choix : « Atelier PDF (2) » ajoute une ligne sans prendre le document final ; un seul Ctrl+Z la retire ; deux dossiers : grisé, le clic dit pourquoi.
//   4. Un PDF abîmé parmi les autres : pas de fenêtre, les autres entrent, son nom est dit.
//   5. Le brouillon : après un rechargement, l'assemblage revient avec ses pages.
//   6. L'enregistrement : un PDF neuf, les pages dans l'ordre ; les PDF d'origine n'ont pas bougé.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check as report } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { pagesOf, attachmentBytes, rowsByName, chromeFits, tiles, lineNames, painted, reloadGfs, openFromToolbar, importPdf, seed } from './lab-atelier.mjs';
import { PAGE_PORT, openGfs, waitForNames, waitForToast, rowOf, pdfFile, contrastProblems, shot, waitFor, toast, names } from './lab-pdf.mjs';

const check = (label, ok, detail = '') => report(label, ok, detail);
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const MERGED = lang === 'fr' ? 'PDF assemblé' : 'Merged PDF';
const ctrlClick = (frame, name) => rowOf(frame, name).click({ modifiers: ['Control'] });
const folderRow = (frame, name) => frame.locator('.ls-row.folder').filter({ hasText: name });
const lines = frame => frame.locator('.at-line');
const isFinal = (frame, at) => lines(frame).nth(at).evaluate(node => node.classList.contains('is-final'));
const atelierItem = (frame, n) => frame.getByRole('menuitem', { name: new RegExp(`^(Atelier PDF|PDF workshop) \\(${n}\\)`) });
const closeAtelier = async run => { await run.page.keyboard.press('Escape'); await run.frame.locator('.mod.at').waitFor({ state: 'detached' }); };

async function newFolder(frame, name) {
  await frame.locator('.ex-nav-row .btn.primary').click();
  await frame.getByRole('menuitem', { name: /^(Nouveau dossier|New folder)/ }).click();
  await frame.locator('[data-fk="name-input"]').fill(name);
  await frame.locator('[data-fk="name-input"]').press('Enter');
  await frame.waitForTimeout(1200);
  if (await frame.locator('[data-fk="ask-yes"]').count()) await frame.locator('[data-fk="ask-yes"]').first().click(); // la table du rangement naît avec l'accord de la personne
  await folderRow(frame, name).waitFor();
}

async function playSeed(run) {
  const { page, frame } = run;
  await seed(run);
  run.c = pdfFile('C.pdf', 3, 'Gamma');
  await importPdf(page, frame, run.c.file);
  await waitForNames(frame, ['A.pdf', 'B.pdf', 'C.pdf']);
  const broken = { name: 'Z-abime.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nceci n\'est pas un vrai PDF, il est abîmé\n%%EOF\n') };
  await importPdf(page, frame, broken);
  check('quatre PDF dans l\'explorateur : A, B, C et un PDF abîmé', JSON.stringify(await waitForNames(frame, ['A.pdf', 'B.pdf', 'C.pdf', 'Z-abime.pdf'])) === '["A.pdf","B.pdf","C.pdf","Z-abime.pdf"]', await names(frame));
  await newFolder(frame, 'Premier');
  await newFolder(frame, 'Second');
}

// ---------- 1. un seul PDF ----------

async function playSingle(run) {
  const { page, frame } = run;
  say('--- 1. un seul PDF choisi ---');
  await rowOf(frame, 'B.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 2 pages de B', async () => await tiles(frame).count() === 2);
  check('un seul PDF choisi : une ligne à son nom, comme avant', JSON.stringify(await lineNames(frame)) === '["B.pdf"]', await lineNames(frame));
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await closeAtelier(run);
}

// ---------- 2. trois PDF choisis ----------

async function playButton(run) {
  const { page, frame } = run;
  say('--- 2. trois PDF choisis : le bouton « Atelier PDF » ---');
  await rowOf(frame, 'C.pdf').click();
  await ctrlClick(frame, 'A.pdf');
  await ctrlClick(frame, 'B.pdf');
  const selected = await frame.locator('.ls-row[aria-selected="true"]').count();
  check('trois lignes choisies (C, puis A et B : pas dans l\'ordre de la liste)', selected === 3, selected);
  await openFromToolbar(frame);
  await waitFor(page, 'les 9 pages', async () => await tiles(frame).count() === 9, 60000);
  check('UNE ligne, « ' + MERGED + ' », qui porte les 9 pages (4 + 2 + 3)', JSON.stringify(await lineNames(frame)) === JSON.stringify([MERGED]) && await tiles(frame).count() === 9, await lineNames(frame));
  check('c\'est le document final (l\'atelier n\'avait rien)', await isFinal(frame, 0));
  const said = await waitForToast(frame, /3 PDF|3 PDFs/);
  check('la phrase dit combien de PDF et de pages', lang === 'fr' ? /3 PDF sont assemblés dans « PDF assemblé » \(9 pages\)/.test(said) : /3 PDFs are merged into “Merged PDF” \(9 pages\)/.test(said), said);
  await waitFor(page, 'les vignettes sont dessinées', async () => (await painted(frame)).length === 9 && (await painted(frame)).every(Boolean), 60000);
  check('les neuf vignettes sont dessinées', (await painted(frame)).every(Boolean), await painted(frame));
  const fits = await chromeFits(frame, '.mod.at');
  check('la fenêtre tient dans le panneau à 700 × 400, son cadre ne déborde pas', fits.shown && fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at');
  check('contrastes (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-assemblage-${lang}-${scheme}`);
  await closeAtelier(run);
}

// ---------- 3. le menu du choix ----------

async function playMenu(run) {
  const { page, frame } = run;
  say('--- 3. le menu du choix ---');
  await rowOf(frame, 'A.pdf').click();
  await ctrlClick(frame, 'C.pdf');
  await rowOf(frame, 'C.pdf').click({ button: 'right', modifiers: [] });
  await frame.locator('.menu').waitFor();
  const item = atelierItem(frame, 2);
  check('le menu d\'une ligne du choix propose « Atelier PDF (2) »', await item.count() === 1, await frame.locator('.menu [role="menuitem"]').allTextContents());
  check('il n\'est pas grisé', await item.getAttribute('aria-disabled') !== 'true');
  const problems = await contrastProblems(frame, '.menu');
  check('contrastes du menu (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-assemblage-menu-${lang}-${scheme}`);
  await item.click();
  await frame.locator('.mod.at').waitFor();
  await waitFor(page, 'la deuxième ligne', async () => await lines(frame).count() === 2 && await tiles(frame, 1).count() === 7, 60000);
  check('une ligne de plus : 4 + 3 = 7 pages ; la première ligne (9 pages) est intacte', await tiles(frame, 0).count() === 9 && await tiles(frame, 1).count() === 7);
  check('le document final reste la première ligne : le travail d\'avant n\'est pas pris', await isFinal(frame, 0) && !(await isFinal(frame, 1)));
  await page.keyboard.press('Control+z');
  await waitFor(page, 'un seul Ctrl+Z', async () => await lines(frame).count() === 1);
  check('un seul Ctrl+Z retire toute la ligne assemblée', await lines(frame).count() === 1 && await tiles(frame, 0).count() === 9);
  await closeAtelier(run);

  await folderRow(frame, 'Premier').click();
  await folderRow(frame, 'Second').click({ modifiers: ['Control'] });
  await folderRow(frame, 'Second').click({ button: 'right', modifiers: [] });
  await frame.locator('.menu').waitFor();
  const grey = atelierItem(frame, 2);
  check('deux dossiers : « Atelier PDF (2) » est là, grisé (jamais masqué)', await grey.count() === 1 && await grey.getAttribute('aria-disabled') === 'true');
  await grey.click({ force: true });
  const why = await waitForToast(frame, /PDF/);
  check('le clic dit pourquoi : aucun fichier choisi n\'est un PDF', lang === 'fr' ? /Aucun des fichiers choisis n’est un PDF/.test(why) : /None of the chosen files is a PDF/.test(why), why);
  check('l\'atelier ne s\'est pas ouvert', await frame.locator('.mod.at').count() === 0);
  await page.keyboard.press('Escape');
}

// ---------- 4. un PDF abîmé ----------

async function playBroken(run) {
  const { page, frame } = run;
  say('--- 4. un PDF abîmé parmi les autres ---');
  await rowOf(frame, 'B.pdf').click();
  await ctrlClick(frame, 'Z-abime.pdf');
  await ctrlClick(frame, 'C.pdf');
  await openFromToolbar(frame);
  await waitFor(page, 'la deuxième ligne', async () => await lines(frame).count() === 2 && await tiles(frame, 1).count() === 5, 60000);
  check('B et C sont assemblés (2 + 3 pages), sans fenêtre qui interrompe', await tiles(frame, 1).count() === 5 && await frame.locator('.mod.ask').count() === 0, await tiles(frame, 1).count());
  const said = await toast(frame);
  check('la phrase nomme le PDF qui ne s\'est pas lu et dit comment savoir pourquoi', lang === 'fr' ? /Non lu : Z-abime\.pdf/.test(said) && /un par un|seul/.test(said) : /Not read: Z-abime\.pdf/.test(said), said);
  await closeAtelier(run);
}

// ---------- 5. le brouillon ----------

async function playDraft(run) {
  const { page } = run;
  say('--- 5. le brouillon ---');
  await page.waitForTimeout(1000); // le brouillon s'écrit 400 ms après le dernier geste (atelier-draft.js, WRITE_DELAY_MS) : on laisse le temps, comme les autres essais
  await reloadGfs(run);
  await openFromToolbar(run.frame);
  await waitFor(page, 'le travail est repris', async () => await lines(run.frame).count() === 2, 60000);
  check('après un rechargement, l\'assemblage revient (9 pages) avec la ligne de B et C (5 pages)', await tiles(run.frame, 0).count() === 9 && await tiles(run.frame, 1).count() === 5,
    [await tiles(run.frame, 0).count(), await tiles(run.frame, 1).count()]);
  check('la ligne assemblée garde son nom et reste le document final', JSON.stringify(await lineNames(run.frame)) === JSON.stringify([MERGED, MERGED]) && await isFinal(run.frame, 0));
  await waitFor(page, 'les vignettes sont redessinées', async () => (await painted(run.frame)).length === 14 && (await painted(run.frame)).every(Boolean), 60000);
}

// ---------- 6. l'enregistrement ----------

async function playSave(run) {
  const { page } = run;
  const { frame } = run;
  say('--- 6. l\'enregistrement ---');
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  const proposed = await frame.locator('[data-fk="at-save-name"]').inputValue();
  check('le nom proposé est celui de la ligne finale', proposed.startsWith(MERGED), proposed);
  await frame.locator('[data-fk="at-save-name"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Assemble.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 180000 });
  await waitForNames(frame, ['A.pdf', 'Assemble.pdf', 'B.pdf', 'C.pdf', 'Z-abime.pdf']);
  const rows = await rowsByName(run);
  check('un PDF neuf s\'ajoute : A, B et C sont toujours là, sous leur nom', ['A.pdf', 'Assemble.pdf', 'B.pdf', 'C.pdf'].every(name => rows[name]), Object.keys(rows));
  const saved = await attachmentBytes(run, rows['Assemble.pdf'].Content[1]);
  const pages = (await pagesOf(saved)).map(one => one.text);
  const expected = [1, 2, 3, 4].map(n => `Alpha numero ${n}`).concat([1, 2].map(n => `Beta numero ${n}`), [1, 2, 3].map(n => `Gamma numero ${n}`));
  check('neuf pages : Alpha (4), Beta (2), Gamma (3), dans l\'ordre de la liste et non celui des clics', JSON.stringify(pages) === JSON.stringify(expected), pages);
  const originalA = await attachmentBytes(run, rows['A.pdf'].Content[1]);
  check('le PDF A d\'origine n\'a pas bougé (mêmes octets)', Buffer.compare(originalA, run.a.file.buffer) === 0);
}

// ---------- 0. ----------

const server = await requireServer();
const pagesServer = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await playSeed(run);
  await playSingle(run);
  await playButton(run);
  await playMenu(run);
  await playBroken(run);
  await playDraft(run);
  await playSave(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pagesServer.close();
}

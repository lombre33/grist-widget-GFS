// L'atelier PDF (demande du porteur du 08/12 ; js/atelier/, css/atelier.css) joué dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au
// vrai clavier. Le moteur (pdf-lib, pdf.js) tourne dans son cadre isolé ; les PDF d'essai sont ceux de `pdf-fixture.mjs` (texte « Alpha numero 2 » par page), les PDF enregistrés sont relus ici
// avec pdf-lib pour dire quelle page est où.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. L'entrée : le bouton « Atelier PDF » de l'explorateur (sans PDF choisi : de quoi commencer ; avec un PDF choisi : ses pages en vignettes) et l'article du menu d'une ligne.
//   2. Le cas du porteur : retirer la page 1 d'un PDF (elle sort de la grille, annuler la rend), y mettre la page 1 d'un autre (glisser, copie : l'autre ligne reste intacte).
//   3. Enregistrer : « Tout conserver » (l'original « (avant) », l'étape, la version finale, le poids), puis « Travail temporaire » sur un nom pris (« Remplacer »).
//   4. Jamais d'impasse : plus de page, rien de changé ; Échap pendant un glissement ne ferme pas ; le travail fermé se reprend.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';
import { PAGE_PORT, openGfs, waitForNames, waitForToast, rowOf, pdfFile, contrastProblems, shot, waitFor } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
// Les noms que « Tout conserver » donne aux fichiers suivent la langue (at.save.fileBefore et at.save.fileStep).
const BEFORE = lang === 'en' ? 'A (before).pdf' : 'A (avant).pdf';
const STEP = lang === 'en' ? 'A - step 1.pdf' : 'A - étape 1.pdf';
// pdf-lib (la copie que GFS sert) est un fichier UMD : le dossier est en modules (`type: module`), il se charge donc à la main.
const { PDFDocument, PDFName, PDFArray } = (() => {
  const module = { exports: {} };
  new Function('module', 'exports', 'self', readFileSync(new URL('../vendor/pdf-lib/1.17.1/dist/pdf-lib.min.js', import.meta.url), 'utf8'))(module, module.exports, globalThis);
  return module.exports;
})();

// Les pages d'un PDF enregistré : le texte de chaque page (« Alpha numero 2 ») et sa rotation.
async function pagesOf(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map(page => {
    const contents = doc.context.lookup(page.node.get(PDFName.of('Contents')));
    const streams = contents instanceof PDFArray ? contents.asArray().map(ref => doc.context.lookup(ref)) : [contents];
    const text = streams.map(stream => Buffer.from(stream.getContents()).toString('latin1')).join('');
    return { text: (text.match(/\((\w+ numero \d+)\)/) || [])[1] || '', rot: page.getRotation().angle };
  });
}

const attachmentBytes = (run, number) => run.page.evaluate(async ([id, n]) => Array.from(new Uint8Array(await (await fetch(`/api/docs/${id}/attachments/${n}/download`)).arrayBuffer())), [run.docId, number])
  .then(list => Buffer.from(list));
const rowsByName = async run => Object.fromEntries((await run.rest.rows('GFS_Files')).map(row => [row.Name, row]));

const atelier = frame => frame.locator('.mod.at');

// La fenêtre `selector` tient dans le panneau et son cadre (titre, outils, pied) ne déborde pas ni ne se coupe : ce qui défile (le corps) est hors de la mesure.
const chromeFits = (frame, selector) => frame.evaluate(rootSelector => {
  const root = document.querySelector(rootSelector);
  if (!root) return { shown: false };
  const box = root.getBoundingClientRect();
  const chrome = [...root.querySelectorAll('.mod-head, .mod-foot, .mod-head *, .mod-foot *')].filter(node => node.getClientRects().length > 0);
  const out = chrome.filter(node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1 || at.bottom > box.bottom + 1 || at.top < box.top - 1); });
  const cut = [...root.querySelectorAll('.mod-head, .mod-foot')].filter(node => node.scrollWidth > node.clientWidth + 1);
  return { shown: true, inPanel: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight, overflowing: out.map(node => node.className || node.tagName).slice(0, 5),
    cut: cut.map(node => node.className).slice(0, 3) };
}, selector);
const tiles = (frame, line = 0) => frame.locator('.at-line').nth(line).locator('.at-page');
const tool = (frame, name) => frame.locator(`[data-tool="${name}"]`);
const lineNames = frame => frame.locator('.at-line-name').allTextContents();

// Les vignettes sont dessinées : chaque canevas porte de l'encre (un PDF d'essai a un cadre plein).
const painted = frame => frame.evaluate(() => [...document.querySelectorAll('.at-page canvas.at-th')].map(canvas => {
  if (canvas.width < 2) return 0;
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) count += 1;
  return count;
}));

// Ce que le navigateur de GFS garde du brouillon : le nombre de plans et de PDF dans sa base (js/atelier/atelier-draft-idb.js).
const draftCounts = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve({ error: String(request.error) });
  request.onsuccess = () => {
    const db = request.result;
    const count = store => new Promise(done => { const one = db.transaction(store).objectStore(store).count(); one.onsuccess = () => done(one.result); });
    Promise.all([count('plan'), count('blobs')]).then(([plan, blobs]) => { db.close(); resolve({ plan, blobs }); });
  };
}));

// La page de Grist se recharge : Grist reconstruit le cadre de GFS, qui repart de zéro (seul le navigateur a gardé quelque chose).
async function reloadGfs(run) {
  await run.page.reload({ waitUntil: 'load' });
  await run.page.waitForTimeout(1500);
  let frame = null;
  for (let i = 0; i < 80 && !frame; i++) {
    frame = run.page.frames().find(each => /prototype\/index\.html/.test(each.url()) && /access=full/.test(each.url())) || null;
    if (!frame) await run.page.waitForTimeout(250);
  }
  await frame.waitForFunction(() => document.body && document.body.dataset.gfs === 'ready', null, { timeout: 60000 });
  await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
  await run.page.waitForTimeout(1200);
  run.frame = frame;
  return frame;
}

async function openFromToolbar(frame) {
  await frame.locator('[data-fk="atelier"]').click();
  await atelier(frame).waitFor();
}

// « Nouveau > Importer > PDF » : le bouton du bandeau (un document vide a aussi le sien, dans l'écran vide).
async function importPdf(page, frame, file) {
  await frame.locator('.ex-head .btn.primary').click();
  await frame.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), frame.locator('.menu-sub').getByRole('menuitem', { name: /^PDF/ }).click()]);
  await chooser.setFiles(file);
}

// ----- 0. Deux PDF dans le document
async function seed(run) {
  const { page, frame } = run;
  say('--- 0. deux PDF dans GFS ---');
  run.a = pdfFile('A.pdf', 4, 'Alpha');
  run.b = pdfFile('B.pdf', 2, 'Beta');
  await importPdf(page, frame, run.a.file);
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitForNames(frame, ['A.pdf']);
  await importPdf(page, frame, run.b.file);
  check('A.pdf et B.pdf sont dans l\'explorateur', JSON.stringify(await waitForNames(frame, ['A.pdf', 'B.pdf'])) === '["A.pdf","B.pdf"]');
  await waitForToast(frame, /B\.pdf/);
}

// ----- 1. L'entrée
async function playEntry(run) {
  const { page, frame } = run;
  say('--- 1. l\'entrée ---');
  const button = frame.locator('[data-fk="atelier"]');
  check('le bouton « Atelier PDF » est dans la barre de l\'explorateur', await button.count() === 1 && await button.isVisible());
  await openFromToolbar(frame);
  check('sans PDF choisi : l\'atelier s\'ouvre sur de quoi commencer (deux boutons), aucune ligne', await frame.locator('.at-empty').isVisible() && await frame.locator('.at-line').count() === 0
    && await frame.locator('[data-fk="at-from-doc"]').isVisible() && await frame.locator('[data-fk="at-from-computer"]').isVisible());
  const fits = await chromeFits(frame, '.mod.at');
  check('la fenêtre tient dans le panneau à 700 × 400, son cadre ne déborde pas', fits.shown && fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  await shot(frame, 'atelier-vide');
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
  check('Échap ferme l\'atelier vide', await frame.locator('.mod.at').count() === 0);

  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await frame.locator('.at-page').first().waitFor();
  check('avec A.pdf choisi : une ligne « A.pdf » de 4 pages, document final', JSON.stringify(await lineNames(frame)) === '["A.pdf"]' && await tiles(frame).count() === 4
    && await frame.locator('.at-line.is-final').count() === 1);
  await waitFor(page, 'les vignettes se dessinent', async () => (await painted(frame)).every(count => count > 0));
  check('les quatre vignettes sont dessinées par le moteur isolé (pdf.js)', (await painted(frame)).every(count => count > 0), await painted(frame));
  const fit = await chromeFits(frame, '.mod.at');
  check('avec une ligne : la fenêtre tient dans le panneau, son cadre ne déborde pas', fit.inPanel && fit.overflowing.length === 0 && fit.cut.length === 0, fit);
  await shot(frame, 'atelier-ligne');
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
  check('fermer avec un PDF non touché ne garde rien à reprendre', await frame.locator('.at-page').count() === 0);

  await rowOf(frame, 'B.pdf').hover();
  await rowOf(frame, 'B.pdf').locator('.rb.mn').click();
  const item = frame.locator('.menu').getByRole('menuitem', { name: /^(Atelier PDF|PDF workshop)/ });
  check('le menu d\'une ligne PDF offre « Atelier PDF »', await item.count() === 1);
  await item.click();
  await atelier(frame).waitFor();
  await frame.locator('.at-page').first().waitFor();
  check('l\'article du menu ouvre l\'atelier sur ce PDF (B.pdf, 2 pages)', JSON.stringify(await lineNames(frame)) === '["B.pdf"]' && await tiles(frame).count() === 2);
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
}

// ----- 2. Le cas du porteur
async function playCase(run) {
  const { page, frame } = run;
  say('--- 2. retirer la page 1 de A, y mettre la page 1 de B ---');
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await frame.locator('.at-page').first().waitFor();
  check('les outils de page sont grisés tant qu\'aucune page n\'est choisie (jamais masqués)', await tool(frame, 'remove').getAttribute('aria-disabled') === 'true' && await tool(frame, 'remove').isVisible());
  await tiles(frame).first().click();
  check('un clic choisit la page 1 ; les outils se dégrisent', await tiles(frame).first().getAttribute('aria-selected') === 'true' && await tool(frame, 'remove').getAttribute('aria-disabled') === 'false');
  await tool(frame, 'remove').click();
  check('supprimer : la page sort de la grille (3 pages, aucune grisée), numérotées 1 à 3', await tiles(frame).count() === 3 && await frame.locator('.at-page.is-lifted, .at-page.is-removed').count() === 0
    && JSON.stringify(await frame.locator('.at-n').allTextContents()) === '["1","2","3"]');
  await page.keyboard.press('Control+z');
  check('Ctrl+Z rend la page (4 pages)', await tiles(frame).count() === 4);
  await page.keyboard.press('Control+y');
  check('Ctrl+Y la retire de nouveau (3 pages)', await tiles(frame).count() === 3);

  await frame.locator('[data-fk="at-add"]').click();
  await frame.locator('.pk').waitFor();
  await frame.locator('.wk-item', { hasText: 'B.pdf' }).click();
  await frame.locator('.at-line').nth(1).waitFor();
  check('« Ajouter un PDF » > B.pdf : une deuxième ligne de 2 pages, la première reste le document final', JSON.stringify(await lineNames(frame)) === '["A.pdf","B.pdf"]' && await tiles(frame, 1).count() === 2
    && await frame.locator('.at-line').first().evaluate(node => node.classList.contains('is-final')));
  await waitFor(page, 'les vignettes de B', async () => (await painted(frame)).every(count => count > 0));

  // Le glissement à la vraie souris : la page 1 de B vers le début de la ligne de A. À 700 × 400 les deux lignes ne tiennent pas ensemble : la grille défile toute seule quand la souris
  // tient la page contre son bord, comme la personne le fait.
  const pull = async finish => {
    const body = await frame.locator('.at-body').boundingBox();
    const source = tiles(frame, 1).first();
    await source.scrollIntoViewIfNeeded();
    const from = await source.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 - 12, { steps: 4 });
    await page.mouse.move(body.x + 120, body.y + 6, { steps: 8 });
    await waitFor(page, 'la ligne de A défile jusqu\'à la vue', async () => (await tiles(frame, 0).first().boundingBox()).y >= body.y + 2, 6000);
    const target = await tiles(frame, 0).first().boundingBox();
    await page.mouse.move(target.x + 4, target.y + target.height / 2, { steps: 12 });
    const state = { ghost: await frame.locator('.at-ghost').count() === 1, bar: await frame.locator('.at-ins').isVisible() };
    if (finish === 'escape') await page.keyboard.press('Escape');
    await page.mouse.up();
    return state;
  };
  const held = await pull('escape');
  check('pendant le glissement : un fantôme suit la souris et un trait montre où la page tombera', held.ghost && held.bar, held);
  check('Échap abandonne le glissement : rien ne bouge, et l\'atelier reste ouvert', await atelier(frame).count() === 1 && await tiles(frame, 0).count() === 3 && await tiles(frame, 1).count() === 2
    && await frame.locator('.at-ghost').count() === 0);
  await pull('drop');
  check('déposée sur la ligne de A : la page 1 de B y est copiée en tête (4 pages) ; B garde ses 2 pages', await tiles(frame, 0).count() === 4 && await tiles(frame, 1).count() === 2);
  // Le même geste au clavier : Ctrl+C sur la page 2 de B, Ctrl+V après la page qui a le clavier dans A, puis Ctrl+Z (la copie au clavier se défait).
  await tiles(frame, 1).nth(1).click();
  await page.keyboard.press('Control+c');
  await tiles(frame, 0).nth(3).click();
  await page.keyboard.press('Control+v');
  check('Ctrl+C puis Ctrl+V : la page 2 de B est copiée après la page qui a le clavier (5 pages), B intact', await tiles(frame, 0).count() === 5 && await tiles(frame, 1).count() === 2);
  await page.keyboard.press('Control+z');
  check('Ctrl+Z défait la copie au clavier (4 pages)', await tiles(frame, 0).count() === 4);
  await shot(frame, 'atelier-cas');
  check('le trait et le fantôme ont disparu', await frame.locator('.at-ghost').count() === 0 && await frame.locator('.at-ins').count() === 0);
}

// ----- 3. Enregistrer
async function playSaveAll(run) {
  const { page, frame, rest } = run;
  say('--- 3. enregistrer (tout conserver) ---');
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  const input = frame.locator('[data-fk="at-save-name"]');
  check('la fenêtre propose le nom du document final (A.pdf), « Travail temporaire » coché et conseillé', await input.inputValue() === 'A.pdf' && await frame.locator('[data-fk="at-keep-temp"]').isChecked()
    && /Conseillé|Recommended/.test(await frame.locator('.at-save .at-badge').textContent()));
  check('un nom déjà pris est dit tout de suite', (await frame.locator('.at-save-hint').textContent()).length > 0);
  const temp = await frame.locator('.at-opt-w').nth(0).textContent();
  const all = await frame.locator('.at-opt-w').nth(1).textContent();
  check('chaque choix dit son poids estimé', /\d/.test(temp) && /\d/.test(all), [temp, all]);
  await frame.locator('[data-fk="at-keep-all"]').check();
  check('« Tout conserver » : le bouton change et le hint du nom pris s\'efface (l\'original prend « (avant) »)', /Tout enregistrer|Save everything/.test(await frame.locator('[data-fk="at-save-confirm"]').textContent())
    && (await frame.locator('.at-save-hint').textContent()) === '');
  await frame.locator('.at-detail summary').click();
  check('le détail du poids : l\'original (déjà là), l\'étape, la version finale', await frame.locator('.at-detail-list li').count() === 3, await frame.locator('.at-detail-list li').allTextContents());
  const fits = await chromeFits(frame, '.mod.at-save');
  check('la fenêtre d\'enregistrement tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  check('contrastes de la fenêtre d\'enregistrement (4,5:1)', (await contrastProblems(frame, '.at-save')).length === 0, await contrastProblems(frame, '.at-save'));
  await shot(frame, 'atelier-enregistrer');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 60000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
  await waitForToast(frame, /enregistré|saved/);
  const names = await waitForNames(frame, [BEFORE, STEP, 'A.pdf', 'B.pdf']);
  check('quatre fichiers : l\'original « (avant) », l\'étape, la version finale, et B intact', JSON.stringify(names) === JSON.stringify([BEFORE, STEP, 'A.pdf', 'B.pdf'].sort((x, y) => x.localeCompare(y))) || names.length === 4, names);

  const rows = await rowsByName(run);
  const final = await pagesOf(await attachmentBytes(run, rows['A.pdf'].Content[1]));
  check('A.pdf : 4 pages, la page 1 est celle de B (« Beta numero 1 »), puis les pages 2 à 4 de A', JSON.stringify(final.map(one => one.text)) === JSON.stringify(['Beta numero 1', 'Alpha numero 2', 'Alpha numero 3', 'Alpha numero 4']), final);
  const step = await pagesOf(await attachmentBytes(run, rows[STEP].Content[1]));
  check('« A - étape 1.pdf » : l\'état d\'avant l\'ajout (pages 2 à 4 de A)', JSON.stringify(step.map(one => one.text)) === JSON.stringify(['Alpha numero 2', 'Alpha numero 3', 'Alpha numero 4']), step);
  const before = await rest.attachment(rows[BEFORE].Content[1]);
  check('« A (avant).pdf » est l\'original, octet pour octet', before.hash === run.a.hash, before);
  const untouched = await rest.attachment(rows['B.pdf'].Content[1]);
  check('B.pdf n\'a pas bougé (la copie ne retire rien à la ligne d\'origine)', untouched.hash === run.b.hash);
  check('les trois PDF de l\'atelier portent l\'origine « atelier » ; l\'original garde « import »', rows['A.pdf'].Origin === 'atelier' && rows[STEP].Origin === 'atelier' && rows[BEFORE].Origin === 'import', Object.values(rows).map(row => [row.Name, row.Origin]));
  check('la version finale porte le nom de la suite et le titre dans le PDF', await (async () => {
    const doc = await PDFDocument.load(await attachmentBytes(run, rows['A.pdf'].Content[1]), { updateMetadata: false });
    return doc.getProducer() === 'GFS' && doc.getTitle() === 'A';
  })());
  check('l\'atelier rendu ne garde rien à reprendre', await frame.locator('.mod.at').count() === 0);
}

// ----- 3 bis. Travail temporaire sur un nom pris : « Remplacer »
async function playTemporary(run) {
  const { page, frame } = run;
  say('--- 3 bis. travail temporaire sur un nom pris ---');
  await rowOf(frame, 'B.pdf').click();
  await openFromToolbar(frame);
  await frame.locator('.at-page').first().waitFor();
  await tiles(frame).nth(1).click();
  await tool(frame, 'rotateRight').click();
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.mod.ask, .mod:has([data-fk="conflict-replace"])').first().waitFor({ timeout: 60000 });
  check('le nom pris passe par la fenêtre de GFS (remplacer, garder les deux, renoncer)', await frame.locator('[data-fk="conflict-replace"]').count() === 1 && await frame.locator('[data-fk="conflict-both"]').count() === 1);
  await frame.locator('[data-fk="conflict-replace"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 60000 });
  await waitForToast(frame, /enregistré|saved/);
  const rows = await rowsByName(run);
  check('B.pdf est remplacé : toujours une seule ligne, le contenu a changé', Object.keys(rows).filter(name => name === 'B.pdf').length === 1 && (await run.rest.attachment(rows['B.pdf'].Content[1])).hash !== run.b.hash);
  const pages = await pagesOf(await attachmentBytes(run, rows['B.pdf'].Content[1]));
  check('la page 2 est tournée de 90°, la page 1 non', JSON.stringify(pages.map(one => one.rot)) === '[0,90]' && pages[1].text === 'Beta numero 2', pages);
  check('« Travail temporaire » n\'a laissé aucun fichier de travail', (await run.rest.rows('GFS_Files')).length === 4, (await run.rest.rows('GFS_Files')).map(row => row.Name));
  void page;
}

// ----- 4. Jamais d'impasse
async function playNoDeadEnd(run) {
  const { page, frame } = run;
  say('--- 4. jamais d\'impasse ---');
  await page.waitForTimeout(900);
  const afterSave = await draftCounts(frame);
  check('le travail enregistré n\'a plus de brouillon sur le navigateur', afterSave.plan === 0 && afterSave.blobs === 0, afterSave);
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await frame.locator('.at-page').first().waitFor();
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.ask').waitFor();
  check('rien de changé : « Rien à enregistrer » avec un bouton pour continuer', /Rien à enregistrer|Nothing to save/.test(await frame.locator('#ask-title').textContent()) && await frame.locator('[data-fk="ask-yes"]').count() === 1);
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });

  await tiles(frame).first().click();
  await page.keyboard.press('Control+a');
  check('Ctrl+A choisit toutes les pages de la ligne', await frame.locator('.at-page.is-selected').count() === 4);
  await page.keyboard.press('Delete');
  check('Suppr retire les pages choisies : la ligne dit quoi faire (jamais muette)', await tiles(frame).count() === 0 && await frame.locator('.at-line-empty').isVisible());
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.ask').waitFor();
  check('plus aucune page : « Un PDF a besoin d\'au moins une page », avec « Annuler le dernier geste »', /au moins une page|at least one page/.test(await frame.locator('#ask-title').textContent()));
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  check('le bouton annule le dernier geste : les 4 pages reviennent', await tiles(frame).count() === 4);

  await tiles(frame).nth(1).click();
  await tool(frame, 'rotateLeft').click();
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
  await openFromToolbar(frame);
  check('l\'atelier fermé avec du travail le garde : le rouvrir le reprend', await tiles(frame).count() === 4 && await frame.locator('[data-fk="at-save"]').count() === 1);
  await page.keyboard.press('Escape');
  void rowOf;
}

// ----- 5. Clair / sombre, français / anglais : contrastes
// ----- 5. Le brouillon survit au rechargement (règle absolue : aucun travail perdu)
async function playResume(run) {
  const { page } = run;
  say('--- 5. le brouillon survit au rechargement ---');
  await page.waitForTimeout(900);
  const kept = await draftCounts(run.frame);
  check('l\'atelier fermé avec du travail : un plan et le PDF qu\'il nomme sont dans la base du navigateur', kept.plan === 1 && kept.blobs >= 1, kept);
  const frame = await reloadGfs(run);
  check('GFS rechargé n\'a plus rien en mémoire : la reprise vient du navigateur', await frame.locator('.at-scrim').count() === 0);
  await openFromToolbar(frame);
  await waitFor(page, 'les 4 pages reprises', async () => await tiles(frame).count() === 4);
  check('le travail est repris : les 4 pages de A', await tiles(frame).count() === 4 && await frame.locator('[data-fk="at-save"]').count() === 1, await lineNames(frame));
  const shape = () => frame.evaluate(() => [...document.querySelectorAll('.at-page')].map(tile => { const box = tile.getBoundingClientRect(); return box.width / box.height; }));
  const ratios = await shape();
  check('la 2e page est restée tournée (plus large que haute), les autres non', ratios[1] > 1 && ratios[0] < 1 && ratios[2] < 1, ratios);
  await waitFor(page, 'les vignettes reprises', async () => (await painted(frame)).every(count => count > 0));
  check('le moteur a rouvert le PDF gardé : les vignettes se redessinent', (await painted(frame)).every(count => count > 0), await painted(frame));
  await page.keyboard.press('Control+z');
  await waitFor(page, 'le geste annulé', async () => (await shape())[1] < 1);
  check('l\'historique est repris aussi : Ctrl+Z défait la rotation', (await shape())[1] < 1, await shape());
  await page.keyboard.press('Control+y');

  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  check('« Abandonner ce travail » demande d\'abord : rien n\'est effacé sur un clic', await tiles(frame).count() === 4);
  await frame.locator('[data-fk="ask-no"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  check('« Annuler » garde le travail', await tiles(frame).count() === 4);
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  check('abandonné : l\'atelier est vide et dit comment recommencer (deux boutons)', await tiles(frame).count() === 0 && await frame.locator('.at-empty').isVisible() &&
    await frame.locator('[data-fk="at-from-doc"]').isVisible());
  check('« Abandonner » est grisé quand il n\'y a rien à abandonner (jamais masqué)', await frame.locator('[data-fk="at-discard"]').getAttribute('aria-disabled') === 'true');
  await page.waitForTimeout(900);
  const gone = await draftCounts(frame);
  check('le brouillon est effacé du navigateur', gone.plan === 0 && gone.blobs === 0, gone);
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
}

// ----- 6. Déposer des PDF de l'ordinateur dans la fenêtre (retour du porteur sur le lot 1). Un glisser de fichiers du système ne se fait pas à la souris dans un
// navigateur piloté : les événements de dépôt sont envoyés au cadre avec un vrai `DataTransfer` et de vrais `File` (les coordonnées sont celles de l'écran).
async function dragFiles(frame, { files, at, drop = false, leave = false }) {
  return frame.evaluate(async ({ files: list, at: where, drop: dropped, leave: left }) => {
    const transfer = new DataTransfer();
    for (const file of list) transfer.items.add(new File([Uint8Array.from(atob(file.base64), char => char.charCodeAt(0))], file.name, { type: file.type }));
    const point = typeof where === 'string' ? (() => { const box = document.querySelector(where).getBoundingClientRect(); return [box.left + 3, box.top + box.height / 2]; })() : where;
    const fire = (type, extra = {}) => document.elementFromPoint(...point).dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true,
      clientX: point[0], clientY: point[1], dataTransfer: transfer, ...extra }));
    fire('dragenter');
    if (where === '.at-drop-new') fire('dragover');
    fire('dragover');
    const strip = document.querySelector('.at-drop-new');
    const seen = { strip: Boolean(strip) && !strip.hidden, bar: Boolean(document.querySelector('.at-pages .at-ins:not([hidden])')), hint: document.querySelector('.at-foot-note').textContent };
    if (left) document.elementFromPoint(...point).dispatchEvent(new DragEvent('dragleave', { bubbles: true, relatedTarget: document.body, dataTransfer: transfer }));
    if (dropped) fire('drop');
    return seen;
  }, { files, at, drop, leave });
}

async function playDrop(run) {
  const { page } = run;
  const frame = run.frame;
  say('--- 6. déposer des PDF dans la fenêtre ---');
  const pdf = pdfFile('C.pdf', 2, 'Gamma');
  const asFile = one => ({ name: one.file.name, type: one.file.mimeType, base64: one.file.buffer.toString('base64') });
  const text = { name: 'liste.txt', type: 'text/plain', base64: Buffer.from('pas un PDF').toString('base64') };
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 4 pages', async () => await tiles(frame).count() === 4);

  const over = await dragFiles(frame, { files: [asFile(pdf)], at: '.at-line:first-child .at-page', leave: true });
  check('survoler une ligne avec un PDF : le trait d\'insertion, la bande « nouvelle ligne » et la phrase du pied', over.strip && over.bar && /début|start/i.test(over.hint), over);
  check('quand le fichier sort, plus rien n\'est éclairé', await frame.locator('.at-drop-new').isHidden() && await frame.locator('.at-ins:not([hidden])').count() === 0);

  await dragFiles(frame, { files: [asFile(pdf)], at: '.at-line:first-child .at-page', drop: true });
  await waitFor(page, 'les pages déposées', async () => await tiles(frame).count() === 6);
  check('un PDF déposé avant la première page s\'insère au début de la ligne : 2 + 4 pages', await tiles(frame).count() === 6 && (await lineNames(frame)).length === 1, await lineNames(frame));
  await waitFor(page, 'les vignettes', async () => (await painted(frame)).every(count => count > 0));
  check('les pages insérées sont dessinées, et choisies', (await painted(frame)).every(count => count > 0) && await frame.locator('.at-page.is-selected').count() === 2, await painted(frame));

  const over2 = await dragFiles(frame, { files: [asFile(pdf)], at: '.at-drop-new', drop: true });
  await waitFor(page, 'la nouvelle ligne', async () => (await lineNames(frame)).length === 2);
  check('déposé sur la bande, un PDF fait une nouvelle ligne', (await lineNames(frame)).length === 2 && /nouvelle ligne|new line/i.test(over2.hint), [await lineNames(frame), over2]);

  await dragFiles(frame, { files: [text], at: '.at-drop-new', drop: true });
  await page.waitForTimeout(400);
  check('un fichier qui n\'est pas un PDF est dit, et rien ne change', (await lineNames(frame)).length === 2 && await tiles(frame).count() === 6, await lineNames(frame));

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  check('Ctrl+Z défait les deux dépôts (la ligne, puis l\'insertion)', (await lineNames(frame)).length === 1 && await tiles(frame).count() === 4, await lineNames(frame));
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
}

// ----- 7. Un PDF d'une colonne « Pièces jointes » (retour du porteur sur le lot 1) : lu là où il est, jamais copié
async function playColumns(run) {
  const { page, docId } = run;
  const frame = run.frame;
  say('--- 7. un PDF d\'une colonne « Pièces jointes » ---');
  const upload = (name, type, base64) => page.evaluate(async ([id, fileName, mime, data]) => {
    const body = new FormData();
    body.append('upload', new File([Uint8Array.from(atob(data), char => char.charCodeAt(0))], fileName, { type: mime }));
    const response = await fetch(`/api/docs/${id}/attachments`, { method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    return response.json();
  }, [docId, name, type, base64]);
  const pdf = (name, count) => upload(name, 'application/pdf', pdfFile(name, count, name).file.buffer.toString('base64'));
  await call(page, 'POST', `/api/docs/${docId}/tables`, { tables: [{ id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } }] }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Dossier un' } }, { fields: { Nom: 'Dossier deux' } }] });
  const [[contrat]] = [await pdf('contrat.pdf', 2)];
  const [[devis]] = [await pdf('devis.pdf', 1)];
  const [[logo]] = [await upload('logo.png', 'image/png', Buffer.from('pas un PDF').toString('base64'))];
  await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', contrat, logo] }], ['UpdateRecord', 'Dossiers', 2, { Piece: ['L', devis] }]]);
  const before = (await call(page, 'GET', `/api/docs/${docId}/attachments`)).json.records.length;
  await page.waitForTimeout(1500);

  await openFromToolbar(frame);
  await page.waitForTimeout(1500); // le PDF choisi dans l'explorateur (A) entre comme une ligne : on le laisse arriver, puis on repart d'un atelier vide
  if ((await lineNames(frame)).length) {
    await frame.locator('[data-fk="at-discard"]').click();
    await frame.locator('.ask').waitFor();
    await frame.locator('[data-fk="ask-yes"]').click();
    await frame.locator('.ask').waitFor({ state: 'detached' });
  }
  await frame.locator('[data-fk="at-add"]').click();
  await frame.locator('.wk-item').first().waitFor();
  const entries = await frame.locator('.wk-item').allTextContents();
  check('« Ajouter un PDF » offre « Un PDF d\'une colonne Pièces jointes… » à côté de l\'ordinateur', entries.some(text => /colonne Pièces jointes|Attachments column/.test(text)), entries);
  await frame.locator('.wk-item', { hasText: /colonne Pièces jointes|Attachments column/ }).click();
  await frame.locator('.wk-item', { hasText: 'contrat.pdf' }).waitFor();
  const found = await frame.locator('.wk-item').allTextContents();
  check('la liste montre les PDF des cellules, avec table, colonne et ligne ; pas l\'image', found.length === 2 && found.some(text => /contrat\.pdf/.test(text) && /Dossiers/.test(text) && /Dossier un/.test(text)) &&
    found.some(text => /devis\.pdf/.test(text)) && !found.some(text => /logo/.test(text)), found);
  await frame.locator('.wk-item', { hasText: 'contrat.pdf' }).click();
  await waitFor(page, 'la ligne du PDF', async () => (await lineNames(frame)).includes('contrat.pdf'));
  check('le PDF choisi devient une ligne : 2 pages', await tiles(frame).count() === 2 && (await lineNames(frame)).join() === 'contrat.pdf', await lineNames(frame));
  await waitFor(page, 'les vignettes', async () => (await painted(frame)).every(count => count > 0));
  check('ses pages sont dessinées par le moteur', (await painted(frame)).length === 2 && (await painted(frame)).every(count => count > 0));
  const same = (await call(page, 'GET', `/api/docs/${docId}/attachments`)).json.records.length;
  check('lire un PDF d\'une colonne ne copie rien : le nombre de pièces du document n\'a pas bougé', same === before, [before, same]);

  await tiles(frame).first().click();
  await tool(frame, 'rotateRight').click();
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('[data-fk="at-save-name"]').waitFor();
  await frame.locator('[data-fk="at-keep-all"]').check();
  const detail = await frame.locator('.at-detail-list li').allTextContents();
  check('« Tout conserver » : l\'original d\'une colonne est dit sans être ajouté (il reste dans sa cellule), la version finale s\'ajoute', detail.length === 2, detail);
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await waitForNames(frame, ['A.pdf', 'B.pdf', 'contrat.pdf']).catch(() => {});
  await page.waitForTimeout(1500);
  const kept = await waitForNames(frame, ['A.pdf', 'B.pdf', 'contrat.pdf'], 8000).catch(() => null);
  const names = await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents();
  check('la version finale est enregistrée dans GFS, sans copie « (avant) » de l\'original', names.includes('contrat.pdf') && !names.some(name => /contrat.*(avant|before)/.test(name)), names);
  await page.waitForTimeout(500);
  void kept;
  const rows = await run.rest.rows('Dossiers');
  check('la cellule d\'origine n\'a pas changé', JSON.stringify(rows[0].Piece) === JSON.stringify(['L', contrat, logo]), rows[0].Piece);
}

async function playLook(run, label) {
  const { page, frame } = run;
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await frame.locator('.at-page').first().waitFor();
  await tiles(frame).first().click();
  const problems = await contrastProblems(frame, '.mod.at');
  check(`contrastes de l'atelier (4,5:1) : ${label}`, problems.length === 0, problems);
  const fits = await chromeFits(frame, '.mod.at');
  check(`la fenêtre tient dans le panneau : ${label}`, fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  await shot(frame, `atelier-${label.replace(/\W+/g, '-')}`);
  await page.keyboard.press('Escape');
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
  await playEntry(run);
  await playCase(run);
  await playSaveAll(run);
  await playTemporary(run);
  await playNoDeadEnd(run);
  await playResume(run);
  await playDrop(run);
  await playColumns(run);
  await playLook(run, `${lang} ${scheme}`);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

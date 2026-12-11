// Les couleurs de l'Atelier PDF (retour du porteur du 11/12 : « partout pour les couleurs il faut reprendre le code de GFS ; j'ai même pas de blanc » et « ici aussi
// l'option de ne pas avoir de contour »), jouées dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier :
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-couleurs.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le réglage est un bouton qui dit la couleur ; il ouvre le sélecteur de GFS (la palette du kit, du noir au BLANC, « Personnalisé… », « Sans contour »), qui tient dans
//      le panneau, se lit (4,5:1), se referme au clic, à Échap (sans fermer la fenêtre) et au second clic sur le bouton.
//   2. Blanc, « sans contour », « sans remplissage », une couleur libre tapée dans « Personnalisé… » (Appliquer, Annuler, Échap), la phrase d'une forme invisible, la mémoire de
//      l'outil, le texte et le surlignage, la flèche.
//   3. Le PDF enregistré : le fond libre est sur la boîte tracée, SANS contour autour (pas de rouge) ; un contour pris dans la palette est là.
//   4. L'encre de la signature prend aussi le sélecteur.
//   5. Sans le sélecteur du kit (son fichier refusé) : le bouton le dit, la fenêtre reste utilisable.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, StandardFonts, attachmentBytes, rowsByName, atelier, chromeFits, tiles, tool, openFromToolbar, importPdf, drawPdf, geometry, drag, near, boxInPdf,
  sameBox, pickColor } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const ed = frame => frame.locator('.mod.at-ed');
const A4 = [595.28, 841.89];
const NONE = { stroke: lang === 'en' ? 'No outline' : 'Sans contour', fill: lang === 'en' ? 'No fill' : 'Sans remplissage' };

async function makePaper() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage(A4);
  page.drawText('Feuille de couleurs', { x: 50, y: A4[1] - 82, size: 22, font });
  return { name: 'Couleurs.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

// Ce que la fenêtre montre de chaque ajout (sa forme SVG et ses attributs).
const items = frame => frame.evaluate(() => [...document.querySelectorAll('.at-ed-item')].map(group => {
  const visual = group.firstElementChild;
  return { id: group.dataset.id, tag: visual.tagName, attrs: Object.fromEntries([...visual.attributes].map(each => [each.name, each.value])), selected: group.classList.contains('is-selected') };
}));
const label = (frame, key) => fk(frame, key).textContent();
const draftModel = frame => frame.evaluate(() => new Promise(resolve => {
  const request = indexedDB.open('gfs-atelier', 1);
  request.onerror = () => resolve(null);
  request.onsuccess = () => {
    const db = request.result;
    const all = db.transaction('plan').objectStore('plan').getAll();
    all.onsuccess = () => { db.close(); const work = (all.result[0] || {}).work; resolve(work ? work.lines.flatMap(line => line.pages.map(page => page.edits || [])) : null); };
  };
}));

async function openEditor(run) {
  const { page, frame } = run;
  await tiles(frame).nth(0).click();
  await tool(frame, 'edit').click();
  await ed(frame).waitFor();
  await waitFor(page, 'la page est dessinée', async () => await frame.locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
}

// ---------- 1. le bouton et le menu ----------

async function playMenu(run) {
  const { page, frame } = run;
  say('--- 1. le bouton et le menu ---');
  await rowOf(frame, 'Couleurs.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'la page', async () => await tiles(frame).count() === 1);
  await openEditor(run);
  const g = await geometry(frame);
  await fk(frame, 'at-ed-tool-rect').click();
  check('« Contour » et « Remplissage » sont chacun un bouton qui dit sa couleur (le rouge de départ, aucun remplissage), plus de pastilles', await fk(frame, 'at-ed-stroke').count() === 1
    && await fk(frame, 'at-ed-fill').count() === 1 && /#B91C1C/.test(await label(frame, 'at-ed-stroke')) && (await label(frame, 'at-ed-fill')).includes(NONE.fill)
    && await frame.locator('.at-ed-sw').count() === 0, [await label(frame, 'at-ed-stroke'), await label(frame, 'at-ed-fill')]);
  await drag(page, g, [60, 200], [260, 280]);
  await waitFor(page, 'le rectangle', async () => (await items(frame)).length === 1);
  const button = fk(frame, 'at-ed-stroke');
  await button.click();
  const panel = frame.locator('.menu-panel .cp-body');
  await panel.waitFor();
  check('le bouton le dit (aria-expanded), le menu du kit est là : 50 pastilles du noir au blanc, « Personnalisé… », « ' + NONE.stroke + ' »',
    await button.getAttribute('aria-expanded') === 'true' && await panel.locator('.cp-grid .cp-swatch').count() === 50 && await panel.locator('.cp-swatch[data-color="#ffffff"]').count() === 1
    && await panel.locator('.cp-swatch[data-color="#000000"]').count() === 1 && await panel.locator('.cp-custom').count() === 1 && (await panel.locator('.cp-none').textContent()).includes(NONE.stroke));
  const box = await frame.locator('.menu-panel').boundingBox();
  const inside = run.box;
  check('le menu tient dans le panneau de 700 × 400, sans déborder, à la largeur de sa palette (pas de colonne vide à droite)', box.x >= inside.x && box.y >= inside.y
    && box.x + box.width <= inside.x + inside.width && box.y + box.height <= inside.y + inside.height && box.width < 290, [box, inside]);
  check('le rouge pris (#b91c1c) est la seule pastille marquée de la palette, le clavier est dans le menu', await panel.locator('.cp-swatch.is-active').count() === 1
    && await panel.locator('.cp-swatch.is-active').getAttribute('data-color') === '#b91c1c' && await frame.evaluate(() => Boolean(document.activeElement.closest('.cp-body'))));
  const problems = await contrastProblems(frame, '.menu-panel');
  check('contrastes du menu (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-couleurs-menu-${lang}-${scheme}`);
  await button.click();
  await panel.waitFor({ state: 'detached' });
  check('un second clic sur le bouton referme le menu', await button.getAttribute('aria-expanded') === 'false' && await ed(frame).isVisible());
  // au clavier : Entrée ouvre, les flèches vont d'une pastille à l'autre, Échap referme le menu SEUL et rend le clavier au bouton
  await button.focus();
  await page.keyboard.press('Enter');
  await panel.waitFor();
  check('Entrée sur le bouton ouvre le menu, le clavier est sur une pastille', await frame.evaluate(() => document.activeElement.classList.contains('cp-swatch')));
  const first = await frame.evaluate(() => document.activeElement.dataset.color);
  await page.keyboard.press('ArrowRight');
  check('une flèche passe à la pastille voisine', await frame.evaluate(() => document.activeElement.dataset.color) !== first);
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'detached' });
  check('Échap referme le menu seul : la fenêtre reste ouverte et le clavier revient sur le bouton, rien n\'a changé',
    await ed(frame).isVisible() && await frame.evaluate(() => document.activeElement.dataset.fk) === 'at-ed-stroke' && /#B91C1C/.test(await label(frame, 'at-ed-stroke')));
  await page.keyboard.press('Enter');
  await panel.waitFor();
  await page.mouse.click(run.box.x + 4, run.box.y + run.box.height - 4);
  await panel.waitFor({ state: 'detached' });
  check('un clic ailleurs referme le menu sans rien choisir, la fenêtre reste', await ed(frame).isVisible() && /#B91C1C/.test(await label(frame, 'at-ed-stroke')));
}

// ---------- 2. blanc, sans contour, couleur libre ----------

async function playChoices(run) {
  const { page, frame } = run;
  say('--- 2. blanc, sans contour, couleur libre ---');
  await pickColor(frame, 'at-ed-stroke', '#ffffff');
  let list = await items(frame);
  check('le BLANC se prend pour le contour : le bouton dit #FFFFFF, la forme aussi', list[0].attrs.stroke === '#ffffff' && /#FFFFFF/.test(await label(frame, 'at-ed-stroke')), list[0].attrs);
  check('le menu s\'est refermé et le clavier est revenu sur le bouton', await frame.locator('.menu-panel').count() === 0 && await frame.evaluate(() => document.activeElement.dataset.fk) === 'at-ed-stroke');
  await pickColor(frame, 'at-ed-stroke', null);
  list = await items(frame);
  check('« ' + NONE.stroke + ' » : la forme n\'a plus de contour et le bouton le dit', list[0].attrs.stroke === 'none' && (await label(frame, 'at-ed-stroke')).includes(NONE.stroke), list[0].attrs);
  const note = frame.locator('.at-ed-invisible');
  check('sans contour ni remplissage, la fenêtre dit que la forme ne se voit pas (elle reste choisie, rien n\'est refusé)', await note.isVisible() && (await note.textContent()).length > 20
    && (await items(frame))[0].selected, await note.textContent());
  // une couleur libre, tapée dans « Personnalisé… »
  await fk(frame, 'at-ed-fill').click();
  const panel = frame.locator('.menu-panel .cp-body');
  await panel.waitFor();
  check('le bouton « ' + NONE.fill + ' » est marqué (rien n\'est pris), « Personnalisé… » ne l\'est pas', await panel.locator('.cp-none.is-active').count() === 1 && await panel.locator('.cp-custom.is-active').count() === 0);
  await panel.locator('.cp-custom').click();
  const custom = frame.locator('.mod.th-edit');
  await custom.waitFor();
  check('« Personnalisé… » ouvre la fenêtre de la couleur par-dessus celle de la page, le clavier est sur le code', await ed(frame).count() === 1 && await frame.evaluate(() => document.activeElement.classList.contains('cp-hex')));
  const fits = await chromeFits(frame, '.mod.th-edit');
  check('la fenêtre de la couleur tient dans le panneau', fits.inPanel && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.th-edit');
  check('contrastes de la fenêtre de la couleur (4,5:1)', problems.length === 0, problems);
  await page.keyboard.press('Escape');
  await custom.waitFor({ state: 'detached' });
  check('Échap ferme la fenêtre de la couleur seule : rien n\'a changé, la fenêtre de la page reste', await ed(frame).isVisible() && (await items(frame))[0].attrs.fill === 'none');
  await fk(frame, 'at-ed-fill').click();
  await panel.waitFor();
  await panel.locator('.cp-custom').click();
  await custom.waitFor();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('#336699');
  await page.keyboard.press('Enter');
  await custom.waitFor({ state: 'detached' });
  list = await items(frame);
  check('une couleur tapée (#336699) devient le remplissage : la forme et le bouton la disent, la phrase de la forme invisible part',
    list[0].attrs.fill === '#336699' && /#336699/i.test(await label(frame, 'at-ed-fill')) && await note.isHidden(), list[0].attrs);
  await fk(frame, 'at-ed-fill').click();
  await panel.waitFor();
  check('la couleur tapée est dans aucune pastille : « Personnalisé… » est marqué', await panel.locator('.cp-custom.is-active').count() === 1);
  await panel.locator('.cp-custom').click();
  await custom.waitFor();
  await frame.locator('[data-fk="tc-cancel"]').click();
  await custom.waitFor({ state: 'detached' });
  check('« Annuler » laisse la couleur', (await items(frame))[0].attrs.fill === '#336699');
  check('le point de retour est celui des gestes : « Annuler » de la fenêtre rend le remplissage', await (async () => {
    await fk(frame, 'at-ed-undo').click();
    return (await items(frame))[0].attrs.fill === 'none';
  })());
  await fk(frame, 'at-ed-redo').click();
  // la mémoire de l'outil : la forme suivante garde « sans contour »
  await fk(frame, 'at-ed-tool-rect').click();
  const g = await geometry(frame);
  await drag(page, g, [300, 200], [400, 260]);
  await waitFor(page, 'la deuxième forme', async () => (await items(frame)).length === 2);
  list = await items(frame);
  check('l\'outil retient « sans contour » et le remplissage pour la forme suivante', list[1].attrs.stroke === 'none' && list[1].attrs.fill === '#336699', list[1].attrs);
  // un contour de la palette (le rouge foncé du kit), pour le PDF
  await pickColor(frame, 'at-ed-stroke', '#b91c1c');
  await pickColor(frame, 'at-ed-fill', null);
  await shot(frame, `atelier-couleurs-fenetre-${lang}-${scheme}`);
  const fitsWindow = await chromeFits(frame, '.mod.at-ed');
  check('la fenêtre « Modifier la page » tient toujours dans le panneau avec ses boutons de couleur', fitsWindow.inPanel && fitsWindow.overflowing.length === 0 && fitsWindow.cut.length === 0, fitsWindow);
  const windowProblems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes de la fenêtre (4,5:1)', windowProblems.length === 0, windowProblems);
  // le texte, le surlignage, la flèche
  await fk(frame, 'at-ed-tool-text').click();
  await page.mouse.click(...g.at(60, 330));
  await waitFor(page, 'le champ de frappe', async () => await frame.locator('.at-ed-field:not([hidden])').count() === 1);
  await page.keyboard.type('Blanc');
  await page.keyboard.press('Escape');
  check('le texte n\'a pas de « sans couleur » : son menu n\'a pas ce bouton, mais le blanc y est', await (async () => {
    await fk(frame, 'at-ed-color').click();
    const open = frame.locator('.menu-panel .cp-body');
    await open.waitFor();
    const ok = await open.locator('.cp-none').count() === 0 && await open.locator('.cp-swatch[data-color="#ffffff"]').count() === 1;
    await page.keyboard.press('Escape');
    return ok;
  })());
  await pickColor(frame, 'at-ed-color', '#ffffff');
  const typed = (await items(frame)).find(item => item.tag === 'text');
  check('le texte prend le blanc', typed.attrs.fill === '#ffffff' && /#FFFFFF/.test(await label(frame, 'at-ed-color')), typed.attrs);
  await fk(frame, 'at-ed-tool-hilite').click();
  check('le surlignage propose la palette entière (il n\'avait que quatre teintes)', await (async () => {
    await fk(frame, 'at-ed-color').click();
    const open = frame.locator('.menu-panel .cp-body');
    await open.waitFor();
    const count = await open.locator('.cp-grid .cp-swatch').count();
    await page.keyboard.press('Escape');
    return count === 50;
  })());
  await pickColor(frame, 'at-ed-color', '#5eead4');
  await fk(frame, 'at-ed-tool-arrow').click();
  check('la flèche : une couleur, une épaisseur, la pointe (son menu n\'a pas « sans couleur »)', await fk(frame, 'at-ed-color').count() === 1 && await fk(frame, 'at-ed-width-thick').count() === 1);
  await fk(frame, 'at-ed-done').click();
  await ed(frame).waitFor({ state: 'detached' });
}

// ---------- 3. le PDF enregistré ----------

async function playSaved(run) {
  const { page, frame } = run;
  say('--- 3. le PDF enregistré ---');
  await page.waitForTimeout(1200); // le brouillon s'écrit 400 ms après le dernier geste
  const model = await draftModel(frame);
  const rects = model[0].filter(edit => edit.k === 'rect');
  const free = rects.find(edit => edit.fill === '#336699' && edit.stroke === '');
  const red = rects.find(edit => edit.stroke === '#b91c1c' && edit.fill === '');
  check('le brouillon garde les deux formes : « sans contour » (\'\') et le contour de la palette', Boolean(free) && Boolean(red), rects);
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  await frame.locator('[data-fk="at-save-name"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Couleurs-modifie.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 120000 });
  await atelier(frame).waitFor({ state: 'detached', timeout: 20000 });
  await waitForNames(frame, ['Couleurs-modifie.pdf', 'Couleurs.pdf']);
  const rows = await rowsByName(run);
  const saved = await attachmentBytes(run, rows['Couleurs-modifie.pdf'].Content[1]);
  const png = drawPdf(saved, 1);
  const filled = boxInPdf(png, '#336699');
  check('le fond libre (#336699) est dans le PDF, exactement sur la boîte tracée : rien autour, il n\'a pas de contour', sameBox(filled.box, [free.x, free.y, free.x + free.w, free.y + free.h], 2),
    [filled.box, free]);
  const beside = [Math.floor(free.x - 6), Math.floor(free.y - 6), Math.ceil(free.x + free.w + 6), Math.ceil(free.y + free.h + 6)];
  check('aucun rouge autour du fond libre : le contour de départ n\'a pas été écrit', boxInPdf(png, '#b91c1c', beside).n === 0, beside);
  const outline = boxInPdf(png, '#b91c1c');
  const around = [red.x - red.width / 2, red.y - red.width / 2, red.x + red.w + red.width / 2, red.y + red.h + red.width / 2];
  check('le contour pris dans la palette (#b91c1c) est dans le PDF, sans remplissage, sur la boîte tracée', sameBox(outline.box, around, 2.5), [outline.box, around]);
  check('le PDF d\'origine n\'a aucune de ces couleurs', boxInPdf(drawPdf(run.file.buffer, 1), '#336699').n === 0);
}

// ---------- 4. l'encre de la signature ----------

async function playSignature(run) {
  const { page, frame } = run;
  say('--- 4. l\'encre de la signature ---');
  await rowOf(frame, 'Couleurs.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'la page', async () => await tiles(frame).count() === 1);
  await openEditor(run);
  await fk(frame, 'at-ed-act-signature').click();
  await frame.locator('.mod.at-sg').waitFor();
  check('l\'encre est un bouton du même sélecteur (noir au départ), plus deux pastilles', await frame.locator('.at-sg-inks .at-ed-sw').count() === 0 && /#000000/i.test(await label(frame, 'at-sg-ink')));
  const padBox = await fk(frame, 'at-sg-pad').boundingBox();
  await page.mouse.move(padBox.x + 0.2 * padBox.width, padBox.y + 0.5 * padBox.height);
  await page.mouse.down();
  await page.mouse.move(padBox.x + 0.5 * padBox.width, padBox.y + 0.3 * padBox.height, { steps: 4 });
  await page.mouse.move(padBox.x + 0.8 * padBox.width, padBox.y + 0.6 * padBox.height, { steps: 4 });
  await page.mouse.up();
  await pickColor(frame, 'at-sg-ink', '#15803d');
  const seen = await fk(frame, 'at-sg-pad').evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] === 255) return [data[i - 3], data[i - 2], data[i - 1]];
    return null;
  });
  check('l\'encre verte (#15803d) est prise : le trait déjà dessiné est repeint', JSON.stringify(seen) === JSON.stringify([0x15, 0x80, 0x3d]) && /#15803D/i.test(await label(frame, 'at-sg-ink')), seen);
  const fits = await chromeFits(frame, '.mod.at-sg');
  check('la fenêtre de la signature tient toujours dans le panneau', fits.inPanel && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at-sg');
  check('contrastes de la fenêtre de la signature (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-couleurs-signature-${lang}-${scheme}`);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.at-sg').waitFor({ state: 'detached' });
}

// ---------- 5. sans le sélecteur du kit ----------

async function playMissing(browser, server) {
  say('--- 5. sans le sélecteur du kit ---');
  const context = await newContext(browser, server, { colorScheme: scheme });
  await context.route(/\/kit\/js\/color-palette\.js/, route => route.abort());
  const lost = await openGfs(context, { lang });
  lost.file = await makePaper();
  await importPdf(lost.page, lost.frame, lost.file);
  await lost.frame.locator('.mod.ask').waitFor();
  await lost.frame.locator('[data-fk="ask-yes"]').click();
  await waitForNames(lost.frame, ['Couleurs.pdf']);
  const { page, frame } = lost;
  await rowOf(frame, 'Couleurs.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'la page', async () => await tiles(frame).count() === 1);
  await openEditor(lost);
  const g = await geometry(frame);
  await fk(frame, 'at-ed-tool-rect').click();
  await drag(page, g, [60, 200], [260, 280]);
  await waitFor(page, 'le rectangle', async () => (await items(frame)).length === 1);
  await fk(frame, 'at-ed-stroke').click();
  await frame.locator('.at-ed-miss:visible').waitFor();
  check('le sélecteur ne se charge pas : le bouton le dit (pas d\'impasse muette), aucun menu, la fenêtre reste ouverte', (await frame.locator('.at-ed-miss:visible').textContent()).length > 20
    && await frame.locator('.menu-panel').count() === 0 && await ed(frame).isVisible());
  await fk(frame, 'at-ed-width-thick').click();
  check('le reste des réglages marche (l\'épaisseur)', (await items(frame))[0].attrs['stroke-width'] === '4');
  const unexpected = lost.problems.filter(problem => !/sélecteur de couleur du kit|color-palette|Failed to load|net::ERR/.test(problem) && !lost.allow.some(known => known.test(problem)));
  check('seul le refus du fichier est dit dans la console', unexpected.length === 0, unexpected);
  await context.close();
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
  run.file = await makePaper();
  await importPdf(run.page, run.frame, run.file);
  await run.frame.locator('.mod.ask').waitFor();
  await run.frame.locator('[data-fk="ask-yes"]').click();
  check('Couleurs.pdf est dans l\'explorateur', JSON.stringify(await waitForNames(run.frame, ['Couleurs.pdf'])) === '["Couleurs.pdf"]');
  await playMenu(run);
  await playChoices(run);
  await playSaved(run);
  await playSignature(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
  await playMissing(browser, server);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

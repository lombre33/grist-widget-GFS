// Numéros, filigrane, en-tête, pied et informations de l'atelier PDF (lot 2 ; js/atelier/atelier-decor*.js, atelier/moteur.js) joués dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à
// 700 × 400, à la vraie souris et au vrai clavier. L'aperçu est dessiné par le moteur dans son cadre isolé (pdf-lib écrit, pdf.js dessine) : l'essai lit ses pixels ; le PDF enregistré est
// relu ici avec pdf-lib (textes de chaque page, informations).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-decor.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. La fenêtre : tient dans le panneau, contrastes de chaque volet, l'aperçu se dessine ; un champ tapé allume sa section.
//   2. Les repères dans l'aperçu : numéros (place, format), filigrane, en-tête et pied « pas sur la première page », page tournée.
//   3. Les caractères que le PDF n'écrit pas sont dits ; « Terminé » garde tout ; « Annuler » défait la séance d'un coup.
//   4. Le brouillon survit au rechargement avec les repères ; le PDF enregistré porte les textes, la date, le titre, l'auteur.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, attachmentBytes, rowsByName, atelier, chromeFits, tiles, tool, reloadGfs, openFromToolbar, drawnTexts, ink, seed } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const dc = frame => frame.locator('.mod.at-decor');
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const tab = (frame, id) => fk(frame, `at-dc-tab-${id}`);

// Les zones de l'aperçu (fractions de la page vue) : les coins et les bords où les repères se posent.
const ZONE = {
  bottomCenter: [0.38, 0.93, 0.62, 0.985], bottomRight: [0.7, 0.93, 0.96, 0.985], bottomLeft: [0.04, 0.93, 0.3, 0.985], topCenter: [0.3, 0.015, 0.7, 0.07],
  middle: [0.2, 0.35, 0.8, 0.65],
};

// Saisie au vrai clavier : le champ est choisi à la souris, son texte remplacé.
async function typeInto(page, locator, text) {
  await locator.click();
  await page.keyboard.press('Control+a');
  if (text) await page.keyboard.type(text); else await page.keyboard.press('Delete');
}

// L'aperçu est à jour quand `test` le dit (il se redessine un instant après le dernier réglage).
const preview = (page, label, test) => waitFor(page, label, test, 30000);

async function openDecor(run) {
  const { frame } = run;
  await tool(frame, 'decor').click();
  await dc(frame).waitFor();
  await frame.locator('.at-dc-canvas:not([hidden])').waitFor({ timeout: 30000 }).catch(async error => {
    say('L\'aperçu ne s\'est pas dessiné :', await frame.locator('.at-dc-msg').textContent(), run.problems.slice(-4));
    throw error;
  });
}

// ----- 1. La fenêtre
async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre ---');
  await rowOf(frame, 'A.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 4 pages', async () => await tiles(frame).count() === 4);
  check('l\'outil « Numéros, filigrane, infos » est dans la barre, actif quand il y a un document', await tool(frame, 'decor').getAttribute('aria-disabled') === 'false');
  await tiles(frame).nth(3).click();
  await tool(frame, 'rotateRight').click();
  await openDecor(run);
  check('l\'aperçu se dessine dans la fenêtre (page 1 sur 4)', await fk(frame, 'at-dc-prev').isDisabled() && /1/.test(await frame.locator('.at-dc-where').textContent()));
  const fits = await chromeFits(frame, '.mod.at-decor');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  for (const id of ['numbers', 'watermark', 'frame', 'info']) {
    await tab(frame, id).click();
    const room = await frame.evaluate(() => { const panel = document.querySelector('.at-dc-panel:not([hidden])'); return { scroll: panel.scrollHeight, shown: panel.clientHeight }; });
    check(`le volet « ${id} » tient sans défiler`, room.scroll <= room.shown + 1, room);
    const problems = await contrastProblems(frame, '.mod.at-decor');
    check(`contrastes du volet « ${id} » (4,5:1)`, problems.length === 0, problems);
  }
  await tab(frame, 'numbers').click();
  await shot(frame, `atelier-repères-${lang}-${scheme}`);
  check('rien n\'est écrit tant qu\'on n\'a rien allumé', await ink(frame, ZONE.bottomCenter) === 0 && await ink(frame, ZONE.bottomRight) === 0);
}

// ----- 2. Les repères dans l'aperçu
async function playMarks(run) {
  const { page, frame } = run;
  say('--- 2. les repères dans l\'aperçu ---');
  await fk(frame, 'at-dc-numbers-on').check();
  await preview(page, 'le numéro en bas au centre', async () => await ink(frame, ZONE.bottomCenter) > 0);
  check('numéros allumés : le numéro est en bas au centre (le réglage par défaut)', await ink(frame, ZONE.bottomCenter) > 0);
  await fk(frame, 'at-dc-pos-br').check();
  await preview(page, 'le numéro en bas à droite', async () => await ink(frame, ZONE.bottomRight) > 0);
  check('position « en bas à droite » : le numéro y est, plus au centre', await ink(frame, ZONE.bottomRight) > 0 && await ink(frame, ZONE.bottomCenter) === 0);
  await typeInto(page, fk(frame, 'at-dc-numbers-format'), 'Folio {n} sur {total}');
  const wide = async () => await ink(frame, [0.55, 0.93, 0.96, 0.985]);
  const before = await wide();
  await preview(page, 'le format écrit plus long', async () => await wide() > before);
  check('le format tapé (« Folio {n} sur {total} ») s\'écrit : plus d\'encre que « 1 »', await wide() > before, [before, await wide()]);

  await tab(frame, 'watermark').click();
  check('la section est éteinte avant le premier caractère', !(await fk(frame, 'at-dc-watermark-on').isChecked()) && await ink(frame, ZONE.middle, 245) === 0);
  await typeInto(page, fk(frame, 'at-dc-watermark-text'), 'CONFIDENTIEL');
  check('un texte tapé dans une section éteinte l\'allume', await fk(frame, 'at-dc-watermark-on').isChecked());
  await preview(page, 'le filigrane au milieu', async () => await ink(frame, ZONE.middle, 245) > 0);
  check('le filigrane se dessine au milieu de la page', await ink(frame, ZONE.middle, 245) > 0);
  await fk(frame, 'at-dc-watermark-on').uncheck();
  await preview(page, 'le filigrane éteint', async () => await ink(frame, ZONE.middle, 245) === 0);
  check('éteint, le filigrane disparaît de l\'aperçu mais son texte reste dans le champ', await fk(frame, 'at-dc-watermark-text').inputValue() === 'CONFIDENTIEL');
  await fk(frame, 'at-dc-watermark-on').check();
  await preview(page, 'le filigrane rallumé', async () => await ink(frame, ZONE.middle, 245) > 0);

  await tab(frame, 'frame').click();
  await typeInto(page, fk(frame, 'at-dc-header-center'), 'Rapport {title}');
  await typeInto(page, fk(frame, 'at-dc-footer-left'), '{date}');
  await preview(page, 'l\'en-tête et le pied', async () => await ink(frame, ZONE.topCenter) > 0 && await ink(frame, ZONE.bottomLeft) > 0);
  check('en-tête (au centre) et pied (à gauche) s\'écrivent sur la page 1', await ink(frame, ZONE.topCenter) > 0 && await ink(frame, ZONE.bottomLeft) > 0);
  await fk(frame, 'at-dc-frame-skip').check();
  await preview(page, 'rien sur la première page', async () => await ink(frame, ZONE.topCenter) === 0 && await ink(frame, ZONE.bottomLeft) === 0);
  check('« Pas sur la première page » : ni en-tête ni pied sur la page 1', await ink(frame, ZONE.topCenter) === 0 && await ink(frame, ZONE.bottomLeft) === 0);
  await fk(frame, 'at-dc-next').click();
  await preview(page, 'la page 2', async () => await ink(frame, ZONE.topCenter) > 0);
  check('page 2 : l\'en-tête et le pied y sont, et le compteur dit « 2 »', await ink(frame, ZONE.bottomLeft) > 0 && /2/.test(await frame.locator('.at-dc-where').textContent()));
  await fk(frame, 'at-dc-next').click();
  await fk(frame, 'at-dc-next').click();
  await preview(page, 'la page 4 tournée', async () => (await frame.evaluate(() => { const canvas = document.querySelector('.at-dc-canvas'); return canvas.width > canvas.height; })));
  check('page 4 (tournée d\'un quart de tour) : l\'aperçu est en largeur et le numéro est en bas à droite de ce qu\'on voit', await ink(frame, [0.72, 0.9, 0.97, 0.99]) > 0
    && await ink(frame, [0.03, 0.01, 0.3, 0.1]) === 0);
  check('« Page suivante » est grisé sur la dernière page (jamais masqué)', await fk(frame, 'at-dc-next').isDisabled());
  for (let i = 0; i < 3; i++) await fk(frame, 'at-dc-prev').click();
}

// ----- 3. Les caractères, « Terminé », « Annuler »
async function playClose(run) {
  const { page, frame } = run;
  say('--- 3. fermer et annuler ---');
  await typeInto(page, fk(frame, 'at-dc-footer-right'), '≈');
  await waitFor(page, 'l\'avertissement', async () => /≈/.test(await frame.locator('.at-dc-warn').textContent()));
  check('un caractère que le PDF n\'écrit pas est dit tout de suite', /≈/.test(await frame.locator('.at-dc-warn').textContent()), await frame.locator('.at-dc-warn').textContent());
  await typeInto(page, fk(frame, 'at-dc-footer-right'), '');
  await waitFor(page, 'l\'avertissement disparu', async () => (await frame.locator('.at-dc-warn').textContent()) === '');
  await tab(frame, 'info').click();
  await typeInto(page, fk(frame, 'at-dc-info-title'), 'Bilan annuel');
  await typeInto(page, fk(frame, 'at-dc-info-author'), 'Équipe test');
  await typeInto(page, fk(frame, 'at-dc-info-subject'), 'Essai');
  await typeInto(page, fk(frame, 'at-dc-info-keywords'), 'alpha, beta');
  check('les informations ne s\'allument pas : elles n\'ont pas de case, elles s\'écrivent dès qu\'on les remplit', await frame.locator('[data-fk="at-dc-info-on"]').count() === 0);
  await fk(frame, 'at-dc-done').click();
  await dc(frame).waitFor({ state: 'detached' });
  const badge = frame.locator('.at-line .at-badge.is-soft');
  check('la ligne dit ce qu\'elle porte : un repère « Repères / Marks », avec le détail dans son titre', await badge.isVisible() && /numéros|numbers/.test(await badge.getAttribute('title')) && /filigrane|watermark/.test(await badge.getAttribute('title')),
    await badge.getAttribute('title'));
  await frame.locator('[data-fk="at-undo"]').click();
  await waitFor(page, 'le geste annulé', async () => !(await badge.isVisible()));
  check('« Annuler » défait toute la séance de réglages d\'un coup', !(await badge.isVisible()));
  await frame.locator('[data-fk="at-redo"]').click();
  await waitFor(page, 'le geste rétabli', async () => await badge.isVisible());
  await openDecor(run);
  check('rouverte, la fenêtre retrouve tout ce qui a été tapé', await fk(frame, 'at-dc-info-title').count() === 1 && await (async () => {
    await tab(frame, 'info').click();
    return await fk(frame, 'at-dc-info-title').inputValue() === 'Bilan annuel';
  })());
  await page.keyboard.press('Escape');
  await dc(frame).waitFor({ state: 'detached' });
  check('Échap ferme la fenêtre sans rien défaire', await badge.isVisible());
}

// ----- 4. Le brouillon, le PDF enregistré
async function playSave(run) {
  const { page, frame } = run;
  say('--- 4. le brouillon et le PDF enregistré ---');
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
  const reloaded = await reloadGfs(run);
  await openFromToolbar(reloaded);
  await waitFor(page, 'les 4 pages reprises', async () => await tiles(reloaded).count() === 4);
  check('rechargé : la ligne porte encore ses repères', await reloaded.locator('.at-line .at-badge.is-soft').isVisible());
  await openDecor({ ...run, frame: reloaded });
  await tab(reloaded, 'frame').click();
  check('et la fenêtre retrouve les textes tapés avant le rechargement', await fk(reloaded, 'at-dc-header-center').inputValue() === 'Rapport {title}'
    && await fk(reloaded, 'at-dc-footer-left').inputValue() === '{date}');
  await page.keyboard.press('Escape');
  await dc(reloaded).waitFor({ state: 'detached' });

  await reloaded.locator('[data-fk="at-save"]').click();
  await reloaded.locator('.at-save').waitFor();
  await typeInto(page, reloaded.locator('[data-fk="at-save-name"]'), 'Rapport.pdf');
  await reloaded.locator('[data-fk="at-save-confirm"]').click();
  await reloaded.locator('.at-save').waitFor({ state: 'detached', timeout: 60000 });
  await atelier(reloaded).waitFor({ state: 'detached', timeout: 20000 });
  check('Rapport.pdf est dans l\'explorateur', (await waitForNames(reloaded, ['A.pdf', 'B.pdf', 'Rapport.pdf'])).includes('Rapport.pdf'));
  const rows = await rowsByName({ ...run, frame: reloaded });
  const bytes = await attachmentBytes(run, rows['Rapport.pdf'].Content[1]);
  const shown = await drawnTexts(bytes);
  // La date suit la culture que la personne a choisie dans GFS (« 8 décembre 2026 », « 8 December 2026 », « December 8, 2026 ») : le mois et l'année la reconnaissent.
  const dated = texts => texts.some(text => /(décembre|December)/.test(text) && new RegExp(String(new Date().getFullYear())).test(text));
  check('page 1 : « Folio 1 sur 4 » et le filigrane, ni en-tête ni pied (pas sur la première page)', shown[0].includes('Folio 1 sur 4') && shown[0].includes('CONFIDENTIEL')
    && !shown[0].includes('Rapport Bilan annuel') && !dated(shown[0]), shown[0]);
  check('page 2 : « Folio 2 sur 4 », l\'en-tête avec le titre, le pied avec la date, le filigrane', shown[1].includes('Folio 2 sur 4') && shown[1].includes('Rapport Bilan annuel') && dated(shown[1])
    && shown[1].includes('CONFIDENTIEL'), shown[1]);
  check('page 4 : « Folio 4 sur 4 » (la page tournée garde ses repères)', shown[3].includes('Folio 4 sur 4'), shown[3]);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  check('les informations du PDF : titre, auteur, sujet, mots-clés ; le producteur est la suite', doc.getTitle() === 'Bilan annuel' && doc.getAuthor() === 'Équipe test' && doc.getSubject() === 'Essai'
    && /alpha/.test(doc.getKeywords()) && /beta/.test(doc.getKeywords()) && doc.getProducer() === 'GFS', [doc.getTitle(), doc.getAuthor(), doc.getSubject(), doc.getKeywords(), doc.getProducer()]);
  check('la page 4 est restée tournée d\'un quart de tour', doc.getPages()[3].getRotation().angle === 90 && doc.getPages()[0].getRotation().angle === 0);
  const original = await attachmentBytes(run, rows['A.pdf'].Content[1]);
  check('A.pdf n\'a pas bougé (les repères vont dans une copie, jamais sur l\'original)', original.length === run.a.size);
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
  await playWindow(run);
  await playMarks(run);
  await playClose(run);
  await playSave(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

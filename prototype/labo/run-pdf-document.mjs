// « Ouvrir comme document dans Publipostage+ » (lot 1, demande du porteur du 11/12 : « ouvrir un PDF en mode document dans PP+ via une conversion qui conserverait un maximum de la mise en page ») avec
// la VRAIE Publipostage+ (le sous-module `prototype/apps/publipostage`, ses bibliothèques rendues par le miroir local des CDN), dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la
// vraie souris et au vrai clavier. Le moteur de l'atelier (cadre isolé, bibliothèque `docx` servie par GFS) écrit le fichier Word ; l'app le reçoit comme un « Importer > Word » et l'ouvre.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-pdf-document.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   Publipostage+ est une app « toujours active » (elle ne se retire pas) : le grisé de l'article (app absente) ne se joue donc pas ici, il est dans `test/atelier-document.test.mjs`.
//   2. L'article est actif, juste après « Atelier PDF » ; le clic dit « Conversion de … », puis l'app s'ouvre sur le document, qui porte le texte du PDF (titres, trois pages) et son nom, avec la phrase
//      « Word importé. » ; l'app le range d'elle-même sous le nom du PDF (une ligne de plus dans ses modèles) ; GFS n'écrit rien dans le document.
//   3. Un scan (aucun texte) : la fenêtre dit pourquoi et son bouton ouvre le PDF dans l'Atelier PDF (jamais d'impasse) ; « Fermer » ne fait rien de plus.
//   4. Un PDF qui ressemble à une présentation : la fenêtre de compte rendu dit ce qui se perd ; « Annuler » n'ouvre rien, « Ouvrir quand même » ouvre le document.
//   (Une pièce jointe de Grist suit le même geste : ses octets viennent de `attachments.download` ; elle est essayée en code, `test/atelier-document.test.mjs`, pas encore dans le vrai serveur.)
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { pageTitle, ACCENTED_LINE } from './pdf-fixture.mjs';
import { seedFiles } from './seed.mjs';
import { apply } from './lab-rest.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { PAGE_PORT, openGfs, importPdf, pdfFile, waitForToast, shot, rowOf, openRowMenu, contrastProblems, windowFits, waitFor } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const APP = 'Publipostage+';
const MODELS = 'Publipostage_Templates'; // les noms anglais, le cas normal depuis la 104 de l'app : sans eux, elle pose d'abord sa question « Mise à jour des noms de vos tables »
const ITEM = new RegExp(`^${t('pdoc.menu', { app: APP }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const WORD_STATUS = lang === 'fr' ? /Word importé\./ : /Word imported\./;

// Un PDF écrit à la main : des pages de `w` × `h` points, dont les flux sont `contents` (Helvetica en F1). Sans texte, c'est un scan ; avec peu de mots sur des pages larges, une présentation.
function handPdf({ w, h, contents }) {
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = text => { const bytes = Buffer.from(text, 'latin1'); parts.push(bytes); length += bytes.length; };
  const object = (number, body) => { offsets[number] = length; push(`${number} 0 obj\n${body}\nendobj\n`); };
  push('%PDF-1.4\n%âãÏÓ\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Kids [${contents.map((_, index) => `${4 + index * 2} 0 R`).join(' ')}] /Count ${contents.length} >>`);
  object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  contents.forEach((content, index) => {
    object(4 + index * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`);
    object(5 + index * 2, `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  });
  const count = 4 + contents.length * 2;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1, count).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}
const SCAN = { name: 'Scan.pdf', mimeType: 'application/pdf', buffer: handPdf({ w: 595, h: 842, contents: ['0.8 g 60 60 470 700 re f'] }) };
const SLIDES = { name: 'Diaporama.pdf', mimeType: 'application/pdf', buffer: handPdf({ w: 842, h: 595, contents: [
  'BT /F1 40 Tf 60 300 Td (Bilan de la session) Tj ET\nBT /F1 20 Tf 60 250 Td (Trois points cles) Tj ET',
  'BT /F1 40 Tf 60 300 Td (Prochaines etapes) Tj ET\nBT /F1 20 Tf 60 250 Td (Un calendrier simple) Tj ET'] }) };

const appFrame = page => page.frames().find(each => /\/prototype\/apps\/publipostage\//.test(each.url()) && !each.isDetached());
// Ce que la personne voit dans l'app : le texte du document, ses titres, son nom, sa phrase d'état.
const shown = page => { const app = appFrame(page); return app ? app.evaluate(() => ({ text: document.querySelector('.ProseMirror').textContent, status: document.getElementById('status-msg').textContent,
  name: document.getElementById('template-name').value, headings: Array.from(document.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3')).map(node => node.textContent) })).catch(() => null) : Promise.resolve(null); };
const menuItems = frame => frame.locator('.menu .menu-item').evaluateAll(nodes => nodes.map(node => ({ label: node.querySelector('.menu-label').textContent, greyed: node.getAttribute('aria-disabled') === 'true' })));
const documentItem = frame => frame.locator('.menu .menu-item', { hasText: ITEM });
const ask = frame => frame.locator('.mod.ask');
const snapshot = async run => ({ models: (await run.rest.rows(MODELS)).map(row => ({ id: row.id, name: row.Name, content: row.Content, type: row.TemplateType })), files: JSON.stringify((await run.rest.rows('GFS_Files')).map(row => [row.id, row.Name])) });
// Le GFS qui repart : l'app ouverte revient d'elle-même, l'explorateur se rouvre à la main (le bouton « Fichiers » du bandeau).
async function toExplorer(run) {
  run.frame = await reloadGfs(run);
  // Le rangement de GFS (favoris, dossiers) demande son accord pour créer sa table, une fois : la personne l'accorde.
  if (await run.frame.locator('.mod.ask').count()) await run.frame.locator('[data-fk="ask-yes"]').click();
  await run.page.waitForTimeout(600);
  if (!(await run.frame.locator('.ex').isVisible().catch(() => false))) await run.frame.locator('#floater-files').click({ timeout: 8000 }).catch(() => {});
  await run.frame.locator('.ex').waitFor();
}

async function prepare(run) {
  const { page } = run;
  say('--- 0. les documents de l\'essai ---');
  await seedFiles(run.frame, { english: true });
  await apply(run, [['AddTable', 'Publipostage_TableLinks', [{ id: 'TargetTable', type: 'Text' }, { id: 'Mode', type: 'Text' }, { id: 'TargetColumn', type: 'Text' }, { id: 'SourceColumn', type: 'Text' },
    { id: 'SourceTable', type: 'Text' }]]]);
  run.frame = await reloadGfs(run);
  const { frame } = run;
  run.facture = pdfFile('Facture.pdf', 3, 'Facture');
  await importPdf(page, frame, run.facture.file);
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitFor(page, 'Facture.pdf est listé', async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes('Facture.pdf'));
  for (const file of [SCAN, SLIDES]) {
    await importPdf(page, frame, file);
    await waitFor(page, `${file.name} est listé`, async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes(file.name));
  }
  check('Facture.pdf, Scan.pdf et Diaporama.pdf sont dans l\'explorateur', true, await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents());
}

// ----- 2. L'app prête : la conversion, l'ouverture
async function playConvert(run) {
  const { page, frame } = run;
  say('--- 2. un PDF de trois pages devient un document ---');
  const before = await snapshot(run);
  await openRowMenu(frame, 'Facture.pdf');
  const items = await menuItems(frame);
  const at = items.findIndex(item => item.label === t('at.menu'));
  check('l\'article est actif, juste après « Atelier PDF »', at >= 0 && ITEM.test(items[at + 1].label) && !items[at + 1].greyed, items);
  const overflow = await contrastProblems(frame, '.menu');
  check('le menu tient en clair comme en sombre (contraste 4,5:1)', overflow.length === 0, overflow);
  await shot(frame, 'document-2-menu');
  await documentItem(frame).click();
  const said = await waitForToast(frame, /Conversion|Converting/, 30000);
  check('« Conversion de « Facture.pdf » en document… » se dit pendant le travail', said === t('pdoc.converting', { name: 'Facture.pdf' }), said);
  const opened = await waitFor(page, 'l\'app montre le document', async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status); }, Number(process.env.LAB_WAIT_MS) || 120000);
  if (!opened) { const app = appFrame(page); say('  ce que l\'app montre :', app ? await app.evaluate(() => ({ body: document.body.innerText.replace(/\s+/g, ' ').slice(0, 600), dialog: (document.getElementById('pp-dialog-modal') || {}).className })) : 'aucun cadre'); await shot(frame, 'document-attente').catch(() => {}); }
  const seen = await shown(page);
  check('l\'app s\'ouvre sur le document du PDF, qui porte le nom du PDF, avec la phrase « Word importé. »', opened && seen.name === 'Facture' && WORD_STATUS.test(seen.status), seen);
  check('le texte des trois pages y est, accents compris', [1, 2, 3].every(n => seen.text.includes(pageTitle('Facture', n))) && seen.text.includes(ACCENTED_LINE), seen.text.slice(0, 200));
  check('chaque titre de page est un titre du document', [1, 2, 3].every(n => seen.headings.some(title => title.includes(pageTitle('Facture', n)))), seen.headings);
  const element = await appFrame(page).frameElement();
  check('l\'app remplit le panneau de 700 × 400', Math.abs((await element.boundingBox()).width - 700) <= 1 && Math.abs((await element.boundingBox()).height - 400) <= 1, await element.boundingBox());
  await shot(frame, 'document-3-ouvert');
  const after = await snapshot(run);
  const added = after.models.filter(row => !before.models.some(known => known.id === row.id));
  check('l\'app a rangé le document sous le nom du PDF (une ligne de plus, rien d\'autre ne change), GFS n\'a rien écrit',
    added.length === 1 && added[0].name === 'Facture' && added[0].type === 'document' && added[0].content.includes(pageTitle('Facture', 2)) && after.models.length === before.models.length + 1
    && after.files === before.files, [added.map(row => [row.name, row.type, row.content.length]), after.models.length, before.models.length]);
  check('aucune fenêtre ne reste ouverte', (await frame.locator('.mod').count()) === 0, await frame.locator('.mod').count());
}

// ----- 3. Un scan : refus avec son bouton
async function playScan(run) {
  const { page } = run;
  say('--- 3. un scan ---');
  await toExplorer(run);
  const { frame } = run;
  await openRowMenu(frame, 'Scan.pdf');
  await documentItem(frame).click();
  await ask(frame).waitFor({ timeout: 90000 });
  const text = await ask(frame).innerText();
  check('la fenêtre dit qu\'il n\'y a aucun texte à reprendre', text.includes(t('pdoc.fail.notext', { name: 'Scan.pdf' })), text);
  const buttons = await ask(frame).locator('button').allInnerTexts();
  check('deux boutons : « Ouvrir dans l\'Atelier PDF » et « Fermer »', buttons.includes(t('pdoc.fail.atelier')) && buttons.includes(t('at.close')), buttons);
  const fits = await windowFits(frame);
  check('la fenêtre tient dans le panneau de 700 × 400', fits.shown && fits.inPanel && fits.overflowing.length === 0, fits);
  const contrast = await contrastProblems(frame, '.mod.ask');
  check('contraste de 4,5:1 dans la fenêtre', contrast.length === 0, contrast);
  await shot(frame, 'document-4-scan');
  await frame.locator('[data-fk="ask-no"]').click();
  await ask(frame).waitFor({ state: 'detached' });
  check('« Fermer » ne fait rien de plus : l\'explorateur est là, pas d\'atelier', await frame.locator('.ex').isVisible() && (await frame.locator('.mod.at').count()) === 0);
  await openRowMenu(frame, 'Scan.pdf');
  await documentItem(frame).click();
  await ask(frame).waitFor({ timeout: 90000 });
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.at').waitFor({ timeout: 30000 });
  const there = await waitFor(page, 'la ligne du scan', async () => (await frame.locator('.at-line-name').allTextContents()).some(name => name.includes('Scan')));
  check('« Ouvrir dans l\'Atelier PDF » ouvre l\'atelier avec ce PDF', there, await frame.locator('.at-line-name').allTextContents());
  await page.keyboard.press('Escape');
}

// ----- 4. Une présentation : le compte rendu
async function playSlides(run) {
  const { page } = run;
  say('--- 4. un PDF de présentation ---');
  await toExplorer(run);
  const { frame } = run;
  await openRowMenu(frame, 'Diaporama.pdf');
  await documentItem(frame).click();
  await ask(frame).waitFor({ timeout: 90000 });
  const text = await ask(frame).innerText();
  check('la fenêtre « Ouvrir « Diaporama.pdf » comme document » dit que ce PDF ressemble à une présentation', text.includes(t('pdoc.report.title', { name: 'Diaporama.pdf' })) && text.includes(t('pdoc.lost.slides')), text);
  check('elle dit que l\'app dira à son tour ce qu\'elle n\'a pas gardé', text.includes(t('pdoc.report.note', { app: APP })), text);
  const buttons = await ask(frame).locator('button').allInnerTexts();
  check('deux boutons : « Ouvrir quand même » et « Annuler »', buttons.includes(t('pdoc.report.open')) && buttons.includes(t('at.cancel')), buttons);
  const fits = await windowFits(frame);
  check('la fenêtre tient dans le panneau de 700 × 400', fits.shown && fits.inPanel && fits.overflowing.length === 0, fits);
  const contrast = await contrastProblems(frame, '.mod.ask');
  check('contraste de 4,5:1 dans la fenêtre', contrast.length === 0, contrast);
  await shot(frame, 'document-5-compte-rendu');
  await frame.locator('[data-fk="ask-no"]').click();
  await ask(frame).waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  check('« Annuler » n\'ouvre rien : l\'explorateur est toujours là et aucun document « Diaporama » n\'est rangé', await frame.locator('.ex').isVisible()
    && !(await run.rest.rows(MODELS)).some(row => row.Name === 'Diaporama'), await frame.locator('.ex').isVisible());
  await openRowMenu(frame, 'Diaporama.pdf');
  await documentItem(frame).click();
  await ask(frame).waitFor({ timeout: 90000 });
  await frame.locator('[data-fk="ask-yes"]').click();
  const opened = await waitFor(page, 'l\'app montre le document', async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status); }, Number(process.env.LAB_WAIT_MS) || 120000);
  const seen = await shown(page);
  check('« Ouvrir quand même » ouvre le document : le titre de la présentation y est', opened && seen.text.includes('Bilan de la session'), seen);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang, mirrors: true });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playConvert(run);
  await playScan(run);
  await playSlides(run);
  say('Console (tout ce que GFS a dit) :', run.problems.map(problem => problem.slice(0, 300)));
  // Les messages de l'app elle-même (adresse sous /prototype/apps/, son accès REST au serveur du labo) ne sont pas ceux de GFS.
  const unknown = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/\/prototype\/apps\/|\/o\/docs\/api\//.test(problem));
  check('GFS n\'a dit ni erreur ni avertissement inconnu', unknown.length === 0, unknown);
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console :', run.problems.map(problem => problem.slice(0, 400)));
    await shot(run.frame, 'document-erreur').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}

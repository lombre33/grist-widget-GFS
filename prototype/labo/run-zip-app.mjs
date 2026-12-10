// « Télécharger en ZIP » : les documents d'une app dans leur format naturel (décision du porteur du 10/12, option « Word ou Excel d'origine », lot 3 ; contrats 5.4, point 29 ;
// js/broker/fabrication.js `exportFile`, js/explorer/download-assembly.js), joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. La sonde E
// (`labo/sondes/ze-exporte-fichier/`) fait ce que fera Publipostage+ après la consigne 130 : par le VRAI client du kit (`GfsLink.onFabriquer`) elle rend UN de ses documents
// (document -> .docx, grille -> .xlsx, présentation -> .pptx, e-mail -> .eml), sans table ni ligne. GFS la démarre dans un cadre caché, aucune app n'étant ouverte.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-zip-app.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le menu d'un dossier de documents d'app : le ZIP porte chaque document sous son nom et l'extension de son format ; les premiers octets sont ceux du format ; la sonde a reçu
//      des demandes sans table ni ligne, de la part de GFS ; son cadre est caché ; rien n'est écrit dans le document.
//   2. Un choix mêlant un PDF que GFS garde, des documents d'app et un macro-modèle : le macro-modèle reste dehors, la phrase le dit.
//   3. Un choix de deux macro-modèles : l'article est grisé, le clic dit pourquoi, rien ne se télécharge.
//   4. Un document que la sonde refuse et un fichier qui n'est pas du bon format : les autres sont gardés, le panneau dit lequel et pourquoi, trois sorties.
//   5. « Annuler » pendant qu'un document se fabrique : rien ne se télécharge.
//   6. Après 30 s sans demande, le cadre caché est détruit.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, probeDeclares } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { apply } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, pdfFile, importPdf, contrastProblems, shot, waitFor, names, goTo, pressGreyed, toast, waitForToast } from './lab-pdf.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { ME, said, folderRow, fileRow, panel, downloaded, listOf, openMenu, zipItem, closeMenus, pinFirst } from './lab-zip.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const BASE = `http://127.0.0.1:${PAGE_PORT}/prototype/labo/sondes/`;
const ZE_URL = `${BASE}ze-exporte-fichier/`;
const APP = lang === 'en' ? 'Probe E' : 'Sonde E';
const hex = text => Buffer.from(text).toString('hex');
const ZIP_HEAD = hex('PK\x03\x04');
const EML_HEAD = hex('From: Sonde E <so').slice(0, 32);

const DOCUMENTS = [['Courrier', 'document'], ['Budget', 'grille'], ['Atelier', 'presentation'], ['Annonce', 'email'], ['Macro', 'macro'], ['Macro 2', 'macro'], ['Refusé', 'document'],
  ['Faux', 'document'], ['Lent', 'document'], ['Rapport', 'document'], ['Tableau', 'grille']];
const framesOf = page => page.frames().filter(frame => frame.url().startsWith(ZE_URL) && !frame.isDetached());
const seenE = async page => (framesOf(page)[0] ? framesOf(page)[0].evaluate(() => JSON.parse(document.body.dataset.sonde || '{}')) : { demandes: [] });
const snapshot = async run => ({ tables: (await run.rest.tables()).join(), documents: JSON.stringify(await run.rest.rows('SondeZe_Documents')), files: (await run.rest.rows('GFS_Files')).length });
const entry = (zip, name) => zip.entries.find(each => each.name === name);

// ----- 0. Des documents de la sonde E, un PDF gardé par GFS, un dossier « Courriers » (et « Courriers/Archives »)
async function prepare(run) {
  const { page, frame } = run;
  say('--- 0. des documents de la sonde E, un PDF, des dossiers ---');
  const stamp = Math.floor(Date.now() / 1000);
  await apply(run, [['AddTable', 'SondeZe_Documents', [{ id: 'Nom', type: 'Text' }, { id: 'Type', type: 'Text' }, { id: 'DateModif', type: 'DateTime' }]]]);
  await apply(run, [['BulkAddRecord', 'SondeZe_Documents', DOCUMENTS.map(() => null), { Nom: DOCUMENTS.map(each => each[0]), Type: DOCUMENTS.map(each => each[1]),
    DateModif: DOCUMENTS.map((each, at) => stamp - 60 * (at + 1)) }]]);
  const pdf = pdfFile('Facture.pdf', 2, 'Facture compta');
  await importPdf(page, frame, pdf.file);
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitFor(page, 'le PDF est listé', async () => (await names(frame)).includes('Facture.pdf'));
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  await pinFirst(run, 'Facture.pdf');
  const rows = await run.rest.rows('SondeZe_Documents');
  const idOf = name => rows.find(row => row.Nom === name).id;
  const filing = (name, folder) => ['AddRecord', 'GFS_Filing', null, { User: ME, App: 'sonde-ze', File: String(idOf(name)), Folder: folder }];
  const answer = await apply(run, [filing('Courrier', 'Courriers'), filing('Budget', 'Courriers'), filing('Annonce', 'Courriers'), filing('Atelier', 'Courriers/Archives')]);
  check('le rangement est écrit', answer.status === 200, answer.text);
  run.ids = Object.fromEntries(DOCUMENTS.map(([name]) => [name, String(idOf(name))]));
  run.frame = await reloadGfs(run);
  await goTo(run.frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`)).catch(() => {});
  await waitFor(page, 'les documents et le dossier sont listés', async () => (await names(run.frame)).includes('Macro') && await folderRow(run.frame, 'Courriers').count() === 1);
  check('aucune app n\'est ouverte et la sonde E n\'a pas de cadre', framesOf(page).length === 0);
}

// ----- 1. Le menu d'un dossier de documents d'app
async function playFolder(run) {
  const { page, frame } = run;
  say('--- 1. « Télécharger le dossier (ZIP) » : les documents d\'une app, dans leur format ---');
  const before = await snapshot(run);
  await openMenu(frame, folderRow(frame, 'Courriers'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('l\'article est actif : les documents de la sonde E s\'exportent', await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true', await item.count());
  const got = await downloaded(page, () => item.click());
  check('le ZIP s\'appelle comme le dossier : « Courriers.zip »', got.name === 'Courriers.zip', got.name);
  check('chaque document porte son nom et l\'extension de son format, sous-dossier compris', JSON.stringify(listOf(got.zip)) === JSON.stringify(['Courriers/Annonce.eml', 'Courriers/Archives/Atelier.pptx',
    'Courriers/Budget.xlsx', 'Courriers/Courrier.docx']), listOf(got.zip));
  check('Python relit le ZIP sans erreur', got.zip.bad === null, got.zip.bad);
  check('les premiers octets sont ceux du format : trois archives Office, un e-mail', ['Courriers/Archives/Atelier.pptx', 'Courriers/Budget.xlsx', 'Courriers/Courrier.docx']
    .every(name => entry(got.zip, name).head.startsWith(ZIP_HEAD)) && entry(got.zip, 'Courriers/Annonce.eml').head.startsWith(EML_HEAD), got.zip.entries.map(each => [each.name, each.head]));
  const seen = await seenE(page);
  check('la sonde E a reçu quatre demandes de GFS, sans table ni ligne, une par document', seen.demandes.length === 4 && seen.demandes.every(each => each.de.app === 'gfs' && each.table === ''
    && each.lignes.length === 0), seen.demandes);
  check('chaque demande porte le numéro du document, son format naturel et son nom', JSON.stringify(seen.demandes.map(each => [each.modele, each.format, each.nom]).sort()) === JSON.stringify([
    [run.ids.Annonce, 'eml', 'Annonce'], [run.ids.Atelier, 'pptx', 'Atelier'], [run.ids.Budget, 'xlsx', 'Budget'], [run.ids.Courrier, 'docx', 'Courrier']].sort()), seen.demandes);
  check('un seul cadre pour toute la suite, et il est caché', framesOf(page).length === 1 && !(await framesOf(page)[0].frameElement().then(element => element.isVisible())));
  const sentence = await waitForToast(frame, /Courriers\.zip/);
  check('la phrase dit le nom du ZIP', /Courriers\.zip/.test(sentence), sentence);
  check('le panneau a disparu', await panel(frame).isHidden());
  check('rien n\'est écrit dans le document : mêmes tables, mêmes documents', JSON.stringify(await snapshot(run)) === JSON.stringify(before));
}

// ----- 2. Un choix mêlant un PDF, des documents d'app et un macro-modèle
async function playMixed(run) {
  const { page, frame } = run;
  say('--- 2. un choix : un PDF, deux documents, un macro-modèle ---');
  await fileRow(frame, 'Facture.pdf').click();
  for (const name of ['Rapport', 'Tableau', 'Macro']) await fileRow(frame, name).click({ modifiers: ['Control'] });
  await openMenu(frame, fileRow(frame, 'Macro'));
  const item = zipItem(frame, 'zip.menu.choice');
  check('le menu du choix porte « Télécharger en ZIP » avec le nombre (4)', await item.count() === 1 && /\(4\)\s*$/.test(await item.textContent()), await item.allTextContents());
  await shot(frame, 'zip-app-menu');
  const got = await downloaded(page, () => item.click());
  check('le PDF et les deux documents sont dans le ZIP ; le macro-modèle reste dehors', JSON.stringify(listOf(got.zip)) === JSON.stringify(['Facture.pdf', 'Rapport.docx', 'Tableau.xlsx']), listOf(got.zip));
  const sentence = await waitForToast(frame, /\.zip/);
  check('la phrase dit qu\'un document d\'app reste dehors, et pourquoi (son app ne sait pas l\'exporter)', sentence.includes(t('zip.left.apps', { n: 1 })), sentence);
  await page.keyboard.press('Escape');
}

// ----- 3. Rien ne peut entrer : l'article est grisé
async function playGreyed(run) {
  const { page, frame } = run;
  say('--- 3. deux macro-modèles : un article grisé, qui dit pourquoi ---');
  let downloads = 0;
  const count = () => { downloads++; };
  page.on('download', count);
  await fileRow(frame, 'Macro').click();
  await fileRow(frame, 'Macro 2').click({ modifiers: ['Control'] });
  await openMenu(frame, fileRow(frame, 'Macro 2'));
  const item = zipItem(frame, 'zip.menu.choice');
  check('l\'article est là, grisé, avec le nombre (2)', await item.count() === 1 && await item.getAttribute('aria-disabled') === 'true' && /\(2\)/.test(await item.textContent()));
  await pressGreyed(page, item);
  check('le clic dit : rien ne peut entrer, un autre document d\'app s\'ouvre dans son app', await said(frame, t('zip.none')) === t('zip.none'), await toast(frame));
  await page.waitForTimeout(800);
  check('aucun téléchargement n\'est parti, aucune app n\'a démarré', downloads === 0 && framesOf(page).length <= 1, downloads);
  await closeMenus(page, frame);
  await page.keyboard.press('Escape');
  page.off('download', count);
}

// ----- 4. Un document refusé, un fichier faux : les autres sont gardés
async function playFailure(run) {
  const { page, frame } = run;
  say('--- 4. un document refusé et un faux : le panneau dit lequel, trois sorties ---');
  await fileRow(frame, 'Rapport').click();
  for (const name of ['Refusé', 'Faux']) await fileRow(frame, name).click({ modifiers: ['Control'] });
  await openMenu(frame, fileRow(frame, 'Faux'));
  await zipItem(frame, 'zip.menu.choice').click();
  await panel(frame).locator('[data-fk="zip-deliver"]').waitFor({ timeout: 30000 });
  const title = await panel(frame).locator('.dl-title').textContent();
  check('le panneau dit « 1 sur 3 prêt »', new RegExp(`^${t('zip.partial', { ready: 1, n: 3 })}$`).test(title.trim()), title);
  const failed = await panel(frame).locator('.dl-fail').allTextContents();
  check('il nomme les deux documents et dit pourquoi : la phrase de l\'app, et « n\'a pas fabriqué un fichier docx »', failed.length === 2 && failed.some(text => /Refusé/.test(text)
    && text.includes('champs liés à une ligne')) && failed.some(text => /Faux/.test(text) && text.includes(t('fab.err.notFile', { app: APP, format: 'docx' }))), failed);
  check('il offre les trois sorties', await panel(frame).locator('[data-fk="zip-deliver"]').count() === 1 && await panel(frame).locator('[data-fk="zip-retry"]').count() === 1
    && await panel(frame).locator('[data-fk="zip-cancel"]').count() === 1);
  check('son contraste est d\'au moins 4,5:1', (await contrastProblems(frame, '[data-fk="download-panel"]')).length === 0, await contrastProblems(frame, '[data-fk="download-panel"]'));
  await shot(frame, 'zip-app-panne');
  await panel(frame).locator('[data-fk="zip-retry"]').click();
  await panel(frame).locator('[data-fk="zip-deliver"]').waitFor({ timeout: 30000 });
  check('« Réessayer » alors que la sonde refuse encore : le panneau reste avec les mêmes deux documents', (await panel(frame).locator('.dl-fail').allTextContents()).length === 2);
  const partial = await downloaded(page, () => panel(frame).locator('[data-fk="zip-deliver"]').click());
  check('« Télécharger ce qui est prêt » : le ZIP porte « Rapport.docx » seul', JSON.stringify(listOf(partial.zip)) === JSON.stringify(['Rapport.docx']) && partial.zip.bad === null, listOf(partial.zip));
  const sentence = await waitForToast(frame, /\.zip/);
  check('la phrase dit que deux documents n\'ont pas pu être lus', sentence.includes(t('zip.missing', { n: 2 })), sentence);
  await page.keyboard.press('Escape');
}

// ----- 5. « Annuler » pendant qu'un document se fabrique
async function playCancel(run) {
  const { page, frame } = run;
  say('--- 5. « Annuler » pendant la fabrication d\'un document ---');
  let downloads = 0;
  const count = () => { downloads++; };
  page.on('download', count);
  await fileRow(frame, 'Lent').click();
  await fileRow(frame, 'Rapport').click({ modifiers: ['Control'] });
  await openMenu(frame, fileRow(frame, 'Rapport'));
  await zipItem(frame, 'zip.menu.choice').click();
  await panel(frame).waitFor({ state: 'visible', timeout: 10000 });
  await waitFor(page, 'le document en cours est nommé', async () => /^(Lent|Rapport)$/.test((await panel(frame).locator('.dl-current').textContent()).trim()));
  check('le panneau montre une barre et le nom du document en cours', await panel(frame).locator('progress.dl-bar').count() === 1);
  await shot(frame, 'zip-app-panneau');
  await panel(frame).locator('[data-fk="zip-cancel"]').click();
  check('« Annuler » ferme le panneau et le dit', await panel(frame).isHidden() && await said(frame, t('zip.cancelled')) === t('zip.cancelled'), await toast(frame));
  await page.waitForTimeout(3500);
  check('rien ne se télécharge après l\'annulation, même la lecture en route', downloads === 0, downloads);
  page.off('download', count);
  await page.keyboard.press('Escape');
}

// ----- 6. Le cadre caché est détruit après 30 s sans demande
async function playIdle(run) {
  const { page } = run;
  say('--- 6. 30 s sans demande : le cadre caché de la sonde E est détruit ---');
  check('avant : le cadre de la sonde E est encore là', framesOf(page).length === 1, framesOf(page).length);
  await page.waitForTimeout(33000);
  check('après 33 s, il est détruit', framesOf(page).length === 0, framesOf(page).length);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang, probes: ['ze'], patches: [probeDeclares('sonde-ze', { permanente: true })] });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  // Ce que GFS et le kit disent en avertissement quand un document est refusé : la panne que le labo joue exprès.
  run.allow.push(/un fichier du ZIP ne se lit pas/, /\[GfsLink\] fabrication demandée par GFS en échec/);
  await prepare(run);
  await playFolder(run);
  await playMixed(run);
  await playGreyed(run);
  await playFailure(run);
  await playCancel(run);
  await playIdle(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement dans la console (GFS, la sonde E), ni violation de politique', unexpected.length === 0, unexpected.map(problem => problem.slice(0, 600)));
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console (hors le bruit connu) :', run.problems.filter(problem => !run.allow.some(known => known.test(problem))).map(problem => problem.slice(0, 600)));
    await shot(run.frame, 'zip-app-erreur').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}

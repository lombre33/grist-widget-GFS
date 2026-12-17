// Lire un PDF du dossier « Pièces jointes de Grist » (demande du porteur du 08/12 : « au double-clic, juste l'ouvrir » ; réponse « le lire dans Publipostage+ » ;
// js/explorer/pj-folder.js `open`, js/broker/openings.js `readPiece`, contrats 5.4 point 8), joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400,
// à la vraie souris et au vrai clavier. Une app qui sait lire les PDF (la sonde Y, `labo/sondes/y-lire-pdf/`, qui fait ce que fait Publipostage+ avec son extension
// « Lecture de PDF ») reçoit la pièce de GFS ; le labo retire la ligne `lire` du manifeste de Publipostage+ pour mesurer la sonde seule.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-pj-lire.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Avant l'app : « Lire » est le geste d'un PDF, grisé, et dit ce qui manque ; un clic ouvre « Apps et extensions » sur la ligne de l'app ; le double-clic aussi, sans
//      rien télécharger ; « Télécharger » reste dans le menu. Une image se télécharge toujours.
//   2. L'app prête : le double-clic (et Entrée) ouvre la sonde, qui reçoit un vrai `File` (mêmes octets que la pièce du serveur), avec la clé de lecture négative de la
//      pièce, la raison `lire` et aucun fichier d'app ; rien ne part sur l'ordinateur, rien n'est écrit dans le document.
//   3. L'app déjà ouverte reçoit l'appel `ouvrir` (même cadre) pour une autre pièce, avec une autre clé ; la même pièce rouverte garde la même clé.
//   4. « Télécharger » du menu rend la pièce octet pour octet ; une pièce refusée par le serveur dit pourquoi, l'app n'est pas touchée.
//   5. La flèche « précédent » de la barre, depuis la pièce lue dans l'app, ramène au dossier d'où elle vient (Pièces jointes de Grist › Table › Colonne), pas à la
//      racine (retour du porteur, 08/12) ; la liste du clic droit nomme ce dossier ; après un rechargement de la page, la vue rouvre le même dossier.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { serve } from './lab-server.mjs';
import { chromium, say, check, probeDeclares } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, pdfFile, shot, waitFor, goTo, waitForToast, pressGreyed, inOrder, settle, closeModules, contrastProblems } from './lab-pdf.mjs';
import { installApp, setExtension, extensionOn } from './lab-gestes.mjs';
import { upload, PNG, row } from './lab-pj.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const EXTENSION = lang === 'fr' ? 'Lecture de PDF' : 'PDF reading';
const APP = lang === 'fr' ? 'Sonde Y' : 'Probe Y';
const PIECES = /Pièces jointes de Grist|Grist attachments/;
const PROBE_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/labo/sondes/y-lire-pdf/`;
const ACCEPTS = probeDeclares('sonde-y', { ouverture: { lire: true } });
const NO_PUBLIPOSTAGE = { chemin: '/prototype/manifestes/publipostage.json', de: '"lire": [{ "type": "pdf", "extension": "lecture-pdf" }],', vers: '' };
const EXPOSE = { fichier: 'gfs.js', de: 'controller.start().catch(', vers: 'window.__gfs = controller;\ncontroller.start().catch(' };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

const probeFrame = page => page.frames().find(frame => frame.url().startsWith(PROBE_URL) && !frame.isDetached());
const probeSays = page => { const frame = probeFrame(page); return frame ? frame.evaluate(() => JSON.parse(document.body.dataset.sonde || '{}')) : Promise.resolve(null); };
const openButton = frame => frame.locator('.ex-foot .btn').first();
const buttonState = async frame => ({ label: (await openButton(frame).textContent()).trim(), greyed: (await openButton(frame).getAttribute('aria-disabled')) === 'true' });
const focusedRow = frame => frame.evaluate(() => (document.activeElement && document.activeElement.dataset.fk) || null);
const menuItems = frame => frame.locator('.menu .menu-item').evaluateAll(nodes => nodes.map(node => ({ label: node.querySelector('.menu-label').textContent, greyed: node.getAttribute('aria-disabled') === 'true' })));
const names = frame => frame.locator('.ex-list .ls-row .nm .t').allTextContents();
const crumbsOf = frame => frame.locator('.crumbs').innerText().then(text => text.replace(/\s+/g, ' ').trim());
const history = frame => frame.evaluate(() => window.__gfs.resume.places.list().map(({ record, current }) => `${current ? '*' : ''}${record.lieu === 'fichier' ? record.name : `${record.view}:${record.path || ''}`}`));

async function openRowMenu(frame, name) {
  await row(frame, name).click();
  await row(frame, name).hover();
  await row(frame, name).locator('.rb.mn').click();
  await frame.locator('.menu').waitFor();
}

async function openFolder(run) {
  const { page, frame } = run;
  await goTo(frame, PIECES);
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les pièces', async () => (await names(frame)).length === 3);
}

async function prepare(run) {
  const { page, docId } = run;
  say('--- 0. un document avec des pièces jointes ---');
  await call(page, 'POST', `/api/docs/${docId}/tables`, { tables: [
    { id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } }] }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Dossier un' } }] });
  run.contrat = pdfFile('contrat.pdf', 2, 'Contrat');
  run.devis = pdfFile('devis.pdf', 1, 'Devis');
  const ids = { contrat: await upload(page, docId, 'contrat.pdf', 'application/pdf', run.contrat.file.buffer),
    devis: await upload(page, docId, 'devis.pdf', 'application/pdf', run.devis.file.buffer), logo: await upload(page, docId, 'logo.png', 'image/png', PNG) };
  run.ids = ids;
  await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', ids.contrat, ids.devis, ids.logo] }]]);
  await page.waitForTimeout(1500);
  await openFolder(run);
  check('le dossier montre les trois pièces', (await names(run.frame)).join() === 'contrat.pdf,devis.pdf,logo.png', await names(run.frame));
}

// ----- 1. Avant l'app
async function playBeforeApp(run) {
  const { page, frame } = run;
  say('--- 1. avant l\'app ---');
  await row(frame, 'contrat.pdf').click();
  const state = await buttonState(frame);
  check('devant un PDF de ce dossier, le geste est « Lire », grisé jamais masqué', state.label === t('files.read') && state.greyed, state);
  const info = await frame.locator('.ex-info').textContent();
  check('la barre dit ce qui manque, avec le nom de l\'app', info.includes(t('ex.lockedApp', { app: APP })), info);
  await shot(frame, 'pj-lire-1-grise');
  await openRowMenu(frame, 'contrat.pdf');
  const items = await menuItems(frame);
  const wanted = [t('files.read'), t('pj.download'), t('at.menu'), t('ex.rename'), t('ex.move'), t('trash.move')];
  const greyedOf = label => items.find(item => item.label === label)?.greyed;
  check('le menu de la ligne : Lire (grisé) en tête, puis Télécharger, Atelier PDF, puis Renommer, Déplacer, Mettre à la corbeille grisés, dans cet ordre (le menu a gagné « Ouvrir comme document »)',
    inOrder(items.map(item => item.label), wanted) && items[0].label === t('files.read') && items[0].greyed && greyedOf(t('pj.download')) === false && greyedOf(t('at.menu')) === false
      && [t('ex.rename'), t('ex.move'), t('trash.move')].every(label => greyedOf(label) === true), items);
  await shot(frame, 'pj-lire-2-menu');
  await page.keyboard.press('Escape');
  await frame.locator('.menu').waitFor({ state: 'detached' });
  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await row(frame, 'contrat.pdf').dblclick();
  await frame.locator('.mod').waitFor();
  check('le double-clic sur le PDF ouvre « Apps et extensions » sur la ligne de l\'app, sans rien télécharger ni ouvrir', await focusedRow(frame) === 'app:sonde-y'
    && downloads.length === 0 && !probeFrame(page), [await focusedRow(frame), downloads]);
  await shot(frame, 'pj-lire-3-fenetre-app');
  await installApp(frame, 'sonde-y');
  await settle(page, frame);
  await closeModules(page, frame);
  check('l\'app installée, la barre demande l\'extension « Lecture de PDF »', (await frame.locator('.ex-info').textContent()).includes(t('ex.lockedExtension', { name: EXTENSION })));
  await pressGreyed(page, openButton(frame));
  await frame.locator('.mod').waitFor();
  check('le clic sur « Lire » grisé ouvre la fenêtre sur la ligne de l\'extension', await focusedRow(frame) === 'ext:sonde-y/lecture-pdf', await focusedRow(frame));
  await setExtension(frame, 'ext:sonde-y/lecture-pdf', true);
  await settle(page, frame);
  check('l\'extension est active', await extensionOn(frame, 'ext:sonde-y/lecture-pdf'));
  await closeModules(page, frame);
  await row(frame, 'logo.png').click();
  const image = await buttonState(frame);
  check('une image reste « Télécharger » : aucune app ne lit une image', image.label === t('pj.download') && !image.greyed, image);
  run.downloads = downloads;
}

// ----- 2. L'app prête
async function playRead(run) {
  const { page, frame, rest } = run;
  say('--- 2. lire ---');
  const before = { rows: (await rest.rows('Dossiers')).length, attachments: (await rest.attachments()).length, tables: await rest.tables() };
  await row(frame, 'contrat.pdf').click();
  const state = await buttonState(frame);
  check('« Lire » est maintenant dégrisé', state.label === t('files.read') && !state.greyed, state);
  check('la barre dit où le PDF s\'ouvre', (await frame.locator('.ex-info').textContent()).includes(t('ex.opensIn', { app: APP })));
  check('les contrastes du pied et de la barre tiennent (4,5:1)', (await contrastProblems(frame, '.ex')).length === 0, await contrastProblems(frame, '.ex'));
  await shot(frame, 'pj-lire-4-prete');
  await row(frame, 'contrat.pdf').dblclick();
  await waitFor(page, 'la sonde a dessiné', async () => (await probeSays(page)).pdf);
  const said = await probeSays(page);
  check('l\'explorateur se ferme, l\'app est montrée', await frame.locator('.ex').isHidden() && Boolean(probeFrame(page)));
  const reading = said.lectures[0] || {};
  check('l\'app reçoit un vrai File : nom, taille, type, octets lus, même empreinte que la pièce du document',
    reading.estFichier === true && reading.nom === 'contrat.pdf' && reading.taille === run.contrat.size && reading.type === 'application/pdf' && reading.lus === run.contrat.size
    && reading.entete === '%PDF-1.4' && reading.empreinte === run.contrat.hash, reading);
  const stored = await rest.attachment(run.ids.contrat);
  check('c\'est la pièce du serveur, pas une copie : même empreinte que celle de Grist', stored.hash === reading.empreinte, [stored, reading.empreinte]);
  check('la clé de lecture est le numéro de la pièce en négatif, écrit comme un texte ; la raison est « lire », aucun fichier d\'app, la racine pour dossier',
    said.ouverture.id === String(-run.ids.contrat) && said.ouverture.raison === 'lire' && said.ouverture.type === 'pdf' && said.ouverture.fichier === null && said.ouverture.dossier === '', said.ouverture);
  check('le PDF s\'ouvre : 2 pages, la première dessinée, le texte de la page', said.pdf.pages === 2 && said.pdf.page === 1 && said.pdf.encre > 50 && said.pdf.texte.join(' ').includes('Contrat'), said.pdf);
  check('aucune erreur dans l\'app', said.erreurs.length === 0, said.erreurs);
  check('rien n\'est parti sur l\'ordinateur', run.downloads.length === 0, run.downloads);
  await page.waitForTimeout(400);
  await shot(frame, 'pj-lire-5-page');
  const after = { rows: (await rest.rows('Dossiers')).length, attachments: (await rest.attachments()).length, tables: await rest.tables() };
  check('lire n\'écrit rien : mêmes lignes, mêmes pièces jointes, mêmes tables (aucune table GFS_ de plus)', JSON.stringify(after) === JSON.stringify(before), [before, after]);
}

// ----- 5. La flèche « précédent » de la barre ramène au dossier d'où vient la pièce
async function playBackArrow(run) {
  const { page, frame } = run;
  say('--- 5. la flèche « précédent » ---');
  await frame.locator('#floater-files').click();
  await frame.locator('.ex').waitFor();
  await row(frame, 'contrat.pdf').dblclick();
  await waitFor(page, 'l\'app montre la pièce', async () => (await frame.locator('.ex').isHidden()) && Boolean(probeFrame(page)));
  await page.waitForTimeout(300);
  const trail = await history(frame);
  check('l\'historique de la barre note le dossier des pièces (« Table/Colonne »), pas la racine', trail[0] === '*pj:Dossiers/Piece' || trail.includes('pj:Dossiers/Piece') || trail.includes('*pj:Dossiers/Piece'), trail);
  check('la flèche « précédent » est armée dans la barre', (await frame.locator('#floater-back').getAttribute('aria-disabled')) === 'false', await frame.locator('#floater-back').getAttribute('aria-disabled'));
  await frame.locator('#floater-back').hover();
  await shot(frame, 'pj-lire-7-barre');
  await frame.locator('#floater-back').click({ button: 'right' });
  await frame.locator('.menu-opened').waitFor();
  const entries = await frame.locator('.menu-opened .menu-item').allTextContents();
  check('la liste du clic droit nomme le dossier « Piece », avec le chemin entier au survol',
    entries.some(text => text.includes('Piece')) && (await frame.locator('.menu-opened .menu-item[title*="Dossiers"]').count()) > 0, entries);
  await shot(frame, 'pj-lire-8-liste');
  await page.keyboard.press('Escape');
  await frame.locator('.menu-opened').waitFor({ state: 'detached' });
  await frame.locator('#floater-back').click();
  await frame.locator('.ex').waitFor();
  await waitFor(page, 'le dossier des pièces', async () => (await names(frame)).join() === 'contrat.pdf,devis.pdf,logo.png');
  const crumbs = await crumbsOf(frame);
  check('la flèche ramène au dossier d\'où la pièce vient : Moi › Pièces jointes de Grist › Dossiers › Piece, avec ses trois pièces',
    new RegExp(`^(Moi|Me) (${PIECES.source}) Dossiers Piece$`).test(crumbs) && (await names(frame)).join() === 'contrat.pdf,devis.pdf,logo.png', crumbs);
  check('« suivant » est grisé : on est à l\'endroit le plus récent', (await frame.locator('#floater-forward').getAttribute('aria-disabled')) === 'true');
  await shot(frame, 'pj-lire-9-retour');
  // un rechargement de la page : la vue rouvre le même dossier (la reprise retient aussi « Pièces jointes de Grist »)
  const gfsUrl = frame.url().split('?')[0];
  await page.reload({ waitUntil: 'load' });
  let again = null;
  for (let i = 0; i < 120 && !again; i++) { again = page.frames().find(each => each.url().startsWith(gfsUrl) && /access=full/.test(each.url()) && !each.isDetached()) || null; if (!again) await page.waitForTimeout(250); }
  await again.waitForFunction(() => Boolean(document.body) && document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await waitFor(page, 'la vue rouverte', async () => (await again.locator('.ex').isVisible()) && (await names(again)).join() === 'contrat.pdf,devis.pdf,logo.png');
  const reopened = await crumbsOf(again);
  check('après un rechargement, la vue rouvre le même dossier des pièces jointes et relit sa table',
    new RegExp(`^(Moi|Me) (${PIECES.source}) Dossiers Piece$`).test(reopened), reopened);
  run.frame = again;
  // l'app montre de nouveau la pièce (l'état que la suite attend : explorateur fermé, app devant)
  await row(again, 'contrat.pdf').dblclick();
  await waitFor(page, 'l\'app de nouveau devant', async () => (await again.locator('.ex').isHidden()) && Boolean(probeFrame(page)));
}

// ----- 3. L'app déjà ouverte
async function playAlreadyRunning(run) {
  const { page, frame } = run;
  say('--- 3. l\'app déjà ouverte ---');
  await frame.locator('#floater-files').click();
  await frame.locator('.ex').waitFor();
  const framesBefore = page.frames().filter(each => each.url().startsWith(PROBE_URL)).length;
  check('l\'explorateur rouvert est encore dans le dossier des pièces', (await names(frame)).join() === 'contrat.pdf,devis.pdf,logo.png', await names(frame));
  await row(frame, 'devis.pdf').click();
  await openButton(frame).click();
  await waitFor(page, 'le second PDF', async () => (await probeSays(page)).lectures.length === 2 && (await probeSays(page)).pdf.pages === 1);
  const said = await probeSays(page);
  check('la même app reçoit l\'appel `ouvrir` (même cadre, pas rechargée) avec une autre clé et les octets du devis',
    page.frames().filter(each => each.url().startsWith(PROBE_URL)).length === framesBefore && said.appels.some(call => call.raison === 'lire' && call.lecture)
    && said.lectures[1].nom === 'devis.pdf' && said.lectures[1].empreinte === run.devis.hash && said.lectures[1].id === String(-run.ids.devis), [said.appels, said.lectures[1]]);
  await frame.locator('#floater-files').click();
  await frame.locator('.ex').waitFor();
  await row(frame, 'contrat.pdf').click();
  await page.keyboard.press('Enter');
  await waitFor(page, 'le contrat rouvert', async () => (await probeSays(page)).lectures.length === 3);
  const again = await probeSays(page);
  check('Entrée lit aussi ; la même pièce rouverte garde la même clé de lecture', again.lectures[2].id === String(-run.ids.contrat) && again.lectures[2].id === again.lectures[0].id, again.lectures.map(item => item.id));
  check('aucune erreur dans l\'app', again.erreurs.length === 0, again.erreurs);
}

// ----- 4. Télécharger, et le refus
async function playDownloadAndRefusal(run) {
  const { page, frame } = run;
  say('--- 4. télécharger, le refus ---');
  await frame.locator('#floater-files').click();
  await frame.locator('.ex').waitFor();
  await openRowMenu(frame, 'contrat.pdf');
  const [download] = await Promise.all([page.waitForEvent('download'), frame.getByRole('menuitem', { name: t('pj.download') }).click()]);
  const path = await download.path();
  const { readFileSync } = await import('node:fs');
  const got = readFileSync(path);
  check('« Télécharger » du menu rend la pièce octet pour octet, alors que le double-clic lit', download.suggestedFilename() === 'contrat.pdf' && sha(got) === run.contrat.hash, [download.suggestedFilename(), sha(got)]);
  const [image] = await Promise.all([page.waitForEvent('download'), row(frame, 'logo.png').dblclick()]);
  check('le double-clic sur l\'image la télécharge', image.suggestedFilename() === 'logo.png', image.suggestedFilename());
  // le serveur refuse la pièce : la phrase le dit, l'app n'est pas touchée
  const lectures = (await probeSays(page)).lectures.length;
  run.allow.push(/la pièce jointe ne se lit pas/); // l'avertissement que GFS écrit quand le serveur refuse : c'est ce qu'on provoque ici
  await page.route(/\/attachments\/\d+\/download/, route => route.fulfill({ status: 500, body: 'non' }));
  await row(frame, 'devis.pdf').dblclick();
  const said = await waitForToast(frame, lang === 'fr' ? /n’a pas pu être ouvert/ : /could not be opened/);
  check('une pièce que le serveur refuse : la phrase dit pourquoi, l\'explorateur reste ouvert, l\'app n\'a rien reçu',
    said === t('pj.readFailed', { name: 'devis.pdf', reason: said.split(' : ').pop().split(': ').pop() }) && said.includes('devis.pdf') && (await frame.locator('.ex').isVisible()) && (await probeSays(page)).lectures.length === lectures, said);
  await page.unroute(/\/attachments\/\d+\/download/);
  await shot(frame, 'pj-lire-6-refus');
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  const run = await openGfs(context, { lang, probes: ['y'], patches: [ACCEPTS, NO_PUBLIPOSTAGE, EXPOSE] });
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playBeforeApp(run);
  await playRead(run);
  await playBackArrow(run);
  await playAlreadyRunning(run);
  await playDownloadAndRefusal(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement dans la console (GFS, la sonde, pdf.js), ni violation de politique', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}

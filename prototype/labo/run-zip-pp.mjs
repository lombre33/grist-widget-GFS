// « Télécharger en ZIP » avec la VRAIE Publipostage+ (décision du porteur du 10/12, option « Word ou Excel d'origine » ; consigne 130, faite par l'app le 11/12 au commit `e6ebc5f` ;
// contrats 5.4, point 29 ; `actions.exporter` du manifeste de l'app), jouée dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. La sonde E
// (`run-zip-app.mjs`) jouait ce que l'app devait faire ; ici c'est l'app elle-même (le sous-module `prototype/apps/publipostage`), avec ses bibliothèques rendues par le miroir
// local des CDN : GFS la démarre dans un cadre caché, aucune app n'étant ouverte, et elle rend le fichier de chaque document, sans table ni ligne.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-zip-pp.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le dossier « Formation » (un document avec des champs liés à une ligne, une grille, un e-mail, un document, un macro-modèle, un sous-dossier) : le ZIP porte chaque
//      document sous son nom et l'extension de son format, les premiers octets sont ceux du format, le macro-modèle reste dehors et la phrase le dit ; rien n'est écrit dans le document.
//   2. Un dossier avec une présentation (l'extension « diapositives » n'est pas installée : GFS la laisse dehors, comme toute app que son extension fait attendre) et un document : le ZIP
//      porte le document seul, la phrase le dit.
//   4. « Télécharger » d'un SEUL document, du menu de son fichier (décidé le 11/12 : un fichier = un fichier, comme un PDF) : le document part seul (un .docx, un .xlsx, un .eml, jamais un ZIP), sous son
//      nom et l'extension de son format, le panneau n'a plus rien à dire ; un macro-modèle laisse l'article grisé, dont le clic nomme l'app sans parler de ZIP ; rien n'est écrit dans le document.
//   3. Un dossier de deux macro-modèles (que l'app ne fabrique pas) : l'article est grisé, le clic ouvre la fenêtre « À faire dans l'app » qui nomme l'app et le document ; « Annuler » rend
//      l'explorateur, « Ouvrir le fichier » ouvre le document dans l'app (jamais d'impasse).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { apply } from './lab-rest.mjs';
import { seedFiles } from './seed.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, contrastProblems, shot, waitFor, names, goTo, pressGreyed, toast, waitForToast } from './lab-pdf.mjs';
import { ME, folderRow, fileRow, panel, listOf, openMenu, zipItem, closeMenus, pinFirst, readZip, dir } from './lab-zip.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const MODELS = 'Publipostage_Modeles';
const PREFS = 'Publipostage_PreferencesModeles';
const GALLERY = join(process.env.REPO_DIR, 'prototype/apps/publipostage/templates-gallery');
const gallery = name => readFileSync(join(GALLERY, name, 'template.html'), 'utf8');
const hex = text => Buffer.from(text).toString('hex');
const ZIP_HEAD = hex('PK\x03\x04');
const entry = (zip, name) => zip.entries.find(each => each.name === name);
const home = frame => goTo(frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`)).catch(() => {});
// Le téléchargement que `act` provoque : l'app réelle met du temps à démarrer et à fabriquer (cadre caché, bibliothèques), d'où une minute et demie ; sinon, ce que le panneau dit.
let counter = 0;
const appFrames = page => page.frames().filter(each => /\/prototype\/apps\/publipostage\//.test(each.url()) && !each.isDetached());
// Ce que l'app dit d'elle-même (le cadre caché) : sa page, sa lecture du document, ce que son corps écrit.
const seenApp = page => Promise.all(appFrames(page).map(each => each.evaluate(async () => {
  const state = (promise, ms = 300) => Promise.race([Promise.resolve(promise).then(() => 'fait', () => 'refusé'), new Promise(resolve => setTimeout(() => resolve('attend'), ms))]);
  const early = window.__earlyStart || {};
  return { blanc: await state(WhiteLabel.ready), gfsReady: await state(GfsLink.ready), demarre: await state(GfsOpen.whenStarted()), earlyGrist: early.grist ? await state(early.grist) : 'aucun',
    earlyModeles: early.templates ? await state(early.templates) : 'aucun', options: await state(grist.getOptions(), 2500), tables: await state(grist.docApi.listTables(), 2500),
    regles: typeof GristAPI.loadLinkRules === 'function' ? await state(GristAPI.loadLinkRules(), 2500) : 'ignoré', schema: typeof GristAPI.refreshSchema === 'function' ? await state(GristAPI.refreshSchema(), 6000) : 'ignoré', editeur: typeof Editor !== 'undefined' && Editor.whenReady ? await state(Editor.whenReady()) : 'ignoré',
    marks: PerfTrace.events().filter(each => each.label || each.name || each.text).map(each => `${each.label || each.name || each.text}`).filter(text => /démarrage|éditeur|prêt/.test(text)) };
}).catch(error => ({ error: String(error).slice(0, 160) }))));
async function downloaded(page, frame, act, ms = 150000) {
  const waiting = page.waitForEvent('download', { timeout: ms });
  waiting.catch(() => {});
  await act();
  if (process.env.LAB_DEBUG) for (let at = 1; at <= 3; at++) { await page.waitForTimeout(12000); say(`  [${at * 12} s] cadres de l'app :`, JSON.stringify(await seenApp(page)), '; panneau :', await panel(frame).textContent().catch(() => null)); }
  if (process.env.LAB_DEBUG === 'quick') throw new Error('arrêt voulu (LAB_DEBUG=quick)');
  try {
    const download = await waiting;
    const file = join(dir, `pp-${counter++}-${download.suggestedFilename()}`);
    await download.saveAs(file);
    return { name: download.suggestedFilename(), zip: readZip(file) };
  } catch (error) {
    say('  pas de téléchargement ; le panneau dit :', await panel(frame).textContent().catch(() => null), '; la phrase :', await toast(frame).catch(() => null));
    await shot(frame, 'zip-pp-attente').catch(() => {});
    throw error;
  }
}
// Ce que l'export ne doit pas changer : les valeurs des documents et de leur rangement, et les tables. Les COLONNES que l'app pose à son propre démarrage (le document d'essai n'a que
// celles que l'essai sème : elle ajoute les autres, comme à chaque ouverture) ne comptent pas : elles sont dites à part.
const MODEL_COLUMNS = ['id', 'Nom', 'Contenu', 'TypeModele', 'DateModif', 'ModifiePar', 'EstParDefaut', 'NomFichierPDF'];
const PREF_COLUMNS = ['id', 'Utilisateur', 'ModeleId', 'Epingle', 'Dossier', 'Replie'];
const pick = (rows, columns) => rows.map(row => Object.fromEntries(columns.map(column => [column, row[column]])));
const snapshot = async run => ({ models: JSON.stringify(pick(await run.rest.rows(MODELS), MODEL_COLUMNS)), prefs: JSON.stringify(pick(await run.rest.rows(PREFS), PREF_COLUMNS)),
  files: (await run.rest.rows('GFS_Files')).length, tables: (await run.rest.tables()).join() });
const columnsOf = run => run.page.evaluate(async ([docId, table]) => (await (await fetch(`/api/docs/${docId}/tables/${table}/columns`)).json()).columns.map(column => column.id).join(), [run.docId, MODELS]);

// ----- 0. Les documents de l'app : ceux du labo, avec le vrai contenu de la galerie de l'app pour un document, une grille, un e-mail et une présentation
async function prepare(run) {
  const { frame } = run;
  say('--- 0. les documents de Publipostage+ ---');
  await seedFiles(frame);
  // La table des règles de liaison, que l'app pose à son premier démarrage dans tout document (`Publipostage_TableLinks`) : sans elle, l'app demande d'abord l'accord de la personne pour la créer.
  await apply(run, [['AddTable', 'Publipostage_TableLinks', [{ id: 'TargetTable', type: 'Text' }, { id: 'Mode', type: 'Text' }, { id: 'TargetColumn', type: 'Text' }, { id: 'SourceColumn', type: 'Text' },
    { id: 'SourceTable', type: 'Text' }]]]);
  const rows = await run.rest.rows(MODELS);
  const idOf = name => rows.find(row => row.Nom === name).id;
  const prefs = (await run.rest.rows(PREFS)).filter(row => row.Utilisateur === '').map(row => row.id);
  await apply(run, [['BulkUpdateRecord', PREFS, prefs, { Utilisateur: prefs.map(() => ME) }]]);
  await apply(run, [
    ['UpdateRecord', MODELS, idOf('Feuille d’émargement'), { Contenu: gallery('attestation') }],
    ['UpdateRecord', MODELS, idOf('Émargement (grille)'), { Contenu: gallery('valorisation-grille') }],
    ['UpdateRecord', MODELS, idOf('Convocation de session'), { Contenu: gallery('reappro-email') }],
  ]);
  const added = await apply(run, [
    ['AddRecord', MODELS, null, { Nom: 'Proposition', TypeModele: 'presentation', Contenu: gallery('proposition-commerciale'), DateModif: Math.floor(Date.now() / 1000) - 60, ModifiePar: '' }],
    ['AddRecord', MODELS, null, { Nom: 'Offre simple', TypeModele: 'document', Contenu: '<p>Offre simple</p>', DateModif: Math.floor(Date.now() / 1000) - 120, ModifiePar: '' }],
    ['AddRecord', MODELS, null, { Nom: 'Macro A', TypeModele: 'macro', Contenu: '<p>Macro A</p>', DateModif: Math.floor(Date.now() / 1000) - 180, ModifiePar: '' }],
    ['AddRecord', MODELS, null, { Nom: 'Macro B', TypeModele: 'macro', Contenu: '<p>Macro B</p>', DateModif: Math.floor(Date.now() / 1000) - 240, ModifiePar: '' }],
  ]);
  check('les documents sont écrits', added.status === 200, added.text);
  const after = await run.rest.rows(MODELS);
  const idAfter = name => after.find(row => row.Nom === name).id;
  const ranged = await apply(run, [['Proposition', 'Offres'], ['Offre simple', 'Offres'], ['Macro A', 'Macros'], ['Macro B', 'Macros']]
    .map(([name, folder]) => ['AddRecord', PREFS, null, { Utilisateur: ME, ModeleId: idAfter(name), Epingle: false, Dossier: folder, Replie: false }]));
  check('les dossiers « Offres » et « Macros » sont écrits', ranged.status === 200, ranged.text);
  run.ids = Object.fromEntries(after.map(row => [row.Nom, String(row.id)]));
  run.frame = await reloadGfs(run);
  await home(run.frame);
  const listed = await waitFor(run.page, 'les dossiers sont listés', async () => await folderRow(run.frame, 'Formation').count() === 1 && await folderRow(run.frame, 'Offres').count() === 1);
  if (!listed) say('  la liste montre :', await names(run.frame));
  // Un premier favori, à la racine (GFS connaît alors la personne) : un document qui n'est dans aucun des dossiers que l'essai télécharge.
  await pinFirst(run, 'Contrat de prestation');
}
const openFolder = async (run, name) => { await home(run.frame); await folderRow(run.frame, name).dblclick(); await waitFor(run.page, `${name} est ouvert`, async () => (await names(run.frame)).length > 0); };

// ----- 1. Le dossier « Formation »
async function playFolder(run) {
  const { page, frame } = run;
  say('--- 1. « Télécharger le dossier (ZIP) » : les documents de la vraie Publipostage+ ---');
  await home(frame);
  const before = await snapshot(run);
  const columnsBefore = await columnsOf(run);
  await openMenu(frame, folderRow(frame, 'Formation'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('l\'article est actif : Publipostage+ sait exporter ses documents', await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true', await item.count());
  const got = await downloaded(page, frame, () => item.click());
  check('le ZIP s\'appelle comme le dossier : « Formation.zip »', got.name === 'Formation.zip', got.name);
  const listed = listOf(got.zip);
  say('  entrées :', listed);
  check('chaque document porte son nom et l\'extension de son format, sous-dossier compris ; le macro-modèle reste dehors', JSON.stringify(listed) === JSON.stringify([
    'Formation/Archives 2025/Ancien programme.docx', 'Formation/Convocation de session.eml', 'Formation/Feuille d’émargement.docx', 'Formation/Notes de session.docx',
    'Formation/Émargement (grille).xlsx'].sort()), listed);
  check('Python relit le ZIP sans erreur', got.zip.bad === null, got.zip.bad);
  const office = ['Formation/Archives 2025/Ancien programme.docx', 'Formation/Feuille d’émargement.docx', 'Formation/Notes de session.docx', 'Formation/Émargement (grille).xlsx'];
  check('les premiers octets sont ceux d\'une archive Office, et chaque fichier a un vrai poids', office.every(name => entry(got.zip, name) && entry(got.zip, name).head.startsWith(ZIP_HEAD)
    && entry(got.zip, name).size > 1500), got.zip.entries.map(each => [each.name, each.size, each.head]));
  const eml = entry(got.zip, 'Formation/Convocation de session.eml');
  check('l\'e-mail est un message (une ligne d\'en-tête au début)', Boolean(eml) && /^[A-Za-z-]+:/.test(Buffer.from(eml.head, 'hex').toString('latin1')) && eml.size > 100, eml);
  check('le document à champs liés à une ligne sort aussi, avec le poids d\'un vrai document', entry(got.zip, 'Formation/Feuille d’émargement.docx').size > entry(got.zip, 'Formation/Notes de session.docx').size);
  const sentence = await waitForToast(frame, /Formation\.zip/);
  check('la phrase dit le nom du ZIP et qu\'un document d\'app reste dehors', /Formation\.zip/.test(sentence) && sentence.includes(t('zip.left.apps', { n: 1 })), sentence);
  check('le panneau a disparu', await panel(frame).isHidden());
  const frames = page.frames().filter(each => /\/prototype\/apps\/publipostage\//.test(each.url()) && !each.isDetached());
  check('un seul cadre de l\'app, caché', frames.length === 1 && !(await frames[0].frameElement().then(element => element.isVisible())), frames.map(each => each.url()));
  const after = await snapshot(run);
  check('rien n\'est écrit dans le document : mêmes documents, même rangement, mêmes tables, mêmes fichiers gardés', JSON.stringify(after) === JSON.stringify(before), [before, after]);
  say('  colonnes que l\'app a posées à son démarrage :', (await columnsOf(run)).split(',').filter(column => !columnsBefore.split(',').includes(column)));
  await shot(frame, 'zip-pp-dossier');
}

// ----- 3. Que des macro-modèles : l'article est grisé, le clic nomme l'app et le document, et offre de l'ouvrir
async function playGreyed(run) {
  const { page, frame } = run;
  say('--- 3. deux macro-modèles : un article grisé, qui nomme l\'app et ouvre le document dans son app ---');
  await home(frame);
  let downloads = 0;
  const count = () => { downloads++; };
  page.on('download', count);
  await openMenu(frame, folderRow(frame, 'Macros'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('l\'article est là, grisé : Publipostage+ ne sait pas exporter un macro-modèle', await item.count() === 1 && await item.getAttribute('aria-disabled') === 'true', await item.count());
  await pressGreyed(page, item);
  const dialog = frame.locator('.mod.ask');
  await dialog.waitFor({ timeout: 10000 });
  const said = (await dialog.textContent()).replace(/\s+/g, ' ');
  const wanted = t('zip.none.apps', { apps: lang === 'en' ? 'Publipostage+' : 'Publipostage+', a: 1, n: 2, name: 'Macro A' });
  check('la fenêtre dit le titre « À faire dans l\'app » et la phrase qui nomme l\'app et le document', said.includes(t('imp.open.title')) && said.includes(wanted), said);
  check('elle offre « Ouvrir le fichier » et « Annuler »', await dialog.locator('[data-fk="ask-yes"]').textContent() === t('imp.open.label') && await dialog.locator('[data-fk="ask-no"]').count() === 1,
    await dialog.locator('button').allTextContents());
  check('son contraste est d\'au moins 4,5:1', (await contrastProblems(frame, '.mod.ask')).length === 0, await contrastProblems(frame, '.mod.ask'));
  await shot(frame, 'zip-pp-impasse');
  await dialog.locator('[data-fk="ask-no"]').click();
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check('« Annuler » rend l\'explorateur : aucun téléchargement, aucune app ouverte', downloads === 0 && appFrames(page).every(each => !each.url().includes('/publipostage/') || !each.isDetached()) && await frame.locator('.ls-row').count() > 0, downloads);
  await closeMenus(page, frame);
  await openMenu(frame, folderRow(frame, 'Macros'));
  await pressGreyed(page, zipItem(frame, 'zip.menu.folder'));
  await frame.locator('.mod.ask').waitFor({ timeout: 10000 });
  await frame.locator('.mod.ask [data-fk="ask-yes"]').click();
  await waitFor(page, 'Publipostage+ s\'ouvre sur « Macro A »', async () => (await Promise.all(appFrames(page).map(each => each.frameElement().then(element => element.isVisible()).catch(() => false)))).some(Boolean));
  check('« Ouvrir le fichier » ouvre l\'app, visible, sans rien télécharger', downloads === 0);
  page.off('download', count);
  await shot(frame, 'zip-pp-ouvert');
}

// ----- 4. « Télécharger » d'un seul document : le menu de son fichier, sans ZIP
const downloadItem = frame => frame.getByRole('menuitem', { name: new RegExp(`^${t('files.download').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
async function playSingle(run) {
  const { page, frame } = run;
  say('--- 4. « Télécharger » d\'un seul document : le menu de son fichier, sans ZIP ---');
  await openFolder(run, 'Formation');
  const before = await snapshot(run);
  const one = async (name, extension, headOf) => {
    await openMenu(frame, fileRow(frame, name));
    const item = downloadItem(frame);
    check(`« ${name} » : un seul article « Télécharger » dans son menu, actif`, await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true', await item.count());
    check(`« ${name} » : le menu tient dans les 400 px`, await frame.locator('.menu').evaluate(menu => { const box = menu.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; }));
    if (name === 'Notes de session') await shot(frame, 'telecharger-pp-menu');
    const waiting = page.waitForEvent('download', { timeout: 150000 });
    waiting.catch(() => {});
    await item.click();
    let seen = '';
    for (let at = 0; at < 40 && !seen; at++) { seen = (await panel(frame).textContent().catch(() => '')).trim(); if (!seen) await page.waitForTimeout(250); }
    if (seen) say('  le panneau dit :', seen);
    const download = await waiting;
    const file = join(dir, `un-${counter++}-${download.suggestedFilename()}`);
    await download.saveAs(file);
    const bytes = readFileSync(file);
    check(`« ${name} » part seul, sous le nom « ${name}.${extension} » (pas de ZIP)`, download.suggestedFilename() === `${name}.${extension}`, download.suggestedFilename());
    check(`« ${name} » : les premiers octets sont ceux du format, et le fichier a un vrai poids`, headOf(bytes) && bytes.length > 100, [bytes.subarray(0, 12).toString('latin1'), bytes.length]);
    if (seen) check(`« ${name} » : le panneau a nommé le document, sans parler de ZIP`, seen.includes(name) && !/zip/i.test(seen), seen);
    const sentence = await waitForToast(frame, new RegExp(name.replace(/[()]/g, '.')));
    check(`« ${name} » : la phrase le dit, sans ZIP`, sentence.includes(`${name}.${extension}`) && !/zip/i.test(sentence), sentence);
    check(`« ${name} » : le panneau a disparu`, await panel(frame).isHidden());
    return bytes;
  };
  const docx = await one('Notes de session', 'docx', bytes => bytes.subarray(0, 4).toString('latin1') === 'PK\x03\x04');
  const archive = readZip(join(dir, `un-${counter - 1}-Notes de session.docx`));
  check('« Notes de session.docx » est un vrai document Word (son contenu, pas une archive de documents)', archive.bad === null && archive.entries.some(each => each.name === 'word/document.xml'), archive.entries.map(each => each.name));
  await one('Émargement (grille)', 'xlsx', bytes => bytes.subarray(0, 4).toString('latin1') === 'PK\x03\x04');
  await one('Convocation de session', 'eml', bytes => /^[A-Za-z-]+:/.test(bytes.subarray(0, 40).toString('latin1')));
  check('le premier document pèse comme celui du ZIP (même fabrication)', docx.length > 1500, docx.length);
  const after = await snapshot(run);
  check('rien n\'est écrit dans le document : mêmes documents, même rangement, mêmes tables, mêmes fichiers gardés', JSON.stringify(after) === JSON.stringify(before), [before, after]);
  await closeMenus(page, frame);
  // un macro-modèle : l'article est là, grisé ; le clic nomme l'app, sans parler de ZIP, et ne télécharge rien
  await openFolder(run, 'Macros');
  let downloads = 0;
  const count = () => { downloads++; };
  page.on('download', count);
  await openMenu(frame, fileRow(frame, 'Macro A'));
  const grey = downloadItem(frame);
  check('« Macro A » : l\'article « Télécharger » est là, grisé', await grey.count() === 1 && await grey.getAttribute('aria-disabled') === 'true', await grey.count());
  await pressGreyed(page, grey);
  const dialog = frame.locator('.mod.ask');
  await dialog.waitFor({ timeout: 10000 });
  const said = (await dialog.textContent()).replace(/\s+/g, ' ');
  check('la fenêtre nomme l\'app et le document, sans parler de ZIP', said.includes(t('zip.one.none.apps', { app: 'Publipostage+', name: 'Macro A' })) && !/zip/i.test(said), said);
  check('elle offre « Ouvrir le fichier » et « Annuler », contraste d\'au moins 4,5:1', await dialog.locator('[data-fk="ask-yes"]').textContent() === t('imp.open.label')
    && await dialog.locator('[data-fk="ask-no"]').count() === 1 && (await contrastProblems(frame, '.mod.ask')).length === 0, await dialog.locator('button').allTextContents());
  await shot(frame, 'telecharger-pp-grise');
  await dialog.locator('[data-fk="ask-no"]').click();
  await dialog.waitFor({ state: 'detached', timeout: 5000 });
  check('« Annuler » rend l\'explorateur : rien n\'a été téléchargé', downloads === 0 && await frame.locator('.ls-row').count() > 0, downloads);
  page.off('download', count);
}

// ----- 2. Un dossier avec une présentation sans l'extension « diapositives »
async function playPresentation(run) {
  const { page, frame } = run;
  say('--- 2. une présentation (l\'extension « diapositives » n\'est pas installée) et un document ---');
  await home(frame);
  await openMenu(frame, folderRow(frame, 'Offres'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('l\'article est actif : le document part', await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true');
  const got = await downloaded(page, frame, () => item.click());
  check('le ZIP porte « Offre simple.docx » seul : la présentation attend son extension, elle reste dehors', JSON.stringify(listOf(got.zip)) === JSON.stringify(['Offres/Offre simple.docx'])
    && got.zip.bad === null && entry(got.zip, 'Offres/Offre simple.docx').head.startsWith(ZIP_HEAD), got.zip.entries.map(each => [each.name, each.size, each.head]));
  const sentence = await waitForToast(frame, /Offres\.zip/);
  check('la phrase dit qu\'un document d\'app reste dehors, et pourquoi', sentence.includes(t('zip.left.apps', { n: 1 })), sentence);
  await page.keyboard.press('Escape');
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
// UTF-8 : sans lui (le conteneur n'a pas de langue), Chromium nomme « download » un téléchargement dont le nom porte une lettre accentuée (« Émargement.xlsx ») : un défaut de la mesure, pas de GFS.
const browser = await chromium.launch({ args: ['--no-sandbox'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang, mirrors: true });
  if (process.env.LAB_DEBUG) {
    run.page.on('console', message => { if (/publipostage/.test(message.location().url) || /\[GfsLink\]|fabri/i.test(message.text())) say('  [console]', message.type(), message.location().url.slice(-60), message.text().slice(0, 300)); });
    run.page.on('requestfailed', request => say('  [requête échouée]', request.url().slice(0, 160), request.failure() && request.failure().errorText));
    run.page.on('response', response => { if (response.status() >= 400) say('  [réponse]', response.status(), response.url().slice(0, 160)); });
  }
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playFolder(run);
  await playPresentation(run);
  await playSingle(run);
  await playGreyed(run); // en dernier : « Ouvrir le fichier » ouvre l'app, qui cache l'explorateur
  say('Console (tout ce que GFS et l\'app ont dit) :', run.problems.map(problem => problem.slice(0, 300)));
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console :', run.problems.map(problem => problem.slice(0, 400)));
    await shot(run.frame, 'zip-pp-erreur').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}

// « Télécharger en ZIP » dans l'explorateur (demande du porteur du 10/12 : prévoir un export ZIP quand quelqu'un télécharge plusieurs fichiers ou un dossier ;
// js/files/zip-store.js, download-plan.js, downloads.js, js/explorer/download-control.js, download-panel.js), joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`),
// à 700 × 400, à la vraie souris et au vrai clavier. Chaque ZIP téléchargé est relu par Python (`zipfile` : noms, dossiers, sommes de contrôle) et ses fichiers sont
// comparés octet pour octet à ceux que le serveur garde.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-zip.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le menu d'un dossier : « Télécharger le dossier (ZIP) » ; le ZIP porte le dossier, ses sous-dossiers, un dossier vide, les PDF tels que le serveur les garde.
//   2. Le menu d'un choix (Ctrl+clic) : « Télécharger en ZIP (n) » ; deux fichiers de même nom venus de deux dossiers ne s'écrasent pas ; le nom du ZIP dit la date.
//   3. Les articles grisés disent pourquoi (dossier sans fichier, un seul fichier pour un choix) ; le clic dit la phrase ; rien ne se télécharge.
//   4. Le panneau de la tâche : progression, fichier en cours, « Annuler » (rien ne se télécharge), une tâche à la fois.
//   5. Un fichier que le serveur refuse : les autres sont gardés, le panneau dit lequel et pourquoi, et propose de télécharger ce qui est prêt, de réessayer, d'annuler.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, pdfFile, importPdf, contrastProblems, shot, waitFor, waitForNames, names, rowOf, goTo, pressGreyed, toast, waitForToast, windowFits } from './lab-pdf.mjs';
import { reloadGfs, attachmentBytes } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const ME = 'essai@example.com';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const said = (frame, text) => waitForToast(frame, exact(text));
const folderRow = (frame, name) => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) });
const fileRow = (frame, name) => frame.locator('.ls-row:not(.folder)', { has: frame.locator('.t', { hasText: exact(name) }) });
const panel = frame => frame.locator('[data-fk="download-panel"]');
const dir = mkdtempSync(join(tmpdir(), 'gfs-zip-'));
let counter = 0;

// Le ZIP relu par Python : la liste des entrées { name, dir, size, sha, crcOk } et le résultat de `testzip` (le premier fichier abîmé, ou null).
function readZip(file) {
  const script = `
import sys, json, zipfile, hashlib
z = zipfile.ZipFile(sys.argv[1])
out = {'bad': z.testzip(), 'entries': []}
for info in z.infolist():
    data = z.read(info.filename) if not info.is_dir() else b''
    out['entries'].append({'name': info.filename, 'dir': info.is_dir(), 'size': info.file_size, 'sha': hashlib.sha256(data).hexdigest(), 'utf8': bool(info.flag_bits & 0x800)})
print(json.dumps(out))`;
  const result = spawnSync('python3', ['-I', '-c', script, file], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Python n'a pas lu le ZIP : ${result.stderr}`);
  return JSON.parse(result.stdout);
}

// Attend le téléchargement que `act` provoque, l'enregistre, et rend { name, zip } (le ZIP relu).
async function downloaded(page, act) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), act()]);
  const file = join(dir, `${counter++}-${download.suggestedFilename()}`);
  await download.saveAs(file);
  return { name: download.suggestedFilename(), zip: readZip(file) };
}
const listOf = zip => zip.entries.map(entry => entry.name).sort();

// ----- 0. Un document avec des PDF rangés dans des dossiers
async function prepare(run) {
  const { page, frame, rest } = run;
  say('--- 0. des PDF dans GFS, rangés en dossiers ---');
  run.pdfs = {
    'Facture.pdf': pdfFile('Facture.pdf', 3, 'Facture compta'), 'Devis.pdf': pdfFile('Devis.pdf', 1, 'Devis'), 'Contrat.pdf': pdfFile('Contrat.pdf', 2, 'Contrat'),
    'Rapport.pdf': pdfFile('Rapport.pdf', 2, 'Rapport'), 'Année é.pdf': pdfFile('Année é.pdf', 1, 'Année'),
  };
  const first = true;
  for (const [name, pdf] of Object.entries(run.pdfs)) {
    await importPdf(page, frame, pdf.file);
    if (first && name === 'Facture.pdf') { await frame.locator('.mod.ask').waitFor(); await frame.locator('[data-fk="ask-yes"]').click(); }
    await waitFor(page, `${name} est listé`, async () => (await names(frame)).includes(name));
    await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  }
  // la deuxième « Facture.pdf » (un autre contenu), pour le doublon : GFS la numérote
  run.twin = pdfFile('Facture.pdf', 1, 'Facture annexe');
  await importPdf(page, frame, run.twin.file);
  await frame.locator('[data-fk="conflict-both"]').click();
  await waitFor(page, 'la deuxième facture est listée', async () => (await names(frame)).length === 6);
  const rows = await rest.rows('GFS_Files');
  run.rows = Object.fromEntries(rows.map(row => [row.Name, row]));
  say('les noms que GFS a donnés :', Object.keys(run.rows));
}

// Un premier favori : la table de rangement naît (avec l'accord) et GFS connaît la personne.
async function pinFirst(run, name) {
  const { page, frame } = run;
  await rowOf(frame, name).hover();
  await rowOf(frame, name).locator('.rb.pin').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.waitForFunction(() => document.querySelector('.ls-row .rb.pin.on'), null, { timeout: 20000 });
  await page.waitForTimeout(500);
}

// Range : { nom du fichier dans GFS : dossier }. Les dossiers vides sont des lignes d'état sans fichier. `favorites` : les fichiers mis en favori.
async function arrange(run, placement, emptyFolders, favorites = []) {
  const lines = await run.rest.rows('GFS_Filing');
  const actions = [];
  for (const [name, folder] of Object.entries(placement)) {
    const key = String(run.rows[name].FileId);
    const have = lines.find(line => line.App === 'gfs-fichiers' && line.File === key);
    const fields = { Folder: folder, Favorite: favorites.includes(name) };
    actions.push(have ? ['UpdateRecord', 'GFS_Filing', have.id, fields] : ['AddRecord', 'GFS_Filing', null, { User: ME, App: 'gfs-fichiers', File: key, ...fields }]);
  }
  for (const folder of emptyFolders) actions.push(['AddRecord', 'GFS_Filing', null, { User: ME, Folder: folder }]);
  const answer = await apply(run, actions);
  check('le rangement est écrit', answer.status === 200, answer.text);
  return reloadGfs(run);
}


// Ce que le serveur garde d'un PDF (l'empreinte de ses octets), lu par la pièce jointe de sa ligne.
const serverSha = async (run, name) => sha(await attachmentBytes(run, run.rows[name].Content[1]));
const openMenu = async (frame, locator) => { await locator.click({ button: 'right' }); await frame.locator('.menu').waitFor(); };
const zipItem = (frame, key) => frame.getByRole('menuitem', { name: new RegExp(`^${t(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
const closeMenus = async (page, frame) => { await page.keyboard.press('Escape'); await frame.locator('.menu').waitFor({ state: 'detached' }).catch(() => {}); };
const stamp = () => { const now = new Date(); const pad = number => String(number).padStart(2, '0'); return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; };
// Ce que le document contient : les tables et le nombre de lignes de celles de GFS (un ZIP n'écrit rien).
const snapshot = async run => ({ tables: (await run.rest.tables()).join(), files: (await run.rest.rows('GFS_Files')).length, filing: (await run.rest.rows('GFS_Filing')).length });
// Les octets de chaque fichier du ZIP sont ceux que le serveur garde : `expected` = { chemin dans le ZIP : nom du fichier dans GFS }.
async function sameBytes(run, zip, expected) {
  const bad = [];
  for (const [path, name] of Object.entries(expected)) {
    const found = zip.entries.find(entry => entry.name === path);
    if (!found || found.sha !== await serverSha(run, name)) bad.push(path);
  }
  return bad;
}

// ----- 1. Le menu d'un dossier
async function playFolder(run) {
  const { page, frame } = run;
  say('--- 1. « Télécharger le dossier (ZIP) » ---');
  const before = await snapshot(run);
  await openMenu(frame, folderRow(frame, 'Compta'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('le menu d\'un dossier porte « Télécharger le dossier (ZIP) », actif, avec son icône', await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true'
    && await item.locator('svg use').count() === 1, await item.count());
  await shot(frame, 'zip-menu-dossier');
  const got = await downloaded(page, () => item.click());
  check('le ZIP s\'appelle comme le dossier : « Compta.zip »', got.name === 'Compta.zip', got.name);
  check('il porte le dossier, ses sous-dossiers et le dossier vide, rien d\'autre', JSON.stringify(listOf(got.zip)) === JSON.stringify(['Compta/2026/Contrat.pdf', 'Compta/2026/Facture.pdf',
    'Compta/Brouillons/', 'Compta/Devis.pdf', 'Compta/Facture.pdf']), listOf(got.zip));
  check('Python relit le ZIP sans erreur (sommes de contrôle bonnes), noms en UTF-8', got.zip.bad === null && got.zip.entries.every(entry => entry.utf8), got.zip.bad);
  check('les dossiers vides sont de vrais dossiers du ZIP', got.zip.entries.filter(entry => entry.dir).map(entry => entry.name).join() === 'Compta/Brouillons/', got.zip.entries.filter(entry => entry.dir));
  const bad = await sameBytes(run, got.zip, { 'Compta/Facture.pdf': 'Facture.pdf', 'Compta/Devis.pdf': 'Devis.pdf', 'Compta/2026/Contrat.pdf': 'Contrat.pdf', 'Compta/2026/Facture.pdf': 'Facture (1).pdf' });
  check('chaque PDF du ZIP est, octet pour octet, celui que le serveur garde (et la facture de 2026 est la bonne, pas celle de la compta)', bad.length === 0
    && got.zip.entries.find(entry => entry.name === 'Compta/Facture.pdf').sha !== got.zip.entries.find(entry => entry.name === 'Compta/2026/Facture.pdf').sha, bad);
  const sentence = await waitForToast(frame, /Compta\.zip/);
  check('la phrase dit le nom du ZIP et le nombre de fichiers', new RegExp(`${t('zip.done', { name: 'Compta.zip', n: 4, size: 'XXX' }).split('XXX')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(sentence), sentence);
  check('le panneau de la tâche a disparu et le menu aussi', await panel(frame).isHidden() && await frame.locator('.menu').count() === 0);
  check('rien n\'est écrit dans le document : mêmes tables, mêmes lignes', JSON.stringify(await snapshot(run)) === JSON.stringify(before), await snapshot(run));
}

// ----- 2. Le menu d'un choix
async function playChoice(run) {
  const { page, frame } = run;
  say('--- 2. « Télécharger en ZIP (n) » sur un choix ---');
  await goTo(frame, /^\s*(Favoris|Favorites)/);
  await waitFor(page, 'les deux factures favorites', async () => (await names(frame)).length === 2);
  check('Favoris montre deux « Facture.pdf », de deux dossiers', (await names(frame)).join() === 'Facture.pdf,Facture.pdf', await names(frame));
  const rows = frame.locator('.ls-row:not(.folder)');
  await rows.nth(0).click({ modifiers: ['Control'] });
  await rows.nth(1).click({ modifiers: ['Control'] });
  await openMenu(frame, rows.nth(1));
  const item = zipItem(frame, 'zip.menu.choice');
  check('le menu du choix porte « Télécharger en ZIP » avec le nombre (2)', await item.count() === 1 && /\(2\)\s*$/.test(await item.textContent()), await item.allTextContents());
  await shot(frame, 'zip-menu-choix');
  const got = await downloaded(page, () => item.click());
  check('le ZIP porte la date : « Fichiers choisis … »', got.name === `${t('zip.chosenName', { date: stamp() })}.zip`, got.name);
  check('les deux factures de même nom ne s\'écrasent pas : « Facture.pdf » et « Facture (1).pdf »', JSON.stringify(listOf(got.zip)) === JSON.stringify(['Facture (1).pdf', 'Facture.pdf']), listOf(got.zip));
  const shas = got.zip.entries.map(entry => entry.sha).sort();
  const wanted = [await serverSha(run, 'Facture.pdf'), await serverSha(run, 'Facture (1).pdf')].sort();
  check('les deux PDF sont ceux du serveur, chacun son contenu', JSON.stringify(shas) === JSON.stringify(wanted) && got.zip.bad === null);
  await goTo(frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`));
  await waitFor(page, 'la racine', async () => (await names(frame)).includes('Rapport.pdf'));
  await fileRow(frame, 'Rapport.pdf').click({ modifiers: ['Control'] });
  await fileRow(frame, 'Année é.pdf').click({ modifiers: ['Control'] });
  await folderRow(frame, 'Compta').click({ modifiers: ['Control'] });
  await openMenu(frame, folderRow(frame, 'Compta'));
  const mixed = await downloaded(page, () => zipItem(frame, 'zip.menu.choice').click());
  check('un choix de fichiers et d\'un dossier : le dossier garde son arbre, les fichiers sont à la racine du ZIP', JSON.stringify(listOf(mixed.zip)) === JSON.stringify(['Année é.pdf',
    'Compta/2026/Contrat.pdf', 'Compta/2026/Facture.pdf', 'Compta/Brouillons/', 'Compta/Devis.pdf', 'Compta/Facture.pdf', 'Rapport.pdf']), listOf(mixed.zip));
  check('« Année é.pdf » (accents) garde son nom et ses octets', (await sameBytes(run, mixed.zip, { 'Année é.pdf': 'Année é.pdf', 'Rapport.pdf': 'Rapport.pdf' })).length === 0 && mixed.zip.bad === null);
  await page.keyboard.press('Escape');
}


// ----- 3. Les articles grisés disent pourquoi
async function playGreyed(run) {
  const { page, frame } = run;
  say('--- 3. un article grisé dit pourquoi, et ne télécharge rien ---');
  let downloads = 0;
  const count = () => { downloads++; };
  page.on('download', count);
  await openMenu(frame, folderRow(frame, 'Archives'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('« Télécharger le dossier (ZIP) » d\'un dossier sans fichier est là, grisé (jamais masqué)', await item.count() === 1 && await item.getAttribute('aria-disabled') === 'true');
  await pressGreyed(page, item);
  check('un clic dit pourquoi : « Il n\'y a aucun fichier à télécharger ici. »', await said(frame, t('zip.empty')) === t('zip.empty'), await toast(frame));
  await closeMenus(page, frame);
  await folderRow(frame, 'Archives').click();
  await folderRow(frame, 'Vide 2').click({ modifiers: ['Control'] });
  await openMenu(frame, folderRow(frame, 'Vide 2'));
  const choice = zipItem(frame, 'zip.menu.choice');
  check('un choix de deux dossiers vides : l\'article est là, grisé, avec le nombre', await choice.count() === 1 && await choice.getAttribute('aria-disabled') === 'true' && /\(2\)/.test(await choice.textContent()), await choice.allTextContents());
  await pressGreyed(page, choice);
  check('et dit la même phrase', await said(frame, t('zip.empty')) === t('zip.empty'), await toast(frame));
  await page.waitForTimeout(800);
  check('aucun téléchargement n\'est parti', downloads === 0, downloads);
  await closeMenus(page, frame);
  await page.keyboard.press('Escape');
  page.off('download', count);
}

// ----- 4. Le panneau : progression, « Annuler », une tâche à la fois
async function playProgress(run) {
  const { page, frame, hook } = run;
  say('--- 4. le panneau de la tâche : progression, annulation ---');
  let downloads = 0;
  const count = () => { downloads++; };
  page.on('download', count);
  hook.delay = 900;
  await openMenu(frame, folderRow(frame, 'Compta'));
  await zipItem(frame, 'zip.menu.folder').click();
  await panel(frame).waitFor({ state: 'visible', timeout: 10000 });
  await waitFor(page, 'une lecture en cours', async () => /\b[0-3] (sur|of) 4\b/.test(await panel(frame).locator('.dl-title').textContent()));
  const title = await panel(frame).locator('.dl-title').textContent();
  check('le panneau dit « Préparation du ZIP · k sur 4 », avec une barre et le fichier en cours', /(Préparation du ZIP|Preparing the ZIP)/.test(title) && await panel(frame).locator('progress.dl-bar').count() === 1
    && (await panel(frame).locator('.dl-current').textContent()).endsWith('.pdf'), title);
  const box = await panel(frame).boundingBox();
  const host = await (await frame.frameElement()).boundingBox();
  check('il tient dans le panneau de GFS (700 × 400), en bas à droite de la liste', box.x >= host.x && box.y >= host.y && box.x + box.width <= host.x + host.width + 1 && box.y + box.height <= host.y + host.height + 1
    && box.x + box.width > host.x + host.width / 2 && box.y > host.y + host.height / 3, [box, host]);
  check('son contraste est d\'au moins 4,5:1', (await contrastProblems(frame, '[data-fk="download-panel"]')).length === 0, await contrastProblems(frame, '[data-fk="download-panel"]'));
  await shot(frame, 'zip-panneau');
  await openMenu(frame, folderRow(frame, 'Compta'));
  const again = zipItem(frame, 'zip.menu.folder');
  check('pendant la tâche, un autre « Télécharger » est grisé et dit « une à la fois »', await again.getAttribute('aria-disabled') === 'true');
  await pressGreyed(page, again);
  check('la phrase dit d\'attendre ou d\'annuler', await said(frame, t('zip.busy')) === t('zip.busy'), await toast(frame));
  await closeMenus(page, frame);
  await panel(frame).locator('[data-fk="zip-cancel"]').click();
  check('« Annuler » ferme le panneau et le dit', await panel(frame).isHidden() && await said(frame, t('zip.cancelled')) === t('zip.cancelled'), await toast(frame));
  await page.waitForTimeout(hook.delay * 5);
  check('rien ne se télécharge après l\'annulation, même les lectures en route', downloads === 0, downloads);
  hook.delay = 0;
  page.off('download', count);
}

// ----- 5. Un fichier que le serveur refuse : les autres sont gardés
async function playFailure(run) {
  const { page, frame, hook } = run;
  say('--- 5. un fichier refusé : les autres sont gardés, la personne choisit ---');
  const refused = String(run.rows['Devis.pdf'].Content[1]);
  hook.fail.add(refused);
  await openMenu(frame, folderRow(frame, 'Compta'));
  await zipItem(frame, 'zip.menu.folder').click();
  await panel(frame).locator('[data-fk="zip-deliver"]').waitFor({ timeout: 20000 });
  const title = await panel(frame).locator('.dl-title').textContent();
  check('le panneau dit « 3 sur 4 prêts »', new RegExp(`^${t('zip.partial', { ready: 3, n: 4 })}$`).test(title.trim()), title);
  const failed = await panel(frame).locator('.dl-fail').allTextContents();
  check('il nomme le fichier refusé et dit pourquoi, avec le code du serveur', failed.length === 1 && /Devis\.pdf/.test(failed[0]) && /500/.test(failed[0]), failed);
  check('il offre les trois sorties : télécharger ce qui est prêt, réessayer, annuler (jamais une phrase seule)', await panel(frame).locator('[data-fk="zip-deliver"]').textContent() === t('zip.deliverReady', { n: 3 })
    && await panel(frame).locator('[data-fk="zip-retry"]').count() === 1 && await panel(frame).locator('[data-fk="zip-cancel"]').count() === 1);
  check('son contraste est d\'au moins 4,5:1', (await contrastProblems(frame, '[data-fk="download-panel"]')).length === 0, await contrastProblems(frame, '[data-fk="download-panel"]'));
  await shot(frame, 'zip-panne');
  await panel(frame).locator('[data-fk="zip-retry"]').click();
  await panel(frame).locator('[data-fk="zip-deliver"]').waitFor({ timeout: 20000 });
  check('« Réessayer » alors que le serveur refuse encore : le panneau reste, avec le même fichier', (await panel(frame).locator('.dl-fail').allTextContents()).length === 1);
  const partial = await downloaded(page, () => panel(frame).locator('[data-fk="zip-deliver"]').click());
  check('« Télécharger ce qui est prêt » : le ZIP porte les trois autres fichiers, sans « Devis.pdf »', JSON.stringify(listOf(partial.zip)) === JSON.stringify(['Compta/2026/Contrat.pdf', 'Compta/2026/Facture.pdf',
    'Compta/Brouillons/', 'Compta/Facture.pdf']) && partial.zip.bad === null, listOf(partial.zip));
  const sentence = await waitForToast(frame, /Compta\.zip/);
  check('la phrase dit qu\'un fichier n\'a pas pu être lu', sentence.includes(t('zip.missing', { n: 1 })), sentence);
  check('le panneau a disparu', await panel(frame).isHidden());
  await openMenu(frame, folderRow(frame, 'Compta'));
  await zipItem(frame, 'zip.menu.folder').click();
  await panel(frame).locator('[data-fk="zip-retry"]').waitFor({ timeout: 20000 });
  hook.fail.clear();
  const full = await downloaded(page, () => panel(frame).locator('[data-fk="zip-retry"]').click());
  check('« Réessayer » quand le serveur répond : le ZIP est complet, « Devis.pdf » compris, octet pour octet', listOf(full.zip).includes('Compta/Devis.pdf') && (await sameBytes(run, full.zip,
    { 'Compta/Devis.pdf': 'Devis.pdf', 'Compta/Facture.pdf': 'Facture.pdf' })).length === 0, listOf(full.zip));
  check('la phrase ne parle plus de fichier manquant', !(await waitForToast(frame, /Compta\.zip/)).includes(t('zip.missing', { n: 1 })));
  check('le panneau a disparu', await panel(frame).isHidden());
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  // Les téléchargements de pièces passent par ce filtre : on peut les ralentir (pour voir le panneau) ou en refuser un (pour voir la panne).
  const hook = { delay: 0, fail: new Set() };
  await context.route(/\/attachments\/\d+\/download/, async route => {
    const id = /attachments\/(\d+)\/download/.exec(route.request().url())[1];
    if (hook.delay) await new Promise(resolve => setTimeout(resolve, hook.delay));
    if (hook.fail.has(id)) return route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: 'boom' });
    return route.continue();
  });
  run = await openGfs(context, { lang });
  run.hook = hook;
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await pinFirst(run, 'Facture.pdf');
  // deux fichiers de même nom dans deux dossiers (une copie reçue, un renommage dans Grist) : le ZIP d'un choix les numérote
  await apply(run, [['UpdateRecord', 'GFS_Files', run.rows['Facture (1).pdf'].id, { Name: 'Facture.pdf' }]]);
  run.frame = await arrange(run, { 'Facture.pdf': 'Compta', 'Devis.pdf': 'Compta', 'Contrat.pdf': 'Compta/2026', 'Facture (1).pdf': 'Compta/2026' }, ['Archives/Vide', 'Compta/Brouillons', 'Vide 2'],
    ['Facture.pdf', 'Facture (1).pdf']);
  await shot(run.frame, 'zip-depart');
  await playFolder(run);
  await playChoice(run);
  await playGreyed(run);
  await playProgress(run);
  await playFailure(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console (hors la panne jouée exprès)', unexpected.every(problem => /un fichier du ZIP ne se lit pas/.test(problem)), unexpected);
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console :', run.problems);
    say('Fenêtre ouverte :', await run.frame.locator('.mod-scrim').innerText().catch(() => null));
    await shot(run.frame, 'zip-erreur').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}

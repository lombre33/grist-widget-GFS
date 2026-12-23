// « Ce dossier, ou partout » (js/explorer/explorer-scope.js, explorer-model.js `searchesHere`, demande du porteur du 08/12 : « le bouton pour chercher par nom en haut ne
// tient pas compte du dossier, il cherche dans tout Grist ») joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier,
// avec de vrais PDF rangés dans des dossiers de « Moi » et de vraies pièces jointes.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-recherche-dossier.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Dans un dossier, la recherche reste dans ce dossier et ses sous-dossiers ; le fil d'Ariane le dit (« Moi › Contrats › Résultats ») ; « Partout » la sort (« Moi › Résultats »)
//      et se rappuie pour revenir ; le bouton tient dans la barre à 700 × 400 sans rien couper.
//   2. Une recherche sans résultat dans le dossier le dit (« Aucun fichier de « Contrats » ne correspond. ») avec « Chercher partout » ; partout, la phrase d'avant.
//   3. La recherche finie, la suivante repart de « ce dossier » ; un autre dossier aussi ; à la racine rien ne change (pas de bouton).
//   4. Les pièces jointes de Grist : même règle ; « Partout » lit les tables pas encore lues.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, pdfFile, importPdf, waitFor, shot, contrastProblems, goTo, names, folders } from './lab-pdf.mjs';
import { upload, row } from './lab-pj.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const sorted = list => [...list].sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const folderRow = (frame, name) => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) });
const crumbsOf = frame => frame.locator('nav.crumbs').innerText().then(text => text.replace(/\s+/g, ' ').trim());
const searchBox = frame => frame.locator('.inp-search input');
const scopeButton = frame => frame.locator('[data-fk="scope"]');
const emptyOf = frame => frame.locator('.empty').innerText().then(text => text.replace(/\s+/g, ' ').trim());
const PIECES = /Pièces jointes de Grist|Grist attachments/;

// Remplace le texte du champ (tout sélectionner, puis taper : le champ n'est jamais vide entre les deux) ; `''` le vide.
async function type(page, frame, text) {
  await searchBox(frame).click();
  await page.keyboard.press('Control+A');
  if (text) await page.keyboard.type(text); else await page.keyboard.press('Delete');
  await page.waitForTimeout(250);
}

async function shownNames(page, frame, count) {
  if (count !== undefined) await waitFor(page, `${count} fichier(s)`, async () => (await names(frame)).length === count, 8000).catch(() => {});
  return sorted(await names(frame));
}

async function newFolder(run, name) {
  const { frame, page } = run;
  await frame.getByRole('button', { name: exact(t('ex.new')) }).click();
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.newFolder')}`) }).click();
  await frame.locator('#nw-title').waitFor();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  try { await frame.locator('[data-fk="ask-yes"]').click({ timeout: 3000 }); } catch { /* la table du rangement existe déjà */ }
  await sleep(1200);
}

async function importHere(run, file, expected) {
  const { page, frame } = run;
  await importPdf(page, frame, pdfFile(file, 1, file.replace('.pdf', '')).file);
  try { await frame.locator('[data-fk="ask-yes"]').click({ timeout: 3000 }); } catch { /* pas de question */ }
  await waitFor(page, `${file} dans la liste`, async () => (await names(frame)).includes(file), 30000);
  return expected;
}

async function prepare(run) {
  const { page, frame } = run;
  say('--- 0. des PDF rangés dans des dossiers ---');
  await importHere(run, 'Racine.pdf');
  await newFolder(run, 'Contrats');
  await folderRow(frame, 'Contrats').dblclick();
  await sleep(500);
  await importHere(run, 'Contrat-A.pdf');
  await newFolder(run, 'Archives');
  await folderRow(frame, 'Archives').dblclick();
  await sleep(500);
  await importHere(run, 'Contrat-vieux.pdf');
  await frame.locator('nav.crumbs button', { hasText: exact(t('ex.me')) }).click();
  await sleep(500);
  await importHere(run, 'Facture-contrat.pdf');
  check('la racine porte « Racine.pdf » et « Facture-contrat.pdf » ; « Contrats » est un dossier', same(await shownNames(page, frame), ['Facture-contrat.pdf', 'Racine.pdf']) && (await folders(frame)).includes('Contrats'),
    [await names(frame), await folders(frame)]);
}

// ----- 1. Dans un dossier, la recherche reste dans ce dossier
async function playHere(run) {
  const { page, frame } = run;
  say('--- 1. ce dossier, puis partout ---');
  await folderRow(frame, 'Contrats').dblclick();
  await sleep(500);
  check('sans recherche, pas de bouton « Partout »', await scopeButton(frame).isHidden());
  await type(page, frame, 'contrat');
  check('« contrat » cherché dans « Contrats » : ses fichiers et ceux de « Archives », pas « Facture-contrat.pdf » de la racine', same(await shownNames(page, frame, 2), ['Contrat-A.pdf', 'Contrat-vieux.pdf']), await names(frame));
  check('le fil d\'Ariane dit où ça cherche : « Moi › Contrats › Résultats »', await crumbsOf(frame) === `${t('ex.me')} ${t('ex.results').length ? '' : ''}Contrats ${t('ex.results')}`.replace(`${t('ex.me')} Contrats`, `${t('ex.me')} Contrats`), await crumbsOf(frame));
  const scope = scopeButton(frame);
  check('« Partout » est là, pas enfoncé, et son titre nomme le dossier', await scope.isVisible() && (await scope.textContent()).trim() === t('ex.scope.all') && (await scope.getAttribute('aria-pressed')) === 'false'
    && (await scope.getAttribute('title')) === t('ex.scope.allHint', { folder: 'Contrats' }), [await scope.textContent(), await scope.getAttribute('title')]);
  const bar = await frame.locator('.ex-nav-row').boundingBox();
  const field = await searchBox(frame).boundingBox();
  const button = await scope.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  check('à 700 × 400 la barre tient : le bouton, le champ et « Nouveau » sont entiers dans le panneau, sans défilement', button.x >= bar.x && button.x + button.width <= field.x && field.x + field.width <= panel.x + panel.width
    && await frame.locator('.ex-nav-row').evaluate(node => node.scrollWidth <= node.clientWidth + 1), [bar, field, button]);
  check('la barre et la liste se lisent (4,5:1) en clair et en sombre', (await contrastProblems(frame, '.ex-head')).length === 0 && (await contrastProblems(frame, '.ex-main')).length === 0,
    [await contrastProblems(frame, '.ex-head'), await contrastProblems(frame, '.ex-main')]);
  await shot(frame, 'recherche-1-ce-dossier');
  await scope.click();
  check('« Partout » (à la vraie souris) : « Facture-contrat.pdf » de la racine entre dans la liste', same(await shownNames(page, frame, 3), ['Contrat-A.pdf', 'Contrat-vieux.pdf', 'Facture-contrat.pdf']), await names(frame));
  check('le bouton est enfoncé et le fil d\'Ariane devient « Moi › Résultats »', (await scope.getAttribute('aria-pressed')) === 'true' && await crumbsOf(frame) === `${t('ex.me')} ${t('ex.results')}`
    && (await scope.getAttribute('title')) === t('ex.scope.backHint'), [await crumbsOf(frame), await scope.getAttribute('aria-pressed')]);
  await shot(frame, 'recherche-2-partout');
  await scope.click();
  check('un second clic revient à « ce dossier »', same(await shownNames(page, frame, 2), ['Contrat-A.pdf', 'Contrat-vieux.pdf']) && (await scope.getAttribute('aria-pressed')) === 'false', await names(frame));
  check('un clic sur « Contrats » dans le fil d\'Ariane quitte la recherche et ramène au dossier', await (async () => {
    await frame.locator('nav.crumbs button', { hasText: exact('Contrats') }).click();
    await sleep(400);
    return await searchBox(frame).inputValue() === '' && same(await shownNames(page, frame), ['Contrat-A.pdf']) && await scopeButton(frame).isHidden();
  })(), [await names(frame), await crumbsOf(frame)]);
}

// ----- 2. Rien dans ce dossier : la phrase et le bouton
async function playEmpty(run) {
  const { page, frame } = run;
  say('--- 2. rien dans ce dossier ---');
  await type(page, frame, 'facture');
  check('« facture » n\'est pas dans « Contrats » : la phrase le dit avec le nom du dossier, et propose de chercher partout', await emptyOf(frame) === `${t('ex.emptySearchHere', { folder: 'Contrats' })} ${t('ex.scope.searchAll')}`, await emptyOf(frame));
  await shot(frame, 'recherche-3-vide');
  await frame.locator('[data-fk="empty-everywhere"]').click();
  check('« Chercher partout » (à la vraie souris) trouve « Facture-contrat.pdf »', same(await shownNames(page, frame, 1), ['Facture-contrat.pdf']) && (await scopeButton(frame).getAttribute('aria-pressed')) === 'true', await names(frame));
  await type(page, frame, 'zzzz');
  check('partout et rien : la phrase le dit, et le bouton efface la recherche', await emptyOf(frame) === `${t('ex.emptySearch')} ${t('ex.emptySearch.text')} ${t('ex.emptySearch.clear')}` && await frame.locator('[data-fk="empty-everywhere"]').count() === 0, await emptyOf(frame));
}

// ----- 3. Repartir de « ce dossier »
async function playReset(run) {
  const { page, frame } = run;
  say('--- 3. la recherche suivante repart de « ce dossier » ---');
  await type(page, frame, '');
  check('le champ vidé, le bouton disparaît et le dossier revient', await scopeButton(frame).isHidden() && same(await shownNames(page, frame, 1), ['Contrat-A.pdf']), await names(frame));
  await type(page, frame, 'contrat');
  check('une nouvelle recherche dans le même dossier repart de « ce dossier » (pas enfoncé, la racine absente)', same(await shownNames(page, frame, 2), ['Contrat-A.pdf', 'Contrat-vieux.pdf'])
    && (await scopeButton(frame).getAttribute('aria-pressed')) === 'false', await names(frame));
  await scopeButton(frame).click();
  await type(page, frame, '');
  await folderRow(frame, 'Archives').dblclick();
  await sleep(500);
  await type(page, frame, 'contrat');
  check('dans « Archives » : seulement son fichier ; « Partout » dit dans « Contrats » ne vaut pas ici', same(await shownNames(page, frame, 1), ['Contrat-vieux.pdf']) && (await scopeButton(frame).getAttribute('aria-pressed')) === 'false', await names(frame));
  await type(page, frame, 'racine');
  check('« Racine.pdf » n\'est pas dans « Archives » : la phrase nomme « Archives »', await emptyOf(frame) === `${t('ex.emptySearchHere', { folder: 'Archives' })} ${t('ex.scope.searchAll')}`, await emptyOf(frame));
  await type(page, frame, '');
  await frame.locator('nav.crumbs button', { hasText: exact(t('ex.me')) }).click();
  await sleep(500);
  await type(page, frame, 'contrat');
  check('à la racine, rien ne change : tout est cherché, sans bouton « Partout »', same(await shownNames(page, frame, 3), ['Contrat-A.pdf', 'Contrat-vieux.pdf', 'Facture-contrat.pdf']) && await scopeButton(frame).isHidden(), await names(frame));
  await shot(frame, 'recherche-4-racine');
  await type(page, frame, '');
}

// ----- 4. Les pièces jointes de Grist
async function playAttachments(run) {
  const { page, frame, docId } = run;
  say('--- 4. les pièces jointes de Grist ---');
  await call(page, 'POST', `/api/docs/${docId}/tables`, { tables: [
    { id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } }] },
    { id: 'Factures', columns: [{ id: 'Libelle', fields: { type: 'Text' } }, { id: 'Scan', fields: { type: 'Attachments' } }] }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Dossier un' } }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Factures/records`, { records: [{ fields: { Libelle: 'Facture mars' } }] });
  const ids = {};
  for (const [key, name, table] of [['contrat', 'contrat.pdf', 'Dossiers'], ['devis', 'devis.pdf', 'Dossiers'], ['facture', 'facture.pdf', 'Factures']]) {
    ids[key] = await upload(page, docId, name, 'application/pdf', pdfFile(name, 1, key).file.buffer);
    void table;
  }
  await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', ids.contrat, ids.devis] }], ['UpdateRecord', 'Factures', 1, { Scan: ['L', ids.facture] }]]);
  await page.waitForTimeout(1500);
  await goTo(frame, PIECES);
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les pièces', async () => (await names(frame)).length === 2);
  await type(page, frame, 'pdf');
  check('dans « Dossiers › Piece », « pdf » ne cherche que ce dossier : deux pièces, pas celle de « Factures »', same(await shownNames(page, frame, 2), ['contrat.pdf', 'devis.pdf']), await names(frame));
  check('le bouton « Partout » est là, et le fil d\'Ariane garde le dossier des pièces', await scopeButton(frame).isVisible() && (await crumbsOf(frame)).endsWith(`Piece ${t('ex.results')}`), await crumbsOf(frame));
  await shot(frame, 'recherche-5-pj');
  await scopeButton(frame).click();
  check('« Partout » lit la table « Factures » (pas encore ouverte) et la recherche la couvre : trois pièces', same(await shownNames(page, frame, 3), ['contrat.pdf', 'devis.pdf', 'facture.pdf']), await names(frame));
  check('partout, le fil d\'Ariane dit « Pièces jointes de Grist › Résultats »', (await crumbsOf(frame)).endsWith(t('ex.results')) && !(await crumbsOf(frame)).includes('Piece'), await crumbsOf(frame));
  await scopeButton(frame).click();
  check('« ce dossier » : les deux pièces seulement', same(await shownNames(page, frame, 2), ['contrat.pdf', 'devis.pdf']), await names(frame));
  await type(page, frame, '');
  check('la barre tient encore à 700 × 400 avec le bouton (rien de coupé)', await frame.locator('.ex-nav-row').evaluate(node => node.scrollWidth <= node.clientWidth + 1), await frame.locator('.ex-nav-row').boundingBox());
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang });
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playHere(run);
  await playEmpty(run);
  await playReset(run);
  await playAttachments(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}

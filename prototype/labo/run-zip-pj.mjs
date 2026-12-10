// « Télécharger en ZIP » dans le dossier « Pièces jointes de Grist » (lot 2 du 10/12 ; js/explorer/download-control.js, pj-folder.js `fetch`, explorer-pj-menus.js), joué dans un
// VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. Un document porte deux tables à colonnes « Pièces jointes » (Dossiers : Piece, Photo, Vide ;
// Factures : Scan), une table sans pièce et de vraies pièces. Chaque ZIP est relu par Python et comparé octet pour octet aux fichiers envoyés au serveur.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-zip-pj.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le menu d'une table non lue : « Télécharger le dossier (ZIP) » est là, ouvert ; la table (et elle seule) se lit au départ ; le ZIP porte ses colonnes et sa colonne vide.
//   2. Le menu d'une colonne ; un choix de pièces (Ctrl+clic) : « Télécharger en ZIP (2) » est permis dans cette vue qui se lit seulement, les autres gestes restent grisés.
//   3. Une colonne vide : l'article est grisé et le clic dit pourquoi.
//   4. Une pièce que le serveur refuse : les autres sont gardées, le panneau dit laquelle ; « Télécharger ce qui est prêt ».
//   5. Un document à règle d'accès (colonne fermée aux non-propriétaires) : le jeton qui peut écrire refait la lecture, mêmes octets.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, pdfFile, shot, waitFor, goTo, toast, waitForToast, pressGreyed, contrastProblems } from './lab-pdf.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { PNG, upload, rowsOf, row } from './lab-pj.mjs';
import { sha, panel, readZip, downloaded, listOf, openMenu, zipItem, closeMenus, stamp, hookDownloads } from './lab-zip.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const PJ = /Pièces jointes de Grist|Grist attachments/;
const captionOf = async (frame, name) => (await row(frame, name).locator('.ty .pill').textContent()).trim();
const folderRow = row;

async function prepare(run) {
  const { page, docId } = run;
  say('--- 0. un document avec des pièces jointes ---');
  await call(page, 'POST', `/api/docs/${docId}/tables`, { tables: [
    { id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } }, { id: 'Photo', fields: { type: 'Attachments' } },
      { id: 'Vide', fields: { type: 'Attachments' } }] },
    { id: 'Factures', columns: [{ id: 'Libelle', fields: { type: 'Text' } }, { id: 'Scan', fields: { type: 'Attachments' } }] },
    { id: 'Notes', columns: [{ id: 'Texte', fields: { type: 'Text' } }] }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Dossier un' } }, { fields: { Nom: 'Dossier deux' } }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Factures/records`, { records: [{ fields: { Libelle: 'Facture mars' } }] });
  const contrat = pdfFile('contrat.pdf', 2, 'Contrat');
  const devis = pdfFile('devis.pdf', 1, 'Devis');
  const scan = pdfFile('scan.pdf', 1, 'Scan');
  const budget = Buffer.from('PK tableur de poche');
  run.sent = { 'contrat.pdf': contrat.file.buffer, 'devis.pdf': devis.file.buffer, 'logo.png': PNG, 'budget.xlsx': budget, 'scan.pdf': scan.file.buffer };
  run.ids = {
    contrat: await upload(page, docId, 'contrat.pdf', 'application/pdf', contrat.file.buffer),
    devis: await upload(page, docId, 'devis.pdf', 'application/pdf', devis.file.buffer),
    logo: await upload(page, docId, 'logo.png', 'image/png', PNG),
    budget: await upload(page, docId, 'budget.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', budget),
    scan: await upload(page, docId, 'scan.pdf', 'application/pdf', scan.file.buffer),
  };
  const { ids } = run;
  await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', ids.contrat, ids.budget], Photo: ['L', ids.logo] }], ['UpdateRecord', 'Dossiers', 2, { Piece: ['L', ids.devis] }],
    ['UpdateRecord', 'Factures', 1, { Scan: ['L', ids.scan] }]]);
  await page.waitForTimeout(1500);
}

const shaIn = (zip, path) => zip.entries.find(entry => entry.name === path)?.sha;
const snapshot = async run => ({ tables: (await run.rest.tables()).join(), dossiers: (await run.rest.rows('Dossiers')).length, factures: (await run.rest.rows('Factures')).length });

// ----- 1. Une table : elle se lit au départ, elle seule
async function playTable(run) {
  const { page, frame } = run;
  say('--- 1. « Télécharger le dossier (ZIP) » sur une table ---');
  const before = await snapshot(run);
  await goTo(frame, PJ);
  await waitFor(page, 'les tables', async () => (await rowsOf(frame)).length === 2);
  check('avant le geste, les tables ne sont pas lues : un tiret, jamais « 0 fichier »', await captionOf(frame, 'Dossiers') === '—' && await captionOf(frame, 'Factures') === '—');
  await openMenu(frame, folderRow(frame, 'Dossiers'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('le menu d\'une table porte « Télécharger le dossier (ZIP) », ouvert (on ne sait pas encore ce que la table porte)', await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true');
  await shot(frame, 'zip-pj-menu');
  const got = await downloaded(page, () => item.click());
  check('le ZIP s\'appelle comme la table : « Dossiers.zip »', got.name === 'Dossiers.zip', got.name);
  check('il porte les colonnes, leurs pièces et la colonne vide', JSON.stringify(listOf(got.zip)) === JSON.stringify(['Dossiers/Photo/logo.png', 'Dossiers/Piece/budget.xlsx', 'Dossiers/Piece/contrat.pdf',
    'Dossiers/Piece/devis.pdf', 'Dossiers/Vide/']), listOf(got.zip));
  check('Python relit le ZIP sans erreur', got.zip.bad === null);
  const same = [['Dossiers/Photo/logo.png', 'logo.png'], ['Dossiers/Piece/budget.xlsx', 'budget.xlsx'], ['Dossiers/Piece/contrat.pdf', 'contrat.pdf'], ['Dossiers/Piece/devis.pdf', 'devis.pdf']]
    .filter(([path, name]) => shaIn(got.zip, path) !== sha(run.sent[name])).map(([path]) => path);
  check('chaque pièce est, octet pour octet, celle qui a été envoyée au serveur', same.length === 0, same);
  await waitFor(page, 'la table lue', async () => /\d/.test(await captionOf(frame, 'Dossiers')));
  check('la table désignée s\'est lue (son compte s\'affiche), pas l\'autre', await captionOf(frame, 'Dossiers') !== '—' && await captionOf(frame, 'Factures') === '—', [await captionOf(frame, 'Dossiers'),
    await captionOf(frame, 'Factures')]);
  check('rien n\'est écrit dans le document', JSON.stringify(await snapshot(run)) === JSON.stringify(before), await snapshot(run));
}

// ----- 2. Une colonne, puis un choix de pièces
async function playColumnAndChoice(run) {
  const { page, frame } = run;
  say('--- 2. une colonne, un choix de pièces ---');
  await row(frame, 'Factures').dblclick();
  await waitFor(page, 'la colonne Scan', async () => (await rowsOf(frame)).join() === 'Scan');
  await openMenu(frame, folderRow(frame, 'Scan'));
  const column = await downloaded(page, () => zipItem(frame, 'zip.menu.folder').click());
  check('le menu d\'une colonne : « Scan.zip » porte « Scan/scan.pdf », octet pour octet', column.name === 'Scan.zip' && JSON.stringify(listOf(column.zip)) === JSON.stringify(['Scan/scan.pdf'])
    && shaIn(column.zip, 'Scan/scan.pdf') === sha(run.sent['scan.pdf']), [column.name, listOf(column.zip)]);
  await goTo(frame, PJ);
  await row(frame, 'Dossiers').dblclick();
  await waitFor(page, 'les colonnes de Dossiers', async () => (await rowsOf(frame)).join() === 'Photo,Piece,Vide');
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les pièces', async () => (await rowsOf(frame)).length === 3);
  await row(frame, 'contrat.pdf').click();
  await row(frame, 'budget.xlsx').click({ modifiers: ['Control'] });
  await openMenu(frame, row(frame, 'budget.xlsx'));
  const item = zipItem(frame, 'zip.menu.choice');
  check('le menu du choix de deux pièces porte « Télécharger en ZIP (2) », ouvert dans cette vue qui se lit seulement', await item.count() === 1 && await item.getAttribute('aria-disabled') !== 'true'
    && /\(2\)\s*$/.test(await item.textContent()), await item.allTextContents());
  const renameItem = frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.rename')}`) });
  check('les gestes qui changent les cellules restent grisés', await renameItem.getAttribute('aria-disabled') === 'true');
  await shot(frame, 'zip-pj-choix');
  const choice = await downloaded(page, () => item.click());
  check('le ZIP du choix porte la date et les deux pièces à plat', choice.name === `${t('zip.chosenName', { date: stamp() })}.zip` && JSON.stringify(listOf(choice.zip)) === JSON.stringify(['budget.xlsx',
    'contrat.pdf']) && shaIn(choice.zip, 'contrat.pdf') === sha(run.sent['contrat.pdf']) && shaIn(choice.zip, 'budget.xlsx') === sha(run.sent['budget.xlsx']), [choice.name, listOf(choice.zip)]);
  await page.keyboard.press('Escape');
}

// ----- 3. Une colonne vide
async function playEmpty(run) {
  const { page, frame } = run;
  say('--- 3. une colonne vide ---');
  await goTo(frame, PJ);
  await row(frame, 'Dossiers').dblclick();
  await waitFor(page, 'les colonnes de Dossiers', async () => (await rowsOf(frame)).join() === 'Photo,Piece,Vide');
  await openMenu(frame, folderRow(frame, 'Vide'));
  const item = zipItem(frame, 'zip.menu.folder');
  check('la colonne lue et vide : l\'article est là, grisé', await item.count() === 1 && await item.getAttribute('aria-disabled') === 'true');
  await pressGreyed(page, item);
  check('le clic dit : « Il n\'y a aucun fichier à télécharger ici. »', await waitForToast(frame, new RegExp(t('zip.empty').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))) === t('zip.empty'), await toast(frame));
  await closeMenus(page, frame);
}

// ----- 4. Une pièce refusée par le serveur
async function playFailure(run) {
  const { page, frame, hook } = run;
  say('--- 4. une pièce que le serveur refuse ---');
  await goTo(frame, PJ);
  hook.fail.add(String(run.ids.devis));
  await openMenu(frame, folderRow(frame, 'Dossiers'));
  await zipItem(frame, 'zip.menu.folder').click();
  await panel(frame).locator('[data-fk="zip-deliver"]').waitFor({ timeout: 20000 });
  const failed = await panel(frame).locator('.dl-fail').allTextContents();
  check('le panneau dit « 3 sur 4 prêts », nomme « devis.pdf » et la raison avec le code du serveur', new RegExp(`^${t('zip.partial', { ready: 3, n: 4 })}$`).test((await panel(frame).locator('.dl-title')
    .textContent()).trim()) && failed.length === 1 && /devis\.pdf/.test(failed[0]) && /500/.test(failed[0]), failed);
  check('son contraste est d\'au moins 4,5:1', (await contrastProblems(frame, '[data-fk="download-panel"]')).length === 0);
  await shot(frame, 'zip-pj-panne');
  const partial = await downloaded(page, () => panel(frame).locator('[data-fk="zip-deliver"]').click());
  check('« Télécharger ce qui est prêt » : le ZIP porte les trois autres pièces, sans « devis.pdf »', listOf(partial.zip).length === 4 && !listOf(partial.zip).includes('Dossiers/Piece/devis.pdf')
    && partial.zip.bad === null, listOf(partial.zip));
  hook.fail.clear();
}

// ----- 5. Un document à règle d'accès : Grist refuse la pièce au jeton en lecture seule
async function playRule(run) {
  const { page } = run;
  say('--- 5. une colonne fermée aux non-propriétaires : le ZIP se fait quand même ---');
  await apply(run, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Dossiers', colIds: 'Piece' }],
    ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: 'user.Access != OWNER', permissionsText: '-R', rulePos: 1, memo: 'Piece fermée aux non-propriétaires' }]]);
  await page.waitForTimeout(1000);
  const frame = await reloadGfs(run);
  await goTo(frame, PJ);
  await row(frame, 'Dossiers').click({ button: 'right' });
  await frame.locator('.menu').waitFor();
  const got = await downloaded(page, () => zipItem(frame, 'zip.menu.folder').click());
  check('le propriétaire obtient le ZIP malgré la règle (jeton refait avec la clé qui peut écrire) : mêmes quatre pièces, mêmes octets', listOf(got.zip).length === 5
    && shaIn(got.zip, 'Dossiers/Piece/contrat.pdf') === sha(run.sent['contrat.pdf']) && shaIn(got.zip, 'Dossiers/Piece/devis.pdf') === sha(run.sent['devis.pdf']) && got.zip.bad === null, listOf(got.zip));
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  const hook = await hookDownloads(context);
  run = await openGfs(context, { lang });
  run.hook = hook;
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playTable(run);
  await playColumnAndChoice(run);
  await playEmpty(run);
  await playFailure(run);
  await playRule(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console (hors la panne jouée exprès)', unexpected.every(problem => /un fichier du ZIP ne se lit pas/.test(problem)), unexpected);
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console :', run.problems);
    await shot(run.frame, 'zip-pj-erreur').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}

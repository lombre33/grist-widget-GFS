// Les dossiers reçus d'un autre document en favori (lot 3 des favoris de l'explorateur, décidé par le porteur le 09/12 ; contrats 6.4, point 11), joués dans un VRAI Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier. Ce que le moteur de Sync+ fait arriver (la table `GFS_Received`, les colonnes de l'envoyeur, le nom du
// dossier) est déjà mesuré par run-dossiers-recus.mjs (faits vérifiés 99) : ici la table est posée par l'API REST de Grist, avec les mêmes colonnes, et la suite (renommer le dossier
// chez l'envoyeur, refuser ses fichiers) est jouée de la même façon ; les épingles, elles, sont celles que GFS écrit pour de vrai.
// Un seul compte (le propriétaire, `essai@example.com`) : la règle « chacun son rangement » est celle de `GFS_Filing`, mesurée avec les espaces (run-favoris-espaces.mjs).
//   1. épingler « Contrats » (le bouton de la ligne dans « Partagés avec moi ») et « Devis » (le menu) : une ligne `gfs-dossiers-recus` chacune (l'identifiant du dossier, le nom, « Favori »),
//      aucune ligne d'état de dossier, aucune écriture dans la table des arrivées ;
//   2. « Favoris » les liste avant les fichiers, avec « Partagés avec moi » à côté du nom, le volet les compte ; un double clic ouvre le dossier reçu ; rechargé, tout revient ;
//   3. Ctrl+Z, Ctrl+Y ;
//   4. l'envoyeur renomme le dossier : l'épingle devient une ligne GRISÉE (cadenas, « Indisponible », la phrase entière), jamais effacée ; « Retirer des favoris » l'efface ; Ctrl+Z la remet ;
//      le nom d'avant revenu, elle se rallume ;
//   5. tous les fichiers du dossier sont refusés : même chose.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark. REPO_DIR="$(realpath ../..)" node run-favoris-recus.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, importSamples, shot as pdfShot, contrastProblems } from './lab-pdf.mjs';
import { gfsFrame, shareWithEditorAndViewer } from './lab-droits.mjs';
import { apply, rowsOf } from './lab-rest.mjs';
import { activateSharing, watchToasts } from './lab-dossier-moi.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const OWNER = 'essai@example.com';
const FILING = 'GFS_Filing', ARRIVALS = 'GFS_Received', PIN = 'gfs-dossiers-recus';
const shot = (frame, name) => pdfShot(frame, `favoris-recus-${lang}-${scheme}-${name}`);
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const until = async (test, ms = 10000) => { const started = Date.now(); while (Date.now() - started < ms) { if (await test()) return true; await new Promise(resolve => setTimeout(resolve, 200)); } return false; };
const idOf = name => `${ARRIVALS}:${name}`;
const groupRow = (frame, name) => frame.locator(`.ls-row.folder[data-key="grp:${idOf(name)}"]`);
const lostRow = (frame, name) => frame.locator(`.ls-row.folder[data-key="lost:${idOf(name)}"]`);
const toShared = async frame => { await frame.locator('.tr-row[data-view="shared"]').click(); await frame.locator('.ls-row, .empty').first().waitFor(); };
const toFav = async frame => { await frame.locator('.tr-row[data-view="fav"]').click(); await frame.locator('.ls-row, .empty').first().waitFor(); };
const favCount = frame => frame.locator('.tr-row[data-view="fav"] .cnt').textContent().catch(() => '');
const menuItem = (frame, label) => frame.getByRole('menuitem', { name: new RegExp(`^${label}`) });
const listed = frame => frame.locator('.ls-row').evaluateAll(nodes => nodes.map(node => [node.dataset.key, node.querySelector('.nm .t').textContent]));
const pinRows = async run => ((await rowsOf(run, FILING)) || []).filter(row => row.App === PIN);
const ids = rows => rows.map(row => row.File).sort();
const nameOf = row => { try { return JSON.parse(row.Value).name; } catch { return null; } };
const stateLines = async run => ((await rowsOf(run, FILING)) || []).filter(row => !row.App && !row.File && row.Folder);

async function reopen(run) {
  await run.frame.evaluate(() => location.reload());
  await run.page.waitForTimeout(1500);
  run.frame = await gfsFrame(run.page);
  await run.page.waitForTimeout(800);
  return run.frame;
}
async function pressPin(frame, row) {
  await row.waitFor({ timeout: 20000 });
  await row.hover();
  await row.locator('.rb.pin').click();
  await frame.page().waitForTimeout(900);
}
async function openMenu(frame, row) {
  await row.waitFor({ timeout: 20000 });
  await row.click({ button: 'right' });
  await frame.locator('.menu').waitFor();
}
// Une arrivée : les colonnes de l'envoyeur (celles de `js/files/gfs-files.js`), le nom du dossier, aucune marque (à accepter).
const arrival = (n, name, folder, extra = {}) => ({ FileId: `f${n}`, Name: name, Type: 'application/pdf', Date: 1762000000 + n, Author: 'compta@exemple.fr', Size: 2000 + n, Origin: 'import',
  SharedFolder: folder, ...extra });

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  await shareWithEditorAndViewer(run.page, run.docId);
  await importSamples(run);
  say('--- 1. le décor : activer le partage, une table d\'arrivées avec deux dossiers reçus ---');
  run.frame = await activateSharing(run, 'Facture.pdf');
  const columns = [['FileId', 'Text'], ['Name', 'Text'], ['Type', 'Text'], ['Date', 'Numeric'], ['Author', 'Text'], ['Size', 'Numeric'], ['Origin', 'Text'], ['SharedFolder', 'Text'],
    ['Accepted', 'Bool'], ['Refused', 'Bool'], ['Supprimee_a_la_source', 'Bool']].map(([id, type]) => ({ id, type }));
  const made = await apply(run, [['AddTable', ARRIVALS, columns]]);
  check('la table des arrivées est créée', made.status === 200, made.text);
  const rowsToAdd = [arrival(1, 'Contrat A.pdf', 'Contrats', { Accepted: true }), arrival(2, 'Contrat B.pdf', 'Contrats'), arrival(3, 'Devis 12.pdf', 'Devis'), arrival(4, 'Seul.pdf', '')];
  const added = await apply(run, rowsToAdd.map(fields => ['AddRecord', ARRIVALS, null, fields]));
  check('quatre arrivées : deux fichiers dans « Contrats », un dans « Devis », un sans dossier', added.status === 200, added.text);
  let frame = await reopen(run);
  await toShared(frame);
  check('« Partagés avec moi » montre les deux dossiers reçus et le fichier seul', same((await listed(frame)).map(([key]) => key), [`grp:${idOf('Contrats')}`, `grp:${idOf('Devis')}`,
    (await listed(frame))[2] && (await listed(frame))[2][0]]), await listed(frame));
  const before = { arrivals: await rowsOf(run, ARRIVALS), states: await stateLines(run) };

  say('--- 2. épingler « Contrats » (le bouton de la ligne) et « Devis » (le menu) ---');
  const pin = groupRow(frame, 'Contrats').locator('.rb.pin');
  await groupRow(frame, 'Contrats').hover();
  check('la ligne d\'un dossier reçu a son épingle (éteinte)', (await pin.count()) === 1 && (await pin.getAttribute('aria-pressed')) === 'false');
  await pressPin(frame, groupRow(frame, 'Contrats'));
  check('l\'épingle est allumée à l\'écran', (await groupRow(frame, 'Contrats').locator('.rb.pin').getAttribute('aria-pressed')) === 'true');
  let rows = await pinRows(run);
  check('une ligne `gfs-dossiers-recus` : l\'identifiant du dossier, son nom, « Favori » vrai, à l\'adresse de la personne', rows.length === 1 && rows[0].File === idOf('Contrats') &&
    rows[0].User === OWNER && rows[0].Favorite === true && nameOf(rows[0]) === 'Contrats' && !rows[0].Folder, rows);
  await openMenu(frame, groupRow(frame, 'Devis'));
  check('le menu du dossier reçu propose « Épingler en favori »', (await menuItem(frame, t('ex.pin')).count()) === 1);
  await menuItem(frame, t('ex.pin')).click();
  await until(async () => (await pinRows(run)).length === 2);
  rows = await pinRows(run);
  check('la seconde ligne est celle de « Devis »', same(ids(rows), [idOf('Contrats'), idOf('Devis')]), rows);
  const after = { arrivals: await rowsOf(run, ARRIVALS), states: await stateLines(run) };
  check('aucune ligne d\'état de dossier, aucune écriture dans la table des arrivées', same(before, after), { before, after });

  say('--- 3. « Favoris » : les deux, le volet les compte, un double clic ouvre le dossier reçu ; rechargé, tout revient ---');
  await toFav(frame);
  check('le volet compte deux favoris', (await favCount(frame)) === '2', await favCount(frame));
  check('« Favoris » liste les deux dossiers reçus', same((await listed(frame)).map(([, name]) => name), ['Contrats', 'Devis']), await listed(frame));
  const hints = await frame.locator('.ls-row .nm .hint').allTextContents();
  check('à côté du nom : « Partagés avec moi »', same(hints, [t('rx.view'), t('rx.view')]), hints);
  check('la liste tient à 700 × 400, contraste de 4,5:1', (await contrastProblems(frame, '.ls-list, .explorer')).length === 0, await contrastProblems(frame, '.ls-list, .explorer'));
  await shot(frame, '1-favoris');
  frame = await reopen(run);
  await toFav(frame);
  check('rechargé, les deux sont là et le volet les compte', same((await listed(frame)).map(([, name]) => name), ['Contrats', 'Devis']) && (await favCount(frame)) === '2');
  await groupRow(frame, 'Contrats').dblclick();
  check('le double clic ouvre le dossier reçu : « Partagés avec moi › Contrats »', await until(async () => (await frame.locator('.crumbs').innerText()).replace(/[\s›>]+/g, ' ').trim()
    .endsWith(`${t('rx.view')} Contrats`)), (await frame.locator('.crumbs').innerText()).replace(/\s+/g, ' '));
  check('ses deux fichiers sont dans la liste', (await frame.locator('.ls-row:not(.folder)').count()) === 2);

  say('--- 4. Ctrl+Z et Ctrl+Y ---');
  const toasts = await watchToasts(frame);
  await toShared(frame);
  await pressPin(frame, groupRow(frame, 'Devis'));
  check('« Devis » est désépinglé (sa ligne est effacée)', await until(async () => same(ids(await pinRows(run)), [idOf('Contrats')])), ids(await pinRows(run)));
  await run.page.keyboard.press('Control+z');
  check('Ctrl+Z remet la ligne', await until(async () => same(ids(await pinRows(run)), [idOf('Contrats'), idOf('Devis')])), ids(await pinRows(run)));
  check('la phrase dit le nom du dossier, pas son identifiant', await until(async () => (await toasts()).some(text => text.includes('« Devis »') || text.includes('“Devis”'))), await toasts());
  await run.page.keyboard.press('Control+y');
  check('Ctrl+Y la retire de nouveau', await until(async () => same(ids(await pinRows(run)), [idOf('Contrats')])), ids(await pinRows(run)));
  await run.page.keyboard.press('Control+z');
  await until(async () => (await pinRows(run)).length === 2);

  say('--- 5. l\'envoyeur renomme « Contrats » : l\'épingle est grisée, jamais effacée ---');
  const contratsRows = ((await rowsOf(run, ARRIVALS)) || []).filter(row => row.SharedFolder === 'Contrats');
  await apply(run, contratsRows.map(row => ['UpdateRecord', ARRIVALS, row.id, { SharedFolder: 'Contrats 2026' }]));
  frame = await reopen(run);
  await toFav(frame);
  await lostRow(frame, 'Contrats').waitFor({ timeout: 20000 });
  check('la ligne « Contrats » est grisée (cadenas, « Indisponible »), « Devis » reste ordinaire', (await lostRow(frame, 'Contrats').getAttribute('class')).includes('lk') &&
    (await lostRow(frame, 'Contrats').locator('.pill').textContent()) === t('ex.lost.pill') && (await lostRow(frame, 'Contrats').locator('use').first().getAttribute('href')) === '#i-lock' &&
    (await groupRow(frame, 'Devis').count()) === 1, await listed(frame));
  check('la phrase entière au survol', (await lostRow(frame, 'Contrats').getAttribute('title')) === t('ex.lost.received', { name: 'Contrats' }));
  check('le volet compte les deux (la grisée aussi)', (await favCount(frame)) === '2', await favCount(frame));
  check('la ligne n\'a pas disparu de la table : jamais effacée toute seule', same(ids(await pinRows(run)), [idOf('Contrats'), idOf('Devis')]), ids(await pinRows(run)));
  await lostRow(frame, 'Contrats').click();
  const info = (await frame.locator('.inf').innerText()).replace(/\s+/g, ' ');
  check('la barre du bas dit ce qu\'était la ligne et pourquoi', info.includes('Contrats') && info.includes(t('ex.lost.kindReceived')) && info.includes(t('ex.lost.hintReceived')), info);
  await shot(frame, '2-grisee');
  await lostRow(frame, 'Contrats').dblclick();
  check('le double clic dit la phrase entière, sans ouvrir de dossier', await until(async () => (await frame.locator('#toast').textContent()).trim() === t('ex.lost.received', { name: 'Contrats' })));
  await run.page.keyboard.press('F2');
  await run.page.keyboard.press('Delete');
  await run.page.waitForTimeout(600);
  check('F2 et Suppr ne font rien (ni fenêtre, ni écriture)', (await frame.locator('.mod').count()) === 0 && ids(await pinRows(run)).includes(idOf('Contrats')));
  await openMenu(frame, lostRow(frame, 'Contrats'));
  const menu = await frame.locator('.menu [role="menuitem"]').evaluateAll(nodes => nodes.map(node => [node.textContent.trim().replace(/\s+/g, ' '), node.getAttribute('aria-disabled') === 'true']));
  check('le menu : seul « Retirer des favoris » agit', menu.filter(([, off]) => !off).length === 1 && menu.find(([, off]) => !off)[0].startsWith(t('ex.unpin')), menu);
  await shot(frame, '3-menu');
  await run.page.keyboard.press('Escape');
  await pressPin(frame, lostRow(frame, 'Contrats'));
  check('« Retirer des favoris » efface la ligne (et elle seule)', await until(async () => same(ids(await pinRows(run)), [idOf('Devis')])), ids(await pinRows(run)));
  await run.page.keyboard.press('Control+z');
  check('Ctrl+Z la remet (l\'identifiant est connu), toujours grisée', await until(async () => ids(await pinRows(run)).includes(idOf('Contrats'))) &&
    await until(async () => (await lostRow(frame, 'Contrats').count()) === 1));
  await apply(run, contratsRows.map(row => ['UpdateRecord', ARRIVALS, row.id, { SharedFolder: 'Contrats' }]));
  frame = await reopen(run);
  await toFav(frame);
  await groupRow(frame, 'Contrats').waitFor({ timeout: 20000 });
  check('le nom d\'avant revenu, l\'épingle se rallume', (await lostRow(frame, 'Contrats').count()) === 0 && (await groupRow(frame, 'Contrats').getAttribute('class')).includes('lk') === (await groupRow(frame, 'Contrats').locator('.pill').textContent()).includes('1'));

  say('--- 6. tous les fichiers de « Devis » sont refusés : l\'épingle est grisée ---');
  const devisRows = ((await rowsOf(run, ARRIVALS)) || []).filter(row => row.SharedFolder === 'Devis');
  await apply(run, devisRows.map(row => ['UpdateRecord', ARRIVALS, row.id, { Refused: true }]));
  frame = await reopen(run);
  await toFav(frame);
  await lostRow(frame, 'Devis').waitFor({ timeout: 20000 });
  check('« Devis » est grisé, la ligne est toujours dans la table', (await lostRow(frame, 'Devis').getAttribute('title')) === t('ex.lost.received', { name: 'Devis' }) &&
    ids(await pinRows(run)).includes(idOf('Devis')));
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
} finally {
  await browser.close();
  pages.close();
}

// Les dossiers en favori dans le volet de gauche (lot 3b des favoris de l'explorateur ; le porteur a choisi « Favoris avant "Moi" » le 09/12 ; contrats 6.4, point 11), joués dans un VRAI Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier. Le décor : un dossier de « Moi » (Archives), un espace (Achats) et son dossier (Contrats), deux dossiers reçus d'un
// autre document (Chantier, Devis : la table `GFS_Received` posée par REST comme dans run-favoris-recus.mjs). Un seul compte (le propriétaire).
//   1. sans favori : le volet est celui d'avant (le bloc du haut collé en haut, « Moi » juste dessous, un seul trait) ;
//   2. quatre épingles posées par les gestes du lot 1 à 3 (le bouton de la ligne, le menu) : le volet les montre par nom, avant « Moi », séparées de lui par un trait ; le bloc du haut ne bouge
//      pas quand la zone défile (il reste collé), « Moi » reste atteignable à la molette et à la souris ; rien n'est caché derrière le bloc fixe ;
//   3. un clic ouvre le dossier (« Moi », espace, reçu), la ligne ouverte est marquée ; rechargé, tout revient ;
//   4. une épingle perdue (l'envoyeur renomme « Chantier », l'espace « Achats » disparaît) : la ligne reste, grisée (cadenas, la phrase entière au survol), son clic dit la phrase sans rien ouvrir,
//      son clic molette dit pourquoi ; « Retirer » depuis « Favoris » la fait partir du volet, le trait aussi quand il n'y en a plus ;
//   5. contraste de 4,5:1, la console de GFS reste muette.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark. REPO_DIR="$(realpath ../..)" node run-favoris-volet.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, importSamples, shot as pdfShot, contrastProblems, pressGreyed } from './lab-pdf.mjs';
import { gfsFrame, shareWithEditorAndViewer } from './lab-droits.mjs';
import { apply, rowsOf } from './lab-rest.mjs';
import { activateSharing, fileRow, filing, watchToasts } from './lab-dossier-moi.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const OWNER = 'essai@example.com';
const ARRIVALS = 'GFS_Received', SPACES = 'GFS_Spaces', SHARES = 'GFS_Shares', PLACE = 'GFS_Placement';
const shot = (frame, name) => pdfShot(frame, `favoris-volet-${lang}-${scheme}-${name}`);
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const until = async (test, ms = 10000) => { const started = Date.now(); while (Date.now() - started < ms) { if (await test()) return true; await new Promise(resolve => setTimeout(resolve, 200)); } return false; };
const idOf = name => `${ARRIVALS}:${name}`;
const toView = async (frame, view) => { await frame.locator(`.tr-row[data-view="${view}"]`).click(); await frame.locator('.ls-row, .empty').first().waitFor(); };
const toPath = async (frame, path) => { await frame.locator(`.tr-row[data-path="${path}"]`).click(); await frame.locator('.ls-row, .empty').first().waitFor(); };
const listRow = (frame, key) => frame.locator(`.ls-row.folder[data-key="${key}"]`);
const favRow = (frame, key) => frame.locator(`.ex-tree .tr-row[data-fav="${key}"]`);
const crumbs = async frame => (await frame.locator('.crumbs').innerText()).replace(/[\s›>]+/g, ' ').trim();
// Les lignes du volet, dans l'ordre, avec ce qui les distingue : [libellé, clé du favori ou chemin ou vue].
const treeLines = frame => frame.locator('.ex-tree').evaluate(nav => [...nav.querySelectorAll('.tr-row, hr.tr-sep')].map(node => (node.tagName === 'HR' ? '---' :
  `${node.querySelector('.lbl').textContent}|${node.dataset.fav ?? node.dataset.view ?? node.dataset.path}`)));
const reopen = async run => {
  await run.frame.evaluate(() => location.reload());
  await run.page.waitForTimeout(1500);
  run.frame = await gfsFrame(run.page);
  await run.page.waitForTimeout(800);
  return run.frame;
};
async function pressPin(frame, row) {
  await row.waitFor({ timeout: 20000 });
  await row.hover();
  await row.locator('.rb.pin').click();
  await frame.page().waitForTimeout(900);
}
const arrival = (n, name, folder, extra = {}) => ({ FileId: `f${n}`, Name: name, Type: 'application/pdf', Date: 1762000000 + n, Author: 'compta@exemple.fr', Size: 2000 + n, Origin: 'import',
  SharedFolder: folder, ...extra });
// La zone qui défile : où est le bloc fixe, où est la première ligne en favori, où est « Moi » (en pixels de la page du widget).
const geometry = frame => frame.locator('.ex-tree').evaluate(nav => {
  const box = node => node.getBoundingClientRect();
  const pin = nav.querySelector('.tr-pin');
  const first = nav.querySelector('.tr-row[data-fav]');
  const me = nav.querySelector('.tr-row[data-path=""]');
  return { navTop: box(nav).top, navBottom: box(nav).bottom, pinTop: box(pin).top, pinBottom: box(pin).bottom, firstTop: first ? box(first).top : null, meTop: box(me).top, meBottom: box(me).bottom,
    scrollTop: nav.scrollTop, scrollable: nav.scrollHeight > nav.clientHeight };
});

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  await shareWithEditorAndViewer(run.page, run.docId);
  await importSamples(run);
  const facture = await fileRow(run, 'Facture.pdf');
  say('--- 0. le décor : activer le partage, un dossier de « Moi », un espace et son dossier, deux dossiers reçus ---');
  run.frame = await activateSharing(run, 'Devis.pdf');
  const columns = [['FileId', 'Text'], ['Name', 'Text'], ['Type', 'Text'], ['Date', 'Numeric'], ['Author', 'Text'], ['Size', 'Numeric'], ['Origin', 'Text'], ['SharedFolder', 'Text'],
    ['Accepted', 'Bool'], ['Refused', 'Bool'], ['Supprimee_a_la_source', 'Bool']].map(([id, type]) => ({ id, type }));
  const set = await apply(run, [['AddTable', ARRIVALS, columns],
    ['AddRecord', SPACES, null, { Key: 'achats', Name: 'Achats' }], ['AddRecord', SHARES, null, { Target: 'espace:achats', Person: OWNER, Right: 'ecriture' }],
    ['AddRecord', PLACE, null, { Target: '', Space: 'achats', Folder: 'Contrats' }], filing(OWNER, facture, 'Archives')]);
  check('le décor est écrit', set.status === 200, set.text);
  const added = await apply(run, [arrival(1, 'Plan A.pdf', 'Chantier', { Accepted: true }), arrival(2, 'Plan B.pdf', 'Chantier', { Accepted: true }), arrival(3, 'Devis 12.pdf', 'Devis', { Accepted: true })]
    .map(fields => ['AddRecord', ARRIVALS, null, fields]));
  check('trois arrivées : deux dans « Chantier », une dans « Devis »', added.status === 200, added.text);
  let frame = await reopen(run);

  say('--- 1. sans favori : le volet d\'avant ---');
  let lines = await treeLines(frame);
  check('le bloc du haut, un trait, « Moi » juste dessous (aucun trait de plus)', lines.filter(line => line === '---').length === 1 && lines[lines.indexOf('---') + 1].endsWith('|'), lines);
  check('aucune ligne en favori', (await frame.locator('.ex-tree .tr-row[data-fav]').count()) === 0);

  say('--- 2. quatre épingles : « Archives » (Moi), « Achats » et « Contrats » (l\'espace), « Chantier » (reçu) ---');
  await toPath(frame, '');
  await pressPin(frame, listRow(frame, 'dir:Archives'));
  await toPath(frame, 'Espaces');
  await pressPin(frame, listRow(frame, 'dir:Espaces/Achats'));
  await listRow(frame, 'dir:Espaces/Achats').dblclick();
  await frame.locator('.crumbs', { hasText: 'Achats' }).waitFor();
  await pressPin(frame, listRow(frame, 'dir:Espaces/Achats/Contrats'));
  await toView(frame, 'shared');
  await pressPin(frame, listRow(frame, `grp:${idOf('Chantier')}`));
  await until(async () => (await frame.locator('.ex-tree .tr-row[data-fav]').count()) === 4);
  lines = await treeLines(frame);
  const labels = lines.map(line => line.split('|')[0]);
  const at = labels.indexOf('---');
  check('le bloc du haut ne change pas (Ouverts, Récents, Favoris, Partagés avec moi, Corbeille, Pièces jointes de Grist)', same(labels.slice(0, at), [t('ex.opened'), t('ex.recent'), t('ex.fav'), t('rx.view'), t('trash.view'),
    t('pj.view')]), lines);
  check('les quatre favoris par nom, avant « Moi », séparés de lui par un trait', same(labels.slice(at + 1, at + 5), ['Achats', 'Archives', 'Chantier', 'Contrats']) && labels[at + 5] === '---' &&
    labels[at + 6] === t('ex.me'), lines);
  check('les clés des lignes : un dossier de « Moi », l\'espace et son dossier, le dossier reçu', same(lines.slice(at + 1, at + 5).map(line => line.split('|')[1]),
    ['dir:Espaces/Achats', 'dir:Archives', `grp:${idOf('Chantier')}`, 'dir:Espaces/Achats/Contrats']), lines);
  check('le volet compte quatre favoris (« Favoris »)', (await frame.locator('.tr-row[data-view="fav"] .cnt').textContent()).trim() === '4');
  await frame.locator('.ex-tree').evaluate(nav => { nav.scrollTop = 0; });
  let geo = await geometry(frame);
  check('à 700 × 400 le volet défile ; au départ la première ligne en favori est juste sous le bloc fixe (rien n\'est caché derrière)', geo.scrollable && geo.firstTop >= geo.pinBottom - 1 && geo.firstTop - geo.pinBottom < 12, geo);
  await shot(frame, '1-volet');
  await frame.locator('.ex-tree').hover();
  // La molette, par petits pas, jusqu'à ce que « Moi » soit entièrement dans la zone qui défile (sous le bloc fixe) : le bloc du haut doit rester collé en haut tout du long.
  let stuck = true, steps = 0;
  for (; steps < 20; steps++) {
    geo = await geometry(frame);
    stuck = stuck && Math.abs(geo.pinTop - geo.navTop) < 2;
    if (geo.meTop >= geo.pinBottom && geo.meBottom <= geo.navBottom + 1) break;
    await run.page.mouse.wheel(0, 40);
    await run.page.waitForTimeout(150);
  }
  check('à la molette : le bloc du haut reste collé en haut, « Moi » vient dans la zone qui défile', geo.scrollTop > 0 && stuck && geo.meTop >= geo.pinBottom && geo.meBottom <= geo.navBottom + 1, { geo, steps });
  await shot(frame, '2-defile');
  await frame.locator('.ex-tree .tr-row[data-path=""]').click();
  check('« Moi » se clique à la souris, une fois le volet défilé', await until(async () => (await crumbs(frame)) === t('ex.me')), await crumbs(frame));
  await frame.locator('.ex-tree').evaluate(nav => { nav.scrollTop = 0; });

  say('--- 3. un clic ouvre le dossier ; la ligne ouverte est marquée ; rechargé, tout revient ---');
  await favRow(frame, 'dir:Archives').click();
  check('« Archives » : le dossier s\'ouvre, sa ligne est marquée', await until(async () => (await crumbs(frame)) === `${t('ex.me')} Archives`) &&
    (await favRow(frame, 'dir:Archives').getAttribute('aria-current')) === 'true', await crumbs(frame));
  await favRow(frame, 'dir:Espaces/Achats/Contrats').click();
  check('« Contrats » de l\'espace : le dossier s\'ouvre, sa ligne est marquée, pas celle d\'« Archives »', await until(async () => (await crumbs(frame)).endsWith('Achats Contrats')) &&
    (await favRow(frame, 'dir:Espaces/Achats/Contrats').getAttribute('aria-current')) === 'true' && (await favRow(frame, 'dir:Archives').getAttribute('aria-current')) === 'false', await crumbs(frame));
  await favRow(frame, `grp:${idOf('Chantier')}`).click();
  check('« Chantier » (reçu) : « Partagés avec moi › Chantier », ses deux fichiers, la ligne marquée', await until(async () => (await crumbs(frame)).endsWith(`${t('rx.view')} Chantier`)) &&
    (await frame.locator('.ls-row:not(.folder)').count()) === 2 && (await favRow(frame, `grp:${idOf('Chantier')}`).getAttribute('aria-current')) === 'true', await crumbs(frame));
  await shot(frame, '3-reçu');
  frame = await reopen(run);
  check('rechargé, les quatre lignes sont là, au même endroit', same((await treeLines(frame)).map(line => line.split('|')[0]).slice(7, 11), ['Achats', 'Archives', 'Chantier', 'Contrats']), await treeLines(frame));

  say('--- 4. les épingles perdues : « Chantier » renommé par l\'envoyeur, l\'espace « Achats » retiré ---');
  const chantier = ((await rowsOf(run, ARRIVALS)) || []).filter(row => row.SharedFolder === 'Chantier');
  const spaceRows = ((await rowsOf(run, SPACES)) || []).filter(row => row.Key === 'achats');
  const shareRows = ((await rowsOf(run, SHARES)) || []).filter(row => row.Target === 'espace:achats');
  await apply(run, [...chantier.map(row => ['UpdateRecord', ARRIVALS, row.id, { SharedFolder: 'Chantier 2026' }]), ...spaceRows.map(row => ['RemoveRecord', SPACES, row.id]),
    ...shareRows.map(row => ['RemoveRecord', SHARES, row.id])]);
  frame = await reopen(run);
  const lostReceived = frame.locator(`.ex-tree .tr-row[data-fav="lost:${idOf('Chantier')}"]`);
  const lostSpace = frame.locator('.ex-tree .tr-row[data-fav="lost:Espaces/Achats"]');
  await lostReceived.waitFor({ timeout: 20000 });
  check('« Chantier » : la ligne reste, grisée (cadenas), la phrase entière au survol', (await lostReceived.getAttribute('aria-disabled')) === 'true' &&
    (await lostReceived.locator('use').first().getAttribute('href')) === '#i-lock' && (await lostReceived.getAttribute('title')) === t('ex.lost.received', { name: 'Chantier' }));
  check('« Achats » et son dossier : grisés aussi, « Archives » ordinaire', (await lostSpace.getAttribute('aria-disabled')) === 'true' &&
    (await frame.locator('.ex-tree .tr-row[data-fav^="lost:"]').count()) === 3 && (await favRow(frame, 'dir:Archives').getAttribute('aria-disabled')) !== 'true', await treeLines(frame));
  check('le volet compte toujours les quatre (les grisées aussi)', (await frame.locator('.tr-row[data-view="fav"] .cnt').textContent()).trim() === '4');
  const toasts = await watchToasts(frame);
  const here = await crumbs(frame);
  await pressGreyed(run.page, lostReceived);
  check('un clic dit la phrase entière et n\'ouvre rien', await until(async () => (await toasts()).includes(t('ex.lost.received', { name: 'Chantier' }))) && (await crumbs(frame)) === here, [await toasts(), await crumbs(frame)]);
  const box = await lostReceived.boundingBox();
  await run.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'middle' });
  check('un clic molette dit pourquoi aucun onglet ne s\'ouvre', await until(async () => (await toasts()).includes(t('otab.why.lost'))), await toasts());
  check('la ligne n\'a pas disparu de la table : jamais effacée toute seule', ((await rowsOf(run, 'GFS_Filing')) || []).filter(row => row.App === 'gfs-dossiers-recus').length === 1);
  await shot(frame, '4-grisees');
  await toView(frame, 'fav');
  await pressPin(frame, listRow(frame, `lost:${idOf('Chantier')}`));
  check('« Retirer des favoris » depuis « Favoris » : la ligne grisée part du volet', await until(async () => (await lostReceived.count()) === 0));
  for (const key of ['lost:Espaces/Achats/Contrats', 'lost:Espaces/Achats']) { await pressPin(frame, listRow(frame, key)); await until(async () => (await listRow(frame, key).count()) === 0); }
  await pressPin(frame, listRow(frame, 'dir:Archives'));
  await until(async () => (await frame.locator('.ex-tree .tr-row[data-fav]').count()) === 0);
  lines = await treeLines(frame);
  check('plus aucun favori : plus de ligne ni de trait de plus, le volet est celui d\'avant', lines.filter(line => line === '---').length === 1 && lines[lines.indexOf('---') + 1].endsWith('|'), lines);

  say('--- 5. contraste, console ---');
  check('contraste de 4,5:1 dans le volet', (await contrastProblems(frame, '.ex-tree')).length === 0, await contrastProblems(frame, '.ex-tree'));
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
} finally {
  await browser.close();
  pages.close();
}
